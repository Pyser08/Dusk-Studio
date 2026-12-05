// Dusk Comfy(로컬 ComfyUI) 연결: SDStudio 씬(NovelAI 문법)을 ComfyUI 문법으로 바꿔 인물·복장별로 한꺼번에 맡기고,
// 다 되면 그림을 받아 봇의 추가 에셋에 "인물.복장.씬" 이름으로 넣는다. 개조판과는 127.0.0.1 HTTP로만 이야기한다(main 중계).
import * as P from "../../vendor/atelier/src/engine/sdstudio/project.js";
import { combinationAt, middleOf, expandPieces } from "../../vendor/atelier/src/engine/sdstudio/prompt.js";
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

// 인물 하나 일괄 생성 맡기기. outfits: [{ name, tags }] (외모·복장 태그는 영어 태그 문자열)
export async function startBatch({ character, appearance, outfits, scenes, options = {} }) {
  const r = await C().api("POST", "/api/dusk/batch", { character, appearance: naiToComfy(appearance), outfits: outfits.map((o) => ({ name: o.name, tags: naiToComfy(o.tags) })), scenes, options });
  if (!r.success) throw new Error(r.error || "맡기지 못했어요");
  return r;
}
export const batchStatus = (id) => C().api("GET", `/api/dusk/batch/${encodeURIComponent(id)}`);
export const cancelBatch = (id) => C().api("POST", `/api/dusk/batch/${encodeURIComponent(id)}/cancel`);
const enc = encodeURIComponent;
export const imagePath = (char, j) => `/api/asset_mode/characters/${enc(char)}/outfits/${enc(j.outfit)}/expressions/${enc(j.scene)}/images/${enc(j.file)}`;
// 끝난 그림 → 에셋 이름 "커맨드이름.복장.씬"(복장 이름이 default면 "커맨드이름.씬")
export const assetName = (cmd, j) => (j.outfit && j.outfit !== "default" ? `${cmd}.${j.outfit}.${j.scene}` : `${cmd}.${j.scene}`);
export async function fetchImage(char, j) { return C().bytes(imagePath(char, j)); }
export { P };
