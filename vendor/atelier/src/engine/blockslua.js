// 블럭 흐름을 봇·모듈에 같이 넣는 Lua (플러그인 없이 리스·포켓리스·리스바드에서 동작). blocks.js의 runPhase·onStartJs·onOutputJs·editRequestJs·editDisplayJs를 그대로 옮겼다.
//   - 트리거 하나(effect triggerlua). 맨 앞 줄 표시(BLOCK_MARK + hash)로 Dusk가 찾아 다시 만들거나 뺀다. 로어북 규칙 Lua(DUSK-LORE)와는 따로 둔다.
//   - onStart(턴 시작, 리롤 때도) · onOutput(턴 끝) · listenEdit('editRequest')(넣을 글·태그 빼기) · listenEdit('editDisplay')(태그 숨김)
//   - 쓰는 리스 API는 세 앱 공통 이름만(getChatVar·setChatVar·getGlobalVar·getFullChat·listenEdit). 저장 전에 luacheck.js로 검사한다.
//   - 값·수식 계산 함수는 로어북 Lua 엔진(lorelua.js LUA_ENGINE)의 것을 잘라 그대로 쓴다 — 두 엔진의 숫자·비교 규칙이 같게.
import { LUA_ENGINE } from "./lorelua.js";
import { blockData, SNAP_VAR, PROMPT_VAR, QUEUE_VAR, TRACE_VAR, MAX_SNAPS, MAX_DEPTH, CHOICE_PREFIX, MAX_CHOICES } from "./blocks.js";

export const BLOCK_MARK = "-- DUSK-BLOCKS";
export const BLOCK_TRIGGER_NAME = "Dusk 블럭 흐름 (자동 생성)";

function cut(from, to) {
  const a = LUA_ENGINE.indexOf(from), b = LUA_ENGINE.indexOf(to, a + 1);
  if (a < 0 || b < 0) throw new Error(`로어북 Lua에서 '${from}'~'${to}'를 찾지 못했어요`);
  return LUA_ENGINE.slice(a, b);
}
// 필요한 공통 함수: jsstr trim jsnum asNum fmtNum · cps isHangul · isSpace · isNullish cmp · FUNCS ARITY tokenize evalExpr
const COMMON = () => [cut("-- 값 → 글자", "local function splitKeys"), cut("-- 글자 단위", "local function isWord"), cut("local function isSpace", "local function list("), cut("local function isNullish", "local function empty"), cut("-- 수식 (evalExpr)", '-- "HH:MM"')].join("\n");

const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
const longString = (s) => { let eq = "="; while (s.includes(`]${eq}]`)) eq += "="; return `[${eq}[${s}]${eq}]`; };

export function buildBlockLua(rawBlocks, rawToggles = [], opts = {}) {
  const data = blockData(rawBlocks, rawToggles, opts);
  if (!data.blocks.length && !data.choices) return null;
  const json = JSON.stringify(data);
  return `${BLOCK_MARK} v${data.v} hash=${fnv(json)}\n-- Dusk가 블럭으로 만든 코드예요. 직접 고치지 말고 Dusk에서 블럭을 고치면 다시 만들어져요.\nlocal DATA = json.decode(${longString(json)})\nlocal MAX_HIST = 50\nlocal BOUNDARY = "short"\nlocal function rng() return (DUSK_RNG or math.random)() end\n${COMMON()}\n${BLOCK_ENGINE}`;
}
const codeOf = (t) => (t?.effect?.[0]?.type === "triggerlua" ? String(t.effect[0].code ?? "") : "");
export const isBlockTrigger = (t) => codeOf(t).startsWith(BLOCK_MARK);
export const makeBlockTrigger = (code) => ({ comment: BLOCK_TRIGGER_NAME, type: "start", conditions: [], effect: [{ type: "triggerlua", code }], lowLevelAccess: false });
// 지금 블럭에 맞는 트리거로 맞춘다. { triggers, changed }
export function syncBlockTrigger(triggers, rawBlocks, rawToggles = [], opts = {}) {
  const list = Array.isArray(triggers) ? triggers : [], code = buildBlockLua(rawBlocks, rawToggles, opts), cur = list.find(isBlockTrigger);
  if (!code) return cur ? { triggers: list.filter((t) => !isBlockTrigger(t)), changed: true } : { triggers: list, changed: false };
  if (cur && codeOf(cur) === code) return { triggers: list, changed: false };
  return { triggers: [...list.filter((t) => !isBlockTrigger(t)), makeBlockTrigger(code)], changed: true };
}

export const BLOCK_ENGINE = String.raw`
local BLOCKS = DATA.blocks or {}
local TOGGLES = {}
for _, t in ipairs(DATA.toggles or {}) do TOGGLES[t.key] = t end
local BYID = {}
for _, b in ipairs(BLOCKS) do BYID[b.id] = b end
local TARGETS = DATA.targets or {}
local HIDES = DATA.hides or {}
local SNAP, PVAR, QVAR, TVAR = "${SNAP_VAR}", "${PROMPT_VAR}", "${QUEUE_VAR}", "${TRACE_VAR}"
local MAX_SNAPS, MAX_DEPTH = ${MAX_SNAPS}, ${MAX_DEPTH}
local WS = "\t\n\v\f\r "
local TAG_PAT = "%[([^%[%]\t\n\v\f\r :=+%-]+)[\t\n\v\f\r ]*([:=+%-])[\t\n\v\f\r ]*([^%[%]]-)%]"

local function trimA(s) return (s:gsub("^[\t\n\v\f\r ]+", ""):gsub("[\t\n\v\f\r ]+$", "")) end
local function findTags(text)
  local out = {}
  for name, op, val in string.gmatch(jsstr(text), TAG_PAT) do
    out[#out + 1] = { name = name, op = (op == ":") and "=" or op, val = trimA(val) }
  end
  return out
end
local function stripTags(text, names)
  if #names == 0 then return jsstr(text) end
  local all, set = false, {}
  for _, n in ipairs(names) do if n == "*" then all = true end set[n] = true end
  local out = {}
  for line in (jsstr(text) .. "\n"):gmatch("(.-)\n") do
    local hit = false
    local r = string.gsub(line, TAG_PAT, function(name) if all or set[name] then hit = true return "\1" end return nil end)
    if not hit then out[#out + 1] = line
    else
      r = r:gsub("[\t ]*\1[\t ]*", " ")
      r = r:gsub("^[\t ]+", "")
      r = r:gsub("[\t ]+$", "")
      r = r:gsub("[\t ]+\r$", "\r")
      if r ~= "" and r ~= "\r" then out[#out + 1] = r end
    end
  end
  return table.concat(out, "\n")
end
local CPRE, MAXC = "${CHOICE_PREFIX}", ${MAX_CHOICES}
local function escH(s) return (jsstr(s):gsub("&", "&amp;"):gsub("<", "&lt;"):gsub(">", "&gt;"):gsub('"', "&quot;")) end
local function choiceOn(id)
  local c = DATA.choices
  if not c then return false end
  if not c.toggle then return true end
  local v = getGlobalVar(id, "toggle_" .. c.toggle)
  if v == nil or v == "null" or jsstr(v) == "" then local d = TOGGLES[c.toggle] if d then return jsstr(d.def) == "1" end return true end
  return jsstr(v) == "1"
end
local function renderChoices(id, text)
  if not choiceOn(id) then return jsstr(text) end
  return (string.gsub(jsstr(text), "%[선택:[ \t]*([^%]\n]*)%]", function(body)
    local items = {}
    for part in string.gmatch(body, "[^/]+") do local t = trimA(part) if t ~= "" and #items < MAXC then items[#items + 1] = t end end
    if #items == 0 then return nil end
    local b = {}
    for _, x in ipairs(items) do b[#b + 1] = '<button class="dusk-choice" risu-btn="' .. CPRE .. escH(x) .. '">' .. escH(x) .. '</button>' end
    return '<div class="dusk-choices">' .. table.concat(b) .. '</div>'
  end))
end
local function stripChoices(text) return (string.gsub(jsstr(text), "\n?[ \t]*%[선택:[^%]\n]*%]", "")) end
local function readVar(id, n)
  local v = getChatVar(id, n)
  if v == nil or v == "null" then return nil end
  return jsstr(v)
end
local function writeVar(id, n, v) if v == nil then setChatVar(id, n, "null") else setChatVar(id, n, jsstr(v)) end end
local function decodeOr(s, d)
  if s == nil or s == "" then return d end
  local ok, v = pcall(json.decode, s)
  if ok and v ~= nil then return v end
  return d
end
local function turnOf(msgs) local n = 0 for _, m in ipairs(msgs) do if m.role == "user" then n = n + 1 end end return n end

-- 한 단계 판정 (runPhase)
local function runPhase(phase, env)
  local ov, prompts, changed, trace = {}, {}, {}, {}
  local function get(n) if ov[n] ~= nil then return ov[n] end return env.get(n) end
  local function tog(key)
    local v = env.toggle(key)
    if isNullish(v) then local d = TOGGLES[key] return d and jsstr(d.def) or "" end
    return jsstr(v)
  end
  local function exprCtx(tg)
    return { get = function(n) if tg and (n == "태그값" or n == "tagval") then return tg.val end return get(n) end, turn = env.turn }
  end
  local test
  test = function(c, tg)
    if c.t == "group" then
      if c.mode == "any" then for _, x in ipairs(c.list or {}) do if test(x, tg) then return true end end return false end
      for _, x in ipairs(c.list or {}) do if not test(x, tg) then return false end end return true
    end
    if c.t == "var" then return cmp(get(c.name), c.op, c.val) end
    if c.t == "out" then return cmp(env.text or "", c.op, c.val) end
    if c.t == "prob" then
      local p
      if type(c.p) == "number" then p = c.p
      elseif jsnum(c.p) ~= nil then p = jsnum(c.p)
      else local ok, v = pcall(evalExpr, c.p, exprCtx(tg)) if ok then p = v else p = 0 end end
      if p >= 100 then return true end
      if p <= 0 then return false end
      return rng() * 100 < p
    end
    if c.t == "toggle" then
      local v = tog(c.key)
      if c.op == "on" then return v == "1" end
      if c.op == "off" then return v ~= "1" end
      return v == jsstr(c.val)
    end
    return false
  end
  local function setv(n, v) if ov[n] == nil then changed[#changed + 1] = n end ov[n] = v end
  local function doSet(a, tg)
    local cur = get(a.name)
    local v
    if a.op == "=" then v = jsstr(a.val)
    elseif a.op == "tag" then
      if not tg then return end
      if tg.op == "+" then v = fmtNum(asNum(cur) + asNum(tg.val)) elseif tg.op == "-" then v = fmtNum(asNum(cur) - asNum(tg.val)) else v = tg.val end
    elseif a.op == "expr" then
      local ok, r = pcall(evalExpr, a.val, exprCtx(tg))
      if not ok then return end
      v = fmtNum(r)
    else
      local x, y = asNum(cur), asNum(a.val)
      if a.op == "/" and y == 0 then return end
      if a.op == "+" then v = fmtNum(x + y) elseif a.op == "-" then v = fmtNum(x - y) elseif a.op == "*" then v = fmtNum(x * y) else v = fmtNum(x / y) end
    end
    if (a.min ~= nil or a.max ~= nil) and jsnum(v) ~= nil and trim(v) ~= "" then
      local n = jsnum(v)
      if a.min ~= nil and n < a.min then n = a.min end
      if a.max ~= nil and n > a.max then n = a.max end
      v = fmtNum(n)
    end
    setv(a.name, jsstr(v))
  end
  local run
  run = function(b, tg, depth)
    if not b or b.on == false or depth > MAX_DEPTH then return end
    local list = (b["if"] and b["if"].list) or {}
    local ok, cs = nil, ""
    if b["if"] and b["if"].mode == "any" then
      ok = #list == 0
      for _, c in ipairs(list) do local r = test(c, tg) cs = cs .. (r and "1" or "0") if r then ok = true break end end
    else
      ok = true
      for _, c in ipairs(list) do local r = test(c, tg) cs = cs .. (r and "1" or "0") if not r then ok = false break end end
    end
    trace[#trace + 1] = { b.id, ok and 1 or 0, cs }
    if not ok then return end
    for _, a in ipairs(b["do"] or {}) do
      if a.t == "set" and a.name ~= "" then doSet(a, tg)
      elseif a.t == "prompt" and trim(a.text) ~= "" then prompts[#prompts + 1] = (string.gsub(jsstr(a.text), "{{getvar::([^{}]+)}}", function(n) return jsstr(get(trim(n))) end))
      elseif a.t == "call" then run(BYID[a.id], tg, depth + 1) end
    end
  end
  if phase == "start" then
    for _, b in ipairs(BLOCKS) do if b.when.t == "start" then run(b, nil, 0) end end
  else
    for _, b in ipairs(BLOCKS) do if b.when.t == "end" then run(b, nil, 0) end end
    for _, tg in ipairs(findTags(env.text)) do
      for _, b in ipairs(BLOCKS) do if b.when.t == "tag" and (b.when.name == "*" or b.when.name == tg.name) then run(b, tg, 0) end end
    end
  end
  local out = {}
  for _, n in ipairs(changed) do if jsstr(env.get(n)) ~= ov[n] then out[#out + 1] = { n, ov[n] } end end
  return out, prompts, trace
end

local function chatOf(id)
  local out = {}
  for _, m in ipairs(getFullChat(id) or {}) do out[#out + 1] = { role = (m.role == "user") and "user" or "char", data = jsstr(m.data) } end
  return out
end
local function envOf(id, turn, text)
  return { get = function(n) return readVar(id, n) end, toggle = function(k) local v = getGlobalVar(id, "toggle_" .. k) if v == nil or v == "null" then return nil end return jsstr(v) end, turn = turn, text = text }
end

local function start(id)
  local T = turnOf(chatOf(id))
  local snaps = decodeOr(readVar(id, SNAP), {})
  if type(snaps) ~= "table" then snaps = {} end
  for _, s in ipairs(snaps) do
    if type(s) == "table" and s.turn == T then
      local vals = type(s.vals) == "table" and s.vals or {}
      for _, n in ipairs(TARGETS) do writeVar(id, n, vals[n]) end
      break
    end
  end
  local keep = {}
  for _, s in ipairs(snaps) do if type(s) == "table" and type(s.turn) == "number" and s.turn < T then keep[#keep + 1] = s end end
  local vals = {}
  for _, n in ipairs(TARGETS) do local v = readVar(id, n) if v ~= nil then vals[n] = v end end
  keep[#keep + 1] = { turn = T, vals = vals }
  while #keep > MAX_SNAPS do table.remove(keep, 1) end
  writeVar(id, SNAP, json.encode(keep))
  local msgs0, lastText = chatOf(id), ""
  for i = #msgs0, 1, -1 do if msgs0[i].role ~= "user" then lastText = msgs0[i].data break end end
  local patch, prompts, trace = runPhase("start", envOf(id, T, lastText))
  for _, kv in ipairs(patch) do writeVar(id, kv[1], kv[2]) end
  local q = decodeOr(readVar(id, QVAR), {})
  local all = {}
  if type(q) == "table" then for _, x in ipairs(q) do all[#all + 1] = jsstr(x) end end
  for _, x in ipairs(prompts) do all[#all + 1] = x end
  writeVar(id, PVAR, (#all == 0) and "[]" or json.encode(all))
  writeVar(id, QVAR, "[]")
  writeVar(id, TVAR, json.encode({ t = T, s = trace }))
end
local function finish(id)
  local msgs = chatOf(id)
  local last = msgs[#msgs]
  if not last or last.role == "user" then return end
  local T = turnOf(msgs)
  local patch, prompts, trace = runPhase("end", envOf(id, T, last.data))
  for _, kv in ipairs(patch) do writeVar(id, kv[1], kv[2]) end
  local bt = decodeOr(readVar(id, TVAR), {})
  if type(bt) == "table" and bt.t == T then bt.e = trace else bt = { t = T, e = trace } end
  writeVar(id, TVAR, json.encode(bt))
  if #prompts > 0 then
    local q = decodeOr(readVar(id, QVAR), {})
    local all = {}
    if type(q) == "table" then for _, x in ipairs(q) do all[#all + 1] = jsstr(x) end end
    for _, x in ipairs(prompts) do all[#all + 1] = x end
    writeVar(id, QVAR, json.encode(all))
  end
end

function onStart(id) local ok, err = pcall(start, id) if not ok then print("[Dusk 블럭] " .. tostring(err)) end end
function onOutput(id) local ok, err = pcall(finish, id) if not ok then print("[Dusk 블럭] " .. tostring(err)) end end
listenEdit("editRequest", function(id, value)
  local ok, res = pcall(function()
    local out = {}
    for _, m in ipairs(value or {}) do
      if type(m) == "table" and m.role == "assistant" and type(m.content) == "string" then
        if #HIDES > 0 then m.content = stripTags(m.content, HIDES) end
        if DATA.choices then m.content = stripChoices(m.content) end
      end
      out[#out + 1] = m
    end
    local ps = decodeOr(readVar(id, PVAR), {})
    if type(ps) == "table" and #ps > 0 then
      local at = math.max(1, #out)
      if #out == 0 then at = 1 end
      for i = #ps, 1, -1 do table.insert(out, at, { role = "system", content = jsstr(ps[i]) }) end
    end
    return out
  end)
  if ok then return res end
  return value
end)
listenEdit("editDisplay", function(id, value)
  if #HIDES == 0 and not DATA.choices then return value end
  local ok, res = pcall(function() return renderChoices(id, stripTags(value, HIDES)) end)
  if ok then return res end
  return value
end)
function onButtonClick(id, data)
  local s = jsstr(data)
  if string.sub(s, 1, #CPRE) ~= CPRE then return end
  addChat(id, "user", string.sub(s, #CPRE + 1))
end
`;
