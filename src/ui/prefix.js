// 맨 앞 지침: 사용자가 쓴 지침을 모든 AI 작업 요청(AI 제작·부분 수정·블럭·설정 검사·수정안 설명 등)의 맨 앞에 넣는다.
// host.js callLLM(= api.runLLMModel) 한 곳에서 넣으므로 메인·보조 모델 모두에 들어간다. 시험 대화(롤플레이)는 이 길을 타지 않아 안 들어간다.
// 모양: { active: 쓰는 프리셋 id("" = 끔), presets: [{ id, name, items: [{ id, name, text, on }] }] }
//   프리셋을 골라 통째로 넣었다 뺐다 하고, 프리셋 안의 칸은 하나씩 켜고 끄며 순서대로 이어 붙인다.
// 맨 앞이 이미 시스템 메시지면 그 앞에 붙여 하나로 합친다(공급자마다 시스템 메시지 여러 개를 다르게 다루므로).
const LS = "dusk.prefixPrompt";
const uid = () => Math.random().toString(36).slice(2, 10);
export const newItem = (name = "", text = "", on = true) => ({ id: uid(), name, text, on });
export const newPreset = (name = "새 프리셋", items = [newItem()]) => ({ id: uid(), name, items });
const EMPTY = () => ({ active: "", presets: [] });

export function normalizePrefix(v) {
  if (!v || typeof v !== "object") return EMPTY();
  // 예전 모양 {on, text} → '기본' 프리셋의 칸 하나
  if (!Array.isArray(v.presets)) {
    const t = typeof v.text === "string" ? v.text : "";
    if (!t) return EMPTY();
    const p = newPreset("기본", [newItem("지침", t, true)]);
    return { active: v.on ? p.id : "", presets: [p] };
  }
  const presets = v.presets.filter((p) => p && typeof p === "object").map((p) => ({
    id: String(p.id || uid()), name: String(p.name ?? ""),
    items: (Array.isArray(p.items) ? p.items : []).filter((x) => x && typeof x === "object").map((x) => ({ id: String(x.id || uid()), name: String(x.name ?? ""), text: String(x.text ?? ""), on: x.on !== false }))
  }));
  const active = presets.some((p) => p.id === v.active) ? String(v.active) : "";
  return { active, presets };
}
export function readPrefix() {
  try { return normalizePrefix(JSON.parse(globalThis.localStorage?.getItem(LS) ?? "null")); }
  catch { return EMPTY(); }
}
export function savePrefix(p) { try { globalThis.localStorage?.setItem(LS, JSON.stringify(normalizePrefix(p))); return true; } catch { return false; } }
export const activePreset = (p) => p?.presets?.find((x) => x.id === p.active) ?? null;
// 지금 넣을 글: 고른 프리셋에서 켠 칸 중 내용이 있는 것만, 순서대로
export function prefixText(p = readPrefix()) {
  const ps = activePreset(normalizePrefix(p));
  return ps ? ps.items.filter((x) => x.on && x.text.trim()).map((x) => x.text.trim()).join("\n\n") : "";
}
// 순서 바꾸기: i번째를 d(-1 위로, +1 아래로)만큼
export function moveItem(list, i, d) { const j = i + d; if (j < 0 || j >= list.length) return false; [list[i], list[j]] = [list[j], list[i]]; return true; }
export function withPrefix(messages, p = readPrefix()) {
  const t = prefixText(p);
  if (!t || !Array.isArray(messages)) return messages;
  const [first, ...rest] = messages;
  if (first?.role === "system" && typeof first.content === "string") return [{ ...first, content: t + "\n\n" + first.content }, ...rest];
  return [{ role: "system", content: t }, ...messages];
}

// 내보내기·가져오기: 파일 하나에 프리셋 여러 개. id는 파일에 넣지 않고 가져올 때 새로 붙인다
export const PREFIX_FILE = "dusk.prefixPresets";
export function exportPresets(list) {
  return JSON.stringify({ type: PREFIX_FILE, version: 1, presets: list.map((p) => ({ name: p.name, items: p.items.map((x) => ({ name: x.name, text: x.text, on: x.on })) })) }, null, 2);
}
// 받는 모양: 내보낸 파일 / 프리셋 하나·배열 / 이 앱의 저장값 통째 / 예전 {on,text} / 그냥 글(.txt) → 칸 하나
export function parsePresets(src, fallbackName = "가져온 프리셋") {
  const raw = String(src ?? "").replace(/^﻿/, "");
  let v; try { v = JSON.parse(raw); } catch { v = undefined; }
  if (v === undefined) { if (!raw.trim()) throw new Error("빈 파일이에요"); return [newPreset(fallbackName, [newItem("", raw.trim(), true)])]; }
  const asPreset = (p, i) => { if (!p || typeof p !== "object") return null; const items = Array.isArray(p.items) ? p.items : typeof p.text === "string" ? [{ name: "", text: p.text, on: true }] : null; if (!items) return null;
    return newPreset(String(p.name ?? "").trim() || (i ? `${fallbackName} ${i + 1}` : fallbackName), items.filter((x) => x && typeof x === "object").map((x) => newItem(String(x.name ?? ""), String(x.text ?? x.content ?? ""), x.on !== false && x.enabled !== false))); };
  const list = Array.isArray(v) ? v : Array.isArray(v?.presets) ? v.presets : [v];
  const out = list.map(asPreset).filter(Boolean);
  if (!out.length) throw new Error("맨 앞 지침 프리셋 파일이 아니에요");
  out.forEach((p) => { if (!p.items.length) p.items.push(newItem()); });
  return out;
}
// 같은 이름이 있으면 ' (2)'처럼 붙여 섞이지 않게
export function addPresets(P, list) {
  const names = new Set(P.presets.map((p) => p.name));
  for (const p of list) { let n = p.name, k = 2; while (names.has(n)) n = `${p.name} (${k++})`; p.name = n; names.add(n); P.presets.push(p); }
  return list.length;
}
