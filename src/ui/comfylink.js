// 앱 안 ComfyUI 연결: SDStudio 씬(NovelAI 문법)을 ComfyUI 문법으로 바꿔, 앱이 켜 둔 ComfyUI(127.0.0.1)에 한 장씩 직접 맡기고
// 결과 그림을 받아 봇의 추가 에셋에 "인물.복장.씬" 이름으로 넣는다. 그림 흐름(워크플로)은 ComfyUI 기본 노드로 이 앱이 만든다.
import * as P from "../../vendor/atelier/src/engine/sdstudio/project.js";
import { combinationAt, middleOf, expandPieces } from "../../vendor/atelier/src/engine/sdstudio/prompt.js";
import { RESOLUTIONS } from "../../vendor/atelier/src/engine/sdstudio/nai.js";
import { CLOTHED } from "./sdseed.js";

// NovelAI 강조 → ComfyUI 가중치: {x} = ×1.05, [x] = ÷1.05 (겹칠수록 곱함). 태그마다 (태그:가중치)로, 원래 괄호 글자는 \( \)로.
export function naiToComfy(text) {
  const out = []; let w = 0, cur = "";
  const flush = () => { const t = cur.trim().replace(/\s+/g, " "); cur = ""; if (!t) return; const e = t.replace(/([()])/g, "\\$1"); const k = Math.pow(1.05, w); out.push(Math.abs(k - 1) < 0.001 ? e : `(${e}:${k.toFixed(2)})`); };
  for (const ch of String(text ?? "")) {
    if (ch === "{") { flush(); w++; } else if (ch === "}") { flush(); w--; }
    else if (ch === "[") { flush(); w--; } else if (ch === "]") { flush(); w++; }
    else if (ch === "," || ch === "\n") flush();
    else cur += ch;
  }
  flush();
  return out.join(", ");
}
// 씬 하나 → 첫 조합의 프롬프트(조각 펼침, 복장 조각은 뺌 — 복장은 따로 보낸다)
export function scenePrompt(sc, pieces) {
  const raw = middleOf(combinationAt(sc.slots ?? [], 0)).split(CLOTHED).join("");
  return naiToComfy(expandPieces(raw, pieces, () => 0));
}
export const scenesOf = (proj, c) => (c?.scenes ?? []).filter((s) => s.name && s.name !== "default").map((s) => ({ name: s.name, prompt: scenePrompt(s, proj.pieces), size: s.size || "" }));

const C = () => { if (!globalThis.duskComfy) throw new Error("데스크톱 앱에서만 쓸 수 있어요"); return globalThis.duskComfy; };
export const comfyStatus = () => C().status();

// 그림 설정(이 기기에 저장). 체크포인트는 ComfyUI 모델 폴더(models/checkpoints)의 파일 이름
export const DEFAULT_OPTS = { ckpt: "", steps: 28, cfg: 6, sampler: "euler_ancestral", scheduler: "normal", width: 832, height: 1216, quality: "masterpiece, best quality, amazing quality", negative: "lowres, worst quality, bad quality, bad anatomy, bad hands, extra fingers, missing fingers, jpeg artifacts, signature, watermark, text", lora: "", loraStrength: 0.8 };
export const SAMPLERS = ["euler", "euler_ancestral", "dpmpp_2m", "dpmpp_2m_sde", "dpmpp_sde", "dpmpp_3m_sde", "uni_pc", "lcm"];
export const SCHEDULERS = ["normal", "karras", "exponential", "sgm_uniform", "simple", "beta"];
const LS = "dusk.comfy.opts";
export const loadOpts = () => { try { return { ...DEFAULT_OPTS, ...JSON.parse(globalThis.localStorage?.getItem(LS) || "{}") }; } catch { return { ...DEFAULT_OPTS }; } };
export const saveOpts = (o) => globalThis.localStorage?.setItem(LS, JSON.stringify(o));

// ComfyUI API 형식 워크플로: 체크포인트 → (LoRA) → 글 → 빈 그림 → KSampler → VAE → 저장
export function buildWorkflow({ positive, negative, ckpt, width, height, steps, cfg, sampler, scheduler, seed, prefix = "dusk", lora = "", loraStrength = 0.8 }) {
  if (!ckpt) throw new Error("체크포인트를 골라 주세요 (설정 › 로컬 그림)");
  const w = { 1: { class_type: "CheckpointLoaderSimple", inputs: { ckpt_name: ckpt } } };
  let model = ["1", 0], clip = ["1", 1];
  if (lora) { w[9] = { class_type: "LoraLoader", inputs: { model, clip, lora_name: lora, strength_model: Number(loraStrength), strength_clip: Number(loraStrength) } }; model = ["9", 0]; clip = ["9", 1]; }
  w[2] = { class_type: "CLIPTextEncode", inputs: { clip, text: positive } };
  w[3] = { class_type: "CLIPTextEncode", inputs: { clip, text: negative } };
  w[4] = { class_type: "EmptyLatentImage", inputs: { width: Number(width), height: Number(height), batch_size: 1 } };
  w[5] = { class_type: "KSampler", inputs: { model, positive: ["2", 0], negative: ["3", 0], latent_image: ["4", 0], seed: Number(seed), steps: Number(steps), cfg: Number(cfg), sampler_name: sampler, scheduler, denoise: 1 } };
  w[6] = { class_type: "VAEDecode", inputs: { samples: ["5", 0], vae: ["1", 2] } };
  w[7] = { class_type: "SaveImage", inputs: { images: ["6", 0], filename_prefix: prefix } };
  return Object.fromEntries(Object.entries(w).map(([k, v]) => [String(k), v]));
}
const join = (...a) => a.map((x) => String(x ?? "").trim().replace(/^,|,$/g, "").trim()).filter(Boolean).join(", ");
const sizeOf = (scene, o) => { const r = RESOLUTIONS[scene?.size]; if (r) return { width: r.width, height: r.height }; const m = /^(\d+)x(\d+)$/.exec(scene?.size ?? ""); return m ? { width: +m[1], height: +m[2] } : { width: o.width, height: o.height }; };
// 인물 × 복장 × 씬 → 맡길 일 목록
export function planJobs({ character, appearance, outfits, scenes, opts }) {
  const o = { ...DEFAULT_OPTS, ...opts }, out = [];
  for (const f of outfits) for (const sc of scenes) out.push({ outfit: f.name || "default", scene: sc.name, positive: join(o.quality, naiToComfy(appearance), naiToComfy(f.tags), sc.prompt), ...sizeOf(sc, o), character });
  return out;
}
const wait = (ms, signal) => new Promise((ok, no) => { const t = setTimeout(ok, ms); signal?.addEventListener?.("abort", () => { clearTimeout(t); no(new Error("취소했어요")); }, { once: true }); });
// 한 장 그리기: 맡기고 → 기록에 결과가 생길 때까지 기다렸다 → 그림 바이트
export async function drawOne(job, opts, { api = (...a) => C().api(...a), bytes = (p) => C().bytes(p), signal, rng = Math.random, poll = 1500 } = {}) {
  const o = { ...DEFAULT_OPTS, ...opts }, seed = 1 + Math.floor(rng() * 0xfffffffe);
  const wf = buildWorkflow({ ...o, positive: job.positive, negative: o.negative, width: job.width, height: job.height, seed, prefix: `dusk/${String(job.character || "x").replace(/[^\w.-]+/g, "_")}` });
  const q = await api("POST", "/prompt", { prompt: wf, client_id: "dusk-studio" });
  const id = q.prompt_id; if (!id) throw new Error("ComfyUI가 일을 받지 않았어요");
  for (;;) {
    if (signal?.aborted) { await api("POST", "/interrupt").catch(() => {}); throw new Error("취소했어요"); }
    const h = (await api("GET", "/history/" + id))?.[id];
    if (h?.status?.status_str === "error") throw new Error(String(h.status.messages?.find?.((m) => m[0] === "execution_error")?.[1]?.exception_message ?? "ComfyUI 실행 오류").slice(0, 300));
    const img = h && Object.values(h.outputs ?? {}).flatMap((x) => x.images ?? [])[0];
    if (img) { const qs = new URLSearchParams({ filename: img.filename, subfolder: img.subfolder ?? "", type: img.type ?? "output" }); return { bytes: await bytes("/view?" + qs), ext: (img.filename.split(".").pop() || "png").toLowerCase(), seed }; }
    await wait(poll, signal);
  }
}
// 끝난 그림 → 에셋 이름 "커맨드이름.복장.씬"(복장 이름이 default면 "커맨드이름.씬")
export const assetName = (cmd, j) => (j.outfit && j.outfit !== "default" ? `${cmd}.${j.outfit}.${j.scene}` : `${cmd}.${j.scene}`);
export { P };
