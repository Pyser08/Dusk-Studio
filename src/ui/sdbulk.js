// 그림 보기: 여러 캐릭터의 씬을 한 번에 다룬다. 같은 이름(대소문자 무시)의 씬을 '같은 씬'으로 본다.
// 프로젝트 함수(project.js)는 새 프로젝트를 돌려주므로 여기서도 고친 프로젝트를 돌려준다.
import * as P from "../../vendor/atelier/src/engine/sdstudio/project.js";

export const keyOf = (name) => String(name ?? "").trim().toLowerCase();
const pickChars = (p, cids) => (cids ? p.chars.filter((c) => cids.includes(c.id)) : p.chars);
const findIn = (c, key) => c.scenes.find((s) => keyOf(s.name) === key) ?? null;

// 씬 이름별 표: 처음 나온 순서대로. cells = [{ c, sc|null }] (모든 캐릭터 순서)
export function sceneTable(p) {
  const rows = new Map();
  for (const c of p.chars) for (const s of c.scenes) { const k = keyOf(s.name); if (!rows.has(k)) rows.set(k, { key: k, name: s.name.trim() }); }
  return [...rows.values()].map((r) => {
    const cells = p.chars.map((c) => ({ c, sc: findIn(c, r.key) }));
    const have = cells.filter((x) => x.sc);
    return { ...r, cells, have: have.length, missing: cells.filter((x) => !x.sc).map((x) => x.c), reserve: have.reduce((n, x) => n + x.sc.reserve, 0), images: have.reduce((n, x) => n + x.sc.images.length, 0) };
  });
}

// 고른 캐릭터(기본: 모두)에 씬 추가. 이미 같은 이름이 있는 캐릭터는 건너뜀
export function addSceneAll(p, { name, prompt = "", neg = "" }, cids = null) {
  const key = keyOf(name); if (!key) return { project: p, added: 0, skipped: 0 };
  let added = 0, skipped = 0;
  for (const c of pickChars(p, cids)) { if (findIn(P.charOf(p, c.id), key)) { skipped++; continue; } p = P.addScene(p, c.id, { name: String(name).trim(), prompt }); if (String(neg).trim()) p = P.updateScene(p, c.id, P.charOf(p, c.id).scenes.at(-1).id, { neg: String(neg).trim() }); added++; }
  return { project: p, added, skipped };
}
export function addScenesAll(p, list, cids = null) {
  let added = 0, skipped = 0;
  for (const x of list) { const r = addSceneAll(p, x, cids); p = r.project; added += r.added; skipped += r.skipped; }
  return { project: p, added, skipped };
}

const eachScene = (p, key, fn) => { for (const c of p.chars) { const s = findIn(P.charOf(p, c.id), key); if (s) p = fn(p, c, s); } return p; };

// 같은 이름 씬 모두: 예약 늘리기·줄이기 / 정하기
export const reserveAll = (p, key, { add = 0, to = null } = {}) => eachScene(p, key, (q, c, s) => P.setReserve(q, c.id, s.id, Math.max(0, to ?? s.reserve + add)));
// 모든 씬의 예약 0
export const clearReserves = (p) => P.clearReserve(p);
// 이름 바꾸기: 그 캐릭터에 새 이름이 이미 있으면 번호를 붙임
export function renameAll(p, key, to) {
  const n = String(to ?? "").trim(); if (!n || keyOf(n) === key) return p;
  return eachScene(p, key, (q, c, s) => { const others = { scenes: P.charOf(q, c.id).scenes.filter((x) => x.id !== s.id) }; return P.updateScene(q, c.id, s.id, { name: P.uniqueSceneName(others, n) }); });
}
export const removeAll = (p, key) => eachScene(p, key, (q, c, s) => P.removeScenes(q, c.id, [s.id]));
// 한 씬의 프롬프트(조합 열)와 씬 네거티브를 같은 이름 씬 모두에 복사
export function copyPromptAll(p, key, fromCid) {
  const src = findIn(P.charOf(p, fromCid) ?? { scenes: [] }, key); if (!src) return p;
  return eachScene(p, key, (q, c, s) => (c.id === fromCid ? q : P.updateScene(P.setSlots(q, c.id, s.id, structuredClone(src.slots)), c.id, s.id, { neg: src.neg ?? "" })));
}
// 같은 이름 씬 모두의 씬 네거티브를 하나로(빈 값이면 지움)
export const setNegAll = (p, key, neg) => eachScene(p, key, (q, c, s) => P.updateScene(q, c.id, s.id, { neg: String(neg ?? "").trim() }));
// 빠진 캐릭터에 채우기: 이미 있는 씬 하나의 프롬프트를 그대로
export function fillMissing(p, key) {
  const row = sceneTable(p).find((r) => r.key === key); if (!row?.have) return { project: p, added: 0 };
  const src = row.cells.find((x) => x.sc).sc; let added = 0;
  for (const c of row.missing) { p = P.addScene(p, c.id, { name: src.name }); const ns = P.charOf(p, c.id).scenes.at(-1); p = P.updateScene(P.setSlots(p, c.id, ns.id, structuredClone(src.slots)), c.id, ns.id, { neg: src.neg ?? "" }); added++; }
  return { project: p, added };
}
