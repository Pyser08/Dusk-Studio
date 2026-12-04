// 블럭 편집(순수): 팔레트 항목, 새 블럭·붙이기, 지도에 보일 문장, 칸 고치기, 검사.
// 화면 말: 블럭 = 언제(파랑) · 만약(노랑) · 하기(초록) · 토글(보라). 문장에는 코드·영어·da_ 접두어를 보이지 않는다.
import { normBlock, validateBlocks, WHEN_LABEL } from "../../vendor/atelier/src/engine/blocks.js";
import { newId } from "../../vendor/atelier/src/engine/util.js";

// ---- 팔레트 ----
// group: when | if | do | toggle. make(ctx)는 붙일 조각(when/if/do) 또는 토글을 돌려준다. alias는 찾기용 우리말 별칭(docs/APP-TERMS.md와 맞춤)
export const PALETTE = [
  { id: "w-start", group: "when", name: "턴 시작에", desc: "사용자가 보낼 때마다(다시 생성할 때도) 돈다", ex: "턴 시작에 · 확률 30%로 · 프롬프트에 \"비가 온다\" 넣기", alias: ["시작", "보낼 때", "입력", "매 턴"], make: () => ({ when: { t: "start" } }) },
  { id: "w-end", group: "when", name: "턴 끝에", desc: "AI 대답이 저장된 뒤 돈다", ex: "턴 끝에 · 턴수에 1 더하기", alias: ["끝", "대답 뒤", "응답 뒤", "출력", "매 턴"], make: () => ({ when: { t: "end" } }) },
  { id: "w-tag", group: "when", name: "출력에 태그가 나오면", desc: "AI 대답에 [이름+5] [이름-3] [이름:값] 같은 태그가 나올 때마다", ex: "출력에 [HP] 태그가 나오면 · HP를 태그대로 · 태그 숨기기", alias: ["태그", "상태 태그", "체력", "hp", "돈"], make: () => ({ when: { t: "tag", name: "" } }) },
  { id: "i-var", group: "if", name: "변수가 ~이면", desc: "채팅 변수를 비교한다", ex: "체력이 30보다 작으면", alias: ["변수", "비교", "조건", "체력", "호감도"], make: () => ({ if: { t: "var", name: "", op: "<", val: "" } }) },
  { id: "i-prob", group: "if", name: "확률로", desc: "그만큼의 확률로만 한다(수식도 됨)", ex: "40% 확률로", alias: ["확률", "가끔", "랜덤", "주사위"], make: () => ({ if: { t: "prob", p: 50 } }) },
  { id: "i-toggle", group: "if", name: "토글이 켜져 있으면", desc: "사용자가 사이드바에서 켠 토글을 본다", ex: "토글 '상태창 보기'가 켜져 있으면", alias: ["토글", "스위치", "켜져", "설정"], make: (c) => ({ if: { t: "toggle", key: c?.toggles?.[0]?.key ?? "", op: "on" } }) },
  { id: "i-group", group: "if", name: "또는 묶음", desc: "안의 조건 중 하나만 맞아도 된다", ex: "(시장에 있거나 · 돈이 없으면)", alias: ["또는", "그리고", "묶음", "or"], make: () => ({ if: { t: "group", mode: "any", list: [] } }) },
  { id: "d-set", group: "do", name: "변수 바꾸기", desc: "채팅 변수를 정하거나 더하고 뺀다", ex: "턴수에 1 더하기", alias: ["변수", "더하기", "빼기", "정하기", "카운트", "체력"], make: () => ({ do: { t: "set", name: "", op: "+", val: "1" } }) },
  { id: "d-tagset", group: "do", name: "변수를 태그대로", desc: "태그의 +/−/값대로 변수를 바꾼다(출력 태그 블럭에서)", ex: "[HP-10]이면 HP에서 10 빼기", alias: ["태그", "상태 태그", "체력"], make: (c) => ({ do: { t: "set", name: c?.tag ?? "", op: "tag" } }) },
  { id: "d-prompt", group: "do", name: "프롬프트에 넣기", desc: "AI에게 보낼 글에 한 줄 넣는다(턴 끝 블럭이면 다음 턴에)", ex: "프롬프트에 \"부상으로 숨이 가쁨\" 넣기", alias: ["프롬프트", "지시", "메모", "넣기", "문체"], make: () => ({ do: { t: "prompt", text: "" } }) },
  { id: "d-hide", group: "do", name: "태그 숨기기", desc: "태그를 화면에서 숨긴다(저장된 대답에는 남김)", ex: "태그 숨기기", alias: ["숨기기", "태그", "가리기"], make: () => ({ do: { t: "hide" } }) },
  { id: "d-call", group: "do", name: "다른 블럭 부르기", desc: "다른 블럭의 '만약'을 보고 '하기'를 한다", ex: "'사건 일으키기' 부르기", alias: ["부르기", "호출", "연결"], make: () => ({ do: { t: "call", id: "" } }) },
  { id: "t-check", group: "toggle", name: "토글 만들기 (켜기/끄기)", desc: "사이드바에 켜고 끄는 칸을 만든다", ex: "상태창 보기 [켬/끔]", alias: ["토글", "스위치", "켜기", "끄기"], make: () => ({ toggle: { kind: "check" } }) },
  { id: "t-select", group: "toggle", name: "토글 만들기 (고르기)", desc: "사이드바에 여러 항목 중 하나를 고르는 칸", ex: "난이도 [쉬움/보통/어려움]", alias: ["토글", "고르기", "선택", "난이도"], make: () => ({ toggle: { kind: "select" } }) }
];
const clone = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x))); // 리스 DB 값은 프록시라 structuredClone이 안 됨
export const GROUP_LABEL = { when: "언제", if: "만약", do: "하기", toggle: "토글" };
export function searchPalette(q) {
  const t = String(q ?? "").trim().toLowerCase();
  if (!t) return PALETTE;
  return PALETTE.filter((p) => [p.name, p.desc, p.ex, ...p.alias].join(" ").toLowerCase().includes(t));
}

// ---- 블럭·토글 만들기와 붙이기 ----
export function newBlock(part = {}, mkId = newId) {
  const b = { id: mkId(), name: "", on: true, when: { t: "start" }, if: { mode: "all", list: [] }, do: [] };
  attach(b, part);
  return b;
}
// part: { when } | { if } | { do }. 출력 태그 블럭에 '태그대로'를 붙이면 변수 이름을 태그 이름으로 채운다
export function attach(b, part) {
  if (part.when) b.when = { ...part.when };
  if (part.if) (b.if ??= { mode: "all", list: [] }).list.push(clone(part.if));
  if (part.do) { const d = clone(part.do); if (d.t === "set" && d.op === "tag" && !d.name && b.when.t === "tag") d.name = b.when.name; (b.do ??= []).push(d); }
  return b;
}
export function toggleKey(name, used) {
  const base = "dusk_" + (String(name ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 16) || "t");
  let k = base, n = 2; while (used.has(k)) k = `${base}${n++}`;
  return k;
}
export function newToggle(kind, name, toggles) {
  const used = new Set(toggles.map((t) => t.key));
  const k = /^[\x00-\x7f]+$/.test(name) ? toggleKey(name, used) : toggleKey("t" + (toggles.length + 1), used);
  return kind === "select" ? { key: k, name, kind, opts: ["가", "나"], def: 0 } : { key: k, name, kind: "check", def: "0" };
}

// ---- 칸 고치기 ----
// path: ["when","name"] · ["if","list",0,"val"] · ["do",1,"name"] · ["name"]
export function getAt(o, path) { return path.reduce((x, k) => (x == null ? x : x[k]), o); }
export function setAt(o, path, v) { const last = path.at(-1), p = getAt(o, path.slice(0, -1)); if (p != null) p[last] = v; }
export function removeAt(o, path) { const last = path.at(-1), p = getAt(o, path.slice(0, -1)); if (Array.isArray(p)) p.splice(last, 1); }
export function moveAt(o, path, d) { const last = path.at(-1), p = getAt(o, path.slice(0, -1)); if (!Array.isArray(p)) return; const j = last + d; if (j < 0 || j >= p.length) return; [p[last], p[j]] = [p[j], p[last]]; }

// ---- 문장 ----
// 돌려줌: 줄 [{ k: "when"|"if"|"do", parts: [글 | { f: path, v: 보일 값, empty, kind: "var"|"num"|"text"|"op"|"toggle"|"block"|"when"|"tval"|"area" }] }]
const OPW = { "=": "같으면", "!=": "다르면", ">": "보다 크면", "<": "보다 작으면", ">=": "이상이면", "<=": "이하면", "포함": "을(를) 포함하면", "미포함": "을(를) 포함하지 않으면", "있음": "값이 있으면", "없음": "값이 없으면" };
export const VAR_OP_TEXT = OPW;
export const SET_TEXT = { "=": "로 정하기", "+": "더하기", "-": "빼기", "*": "곱하기", "/": "나누기", expr: "수식으로", tag: "태그대로 바꾸기" };
const fld = (f, v, kind, ph) => ({ f, v: v === undefined || v === null || String(v) === "" ? ph ?? "빈칸" : String(v), empty: v === undefined || v === null || String(v).trim() === "", kind });
function condParts(c, path, ctx) {
  if (c.t === "var") return [fld([...path, "name"], c.name, "var", "변수"), "이(가)", ...(c.op === "있음" || c.op === "없음" ? [] : [fld([...path, "val"], c.val, "text", "값")]), { ...fld([...path, "op"], OPW[c.op] ?? c.op, "op"), empty: false }];
  if (c.t === "prob") return [fld([...path, "p"], c.p, "num", "50"), "% 확률로"];
  if (c.t === "toggle") { const t = ctx.toggles.find((x) => x.key === c.key); const val = c.op === "is" ? (t?.kind === "select" ? t.opts?.[Number(c.val)] ?? c.val : c.val) : null; return ["토글", { ...fld([...path, "key"], t?.name ?? "", "toggle", "토글"), empty: !t }, c.op === "on" ? "이(가) 켜져 있으면" : c.op === "off" ? "이(가) 꺼져 있으면" : ["이(가)", fld([...path, "val"], val, "tval", "값"), "이면"]].flat(); }
  if (c.t === "group") return ["(", ...(c.list.length ? c.list.flatMap((x, i) => [i ? (c.mode === "any" ? "또는" : "그리고") : null, ...condParts(x, [...path, "list", i], ctx)].filter((y) => y !== null)) : [{ ...fld(path, "", "group", "옆 패널에서 조건 넣기"), empty: true }]), ")"];
  return [];
}
function doParts(a, path, ctx) {
  if (a.t === "set") {
    const n = fld([...path, "name"], a.name, "var", "변수");
    if (a.op === "tag") return [n, "을(를) 태그대로 바꾸기", ...(a.min !== undefined || a.max !== undefined ? [`(${a.min ?? ""}~${a.max ?? ""})`] : [])];
    if (a.op === "=") return [n, "을(를)", fld([...path, "val"], a.val, "text", "값"), "로 정하기"];
    if (a.op === "expr") return [n, "을(를) 수식", fld([...path, "val"], a.val, "text", "식"), "으로"];
    return [n, a.op === "+" ? "에" : a.op === "-" ? "에서" : "에", fld([...path, "val"], a.val, "num", "1"), { ...fld([...path, "op"], SET_TEXT[a.op], "op"), empty: false }];
  }
  if (a.t === "prompt") return ["프롬프트에", fld([...path, "text"], a.text ? `"${a.text.length > 40 ? a.text.slice(0, 40) + "…" : a.text}"` : "", "area", "넣을 글"), "넣기"];
  if (a.t === "hide") return [a.tag ? `[${a.tag}] 태그 숨기기` : "태그 숨기기"];
  if (a.t === "call") { const t = ctx.blocks.find((x) => x.id === a.id); return [{ ...fld([...path, "id"], t ? blockTitle(t) : "", "block", "블럭"), empty: !t }, "부르기"]; }
  return [];
}
export function blockTitle(b) { return b.name?.trim() || (b.when.t === "tag" ? `[${b.when.name || "?"}] 태그` : WHEN_LABEL[b.when.t]) + " 블럭"; }
export function sentence(b, ctx) {
  const lines = [];
  const w = b.when.t === "tag" ? ["출력에", fld(["when", "name"], b.when.name ? `[${b.when.name}]` : "", "text", "[태그]"), "태그가 나오면"] : [{ ...fld(["when", "t"], WHEN_LABEL[b.when.t] + "에", "when"), empty: false }];
  lines.push({ k: "when", parts: w });
  (b.if?.list ?? []).forEach((c, i) => lines.push({ k: "if", lead: i ? (b.if.mode === "any" ? "또는" : "그리고") : null, parts: condParts(c, ["if", "list", i], ctx) }));
  (b.do ?? []).forEach((a, i) => lines.push({ k: "do", parts: doParts(a, ["do", i], ctx) }));
  if (!b.do?.length) lines.push({ k: "do", parts: [{ f: null, v: "하기를 붙이세요", empty: true, kind: "hint" }] });
  return lines;
}

// ---- 검사(엔진 검사 + 지도용 경고) ----
// known: 블럭 밖에서 쓰거나 읽는 변수 이름(로어북·정규식·Lua·처음 변수) { w: Set, r: Set }
export function blockIssues(blocks, toggles, known = { w: new Set(), r: new Set() }) {
  const nb = blocks.map(normBlock).filter(Boolean), out = validateBlocks(nb, toggles);
  const writes = new Set(known.w), reads = new Set(known.r);
  const walk = (c) => (c.t === "group" ? c.list.forEach(walk) : c.t === "var" && c.name && reads.add(c.name));
  for (const b of nb) { b.if.list.forEach(walk); for (const a of b.do) if (a.t === "set" && a.name) writes.add(a.name); }
  for (const b of nb) {
    const rd = new Set(); const w2 = (c) => (c.t === "group" ? c.list.forEach(w2) : c.t === "var" && c.name && rd.add(c.name)); b.if.list.forEach(w2);
    for (const n of rd) if (!writes.has(n)) out.push({ level: "warn", id: b.id, msg: `${blockTitle(b)}: '${n}'은(는) 아무도 바꾸지 않는 변수예요` });
    const raw = blocks.find((x) => x.id === b.id); if (raw?.when?.t === "tag" && !String(raw.when.name ?? "").trim()) out.push({ level: "err", id: b.id, msg: `${blockTitle(raw)}: 태그 이름이 비어 있어요 ('*'로 쓰면 아무 태그)` });
    for (const a of b.do) if (a.t === "prompt" && !a.text.trim()) out.push({ level: "err", id: b.id, msg: `${blockTitle(b)}: 프롬프트에 넣을 글이 비어 있어요` });
  }
  return out;
}
// 지도용 변수·선: 블럭이 읽는 변수(r)·바꾸는 변수(w)·부르는 블럭·보는 토글
export function blockLinks(b) {
  const r = new Set(), w = new Set(), calls = [], togs = new Set();
  const walk = (c) => { if (c.t === "group") return c.list?.forEach(walk); if (c.t === "var" && c.name) r.add(c.name); if (c.t === "toggle" && c.key) togs.add(c.key); };
  (b.if?.list ?? []).forEach(walk);
  for (const a of b.do ?? []) { if (a.t === "set" && a.name) w.add(a.name); if (a.t === "call" && a.id) calls.push(a.id); }
  return { r: [...r], w: [...w], calls, togs: [...togs] };
}
