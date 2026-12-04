// 블럭 흐름 엔진: JS 판정 단위 시험 + 봇에 넣는 Lua가 JS와 똑같이 도는지 비교 + 공통 이름 검사.
// Lua 비교에는 리스가 쓰는 wasmoon과 json.lua가 필요하다(../RisuBard에서 찾음). 없으면 건너뛴다 — 건너뛴 것은 통과로 보지 말 것.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { blockData, runPhase, findTags, stripTags, toggleLines, validateBlocks, normBlock, onStartJs, onOutputJs, editRequestJs, editDisplayJs, buttonJs, renderChoices, SNAP_VAR } from "../vendor/atelier/src/engine/blocks.js";
import { buildBlockLua, syncBlockTrigger, isBlockTrigger } from "../vendor/atelier/src/engine/blockslua.js";
import { buildLoreLua } from "../vendor/atelier/src/engine/lorelua.js";
import { checkLuaNames } from "../vendor/atelier/src/engine/luacheck.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
function findLua() {
  let mod = null;
  for (const c of [() => require("wasmoon"), () => require(path.resolve(here, "../../RisuBard/node_modules/wasmoon"))]) { try { mod = c(); break; } catch { /* 다음 */ } }
  const jp = [path.resolve(here, "fixtures/json.lua"), path.resolve(here, "../../RisuBard/public/lua/json.lua")].find((p) => fs.existsSync(p));
  return mod && jp ? { LuaFactory: mod.LuaFactory, json: fs.readFileSync(jp, "utf8") } : null;
}
const LUA = findLua();
const skip = LUA ? false : "wasmoon·json.lua 없음";
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- 시험용 블럭 ----
const BLOCKS = [
  { id: "b1", name: "턴 끝 +1", when: { t: "end" }, do: [{ t: "set", name: "턴수", op: "+", val: "1" }] },
  { id: "b2", name: "HP 태그", when: { t: "tag", name: "HP" }, do: [{ t: "set", name: "HP", op: "tag", min: 0, max: 100 }, { t: "hide" }] },
  { id: "b3", name: "돈 태그", when: { t: "tag", name: "돈" }, do: [{ t: "set", name: "돈", op: "tag" }, { t: "hide" }] },
  { id: "b4", name: "부상", when: { t: "start" }, if: { list: [{ t: "var", name: "HP", op: "<", val: "30" }, { t: "toggle", key: "dusk_hurt", op: "on" }] }, do: [{ t: "prompt", text: "부상으로 숨이 가쁨" }] },
  { id: "b10", name: "상태 알림", when: { t: "start" }, do: [{ t: "prompt", text: "지금 HP {{getvar::HP}} · 돈 {{getvar:: 돈 }} · {{getvar::없음}}끝 {{char}}" }] },
  { id: "b5", name: "가끔", when: { t: "start" }, if: { list: [{ t: "prob", p: 40 }] }, do: [{ t: "set", name: "사건", op: "expr", val: "사건 + rand(1, 3)" }, { t: "call", id: "b6" }] },
  { id: "b6", name: "불림", when: { t: "end" }, if: { mode: "any", list: [{ t: "var", name: "사건", op: ">=", val: "5" }, { t: "prob", p: "사건 * 10" }] }, do: [{ t: "prompt", text: "큰일이 난다" }, { t: "set", name: "로그", op: "=", val: "불림" }] },
  { id: "b7", name: "장소", when: { t: "tag", name: "장소" }, do: [{ t: "set", name: "장소", op: "tag" }] },
  { id: "b8", name: "모드", when: { t: "start" }, if: { list: [{ t: "toggle", key: "dusk_mode", op: "is", val: "1" }, { t: "group", mode: "any", list: [{ t: "var", name: "장소", op: "포함", val: "시장" }, { t: "var", name: "돈", op: "없음" }] }] }, do: [{ t: "set", name: "모드", op: "*", val: "2" }, { t: "set", name: "배", op: "expr", val: "turn * 2 + 1" }] },
  { id: "b11", name: "금지어", when: { t: "end" }, if: { mode: "any", list: [{ t: "out", op: "포함", val: "회복" }, { t: "out", op: "포함", val: "장사" }] }, do: [{ t: "set", name: "검사", op: "+", val: "1" }, { t: "prompt", text: "금지어 썼음" }] },
  { id: "b12", name: "지난 대답 확인", when: { t: "start" }, if: { list: [{ t: "out", op: "미포함", val: "HP" }] }, do: [{ t: "set", name: "조용", op: "+", val: "1" }] },
  { id: "b9", name: "꺼짐", on: false, when: { t: "end" }, do: [{ t: "set", name: "꺼짐", op: "=", val: "x" }] }
];
const TOGGLES = [{ key: "dusk_hurt", name: "부상 연출", kind: "check", def: "1" }, { key: "dusk_mode", name: "모드", kind: "select", opts: ["보통", "어려움"], def: 0 }];

test("태그 찾기·숨기기", () => {
  assert.deepEqual(findTags("공격! [HP-10] [돈 + 50] [장소:시장 입구] [x] [나쁜]"), [{ name: "HP", op: "-", val: "10", raw: "[HP-10]" }, { name: "돈", op: "+", val: "50", raw: "[돈 + 50]" }, { name: "장소", op: "=", val: "시장 입구", raw: "[장소:시장 입구]" }]);
  assert.equal(stripTags("앞 [HP-10] 뒤\n[돈+5]\n끝", ["HP", "돈"]), "앞 뒤\n끝"); assert.equal(stripTags("아야 [HP-5] [장소:집]\n", ["HP"]), "아야 [장소:집]\n");
  assert.equal(stripTags("[장소:집] 남음", ["HP"]), "[장소:집] 남음");
});
test("토글 줄", () => {
  assert.equal(toggleLines(TOGGLES), "dusk_hurt=부상 연출\ndusk_mode=모드=select=보통,어려움");
});
test("판정: 태그·조건·확률·부르기·기본 토글", () => {
  const d = blockData(BLOCKS, TOGGLES), vars = { HP: "25" };
  let r = runPhase(d, "start", { get: (n) => vars[n], toggle: () => undefined, rng: () => 0.1, turn: 3 });
  assert.deepEqual(r.prompts, ["부상으로 숨이 가쁨", "지금 HP 25 · 돈  · 끝 {{char}}"], "토글을 안 건드렸으면 기본값(켬), getvar만 바뀜");
  assert.ok(Number(r.vars.사건) >= 1); assert.equal(r.vars.로그, undefined, "부른 블럭의 조건이 안 맞으면 안 함(사건*10% 굴림)");
  r = runPhase(d, "end", { get: (n) => vars[n], toggle: () => "0", rng: () => 0.9, turn: 3, text: "[HP-40] [돈+5] [HP+3]" });
  assert.deepEqual(r.vars, { 턴수: "1", HP: "3", 돈: "5" }, "HP는 0 아래로 안 가고(min) 태그 순서대로");
  assert.ok(!("꺼짐" in r.vars));
  assert.deepEqual(d.hides.sort(), ["HP", "돈"]);
});
test("검사: 빈칸·없는 토글·수식 오류", () => {
  const bad = [normBlock({ id: "x", name: "나쁨", when: { t: "start" }, if: { list: [{ t: "toggle", key: "없음" }, { t: "var" }] }, do: [{ t: "set", name: "", op: "+" }, { t: "set", name: "a", op: "expr", val: "1 +" }, { t: "set", name: "b", op: "tag" }, { t: "call", id: "zz" }] })];
  const msgs = validateBlocks(bad, []).map((x) => x.msg).join("\n");
  for (const w of ["없는 토글", "변수 이름이 없어요", "바꿀 변수 이름", "수식 오류", "태그대로", "부를 블럭"]) assert.match(msgs, new RegExp(w));
});
test("트리거 넣고 빼기", () => {
  let r = syncBlockTrigger([{ effect: [{ type: "triggerlua", code: "-- 사용자" }] }], BLOCKS, TOGGLES);
  assert.ok(r.changed && r.triggers.length === 2 && isBlockTrigger(r.triggers[1]));
  assert.equal(syncBlockTrigger(r.triggers, BLOCKS, TOGGLES).changed, false);
  r = syncBlockTrigger(r.triggers, [], []); assert.equal(r.triggers.length, 1);
});
test("공통 이름 검사: 블럭 Lua·로어북 Lua 통과, 바드 전용 이름은 걸림", () => {
  assert.deepEqual(checkLuaNames(buildBlockLua(BLOCKS, TOGGLES)), []);
  const lore = buildLoreLua([{ key: "a", comment: "a", content: "x", extentions: { da_rid: "r1", da_rule: { v: 1, on: true, cond: [{ t: "keys" }], prob: 100, set: [{ name: "v", op: "+", val: "1" }], chain: [] } } }]);
  assert.deepEqual(checkLuaNames(lore), []);
  assert.deepEqual(checkLuaNames('function onStart(id)\n  setGlobalVar(id, "x", "1")\n  fooBar(1)\nend').map((x) => x.name), ["setGlobalVar", "fooBar"]);
  assert.deepEqual(checkLuaNames('local function setGlobalVar() end\nsetGlobalVar() -- 지역 정의는 괜찮음\nprint("getFoo(")'), []);
});

test("선택지 버튼: 표시·누르기·요청에서 빼기·토글 (JS)", () => {
  const d = blockData(BLOCKS, TOGGLES, { choices: { toggle: "dusk_hurt" } });
  const html = renderChoices("어쩌지?\n[선택: 싸운다 / 도망친다 /  / \"숨는다\" & <기다린다>]", d, () => "1");
  assert.equal(html, '어쩌지?\n<div class="dusk-choices"><button class="dusk-choice" risu-btn="dusk_choice|싸운다">싸운다</button><button class="dusk-choice" risu-btn="dusk_choice|도망친다">도망친다</button><button class="dusk-choice" risu-btn="dusk_choice|&quot;숨는다&quot; &amp; &lt;기다린다&gt;">&quot;숨는다&quot; &amp; &lt;기다린다&gt;</button></div>');
  assert.equal(renderChoices("[선택: a / b]", d, () => "0"), "[선택: a / b]", "토글 끄면 그대로");
  const c = { message: [] }; buttonJs(d, c, "dusk_choice|도망친다"); buttonJs(d, c, "다른버튼"); assert.deepEqual(c.message, [{ role: "user", data: "도망친다" }]);
  assert.deepEqual(editRequestJs(d, { scriptstate: {} }, [{ role: "assistant", content: "좋아\n[선택: a / b]" }]), [{ role: "assistant", content: "좋아" }]);
});

// ---- Lua = JS ----
const PRELUDE = `
json = require 'json'
function getFullChat(id) return json.decode(getFullChatMain(id)) end
local editRequestFuncs, editDisplayFuncs = {}, {}
function listenEdit(t, f) if t == 'editRequest' then editRequestFuncs[#editRequestFuncs + 1] = f elseif t == 'editDisplay' then editDisplayFuncs[#editDisplayFuncs + 1] = f end end
function __req(id, s) local v = json.decode(s) for _, f in ipairs(editRequestFuncs) do v = f(id, v, {}) end return json.encode(v) end
function __disp(id, s) for _, f in ipairs(editDisplayFuncs) do s = f(id, s, {}) end return s end
`;
async function luaHost(code) {
  const factory = new LUA.LuaFactory();
  await factory.mountFile("json.lua", LUA.json);
  const lua = await factory.createEngine();
  const host = { chat: null, toggles: {}, rng: Math.random };
  lua.global.set("getFullChatMain", () => JSON.stringify(host.chat.message.map((m) => ({ role: m.role, data: m.data }))));
  lua.global.set("getChatVar", (_id, k) => { const v = host.chat.scriptstate?.["$" + k]; return v === undefined ? "null" : String(v); });
  lua.global.set("setChatVar", (_id, k, v) => { host.chat.scriptstate["$" + k] = String(v); });
  lua.global.set("getGlobalVar", (_id, k) => { const v = host.toggles[String(k).replace(/^toggle_/, "")]; return v === undefined ? "null" : String(v); });
  lua.global.set("DUSK_RNG", () => host.rng());
  lua.global.set("addChat", (_id, role, v) => { host.chat.message.push({ role: role === "user" ? "user" : "char", data: String(v) }); });
  await lua.doString(PRELUDE); await lua.doString(code);
  const call = async (src) => lua.doString(src);
  return {
    host,
    async start(chat, toggles, rng) { Object.assign(host, { chat, toggles, rng }); await call(`onStart("k")`); },
    async output(chat, toggles, rng) { Object.assign(host, { chat, toggles, rng }); await call(`onOutput("k")`); },
    async request(chat, req) { host.chat = chat; lua.global.set("__in", JSON.stringify(req)); return JSON.parse(await call(`return __req("k", __in)`)); },
    async display(chat, text, toggles = {}) { host.chat = chat; host.toggles = toggles; lua.global.set("__in", text); return call(`return __disp("k", __in)`); },
    async button(chat, v) { host.chat = chat; lua.global.set("__in", v); await call(`onButtonClick("k", __in)`); },
    close() { lua.global.close(); }
  };
}
// da_bs는 JSON 모양만 다를 수 있다(Lua json은 빈 표를 []로) → 뜻으로 비교
const normState = (st) => Object.fromEntries(Object.entries(st).map(([k, v]) => {
  if (k === "$" + SNAP_VAR) { const a = JSON.parse(v); return [k, a.map((s) => ({ turn: s.turn, vals: Array.isArray(s.vals) ? {} : s.vals }))]; }
  if (k === "$da_bp" || k === "$da_bq") return [k, JSON.parse(v)];
  if (k === "$da_bt") { const o = JSON.parse(v); const fix = (a) => (Array.isArray(a) ? a : a && typeof a === "object" && !Object.keys(a).length ? [] : a); return [k, { t: o.t, s: fix(o.s), e: fix(o.e) }]; }
  return [k, v];
}));
const SAY = ["안녕", "시장에 가자", "싸우자", "쉬자", "돈을 벌자"];
const REPLY = ["좋아. [HP-10]", "[돈+30] 장사가 잘된다\n[장소:시장]", "아프다 [HP-25] [HP+3]", "조용하다", "[장소: 집 ] 돌아왔다 [돈-5]", "[HP=80] 회복! [모름+1]"];

test("Lua 엔진 = JS (턴·리롤·태그·토글·요청·화면)", { skip }, async () => { let where = "";
  const code = buildBlockLua(BLOCKS, TOGGLES), data = blockData(BLOCKS, TOGGLES);
  // wasmoon 엔진 하나로 수백 번 돌리면 wasm 메모리 오류가 나서(엔진 문제, 리스는 시점마다 엔진을 새로 만든다) 시드마다 새 엔진
  for (let seed = 1; seed <= 40; seed++) {
  const L = await luaHost(code);
  try {
    {
      const pick = mulberry(seed * 977), a = { message: [], scriptstate: { $HP: "50" } }, b = structuredClone(a);
      const toggles = {}; if (pick() < 0.5) toggles.dusk_hurt = pick() < 0.5 ? "1" : "0"; if (pick() < 0.6) toggles.dusk_mode = pick() < 0.5 ? "1" : "null";
      const steps = 4 + Math.floor(pick() * 6);
      for (let s = 0; s < steps; s++) {
        const reroll = s > 0 && pick() < 0.35;
        for (const c of [a, b]) { if (reroll) c.message.pop(); else c.message.push({ role: "user", data: SAY[Math.floor(pick() * SAY.length)] }); }
        const r1 = mulberry(seed * 31 + s), r2 = mulberry(seed * 31 + s);
        where = `start ${seed}/${s}`; onStartJs(data, a, { toggles, rng: r1 }); await L.start(b, toggles, r2);
        assert.deepEqual(normState(b.scriptstate), normState(a.scriptstate), `start seed ${seed} step ${s}`);
        const req = [{ role: "system", content: "설정" }, ...a.message.map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: m.data }))];
        where = `request ${seed}/${s}`; assert.deepEqual(await L.request(b, req), editRequestJs(data, a, req), `request seed ${seed} step ${s}`);
        const reply = REPLY[Math.floor(pick() * REPLY.length)];
        for (const c of [a, b]) c.message.push({ role: "char", data: reply });
        where = `output ${seed}/${s}`; onOutputJs(data, a, { toggles, rng: r1 }); await L.output(b, toggles, r2);
        assert.deepEqual(normState(b.scriptstate), normState(a.scriptstate), `output seed ${seed} step ${s}`);
        assert.equal(await L.display(b, reply), editDisplayJs(data, reply));
      }
    }
  } catch (e) { console.log("WHERE", where); throw e; } finally { L.close(); }
  }
});
test("선택지 버튼 Lua = JS", { skip }, async () => {
  const d = blockData(BLOCKS, TOGGLES, { choices: { toggle: "dusk_hurt" } }), L = await luaHost(buildBlockLua(BLOCKS, TOGGLES, { choices: { toggle: "dusk_hurt" } }));
  try {
    for (const [t, tg] of [["어쩌지?\n[선택: 싸운다 / 도망친다 /  / \"숨는다\" & <기다린다>] [HP-3]", {}], ["[선택: a/b/c/d/e/f/g]", { dusk_hurt: "1" }], ["[선택: a / b]", { dusk_hurt: "0" }], ["[선택:]", {}]]) assert.equal(await L.display({ message: [], scriptstate: {} }, t, tg), editDisplayJs(d, t, tg), t);
    const c = { message: [], scriptstate: {} }; await L.button(c, "dusk_choice|도망친다"); await L.button(c, "남의버튼"); assert.deepEqual(c.message, [{ role: "user", data: "도망친다" }]);
    const req = [{ role: "user", content: "x" }, { role: "assistant", content: "좋아 [HP-2]\n  [선택: a / b]" }];
    assert.deepEqual(await L.request(c, req), editRequestJs(d, c, req));
  } finally { L.close(); }
});
test("리롤해도 턴 끝 +1은 한 번, 버려진 응답의 태그 효과는 사라짐 (Lua)", { skip }, async () => {
  const L = await luaHost(buildBlockLua(BLOCKS, TOGGLES)), c = { message: [], scriptstate: { $HP: "50" } }, t = { dusk_hurt: "0" }, r = () => 0.99;
  try {
    c.message.push({ role: "user", data: "안녕" }); await L.start(c, t, r); c.message.push({ role: "char", data: "[HP-30]" }); await L.output(c, t, r);
    assert.equal(c.scriptstate.$턴수, "1"); assert.equal(c.scriptstate.$HP, "20");
    for (let i = 0; i < 3; i++) { c.message.pop(); await L.start(c, t, r); c.message.push({ role: "char", data: "[HP-5]" }); await L.output(c, t, r); }
    assert.equal(c.scriptstate.$턴수, "1", "리롤 3번 뒤에도 1"); assert.equal(c.scriptstate.$HP, "45", "버려진 [HP-30]은 되돌아감");
    c.message.push({ role: "user", data: "다음" }); await L.start(c, t, r); c.message.push({ role: "char", data: "끝" }); await L.output(c, t, r);
    assert.equal(c.scriptstate.$턴수, "2");
    assert.equal(await L.display(c, "아야 [HP-5] [장소:집]"), "아야 [장소:집]");
    const bt = JSON.parse(c.scriptstate.$da_bt); assert.equal(bt.t, 2); assert.deepEqual(bt.s.find((x) => x[0] === "b4"), ["b4", 0, "0"], "부상: HP<30 거짓에서 멈춤(토글은 안 봄)"); assert.ok(bt.e.some((x) => x[0] === "b1" && x[1] === 1));
  } finally { L.close(); }
});
