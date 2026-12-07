// Dusk Comfy(로컬 ComfyUI) 연결: SDStudio 씬(NovelAI 문법)을 ComfyUI 문법으로 바꿔 인물·복장별로 한꺼번에 맡기고,
// 다 되면 그림을 받아 봇의 추가 에셋에 "인물.복장.씬" 이름으로 넣는다. 개조판과는 127.0.0.1 HTTP로만 이야기한다(main 중계).
import * as P from "../../vendor/atelier/src/engine/sdstudio/project.js";
import { combinationAt, middleOf, expandPieces, buildPrompt, buildNegative, combinationCount } from "../../vendor/atelier/src/engine/sdstudio/prompt.js";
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

// 인물 하나 일괄 생성 맡기기. items(planComfy) 또는 예전 모양(outfits × scenes). 외모·복장 태그는 영어 태그 문자열
export async function startBatch({ character, appearance = "", outfits, scenes, items, options = {}, meta }) {
  const body = items ? { character, appearance: naiToComfy(appearance), items, options, meta } : { character, appearance: naiToComfy(appearance), outfits: outfits.map((o) => ({ name: o.name, tags: naiToComfy(o.tags) })), scenes, options };
  const r = await C().api("POST", "/api/dusk/batch", body);
  if (!r.success) throw new Error(r.error || "맡기지 못했어요");
  return r;
}
// SD 스튜디오와 같은 규칙으로 그릴 목록 펼치기(순수): 복장마다 그 복장 캐릭터의 씬, 씬마다 조합 전부, 조각·{a|b}는 장마다 새로 뽑고,
// 상위 + (폴더 + 캐릭터) 프롬프트 + 조합 + 하위. 복장 태그는 복장 프리셋으로 따로 가니 씬 프롬프트에서는 뺀다.
// 네거티브 = SD 네거티브, 시드 = SD가 고정·이어서면 그 값(랜덤이면 null), 크기 = SD 크기 규칙.
const tagList = (s) => String(s ?? "").split(",").map((t) => t.trim()).filter(Boolean);
const tagKey = (t) => t.toLowerCase().replace(/^\((.*):[\d.]+\)$/, "$1").replace(/\\/g, "").replace(/\s+/g, " ").trim();
export function planComfy(proj, fits, { count = 1, rng = Math.random, max = 2000 } = {}) {
  const s = proj.settings ?? {}, items = [], n0 = Math.max(1, Math.min(20, Math.round(count) || 1)); let k = 0;
  const fixed = s.seed?.mode === "fixed" || s.seed?.mode === "chain";
  for (const f of fits) {
    const c = P.charOf(proj, f.cid); if (!c) continue;
    const otags = naiToComfy(f.outfitTags || ""), drop = new Set(tagList(otags).map(tagKey));
    for (const sc of c.scenes ?? []) {
      if (!sc.name || sc.name === "default") continue;
      const combos = combinationCount(sc.slots ?? []); if (!combos) continue;
      const { width, height } = P.sizeFor(s.size, sc);
      for (let r = 0; r < n0; r++) for (let j = 0; j < combos; j++) {
        if (items.length >= max) return { items, capped: true };
        let prompt, neg;
        try { prompt = buildPrompt({ top: s.top, own: P.ownPrompt(proj, c), middle: P.middleFor(sc, j), back: s.back }, proj.pieces, rng); neg = buildNegative(P.negFor(s.neg ?? "", sc), proj.pieces, rng); }
        catch (e) { throw new Error(`${c.name} · ${sc.name} 프롬프트 오류: ${e?.message ?? e}`); }
        items.push({ key: `${c.id}|${sc.id}|${r}|${j}`, outfit: f.name || "default", scene: sc.name, prompt: tagList(naiToComfy(prompt)).filter((t) => !drop.has(tagKey(t))).join(", "), outfit_tags: otags,
          negative: naiToComfy(neg), seed: fixed ? P.seedFor(s.seed, k) : null, w: width, h: height, cid: c.id, sid: sc.id, combo: j, rep: r });
        k++;
      }
    }
  }
  return { items, capped: false };
}
export const batchStatus = (id) => C().api("GET", `/api/dusk/batch/${encodeURIComponent(id)}`);
export const cancelBatch = (id) => C().api("POST", `/api/dusk/batch/${encodeURIComponent(id)}/cancel`);
export const retryBatch = (id, keys) => C().api("POST", `/api/dusk/batch/${encodeURIComponent(id)}/retry`, keys ? { keys } : {});
const enc = encodeURIComponent;
export const imagePath = (char, j) => `/api/asset_mode/characters/${enc(char)}/outfits/${enc(j.outfit)}/expressions/${enc(j.scene)}/images/${enc(j.file)}`;
// 끝난 그림 → 에셋 이름 "커맨드이름.복장.씬"(복장 이름이 default면 "커맨드이름.씬")
export const assetName = (cmd, j) => (j.outfit && j.outfit !== "default" ? `${cmd}.${j.outfit}.${j.scene}` : `${cmd}.${j.scene}`);
export async function fetchImage(char, j) { return C().bytes(imagePath(char, j)); }
export { P };
