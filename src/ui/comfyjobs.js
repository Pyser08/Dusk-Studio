// Dusk Comfy 일괄 생성 지켜보기: 진행(지금 그리는 복장·씬, 남은 시간, 방금 그린 그림), 취소, 실패한 것 다시 그리기.
// 다 된 그림은 SD 스튜디오의 그 씬 그림 목록에 바로 붙이고(그래서 SD 스튜디오에서 고르기·즐겨찾기·넣기·형식 바꾸기를 그대로 씀),
// 작업이 끝나면 씬마다 첫 그림을 봇에 넣는다(SD 스튜디오 설정의 넣을 자리·형식·같은 이름 규칙을 따름).
// 작업 목록은 앱 저장소(comfy/jobs)에 남겨서, 앱을 껐다 켜도 Dusk Comfy가 다시 켜지면 이어서 지켜본다.
import { h, I, B, toast } from "./lib.js";
import { createSdStudio, convertImage } from "../../vendor/atelier/src/data/sdstudio.js";
import * as P from "../../vendor/atelier/src/engine/sdstudio/project.js";
import { uniqueAssetName, withAsset } from "../../vendor/atelier/src/engine/sdstudio/nai.js";
import { batchStatus, cancelBatch, retryBatch, imagePath } from "./comfylink.js";

const KEY = "comfy/jobs", enc = new TextEncoder(), dec = new TextDecoder();
let env = null, jobs = [], box = null, sd = null;
const live = new Map(); // id → { st, thumb, timer }

// app.js가 한 번 넣어 준다: { api, saveAsset(bytes,name)→path, withTarget(target, fn(obj)→bool), openSd(target) }
export function setComfyJobsEnv(e) { env = e; sd = null; }
const studio = () => (sd ??= createSdStudio(env.api));
async function loadList() { try { const v = await globalThis.duskHost?.get(KEY); return v ? JSON.parse(dec.decode(v)) : []; } catch { return []; } }
const saveList = () => globalThis.duskHost?.set(KEY, enc.encode(JSON.stringify(jobs))).catch?.(() => {});

// 새 작업 등록: { id, who, name, target, total, put }
export function addComfyJob(j) { jobs = jobs.filter((x) => x.id !== j.id).concat({ ...j, got: [], putDone: false, at: Date.now() }); saveList(); watchJob(j.id); }
let resumed = false;
export async function resumeComfyJobs() { if (resumed || !env) return; resumed = true; const saved = await loadList(); for (const j of saved) if (!jobs.some((x) => x.id === j.id)) jobs.push(j); for (const j of jobs) watchJob(j.id); }
export const comfyJobs = () => jobs.map((j) => ({ ...j, st: live.get(j.id)?.st ?? null }));

function watchJob(id) {
  if (live.has(id) && live.get(id).timer) return;
  const L = live.get(id) ?? { st: null, thumb: null, timer: null }; live.set(id, L);
  const tick = async () => {
    const j = jobs.find((x) => x.id === id); if (!j) { live.delete(id); paint(); return; }
    let st;
    try { st = await batchStatus(id); }
    catch (e) { if (/없는 작업|404/.test(String(e?.message))) { drop(id); return; } L.err = "Dusk Comfy 응답 없음 — 다시 시도 중"; paint(); L.timer = setTimeout(tick, 8000); return; }
    L.err = ""; L.st = st;
    // SD 스튜디오가 열려 있으면 그쪽이 들고 있는 작업 묶음과 겹치지 않게, 닫힌 뒤에 붙인다
    L.wait = document.body.classList.contains("sd");
    if (!L.wait) try { await importDone(j, st, L); } catch (e) { console.error(e); L.err = "그림을 SD 스튜디오에 붙이지 못했어요: " + (e?.message ?? e); }
    const running = st.state === "queued" || st.state === "running", got = new Set(j.got ?? []);
    const pending = (st.items ?? []).some((x) => x.state === "done" && x.file && x.cid && !got.has(x.key + ":" + x.file));
    if (!running && !pending && !j.putDone && j.put !== false) { try { await putToBot(j, st); } catch (e) { console.error(e); L.err = "봇에 넣지 못했어요: " + (e?.message ?? e); } j.putDone = true; saveList(); }
    paint();
    L.timer = running || pending ? setTimeout(tick, running ? 2500 : 1500) : null;
  };
  tick();
}
// 끝난 항목을 SD 스튜디오 그 씬에 붙인다(한 번만)
async function importDone(j, st, L) {
  const got = new Set(j.got ?? []), fresh = (st.items ?? []).filter((x) => x.state === "done" && x.file && x.cid && x.sid && !got.has(x.key + ":" + x.file));
  if (!fresh.length) return;
  const s = studio(); let proj = await s.loadProject(j.target), last = null;
  for (const x of fresh) {
    const bytes = await globalThis.duskComfy.bytes(imagePath(j.who, x));
    const path = await env.saveAsset(bytes, `${j.who}.${x.outfit}.${x.scene}.${x.file.split(".").pop() || "png"}`);
    proj = P.addImage(proj, x.cid, x.sid, { path, seed: x.seed ?? undefined, prompt: x.prompt, w: x.w, h: x.h });
    got.add(x.key + ":" + x.file); (j.paths ??= {})[x.key] = path; last = bytes;
  }
  await s.saveProject(j.target, proj);
  j.got = [...got]; saveList();
  if (last) { if (L.thumb) URL.revokeObjectURL(L.thumb); L.thumb = URL.createObjectURL(new Blob([last])); }
}
// 씬마다 이번 작업의 첫 그림 하나를 봇에 넣는다. 이름: SD 설정이 '폴더_캐릭터_씬'·'폴더.캐릭터.씬'이면 그대로,
// '씬'이면 복장끼리 이름이 겹치니 이미지 커맨드 규칙 '인물.복장.씬'(= SD의 캐릭터 영어 이름 + 씬)으로.
async function putToBot(j, st) {
  const done = (st.items ?? []).filter((x) => x.state === "done" && j.paths?.[x.key]);
  if (!done.length) return;
  const s = studio(), pf = await s.getPrefs(), proj = await s.loadProject(j.target);
  const module = j.target?.kind === "module", slot = module ? "assets" : pf.putSlot === "emotionImages" ? "emotionImages" : "additionalAssets";
  const fmt = pf.putFormat ?? "webp", q = pf.putQuality ?? 0.85, dup = pf.dup ?? "number";
  const seen = new Set(), picks = [];
  for (const x of done) { const k = x.cid + "|" + x.sid; if (!seen.has(k)) { seen.add(k); picks.push(x); } }
  const out = [];
  for (const x of picks) {
    let path = j.paths[x.key], ext = (x.file.split(".").pop() || "png").toLowerCase();
    if (fmt !== "png") { try { const src = await globalThis.duskComfy.bytes(imagePath(j.who, x)), conv = await convertImage(src, fmt, q); if (conv.ext !== "png" && conv.data.length < src.length) { path = await env.saveAsset(conv.data, `${j.who}.${x.scene}.${conv.ext}`); ext = conv.ext; } } catch (e) { console.warn(e); } }
    const c = P.charOf(proj, x.cid), folder = P.folderFileName(P.charFolderOf(proj, x.cid)), style = pf.nameStyle ?? "scene";
    const name = style === "scene" ? `${P.fileName(c)}.${x.scene}` : [folder, P.fileName(c), x.scene].filter(Boolean).join(style === "dot" ? "." : "_") + `.${ext}`;
    out.push({ name, path, ext });
  }
  let n = 0;
  await env.withTarget(j.target, (o) => {
    let x = o; const used = new Set();
    for (const it of out) {
      const list = x[slot] ?? [], key = it.name.toLowerCase(), at = list.findIndex((a) => String(a?.[0]).toLowerCase() === key);
      if (dup === "replace" && at >= 0 && !used.has(key)) { used.add(key); x = { ...x, [slot]: list.map((a, i) => (i === at ? (slot === "emotionImages" ? [a[0], it.path] : [a[0], it.path, it.ext]) : a)) }; }
      else { const nm = uniqueAssetName(x, slot, it.name); used.add(nm.toLowerCase()); x = withAsset(x, slot, nm, it.path, it.ext); }
      n++;
    }
    o[slot] = x[slot];
    return true;
  });
  j.putCount = n; j.putSlot = slot;
}
function drop(id) { const L = live.get(id); if (L?.timer) clearTimeout(L.timer); if (L?.thumb) URL.revokeObjectURL(L.thumb); live.delete(id); jobs = jobs.filter((x) => x.id !== id); saveList(); paint(); }

const SLOT_KO = { additionalAssets: "추가 에셋", emotionImages: "감정 이미지", assets: "모듈 에셋" };
const mins = (sec) => (sec < 90 ? `${Math.max(1, Math.round(sec))}초` : sec < 5400 ? `${Math.round(sec / 60)}분` : `${(sec / 3600).toFixed(1)}시간`);
function eta(st) {
  const d = (st.items ?? []).filter((x) => x.started && x.ended), left = (st.items ?? []).filter((x) => x.state === "wait" || x.state === "running").length;
  if (!d.length || !left) return "";
  const avg = d.slice(-10).reduce((a, x) => a + (x.ended - x.started), 0) / Math.min(10, d.length);
  return ` · 남은 약 ${mins(avg * left)}`;
}
export function paint() {
  const list = jobs.filter((j) => live.has(j.id));
  if (!list.length) { box?.remove(); box = null; return; }
  box ??= document.body.appendChild(h("div", { class: "cjobs", role: "status", "aria-label": "Dusk Comfy 작업" }));
  box.replaceChildren(...list.map((j) => {
    const L = live.get(j.id), st = L.st, running = st && (st.state === "queued" || st.state === "running"), fails = (st?.items ?? []).filter((x) => x.state === "error").length;
    const cur = st?.current, line = !st ? "확인하는 중…" : running ? (cur ? `${cur.outfit !== "default" ? cur.outfit + " · " : ""}${cur.scene} 그리는 중` : "차례 기다리는 중") : st.state === "cancelled" ? "취소했어요" : st.state === "error" ? `멈췄어요: ${st.error ?? ""}` : "다 그렸어요";
    const sum = st ? `${st.done}/${st.total}${running ? eta(st) : ""}${fails ? ` · 실패 ${fails}` : ""}` : "";
    const hold = L.wait ? "SD 스튜디오를 닫으면 그린 그림을 거기에 붙여요" : "";
    const put = !running && j.putCount ? `${SLOT_KO[j.putSlot] ?? "에셋"}에 ${j.putCount}장을 넣었어요 · 나머지는 SD 스튜디오에서 골라 넣어요` : "";
    return h("div", { class: "cjob" + (running ? " on" : "") },
      L.thumb ? h("img", { src: L.thumb, alt: "방금 그린 그림" }) : h("div", { class: "cj-ph" }),
      h("div", { class: "cj-t" }, h("b", {}, `Dusk Comfy · ${j.name || j.who}`), h("span", {}, line), h("small", { class: "mu" }, sum), put ? h("small", { class: "mu" }, put) : null, hold ? h("small", { class: "mu" }, hold) : null, L.err ? h("small", { class: "bad" }, L.err) : null,
        st ? h("progress", { max: st.total || 1, value: st.done || 0 }) : null,
        h("div", { class: "row tight" },
          running ? B("취소", async () => { await cancelBatch(j.id); toast("남은 그림은 그리지 않아요"); watchJob(j.id); }, "flat") : null,
          fails && !running ? B(`실패 ${fails}장 다시`, async () => { await retryBatch(j.id); j.putDone = true; saveList(); live.get(j.id).timer = null; watchJob(j.id); }, "flat") : null,
          env?.openSd ? B("SD 스튜디오에서 보기", () => env.openSd(j.target), "flat") : null)),
      running ? null : I("x", "닫기", () => drop(j.id)));
  }));
}
