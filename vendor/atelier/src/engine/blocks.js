// 블럭 흐름 엔진 (JS) — 로어북 밖의 롤플레잉 기믹을 '언제 · 만약 · 하기' 블럭으로 짠다. 1단계(뼈대).
// 같은 계산을 봇·모듈에 같이 넣는 Lua(blockslua.js)가 리스·포켓리스·리스바드에서 플러그인 없이 한다. 두 쪽은 tests/blocks.test.js로 맞춘다.
//
// 데이터 규약 (리스를 모르는 사람·AI도 읽을 수 있게):
//   블럭 { id, name, on, when, if, do }
//     when  { t: "start" }            턴 시작 = 리스 start 트리거(Lua onStart). 사용자가 보낼 때마다, 다시 생성(리롤)할 때도 돈다.
//                                    리스는 로어북을 start 트리거보다 먼저 조립하므로, 여기서 바꾼 변수는 이번 턴 로어북 CBS에는 안 보이고
//                                    '프롬프트에 넣기'는 요청 직전(editRequest)에 넣는다.
//           { t: "end" }              턴 끝 = output 트리거(Lua onOutput). AI 응답이 저장된 뒤.
//           { t: "tag", name }        출력에 태그 = 턴 끝에 방금 응답에서 [이름+5] [이름-3] [이름=값] [이름:값]을 찾을 때마다 한 번씩. name "*"는 아무 태그.
//     if    { mode: "all"|"any", list: [조건] }   비어 있으면 늘 참
//       조건 { t: "var", name, op, val }          채팅 변수 비교. op는 lorerules VAR_OPS(= != > < >= <= 포함 미포함 있음 없음)
//            { t: "prob", p }                     확률 %(숫자 또는 수식). 100 이상은 굴리지 않고 참, 0 이하는 거짓
//            { t: "toggle", key, op: "on"|"off"|"is", val }  사용자 토글(사이드바). 아직 안 건드렸으면('null') 토글 기본값으로 본다
//            { t: "out", op: "포함"|"미포함", val }  AI 대답 글에 그 말이 있는지(턴 끝·태그 블럭은 방금 대답, 턴 시작 블럭은 마지막 대답). 출력 검사용
//            { t: "group", mode, list }           그리고/또는 묶음
//     do    [동작]  차례로
//       { t: "set", name, op, val, min?, max? }   변수 바꾸기. op = = + - * / expr(수식) tag(태그대로: + 더하기, - 빼기, = : 그 값)
//       { t: "prompt", text }                     프롬프트에 넣기. 글 안의 {{getvar::이름}}은 그 순간 값으로 바뀐다. 턴 시작 블럭이면 이번 요청에, 턴 끝·태그 블럭이면 다음 요청에 들어간다(system 메시지, 마지막 메시지 바로 앞)
//       { t: "hide", tag? }                       태그 숨기기(화면에서만). 저장된 응답엔 남기고(리롤·다시 읽기용) 화면에서 지우고, 요청에서도 빼서 토큰을 아낀다. tag 없으면 이 블럭의 태그
//       { t: "call", id }                         다른 블럭 부르기(그 블럭의 '만약'을 보고 '하기'를 한다, 깊이 4까지)
//   토글 { key, name, kind: "check"|"select"|"text", opts?: [항목], def? }  → 봇·모듈 customModuleToggle 줄(toggleLines)
//
// 리롤: 턴 시작마다 블럭이 바꿀 수 있는 변수(targets)의 '바뀌기 전 값'을 채팅 변수 da_bs(JSON, 최근 3턴)에 남긴다.
//   같은 턴이 다시 오면(다시 생성) 그 값으로 되돌린 뒤 다시 계산한다 → '턴 끝에 +1'은 리롤해도 한 번, 버려진 응답의 태그 효과도 사라진다.
import { evalExpr } from "./lorerules.js";

export const BLOCK_VERSION = 1;
export const SNAP_VAR = "da_bs";   // 턴 스냅샷
export const PROMPT_VAR = "da_bp";  // 이번 요청에 넣을 글(JSON 배열)
export const QUEUE_VAR = "da_bq";   // 다음 요청에 넣을 글(JSON 배열)
export const TRACE_VAR = "da_bt";   // 마지막 판정 기록 { t: 턴, s: [턴 시작], e: [턴 끝] } — 항목 [블럭 id, 했으면 1, 조건별 "1"/"0"(본 것만)]. 앱의 '왜 안 켜졌나' 표시용
export const MAX_SNAPS = 3;
export const MAX_DEPTH = 4;
export const WHEN_LABEL = { start: "턴 시작", end: "턴 끝", tag: "출력에 태그" };
export const IF_LABEL = { var: "변수 비교", prob: "확률", toggle: "토글", out: "대답 글", group: "그리고/또는" };
export const DO_LABEL = { set: "변수 바꾸기", prompt: "프롬프트에 넣기", hide: "태그 숨기기", call: "다른 블럭 부르기" };
export const SET_OPS = ["=", "+", "-", "*", "/", "expr", "tag"];
const VAR_OPS = ["=", "!=", ">", "<", ">=", "<=", "포함", "미포함", "있음", "없음"];

// ---------- 값 다루기 (Lua와 같은 규칙) ----------
const str = (v) => (v === undefined || v === null ? "" : String(v));
const isNullish = (a) => a === undefined || a === null || str(a) === "" || str(a) === "null";
const jsnum = (v) => { const t = str(v).trim(); if (t === "") return 0; const n = Number(t); return isNaN(n) ? null : n; };
const asNum = (v) => { if (v === undefined || v === null || v === "") return 0; const n = jsnum(v); return n === null ? 0 : n; };
export const fmtNum = (v) => String(Math.round(v * 1e6) / 1e6);
export function cmp(a, op, b) {
  if (op === "있음") return !isNullish(a);
  if (op === "없음") return isNullish(a);
  if (op === "포함") return str(b) !== "" && str(a).includes(str(b));
  if (op === "미포함") return !str(a).includes(str(b));
  const na = jsnum(a), nb = jsnum(b), numeric = str(a).trim() !== "" && str(b).trim() !== "" && na !== null && nb !== null;
  switch (op) {
    case "=": return numeric ? na === nb : str(a) === str(b);
    case "!=": return numeric ? na !== nb : str(a) !== str(b);
    case ">": return numeric && na > nb;
    case "<": return numeric && na < nb;
    case ">=": return numeric && na >= nb;
    case "<=": return numeric && na <= nb;
  }
  return false;
}

// ---------- 태그 ----------
// [이름+5] [이름 - 3] [이름=값] [이름:값]. 이름에 공백·[]·:=+- 는 못 쓴다. Lua 패턴과 같게 공백은 ASCII만 본다.
export const TAG_RE = /\[([^\[\]\t\n\v\f\r :=+\-]+)[\t\n\v\f\r ]*([:=+\-])[\t\n\v\f\r ]*([^\[\]]*?)\]/g;
const trimA = (s) => s.replace(/^[\t\n\v\f\r ]+|[\t\n\v\f\r ]+$/g, "");
export function findTags(text) {
  const out = [];
  for (const m of str(text).matchAll(TAG_RE)) out.push({ name: m[1], op: m[2] === ":" ? "=" : m[2], val: trimA(m[3]), raw: m[0] });
  return out;
}
// 숨길 태그 이름들 → 글에서 지움. 태그가 있던 줄만 공백을 정리하고, 태그만 있던 줄은 줄째 지운다(Lua stripTags와 같다)
export function stripTags(text, names) {
  if (!names?.length) return str(text);
  const all = names.includes("*"), set = new Set(names), out = [];
  for (const line of str(text).split("\n")) {
    let hit = false;
    const r = line.replace(TAG_RE, (raw, name) => (all || set.has(name) ? ((hit = true), "\u0001") : raw));
    if (!hit) { out.push(line); continue; }
    const s = r.replace(/[\t ]*\u0001[\t ]*/g, " ").replace(/^[\t ]+/, "").replace(/[\t ]+$/, "").replace(/[\t ]+\r$/, "\r");
    if (s !== "" && s !== "\r") out.push(s);
  }
  return out.join("\n");
}

// 프롬프트 글 안의 {{getvar::이름}}만 지금 값으로 바꾼다(리스 CBS와 같은 모양). 다른 CBS는 그대로 둔다 — editRequest 뒤에는 리스가 CBS를 처리하지 않는다
export const fillVars = (text, get) => str(text).replace(/\{\{getvar::([^{}]+)\}\}/g, (_, n) => str(get(n.trim())));

// ---------- 선택지 버튼 (꾸러미 G) ----------
// AI 대답의 [선택: A / B / C]를 화면(editDisplay)에서 버튼으로 바꾼다. 누르면 onButtonClick이 그 글을 사용자 메시지로 넣는다(addChat).
// 그다음 리스에서 빈 입력으로 보내기를 누르면 AI가 이어서 대답한다(리스 DefaultChatScreen: 빈 입력 + 마지막이 사용자면 그대로 생성).
// 버튼으로 바로 생성까지 하는 공통 API는 세 앱에 없다(sendAIprompt는 output 트리거·저수준 접근에서만). 요청에서는 지난 선택지 줄을 뺀다.
export const CHOICE_PREFIX = "dusk_choice|";
export const MAX_CHOICES = 6;
const CHOICE_RE = /\[선택:[ \t]*([^\]\n]*)\]/g, CHOICE_STRIP = /\n?[ \t]*\[선택:[^\]\n]*\]/g;
const escH = (s) => str(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const choiceOn = (data, tog) => { const c = data.choices; if (!c) return false; if (!c.toggle) return true; const v = tog(c.toggle); return (isNullish(v) ? (data.toggles ?? []).find((t) => t.key === c.toggle)?.def ?? "1" : str(v)) === "1"; };
export function renderChoices(text, data, tog = () => undefined) {
  if (!choiceOn(data, tog)) return str(text);
  return str(text).replace(CHOICE_RE, (all, body) => { const items = body.split("/").map(trimA).filter(Boolean).slice(0, MAX_CHOICES); if (!items.length) return all; return `<div class="dusk-choices">${items.map((x) => `<button class="dusk-choice" risu-btn="${CHOICE_PREFIX}${escH(x)}">${escH(x)}</button>`).join("")}</div>`; });
}
export const stripChoices = (text) => str(text).replace(CHOICE_STRIP, "");

// ---------- 정리·검사 ----------
const arr = (v) => (Array.isArray(v) ? v : []);
function normIf(c) {
  if (!c || typeof c !== "object") return null;
  if (c.t === "group") return { t: "group", mode: c.mode === "any" ? "any" : "all", list: arr(c.list).map(normIf).filter(Boolean) };
  if (c.t === "var") return { t: "var", name: str(c.name).trim(), op: VAR_OPS.includes(c.op) ? c.op : "=", val: str(c.val) };
  if (c.t === "prob") return { t: "prob", p: typeof c.p === "number" ? c.p : str(c.p).trim() === "" ? 100 : str(c.p).trim() };
  if (c.t === "out") return { t: "out", op: c.op === "미포함" ? "미포함" : "포함", val: str(c.val) };
  if (c.t === "toggle") return { t: "toggle", key: str(c.key).trim(), op: ["on", "off", "is"].includes(c.op) ? c.op : "on", val: str(c.val) };
  return null;
}
function normDo(a) {
  if (!a || typeof a !== "object") return null;
  if (a.t === "set") { const o = { t: "set", name: str(a.name).trim(), op: SET_OPS.includes(a.op) ? a.op : "=", val: str(a.val) }; if (str(a.min).trim() !== "" && jsnum(a.min) !== null) o.min = Number(a.min); if (str(a.max).trim() !== "" && jsnum(a.max) !== null) o.max = Number(a.max); return o; }
  if (a.t === "prompt") return { t: "prompt", text: str(a.text) };
  if (a.t === "hide") return a.tag ? { t: "hide", tag: str(a.tag).trim() } : { t: "hide" };
  if (a.t === "call") return { t: "call", id: str(a.id) };
  return null;
}
export function normBlock(b) {
  if (!b || typeof b !== "object" || !str(b.id)) return null;
  const w = b.when ?? {};
  const when = w.t === "end" ? { t: "end" } : w.t === "tag" ? { t: "tag", name: str(w.name).trim() || "*" } : { t: "start" };
  const cond = b.if ?? {};
  return { id: str(b.id), name: str(b.name), on: b.on !== false, when, if: { mode: cond.mode === "any" ? "any" : "all", list: arr(cond.list).map(normIf).filter(Boolean) }, do: arr(b.do).map(normDo).filter(Boolean) };
}
export function normToggle(t) {
  if (!t || !str(t.key).trim()) return null;
  const kind = ["check", "select", "text"].includes(t.kind) ? t.kind : "check";
  const o = { key: str(t.key).trim().replace(/[^A-Za-z0-9_]/g, "_"), name: str(t.name).trim() || str(t.key), kind };
  if (kind === "select") o.opts = arr(t.opts).map((x) => str(x).trim()).filter(Boolean);
  o.def = kind === "check" ? (str(t.def) === "1" || t.def === true ? "1" : "0") : kind === "select" ? String(Math.max(0, Math.min((o.opts?.length || 1) - 1, Math.floor(asNum(t.def))))) : str(t.def);
  return o;
}
// 블럭이 바꿀 수 있는 변수(리롤 되돌리기 대상). 내부 변수 da_bq 포함
export function blockTargets(blocks) {
  const out = new Set();
  for (const b of blocks) for (const a of b.do) if (a.t === "set" && a.name) out.add(a.name);
  out.add(QUEUE_VAR);
  return [...out];
}
// 화면·요청에서 숨길 태그 이름
export function hiddenTags(blocks) {
  const out = new Set();
  for (const b of blocks) for (const a of b.do) if (a.t === "hide") { const n = a.tag || (b.when.t === "tag" ? b.when.name : ""); if (n) out.add(n); }
  return [...out];
}
// 저장 전 검사: [{ level: "err"|"warn", id, msg }]
export function validateBlocks(blocks, toggles = []) {
  const out = [], ids = new Set(blocks.map((b) => b.id)), keys = new Set(toggles.map((t) => t.key));
  const writes = new Set(), reads = new Set();
  const walk = (c, b) => { if (c.t === "group") return c.list.forEach((x) => walk(x, b)); if (c.t === "var") { if (!c.name) out.push({ level: "err", id: b.id, msg: `${b.name || "블럭"}: 변수 비교에 변수 이름이 없어요` }); else reads.add(c.name); } if (c.t === "toggle" && !keys.has(c.key)) out.push({ level: "err", id: b.id, msg: `${b.name || "블럭"}: 없는 토글(${c.key || "빈칸"})을 봐요` }); if (c.t === "prob" && typeof c.p === "string" && isNaN(Number(c.p))) { try { evalExpr(c.p, { get: () => 1, turn: 1, rng: () => 0.5 }); } catch (e) { out.push({ level: "err", id: b.id, msg: `${b.name || "블럭"}: 확률 수식 오류 — ${e.message}` }); } } };
  for (const b of blocks) {
    b.if.list.forEach((c) => walk(c, b));
    for (const a of b.do) {
      if (a.t === "set") { if (!a.name) out.push({ level: "err", id: b.id, msg: `${b.name || "블럭"}: 바꿀 변수 이름이 없어요` }); else writes.add(a.name); if (a.op === "tag" && b.when.t !== "tag") out.push({ level: "err", id: b.id, msg: `${b.name || "블럭"}: '태그대로'는 출력에 태그 블럭에서만 써요` }); if (a.op === "expr") { try { evalExpr(a.val, { get: () => 1, turn: 1, rng: () => 0.5 }); } catch (e) { out.push({ level: "err", id: b.id, msg: `${b.name || "블럭"}: 수식 오류 — ${e.message}` }); } } }
      if (a.t === "call" && !ids.has(a.id)) out.push({ level: "err", id: b.id, msg: `${b.name || "블럭"}: 부를 블럭이 없어요` });
      if (a.t === "hide" && !a.tag && b.when.t !== "tag") out.push({ level: "warn", id: b.id, msg: `${b.name || "블럭"}: 숨길 태그 이름이 없어요` });
    }
    if (!b.do.length) out.push({ level: "warn", id: b.id, msg: `${b.name || "블럭"}: 하기가 비어 있어요` });
  }
  return out;
}

// ---------- 판정 (한 단계) ----------
// env: { get(이름) → 글|undefined, toggle(키) → 글|undefined, rng, turn, text(턴 끝: 방금 응답) }
// 돌려줌: { vars: { 이름: 글 }, prompts: [글] }  — vars는 바뀐 것만
export function runPhase(data, phase, env) {
  const blocks = data.blocks ?? [], byId = new Map(blocks.map((b) => [b.id, b])), tdef = new Map((data.toggles ?? []).map((t) => [t.key, t]));
  const ov = new Map(), prompts = [];
  const get = (n) => (ov.has(n) ? ov.get(n) : env.get(n));
  const rng = env.rng ?? Math.random, turn = env.turn ?? 0;
  const tog = (key) => { const v = env.toggle?.(key); return isNullish(v) ? tdef.get(key)?.def ?? "" : str(v); };
  const exprCtx = (tg) => ({ get: (n) => (tg && (n === "태그값" || n === "tagval") ? tg.val : get(n)), turn, rng });
  const test = (c, tg) => {
    if (c.t === "group") return c.mode === "any" ? c.list.some((x) => test(x, tg)) : c.list.every((x) => test(x, tg));
    if (c.t === "var") return cmp(get(c.name), c.op, c.val);
    if (c.t === "out") return cmp(env.text ?? "", c.op, c.val);
    if (c.t === "prob") { let p; if (typeof c.p === "number") p = c.p; else if (!isNaN(Number(c.p))) p = Number(c.p); else { try { p = evalExpr(c.p, exprCtx(tg)); } catch { p = 0; } } if (p >= 100) return true; if (p <= 0) return false; return rng() * 100 < p; }
    if (c.t === "toggle") { const v = tog(c.key); if (c.op === "on") return v === "1"; if (c.op === "off") return v !== "1"; return v === str(c.val); }
    return false;
  };
  const doSet = (a, tg) => {
    const cur = get(a.name);
    let v;
    if (a.op === "=") v = a.val;
    else if (a.op === "tag") { if (!tg) return; v = tg.op === "+" ? fmtNum(asNum(cur) + asNum(tg.val)) : tg.op === "-" ? fmtNum(asNum(cur) - asNum(tg.val)) : tg.val; }
    else if (a.op === "expr") { try { v = fmtNum(evalExpr(a.val, exprCtx(tg))); } catch { return; } }
    else { const x = asNum(cur), y = asNum(a.val); if ((a.op === "/") && y === 0) return; v = fmtNum(a.op === "+" ? x + y : a.op === "-" ? x - y : a.op === "*" ? x * y : x / y); }
    if ((a.min !== undefined || a.max !== undefined) && jsnum(v) !== null && str(v).trim() !== "") { let n = Number(v); if (a.min !== undefined && n < a.min) n = a.min; if (a.max !== undefined && n > a.max) n = a.max; v = fmtNum(n); }
    ov.set(a.name, str(v));
  };
  const trace = [];
  const run = (b, tg, depth) => {
    if (!b || !b.on || depth > MAX_DEPTH) return;
    const list = b.if.list; let ok, cs = "";
    if (b.if.mode === "any") { ok = !list.length; for (const c of list) { const r = test(c, tg); cs += r ? "1" : "0"; if (r) { ok = true; break; } } }
    else { ok = true; for (const c of list) { const r = test(c, tg); cs += r ? "1" : "0"; if (!r) { ok = false; break; } } }
    trace.push([b.id, ok ? 1 : 0, cs]);
    if (!ok) return;
    for (const a of b.do) {
      if (a.t === "set" && a.name) doSet(a, tg);
      else if (a.t === "prompt" && a.text.trim()) prompts.push(fillVars(a.text, get));
      else if (a.t === "call") run(byId.get(a.id), tg, depth + 1);
    }
  };
  if (phase === "start") for (const b of blocks) { if (b.when.t === "start") run(b, null, 0); }
  else {
    for (const b of blocks) if (b.when.t === "end") run(b, null, 0);
    for (const tg of findTags(env.text)) for (const b of blocks) if (b.when.t === "tag" && (b.when.name === "*" || b.when.name === tg.name)) run(b, tg, 0);
  }
  const vars = {};
  for (const [k, v] of ov) if (str(env.get(k)) !== v) vars[k] = v;
  return { vars, prompts, trace };
}

// ---------- Lua에 넣을 데이터 ----------
// opts.choices: { toggle?: 토글 키 } — 선택지 버튼 켜기(꾸러미 G)
export function blockData(rawBlocks, rawToggles = [], opts = {}) {
  const blocks = arr(rawBlocks).map(normBlock).filter(Boolean), toggles = arr(rawToggles).map(normToggle).filter(Boolean);
  const d = { v: BLOCK_VERSION, blocks: blocks.filter((b) => b.on), toggles, targets: blockTargets(blocks.filter((b) => b.on)), hides: hiddenTags(blocks.filter((b) => b.on)) };
  if (opts.choices) d.choices = opts.choices.toggle ? { toggle: str(opts.choices.toggle) } : {};
  return d;
}

// ---------- 토글 줄 ----------
// 리스 customModuleToggle 문법: 키=이름 (체크) · 키=이름=select=가,나 · 키=이름=text. 쉼표·=·줄바꿈은 이름에서 뺀다.
export function toggleLines(rawToggles) {
  const clean = (s) => str(s).replace(/[=\r\n]/g, " ").trim();
  return arr(rawToggles).map(normToggle).filter(Boolean).map((t) => t.kind === "select" ? `${t.key}=${clean(t.name)}=select=${t.opts.map((o) => clean(o).replace(/,/g, " ")).join(",")}` : t.kind === "text" ? `${t.key}=${clean(t.name)}=text` : `${t.key}=${clean(t.name)}`).join("\n");
}

// ---------- 봇 안의 동작을 그대로 흉내 내는 호스트 (시험·앱 시험 창용, Lua와 같은 흐름) ----------
// chat: { message: [{ role: "user"|"char", data }], scriptstate: { "$이름": 값 } }, toggles: { 키: 값 }
const turnOf = (msgs) => msgs.filter((m) => m.role === "user").length;
const readV = (chat, n) => { const v = chat.scriptstate?.["$" + n]; return v === undefined || v === null || String(v) === "null" ? undefined : String(v); };
const writeV = (chat, n, v) => { (chat.scriptstate ??= {})["$" + n] = v === undefined ? "null" : String(v); };
const parseJ = (s, d) => { try { const v = JSON.parse(s); return v ?? d; } catch { return d; } };
export function onStartJs(data, chat, { toggles = {}, rng = Math.random } = {}) {
  const T = turnOf(chat.message ?? []);
  let snaps = parseJ(readV(chat, SNAP_VAR) ?? "[]", []); if (!Array.isArray(snaps)) snaps = [];
  const hit = snaps.find((s) => s && s.turn === T);
  if (hit) for (const n of data.targets) writeV(chat, n, hit.vals?.[n] ?? undefined);
  snaps = snaps.filter((s) => s && s.turn < T);
  const vals = {}; for (const n of data.targets) { const v = readV(chat, n); if (v !== undefined) vals[n] = v; }
  snaps.push({ turn: T, vals }); while (snaps.length > MAX_SNAPS) snaps.shift();
  writeV(chat, SNAP_VAR, JSON.stringify(snaps));
  const lastChar = [...(chat.message ?? [])].reverse().find((m) => m.role !== "user");
  const r = runPhase(data, "start", { get: (n) => readV(chat, n), toggle: (k) => toggles[k], rng, turn: T, text: lastChar?.data ?? "" });
  for (const [k, v] of Object.entries(r.vars)) writeV(chat, k, v);
  const q = parseJ(readV(chat, QUEUE_VAR) ?? "[]", []);
  writeV(chat, PROMPT_VAR, JSON.stringify([...(Array.isArray(q) ? q : []), ...r.prompts]));
  writeV(chat, QUEUE_VAR, "[]");
  writeV(chat, TRACE_VAR, JSON.stringify({ t: T, s: r.trace }));
}
export function onOutputJs(data, chat, { toggles = {}, rng = Math.random } = {}) {
  const msgs = chat.message ?? [], last = msgs.at(-1);
  if (!last || last.role === "user") return;
  const T = turnOf(msgs);
  const r = runPhase(data, "end", { get: (n) => readV(chat, n), toggle: (k) => toggles[k], rng, turn: T, text: last.data });
  for (const [k, v] of Object.entries(r.vars)) writeV(chat, k, v);
  const bt = parseJ(readV(chat, TRACE_VAR) ?? "{}", {}); writeV(chat, TRACE_VAR, JSON.stringify(bt && bt.t === T ? { ...bt, e: r.trace } : { t: T, e: r.trace }));
  if (r.prompts.length) { const q = parseJ(readV(chat, QUEUE_VAR) ?? "[]", []); writeV(chat, QUEUE_VAR, JSON.stringify([...(Array.isArray(q) ? q : []), ...r.prompts])); }
}
// 요청 직전: 넣을 글을 마지막 메시지 바로 앞에 system으로, 응답들의 숨길 태그는 뺀다
export function editRequestJs(data, chat, req) {
  const out = req.map((m) => (m.role === "assistant" && (data.hides.length || data.choices) ? { ...m, content: data.choices ? stripChoices(stripTags(m.content, data.hides)) : stripTags(m.content, data.hides) } : m));
  const ps = parseJ(readV(chat, PROMPT_VAR) ?? "[]", []);
  if (Array.isArray(ps) && ps.length) out.splice(Math.max(0, out.length - 1), 0, ...ps.map((t) => ({ role: "system", content: str(t) })));
  return out;
}
export const editDisplayJs = (data, text, toggles = {}) => renderChoices(stripTags(text, data.hides), data, (k) => toggles[k]);
export function buttonJs(data, chat, value) { const v = str(value); if (!v.startsWith(CHOICE_PREFIX)) return; (chat.message ??= []).push({ role: "user", data: v.slice(CHOICE_PREFIX.length) }); }
