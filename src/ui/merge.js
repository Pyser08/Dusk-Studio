// 봇·모듈 합치기: 끌어온 봇(또는 모듈)의 로어북·정규식·트리거·변수·에셋을 지금 연 작품에 더한다.
//   설명·첫 메시지·이름 같은 '하나뿐인' 칸은 건드리지 않는다. 똑같은 것은 건너뛴다.
//   합치기 전에 충돌을 찾는다: 로어북은 모순 검사(lorecheck, AI), 정규식·트리거·변수·Lua는 앱이 규칙으로 직접 찾는다
//   (정규식·트리거가 합친 뒤 깨지는 가장 큰 원인이라 AI 짐작보다 확실한 규칙 검사로).
//   순수 함수 — 화면·저장은 부르는 쪽(app.js mergeFile)이 한다.
import { userLua } from "./map.js";
import { loreDigest } from "./lorecheck.js";
import { isLoreTrigger } from "../../vendor/atelier/src/engine/lorelua.js";
import { repairJson } from "../../vendor/atelier/src/dev/aibuild/respfix.js";

// AI 답 JSON을 너그럽게: 코드 블록·앞뒤 말 무시, 둥근 따옴표, 끝 쉼표·주석 등은 repairJson으로 고쳐 본다
export function looseJson(raw) {
  const t = String(raw ?? "").replace(/```(?:json)?/gi, "").replace(/[“”]/g, '"').trim();
  if (/^\[[\s\S]*\]$/.test(t)) try { return { issues: JSON.parse(t) }; } catch {}
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("AI 대답에서 JSON을 찾지 못했어요");
  const body = t.slice(a, b + 1); try { return JSON.parse(body); } catch {}
  const r = repairJson(body); if (r) try { return JSON.parse(r.text); } catch {}
  throw new Error("AI 대답의 JSON 형식이 맞지 않아요");
}
const arr = (x) => (Array.isArray(x) ? x.filter((v) => v && typeof v === "object") : []);

export const FIELDS = (kind) => kind === "module"
  ? { lore: "lorebook", regex: "regex", trig: "trigger", assets: "assets", vars: null }
  : { lore: "globalLore", regex: "customscript", trig: "triggerscript", assets: "additionalAssets", vars: "defaultVariables" };

const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isBlocks = (t) => String(t?.effect?.[0]?.code ?? "").startsWith("-- DUSK-BLOCKS");
const parseVars = (s) => { const m = new Map(); for (const l of String(s ?? "").replace(/\r/g, "").split("\n")) { const i = l.indexOf("="); if (i > 0) m.set(l.slice(0, i).trim(), l.slice(i + 1)); } return m; };
const WHEN = { editinput: "입력문 수정", editoutput: "출력문 수정", editdisplay: "디스플레이 수정", editprocess: "리퀘스트 데이터 수정", edittrans: "번역문 수정" };
const rxName = (r) => r?.comment?.trim() || String(r?.in ?? "").slice(0, 30) || "이름 없는 정규식";
const trName = (t) => t?.comment?.trim() || "이름 없는 트리거";
const luaOf = (trig) => { try { return userLua(trig) ? String(trig[0].effect[0].code ?? "") : ""; } catch { return ""; } };
// 리스 정규식을 JS로: 플래그는 쓸 수 있는 글자만, CBS가 든 패턴처럼 못 만들면 null
const safeTest = (re, t) => { try { re.lastIndex = 0; return re.test(t); } catch { return false; } finally { re.lastIndex = 0; } };
const RISKY = /(\([^)]*[+*][^)]*\))[+*{]/; // (a+)+ 같은 꼴: 긴 글에서 멈출 수 있어 시험하지 않는다
const compile = (r) => { if (String(r?.in ?? "").length > 2000 || RISKY.test(String(r?.in ?? ""))) return null; const f = r?.ableFlag ? String(r.flag ?? "g").replace(/[^dgimsuy]/g, "") : "g"; try { return new RegExp(String(r?.in ?? ""), [...new Set(f)].join("")); } catch { return null; } };
// Lua 전역 함수 이름(function foo / foo = function) — 둘 다 있으면 나중 것이 앞의 것을 덮는다
const luaFns = (code) => new Set([...String(code).matchAll(/^\s*(?:function\s+([\w.:]+)|([\w.]+)\s*=\s*function\b)/gm)].map((m) => m[1] || m[2]));
// 이 쪽이 '쓰는' 변수 이름: 트리거 setvar, Lua setChatVar, 정규식 결과의 {{setvar::이름::…}}
function writes(trig, regex) {
  const out = new Set(), walk = (x) => { if (Array.isArray(x)) return x.forEach(walk); if (!x || typeof x !== "object") return; if (/setvar/i.test(String(x.type ?? "")) && typeof x.var === "string" && x.var) out.add(x.var); for (const v of Object.values(x)) if (v && typeof v === "object") walk(v); };
  walk(trig);
  for (const m of luaOf(trig).matchAll(/setChatVar\s*\(\s*[^,]+,\s*["']([^"']+)["']/g)) out.add(m[1]);
  for (const r of regex ?? []) for (const m of String(r?.out ?? "").matchAll(/\{\{\s*(?:setvar|addvar)::([^:}]+)::/g)) out.add(m[1].trim());
  return out;
}

// 미리 세기(바꾸지 않음)
export function planMerge(target, tKind, source, sKind) {
  const T = FIELDS(tKind), S = FIELDS(sKind), notes = [];
  const loreKey = (e) => `${e?.comment ?? ""}|${e?.key ?? ""}|${e?.mode ?? ""}|${e?.content ?? ""}`;
  const haveLore = new Set(arr(target[T.lore]).map(loreKey));
  const lore = arr(source[S.lore]).filter((e) => !haveLore.has(loreKey(e)));
  const tRx = arr(target[T.regex]), regex = arr(source[S.regex]).filter((r) => !tRx.some((x) => same({ ...x, ableFlag: !!x.ableFlag }, { ...r, ableFlag: !!r.ableFlag })));
  const sTrig = arr(source[S.trig]), tTrig = arr(target[T.trig]);
  const srcLua = userLua(sTrig) ? sTrig[0] : null, tgtLua = userLua(tTrig);
  const tPlain = tTrig.filter((t, i) => !(i === 0 && tgtLua));
  const trig = sTrig.filter((t, i) => !(i === 0 && srcLua) && Array.isArray(t.effect) && !isBlocks(t) && !isLoreTrigger(t) && !tPlain.some((x) => same(x, t)));
  const lua = srcLua ? (tgtLua ? (luaOf(tTrig).trim() === luaOf(sTrig).trim() ? "none" : "conflict") : "take") : "none";
  if (sTrig.some(isBlocks)) notes.push("블럭(Dusk 블럭)은 합치지 않았어요.");
  let vars = [], varDiff = [];
  if (T.vars && S.vars) { const have = parseVars(target[T.vars]); for (const [k, v] of parseVars(source[S.vars])) { if (!have.has(k)) vars.push([k, v]); else if (have.get(k) !== v) varDiff.push([k, have.get(k), v]); } }
  else if (S.vars && String(source[S.vars] ?? "").trim()) notes.push("모듈에는 기본 변수 칸이 없어서 변수는 옮기지 않았어요.");
  const haveArt = new Set((Array.isArray(target[T.assets]) ? target[T.assets] : []).map((a) => a?.[0]));
  const assets = (Array.isArray(source[S.assets]) ? source[S.assets] : []).filter((a) => a?.[0] && !haveArt.has(a[0]));
  const skipped = arr(source[S.lore]).length - lore.length + arr(source[S.regex]).length - regex.length;
  if (skipped > 0) notes.push(`똑같은 항목 ${skipped}개는 건너뛰었어요.`);
  return { lore, regex, trig, lua, srcLua, vars, varDiff, assets, notes, T, sTrig };
}

// ---- 정규식·트리거·변수·Lua 충돌(앱이 규칙으로 찾음) ----
// 충돌 하나: { area, level, title, why, inc:[들어올 번호], mine:[지금 번호], opts:["mine","theirs","both"], def }
//   opts가 비면 알림만(고를 것 없음)
export function scriptConflicts(target, plan) {
  const { T } = plan, out = [], tRx = arr(target[T.regex]), tTrig = arr(target[T.trig]);
  // 1) 정규식: 같은 때·같은 패턴인데 결과가 다름 → 둘 다 두면 앞의 것이 먼저 바꿔서 뒤의 것은 안 먹거나 두 번 바뀜
  plan.regex.forEach((r, j) => {
    const rr = compile(r);
    tRx.forEach((x, i) => {
      if (x.type !== r.type) return;
      if (String(x.in) === String(r.in)) { out.push({ area: "regex", level: "err", title: `정규식 「${rxName(x)}」와 「${rxName(r)}」가 같은 글을 다르게 바꿔요`, why: `둘 다 ${WHEN[r.type] ?? r.type}에서 패턴 /${String(r.in).slice(0, 60)}/를 찾지만 바꾸는 결과가 달라요. 둘 다 두면 앞의 것만 먹거나 두 번 바뀌어요.`, inc: [j], mine: [i], opts: ["mine", "theirs", "both"], def: "mine" }); return; }
      if (x.comment?.trim() && x.comment.trim() === r.comment?.trim()) { out.push({ area: "regex", level: "warn", title: `이름이 같은 정규식 「${rxName(r)}」의 내용이 달라요`, why: "같은 정규식의 다른 판일 수 있어요. 하나만 남기는 게 보통 맞아요.", inc: [j], mine: [i], opts: ["mine", "theirs", "both"], def: "mine" }); return; }
      // 2) 이어서 다시 바꿈: 한쪽 정규식이 다른 쪽이 만든 글(결과)을 또 찾는다 — 상태창·태그가 깨지는 흔한 원인
      const xr = compile(x), outX = String(x.out ?? "").slice(0, 3000), outR = String(r.out ?? "").slice(0, 3000);
      const hitA = rr && outX && !/^\s*$/.test(outX) && safeTest(rr, outX), hitB = xr && outR && !/^\s*$/.test(outR) && safeTest(xr, outR);
      if (rr) rr.lastIndex = 0; if (xr) xr.lastIndex = 0;
      if (hitA || hitB) out.push({ area: "regex", level: "warn", title: hitA ? `가져올 정규식 「${rxName(r)}」가 지금 정규식 「${rxName(x)}」의 결과를 다시 바꿔요` : `지금 정규식 「${rxName(x)}」가 가져올 정규식 「${rxName(r)}」의 결과를 다시 바꿔요`, why: `같은 ${WHEN[r.type] ?? r.type} 단계에서 한쪽이 만든 글을 다른 쪽 패턴이 또 찾아요. 순서에 따라 화면·태그가 깨질 수 있어요.`, inc: [j], mine: [i], opts: ["mine", "theirs", "both"], def: "both" });
    });
  });
  // 3) 트리거: 이름(설명)과 실행 때가 같은데 내용이 다름
  const tPlain = tTrig.map((t, i) => [t, i]).filter(([t, i]) => !(i === 0 && userLua(tTrig)) && !isLoreTrigger(t) && !isBlocks(t));
  plan.trig.forEach((t, j) => { for (const [x, i] of tPlain) if (x.comment?.trim() && x.comment.trim() === t.comment?.trim() && x.type === t.type) out.push({ area: "trig", level: "warn", title: `이름이 같은 트리거 「${trName(t)}」의 내용이 달라요`, why: "같은 트리거의 다른 판이면 둘 다 돌아서 변수가 두 번 바뀔 수 있어요.", inc: [j], mine: [i], opts: ["mine", "theirs", "both"], def: "mine" }); });
  // 4) Lua: 둘 다 있음. 같은 이름의 함수(onOutput 등)가 겹치면 이어 붙여도 나중 것만 남는다
  if (plan.lua === "conflict") { const a = luaFns(luaOf(tTrig)), b = luaFns(luaOf(plan.sTrig)), clash = [...b].filter((n) => a.has(n));
    out.push({ area: "lua", level: clash.length ? "err" : "warn", title: clash.length ? `Lua 함수 ${clash.length}개가 겹쳐요: ${clash.slice(0, 6).join(", ")}${clash.length > 6 ? " …" : ""}` : "두 쪽 다 Lua 코드가 있어요", why: clash.length ? "이어 붙이면 같은 이름의 함수는 나중 것이 앞의 것을 덮어서, 한쪽 기능이 조용히 사라져요. 둘 다 필요하면 이어 붙인 뒤 코드 칸에서 하나로 합쳐 주세요." : "겹치는 함수 이름은 없어요. 이어 붙여도 보통 괜찮지만, 같은 변수를 쓰는지 확인해 주세요.", inc: [0], mine: [0], opts: ["mine", "theirs", "both"], def: clash.length ? "mine" : "both", labels: { both: "이어 붙이기" } }); }
  // 5) 기본 변수: 같은 이름, 다른 처음 값
  for (const [k, a, b] of plan.varDiff) out.push({ area: "var", level: "warn", title: `기본 변수 ${k}의 처음 값이 달라요`, why: `지금: ${k}=${a} / 가져올 것: ${k}=${b}`, name: k, inc: [], mine: [], opts: ["mine", "theirs"], def: "mine", labels: { mine: `지금 값(${a.slice(0, 20)})`, theirs: `가져온 값(${b.slice(0, 20)})` } });
  // 6) 같은 변수를 두 쪽이 다 바꿈(알림): 이름이 같아도 뜻이 다르면 서로 값을 망가뜨린다
  const wa = writes(tTrig, tRx), wb = writes(plan.trig.concat(plan.lua !== "none" && plan.srcLua ? [plan.srcLua] : []), plan.regex), both = [...wb].filter((n) => wa.has(n));
  if (both.length) out.push({ area: "info", level: "warn", title: `두 쪽이 모두 바꾸는 변수 ${both.length}개: ${both.slice(0, 8).join(", ")}${both.length > 8 ? " …" : ""}`, why: "이름이 같아도 쓰는 뜻이 다르면 서로 값을 망가뜨려요. 합친 뒤 변수 이름을 하나로 맞추거나 한쪽 이름을 바꿔 주세요.", inc: [], mine: [], opts: [] });
  return out;
}

// 고른 것 → applyMerge의 pick. choices[k]: "mine"(가져온 것 안 넣음) | "theirs"(지금 것 빼고 가져온 것) | "both"
export function pickFrom(conf, choices) {
  const z = () => ({ skip: new Set(), remove: new Set() }), p = { lore: z(), regex: z(), trig: z(), varTake: new Set(), lua: "mine" };
  conf.forEach((c, k) => { const v = choices[k] ?? c.def ?? "mine";
    if (c.area === "lua") p.lua = v; else if (c.area === "var") { if (v === "theirs") p.varTake.add(c.name); }
    else if (c.parts) { for (const q of c.parts) { if (v === "mine") q.inc.forEach((j) => p[q.area].skip.add(j)); else if (v === "theirs") q.mine.forEach((i) => p[q.area].remove.add(i)); } }
    else if (p[c.area]) { if (v === "mine") c.inc.forEach((j) => p[c.area].skip.add(j)); else if (v === "theirs") c.mine.forEach((i) => p[c.area].remove.add(i)); } });
  return p;
}

// 실제로 더한다. pick이 없으면 충돌 없이 전부 더함(Lua 충돌은 지금 것 유지)
export function applyMerge(target, plan, pick = {}) {
  const { T } = plan, fix = (f) => { if (f && target[f] != null && !Array.isArray(target[f])) target[f] = []; };
  [T.lore, T.regex, T.trig, T.assets].forEach(fix); if (T.vars && typeof target[T.vars] !== "string" && target[T.vars] != null) target[T.vars] = String(target[T.vars]);
  const P = (a) => pick[a] ?? { skip: new Set(), remove: new Set() };
  const put = (field, list, a) => { const { skip, remove } = P(a); if (remove.size && target[field]) target[field] = target[field].filter((_, i) => !remove.has(i)); const add = list.filter((_, j) => !skip.has(j)); if (add.length) (target[field] ??= []).push(...clone(add)); return [add.length, remove.size]; };
  const [nl, rl] = put(T.lore, plan.lore, "lore"), [nr, rr] = put(T.regex, plan.regex, "regex");
  // 트리거: 지금 것 빼기는 Lua(0번)를 건드리지 않게 번호 그대로
  const [nt, rt] = put(T.trig, plan.trig, "trig");
  const lua = pick.lua ?? "mine"; let luaDone = 0;
  if (plan.lua === "take") { (target[T.trig] ??= []).unshift(clone(plan.srcLua)); luaDone = 1; }
  else if (plan.lua === "conflict" && lua !== "mine" && userLua(target[T.trig])) { const e = target[T.trig][0].effect[0], src = luaOf([plan.srcLua]);
    e.code = lua === "theirs" ? src : `${String(e.code ?? "").replace(/\s+$/, "")}\n\n-- ↓ 합치기로 가져온 Lua\n${src}`; luaDone = 1; }
  let nv = 0;
  if (T.vars) { const m = parseVars(target[T.vars]); for (const [k, , b] of plan.varDiff) if (pick.varTake?.has(k)) { m.set(k, b); nv++; } for (const [k, v] of plan.vars) { m.set(k, v); nv++; }
    if (nv) target[T.vars] = [...m].map(([k, v]) => `${k}=${v}`).join("\n"); }
  if (plan.assets.length) (target[T.assets] ??= []).push(...clone(plan.assets));
  return { lore: nl, removed: rl + rr + rt, regex: nr, trig: nt + luaDone, vars: nv, assets: plan.assets.length };
}

export const planSummary = (p) => [
  p.lore.length && `로어북 ${p.lore.length}개`, p.regex.length && `정규식 ${p.regex.length}개`,
  (p.trig.length || p.lua !== "none") && `트리거 ${p.trig.length + (p.lua !== "none" ? 1 : 0)}개${p.lua !== "none" ? "(Lua 포함)" : ""}`,
  (p.vars.length || p.varDiff.length) && `기본 변수 ${p.vars.length + p.varDiff.length}개`, p.assets.length && `에셋 ${p.assets.length}개`,
].filter(Boolean);

// ---- 로어북 모순 검사 재료 ----
// 지금 작품 + 들어올 로어북을 한 묶음으로(lorecheck의 loreDigest). 들어올 것은 L{n0+j}로 표시된다
export function mergeDigest(target, tKind, plan) {
  const T = plan.T, n0 = arr(target[T.lore]).length;
  const o = { ...target, [T.lore]: [...arr(target[T.lore]), ...plan.lore] };
  const dg = loreDigest(o, { lore: T.lore }, { kind: tKind });
  for (const x of dg.items) if (x.t === "lore" && x.i >= n0) x.name = "가져올 · " + x.name;
  return { dg, n0 };
}
// 양쪽(지금 것 ↔ 들어올 것)에 걸친 충돌만 남긴다
export function crossIssues(issues, n0) {
  const out = [];
  for (const x of issues) {
    const inc = [], mine = [], other = [];
    for (const r of x.refs) { if (r.t === "lore" && r.i >= n0) inc.push(r.i - n0); else if (r.t === "lore") mine.push(r.i); else other.push(r.name); }
    if (inc.length && (mine.length || other.length)) out.push({ ...x, area: "lore", inc, mine, other, opts: mine.length ? ["mine", "theirs", "both"] : ["mine", "both"], def: "mine" });
  }
  return out;
}

// ---- 정규식·트리거·Lua AI 검사(규칙이 못 잡는 것: 뜻이 겹침, 순서, 변수 뜻 차이, 같은 태그를 다르게 씀 …) ----
// 표시: 지금 정규식 R숫자, 가져올 정규식 r숫자, 지금 트리거 T숫자, 가져올 트리거 t숫자, Lua는 LUA(지금)·lua(가져올 것)
const cut = (t, n) => { t = String(t ?? ""); return t.length > n ? t.slice(0, n) + " …(뒤 생략)" : t; };
export function scriptDigest(target, plan, { budget = 30000 } = {}) {
  const { T } = plan, tTrig = arr(target[T.trig]), items = [];
  const tl = userLua(tTrig), plain = (arr, skip0) => arr.map((t, i) => [t, i]).filter(([t, i]) => !(i === 0 && skip0) && !isLoreTrigger(t) && !isBlocks(t));
  const rx = (r) => `때: ${WHEN[r.type] ?? r.type}${r.ableFlag ? ` / 플래그: ${r.flag ?? ""}` : ""}\n찾기: ${cut(r.in, 400)}\n바꾸기: ${cut(r.out, 600)}`;
  const tr = (t) => `실행: ${t.type ?? ""}\n${cut(JSON.stringify({ conditions: t.conditions, effect: t.effect }), 900)}`;
  (arr(target[T.regex])).forEach((r, i) => items.push({ ref: "R" + i, side: "mine", area: "regex", i, name: rxName(r), text: rx(r) }));
  plan.regex.forEach((r, j) => items.push({ ref: "r" + j, side: "inc", area: "regex", i: j, name: rxName(r), text: rx(r) }));
  plain(tTrig, tl).forEach(([t, i]) => items.push({ ref: "T" + i, side: "mine", area: "trig", i, name: trName(t), text: tr(t) }));
  plan.trig.forEach((t, j) => items.push({ ref: "t" + j, side: "inc", area: "trig", i: j, name: trName(t), text: tr(t) }));
  if (tl) items.push({ ref: "LUA", side: "mine", area: "lua", i: 0, name: "Lua", text: cut(luaOf(tTrig), 8000) });
  if (plan.lua !== "none" && plan.srcLua) items.push({ ref: "lua", side: "inc", area: "lua", i: 0, name: "Lua", text: cut(plan.srcLua.effect[0].code, 8000) });
  let used = 0, skipped = 0; const keep = [];
  for (const x of items) { if (used + x.text.length > budget) { skipped++; continue; } used += x.text.length; keep.push(x); }
  return { items: keep, skipped, vars: [String(target[T.vars] ?? ""), plan.vars.map(([k, v]) => `${k}=${v}`).join("\n")] };
}
export function scriptMessages(dg, known = []) {
  const sec = (side) => dg.items.filter((x) => x.side === side).map((x) => `## ${x.ref} · ${x.area === "regex" ? "정규식" : x.area === "trig" ? "트리거" : "Lua"} · ${x.name}\n${x.text}`).join("\n\n") || "(없음)";
  return [
    { role: "system", content: `너는 RisuAI 봇의 정규식·트리거·Lua 검수자다. 두 봇(또는 모듈)을 하나로 합치려 한다. "지금 것"과 "가져올 것" 사이에서, 합치면 깨지거나 서로 방해하는 곳만 찾는다.
리스 동작: 정규식은 같은 때(입력문·출력문·디스플레이·리퀘스트 데이터·번역문 수정)마다 목록 순서대로 차례로 적용된다(앞의 결과를 뒤의 것이 다시 받는다). 트리거는 실행 때(start=요청 전, output=답 뒤, input=입력 뒤, manual 등)마다 순서대로 돈다. Lua는 트리거 0번 하나에 들어 있고 전역 함수(onInput·onOutput·onStart·onButtonClick 등)는 같은 이름이면 나중 것이 덮는다. 변수는 채팅 변수 하나를 둘이 같이 쓴다. {{getvar::x}}·{{setvar::x::v}}·getChatVar/setChatVar가 변수다.
찾을 것: 한쪽 정규식이 다른 쪽이 만든 HTML·태그·마커를 지우거나 바꿈, 한쪽 정규식이 다른 쪽 트리거·Lua가 읽는 글 형식을 바꿈, 같은 변수를 다른 뜻·다른 범위로 씀, 같은 태그·마커 이름(<status> 등)을 다른 형식으로 씀, 같은 버튼·함수 이름, 순서 때문에 한쪽이 안 먹음, 두 쪽 모두 같은 일을 해서 두 번 일어남.
찾지 말 것: 한쪽 안에서만 생기는 문제, 문체, 성능. 이미 앱이 찾은 것(아래 목록)은 다시 내지 마라.
확실하면 level "err", 그럴 수 있으면 "warn". 많아도 15개, 중요한 것부터. 없으면 빈 배열.
출력은 JSON 객체 하나만(설명 글·코드 블록 없이):
{"issues":[{"level":"err|warn","title":"한 줄 요약(한국어)","refs":["R2","r0"],"why":"무엇이 어떻게 부딪히는지 짧게 인용해서","fix":"고치는 방법 한 문장"}]}
refs에는 아래 머리의 표시만 쓰고, 지금 것 하나 이상과 가져올 것 하나 이상을 꼭 넣는다.` },
    { role: "user", content: `# 지금 것\n${sec("mine")}\n\n## 기본 변수\n${dg.vars[0] || "(없음)"}\n\n# 가져올 것\n${sec("inc")}\n\n## 새로 더할 기본 변수\n${dg.vars[1] || "(없음)"}\n\n# 앱이 이미 찾은 것\n${known.map((t) => "- " + t).join("\n") || "(없음)"}${dg.skipped ? `\n\n(길어서 ${dg.skipped}개는 뺐음)` : ""}` }
  ];
}
// AI 답 → 합치기 충돌(parts로 정규식·트리거 번호를 나눠 둔다. Lua만 걸린 쪽은 고를 것 없이 알림)
export function readScriptAnswer(raw, dg) {
  const j = looseJson(raw), by = new Map(dg.items.map((x) => [x.ref, x]));
  const issues = Array.isArray(j.issues) ? j.issues : Array.isArray(j) ? j : [];
  const out = [];
  for (const x of issues.slice(0, 20)) {
    if (!x || typeof x !== "object") continue;
    const refs = [...new Set((Array.isArray(x.refs) ? x.refs : typeof x.refs === "string" ? x.refs.split(/[,，、]+/) : []).map((r) => String(r).replace(/[^A-Za-z0-9]/g, "")))].map((r) => by.get(r)).filter(Boolean);
    if (!refs.some((r) => r.side === "inc") || !refs.some((r) => r.side === "mine")) continue;
    const parts = ["regex", "trig"].map((area) => ({ area, inc: refs.filter((r) => r.side === "inc" && r.area === area).map((r) => r.i), mine: refs.filter((r) => r.side === "mine" && r.area === area).map((r) => r.i) })).filter((q) => q.inc.length || q.mine.length);
    const inc = parts.some((q) => q.inc.length), mine = parts.some((q) => q.mine.length);
    const why = [String(x.why ?? "").trim(), x.fix ? "고치기: " + String(x.fix).trim() : ""].filter(Boolean).join(" ");
    out.push({ area: "ai", level: x.level === "err" ? "err" : "warn", title: String(x.title ?? x.why ?? "").trim(), why, refsText: refs.map((r) => `${r.side === "inc" ? "가져올" : "지금"} ${r.name}`).join(" ↔ "), parts, opts: inc ? (mine ? ["mine", "theirs", "both"] : ["mine", "both"]) : [], def: "mine", by: "ai" });
  }
  return out;
}
