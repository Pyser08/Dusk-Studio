// 조각 프롬프트: 작업·원고에 맞는 조각만 골라 AI 지시에 붙인다 (docs: Dusk-Atelier-Desktop/docs/PROMPT-FRAGMENTS.md)
// 원칙: 리스를 모르는 AI도 조각만 읽고 판단하게 자세히, 대신 필요한 조각만 붙여 토큰은 조금씩만 늘린다.
import { CORE } from "./core.js";
import { CBS_FRAGMENTS, CBS_GROUPS } from "./cbs.js";
import { LORE } from "./lore.js";
import { SCRIPTS, V2_GROUPS } from "./scripts.js";
import { WORKS, PLUGIN_GROUPS } from "./works.js";
import { RISU_REV } from "./dict.gen.js";
import { REFS } from "./refs.js";

const ALL = [...CORE, ...LORE, ...CBS_FRAGMENTS, ...SCRIPTS, ...WORKS, ...REFS];
const extra = [];
export function addFragments(list) { for (const f of list) { const i = extra.findIndex((x) => x.id === f.id); if (i >= 0) extra[i] = f; else extra.push(f); } }
export function removeFragments(ids) { for (const id of ids) { const i = extra.findIndex((x) => x.id === id); if (i >= 0) extra.splice(i, 1); } }
// 같은 id를 addFragments로 넣으면 기본 조각을 덮어쓴다. 꺼 둔 조각(setDisabled)은 고를 때 빠진다(include로 직접 부르면 들어감).
const off = new Set();
export function setDisabled(ids) { off.clear(); for (const id of ids ?? []) off.add(id); }
export const isDisabled = (id) => off.has(id);
export const fragments = () => [...ALL.filter((f) => !extra.some((x) => x.id === f.id)), ...extra];
export const fragmentText = (f) => (typeof f.text === "function" ? f.text() : f.text);
export function getFragment(id) { const f = fragments().find((x) => x.id === id); return f ? fragmentText(f) : null; }
export function listFragments() { return fragments().map((f) => ({ id: f.id, title: f.title, size: fragmentText(f).length, off: off.has(f.id), always: !!f.always, user: !!f.user })); }
export { RISU_REV, CBS_GROUPS, V2_GROUPS, PLUGIN_GROUPS };

// task: 작업 이름(lorebook·regex·lua…) / text: 지금 원고+요청(이 안의 이름·말로 분야를 고른다) / budget: 붙일 글자 수 한도
export function pickFragments({ task = "", text = "", budget = 13000, always = true, include = [] } = {}) {
  const list = fragments(), picked = [], seen = new Set();
  const add = (f, force) => { if (!f || seen.has(f.id)) return; seen.add(f.id); picked.push({ f, force }); };
  for (const id of include) add(list.find((f) => f.id === id), true);
  if (always) for (const f of list) if (f.always && !off.has(f.id)) add(f, true);
  for (const f of list) if (f.tasks?.includes(task) && !off.has(f.id)) add(f, false);
  for (const f of list) if (f.hit && !off.has(f.id) && f.hit.test(text)) add(f, false);
  let used = 0; const out = [];
  for (const { f, force } of picked) { const t = fragmentText(f); if (!force && used + t.length > budget) continue; used += t.length; out.push({ id: f.id, text: t }); }
  return out;
}
export function renderFragments(picked) {
  if (!picked.length) return "";
  return "[리스 참고 조각 — 아래 설명은 앱 소스(RisuAI@" + RISU_REV + ")로 확인한 사실이다. 여기 없는 함수·칸은 지어내지 마라]\n\n" + picked.map((p) => p.text).join("\n\n");
}
// 빠짐없음 검사: names의 각 이름이 어느 조각 글에 하나 이상 나와야 한다. 빠진 이름 배열을 돌려준다.
export function missingNames(names) {
  const all = fragments().map(fragmentText).join("\n");
  return names.filter((n) => !all.includes(n));
}
