// 블럭 흐름을 봇·모듈에 저장하고, 저장할 때 Lua 트리거·토글 줄로 바꿔 넣는다 (블럭 1단계 — 화면은 2단계에서).
// 저장 자리: 숨은 로어북 항목 하나의 extentions.da_blocks = { blocks: [...], toggles: [...] }.
//   봇·모듈 모두 로어북은 있으므로 같은 자리에 둔다(모듈엔 카드 extensions가 없을 수 있음). 키워드가 비고 '언제나 활성화'도 아니라
//   리스·포켓리스·리스바드는 이 항목을 아예 살펴보지 않는다(프롬프트에 안 들어감). 내보내기/들여오기에서 살아남는지는 실기기 확인 대상.
// 토글 줄은 봇·모듈 customModuleToggle 안의 'Dusk 블럭' 묶음(dusk_blk=…=group ~ dusk_blk_end=…=groupEnd) 사이만 고친다. 작성자가 쓴 다른 줄은 그대로.
// 만든 Lua는 세 앱 공통 이름만 쓰는지 검사(luacheck)하고, 걸리면 넣지 않는다.
import { syncBlockTrigger, buildBlockLua, isBlockTrigger } from "../../vendor/atelier/src/engine/blockslua.js";
import { toggleLines } from "../../vendor/atelier/src/engine/blocks.js";
import { checkLuaNames } from "../../vendor/atelier/src/engine/luacheck.js";

export const isBlockStore = (e) => !!e?.extentions?.da_blocks;
export function blocksOf(o, k) {
  const e = (o?.[k.lore] ?? []).find(isBlockStore), d = e?.extentions?.da_blocks ?? {};
  return { blocks: Array.isArray(d.blocks) ? d.blocks : [], toggles: Array.isArray(d.toggles) ? d.toggles : [], ui: d.ui && typeof d.ui === "object" ? d.ui : {} };
}
export function setBlocks(o, k, { blocks, toggles, ui }) {
  const lore = (o[k.lore] ??= []);
  let e = lore.find(isBlockStore);
  if (!blocks?.length && !toggles?.length && !Object.keys(ui ?? {}).length) { if (e) lore.splice(lore.indexOf(e), 1); return; }
  if (!e) lore.push((e = { key: "", comment: "Dusk 블럭 (자동 · 지우지 마세요)", content: "", mode: "normal", insertorder: 0, alwaysActive: false, secondkey: "", selective: false, extentions: {} }));
  e.extentions.da_blocks = { v: 1, blocks: blocks ?? [], toggles: toggles ?? [], ...(ui && Object.keys(ui).length ? { ui } : {}) };
}

const G0 = "dusk_blk=Dusk 블럭=group", G1 = "dusk_blk_end=끝=groupEnd";
export function mergeToggleText(text, lines) {
  const src = String(text ?? "").split("\n"), a = src.findIndex((l) => l.trim() === G0), b = src.findIndex((l, i) => a >= 0 && i > a && l.trim() === G1), had = a >= 0 && b > a;
  if (!lines && !had) return String(text ?? "");
  const rest = had ? [...src.slice(0, a), ...src.slice(b + 1)] : src;
  while (rest.length && rest.at(-1).trim() === "") rest.pop();
  return lines ? [...rest, G0, ...lines.split("\n"), G1].join("\n") : rest.join("\n");
}

export let lastBlockIssues = [];
// 돌려줌: 바뀌었는지
export function syncBlocks(o, k) {
  const { blocks, toggles, ui } = blocksOf(o, k);
  let changed = false;
  const code = buildBlockLua(blocks, toggles, ui);
  lastBlockIssues = code ? checkLuaNames(code) : [];
  const want = lastBlockIssues.length ? [] : blocks;
  const r = syncBlockTrigger(o[k.trig] ?? [], want, toggles, lastBlockIssues.length ? {} : ui);
  if (r.changed) { o[k.trig] = r.triggers; changed = true; }
  const tk = "customModuleToggle", next = mergeToggleText(o[tk], toggleLines(toggles));
  if ((o[tk] ?? "") !== next) { o[tk] = next; changed = true; }
  return changed;
}
export { isBlockTrigger };

// 세 앱에서 확인할 시험 봇의 블럭 (BLOCKS-PLAN 5절 1단계 '끝' 기준)
export const TEST_BOT = {
  name: "Dusk 블럭 시험",
  desc: "Dusk 블럭 흐름 1단계 시험 봇. 대답할 때마다 문장 끝에 [HP-숫자] 또는 [HP+숫자] 태그를 하나 붙인다(예: [HP-7]). 다른 말은 짧게.",
  firstMessage: "시험을 시작해요. 아무 말이나 보내 보세요.\n\n확인할 것: ① 턴수가 한 턴에 1씩만 오르는지(다시 생성해도) ② 대답의 [HP…] 태그가 화면에 안 보이고 HP가 바뀌는지 ③ 토글 '블럭 시험 메모'를 켜면 대답이 '토글ON'으로 시작하는지",
  backgroundHTML: '<div style="position:sticky;top:0;z-index:5;padding:6px 12px;background:#222a;color:#fff;font:13px sans-serif;border-radius:8px">턴수 {{getvar::턴수}} · HP {{getvar::HP}} · 메모 토글 {{getglobalvar::toggle_dusk_blk_memo}}</div>',
  defaultVariables: "HP=50\n턴수=0",
  blocks: [
    { id: "t1", name: "턴 끝에 턴수 +1", when: { t: "end" }, do: [{ t: "set", name: "턴수", op: "+", val: "1" }] },
    { id: "t2", name: "HP 태그 읽기", when: { t: "tag", name: "HP" }, do: [{ t: "set", name: "HP", op: "tag", min: 0, max: 100 }, { t: "hide" }] },
    { id: "t3", name: "토글 켜면 메모", when: { t: "start" }, if: { list: [{ t: "toggle", key: "dusk_blk_memo", op: "on" }] }, do: [{ t: "prompt", text: "이번 대답은 반드시 '토글ON'이라는 말로 시작한다." }] }
  ],
  toggles: [{ key: "dusk_blk_memo", name: "블럭 시험 메모", kind: "check", def: "0" }]
};

// 모듈엔 '기본 변수'(defaultVariables)가 없다 → 시작값은 턴 시작 블럭으로 넣는다.
// 표시 변수 da_init_<mark>가 비어 있을 때 한 번만 값을 넣고 표시를 남긴다(이미 진행 중인 채팅의 값은 안 건드림).
export function initBlock(vals, { id, mark, name = "처음 값 넣기", pack } = {}) {
  const flag = "da_init_" + String(mark ?? id).replace(/[^\w가-힣]/g, "_");
  const set = Object.entries(vals ?? {}).filter(([k]) => String(k).trim()).map(([k, v]) => ({ t: "set", name: String(k).trim(), op: "=", val: String(v ?? "") }));
  if (!set.length) return null;
  return { id, name, on: true, ...(pack ? { pack } : {}), when: { t: "start" }, if: { mode: "all", list: [{ t: "var", name: flag, op: "없음", val: "" }] }, do: [...set, { t: "set", name: flag, op: "=", val: "1" }] };
}

// 토글을 블럭에 붙이기: 그 블럭은 토글이 켜졌을 때만(또는 꺼졌을 때만) 한다.
// '만약'이 '또는'이면 기존 조건을 묶음 하나로 감싸서 '토글 그리고 (기존 조건 중 하나)'가 되게 한다.
export const attachedToggles = (b) => (b?.if?.mode === "any" ? [] : b?.if?.list ?? []).filter((c) => c?.t === "toggle" && c.key);
export function attachToggle(b, key, op = "on", val = "") {
  if (!b || !key) return false;
  const cur = b.if ?? { mode: "all", list: [] };
  if (attachedToggles(b).some((c) => c.key === key)) return false;
  const list = cur.mode === "any" && (cur.list ?? []).length ? [{ t: "group", mode: "any", list: cur.list }] : [...(cur.list ?? [])];
  b.if = { mode: "all", list: [{ t: "toggle", key, op, val: String(val) }, ...list] };
  return true;
}
export function detachToggle(b, key) {
  if (!b?.if?.list) return false;
  if (b.if.mode === "any") return false;
  const n = b.if.list.length;
  b.if.list = b.if.list.filter((c) => !(c?.t === "toggle" && c.key === key));
  if (b.if.list.length === n) return false;
  // 붙일 때 감싼 '또는' 묶음 하나만 남으면 다시 풀어 준다
  if (b.if.list.length === 1 && b.if.list[0]?.t === "group" && b.if.list[0].mode === "any") b.if = { mode: "any", list: b.if.list[0].list };
  return true;
}
