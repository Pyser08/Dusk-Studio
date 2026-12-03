// 엔진 단독 시험: 리스 서버·화면 없이, 모델에 실제로 나가는 요청 본문과 저장된 응답을 검사한다. 포트를 열지 않는다(요청 가로채기).
import { createRequire } from "node:module"; import fs from "node:fs"; import path from "node:path";
const { chromium } = createRequire("/opt/npm-tools/node_modules/")("playwright");
const out = path.resolve(import.meta.dirname, "../out"); let bad = 0; const sent = [], missing = new Set();
const ok = (n, c, x = "") => { if (!c) bad++; console.log((c ? "✔ " : "✘ ") + n + (c ? "" : " → " + (typeof x === "string" ? x : JSON.stringify(x))?.slice(0, 700))); };
const MIME = { ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".html": "text/html" };
const b = await chromium.launch(), page = await b.newPage(), errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push("console: " + m.text()); });
await page.route("**/*", (r) => {
  const q = r.request(), u = new URL(q.url());
  if (u.pathname === "/proxy2") { sent.push({ url: decodeURIComponent(q.headers()["risu-url"] ?? ""), body: q.postDataJSON() }); return r.fulfill({ contentType: "application/json", body: JSON.stringify({ id: "x", object: "chat.completion", choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "가짜응답 BADWORD 끝" } }] }) }); }
  if (u.pathname === "/") return r.fulfill({ contentType: "text/html", body: "<!doctype html><meta charset=utf-8>" });
  const f = path.join(out, u.pathname);
  if (u.host === "app.test" && fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ contentType: MIME[path.extname(f)] ?? "application/octet-stream", body: fs.readFileSync(f) });
  missing.add(u.host === "app.test" ? u.pathname : u.href); return r.fulfill({ status: 404, body: "" });
});
try {
  await page.goto("https://app.test/");
  await page.evaluate(async () => { const m = new Map(); globalThis.__duskStorage = { get: async (k) => m.get(k) ?? null, set: async (k, v) => void m.set(k, v), del: async (k) => void m.delete(k), keys: async (p) => [...m.keys()].filter((k) => k.startsWith(p)) }; await import("/engine/engine.js"); });
  ok("엔진 불러오기", await page.evaluate(() => !!globalThis.duskEngine));
  await page.evaluate(() => {
    const E = duskEngine; E.setDatabase({ characters: [] });
    const db = E.DBState.db; Object.assign(db, { aiModel: "reverse_proxy", subModel: "reverse_proxy", forceReplaceUrl: "https://llm.test/v1/chat/completions", proxyRequestModel: "custom", customProxyRequestModel: "fake", proxyKey: "test", useStreaming: false, username: "시험자", personas: [{ name: "시험자", icon: "", personaPrompt: "PERSONA_TEXT", id: "p1" }], selectedPersona: 0, personaPrompt: "PERSONA_TEXT", promptPreprocess: false });
    db.globalChatVariables = { toggle_mood: "1" };
    const c = E.createBlankChar(); c.name = "마리"; c.desc = "설명:{{char}}/{{user}} 계산={{calc::2+3}} 토글={{getglobalvar::toggle_mood}} {{#if {{? {{getglobalvar::toggle_mood}} = 1}}}}켜짐분기{{/if}}"; c.firstMessage = "안녕";
    c.globalLore = [{ key: "성당", comment: "성당", content: "LORE_HIT {{char}}", mode: "normal", insertorder: 100, alwaysActive: false, secondkey: "", selective: false }, { key: "바다", comment: "바다", content: "LORE_MISS", mode: "normal", insertorder: 100, alwaysActive: false, secondkey: "", selective: false }, { key: "성당", comment: "끈키워드", content: "@@depth 2\n@@dont_activate\nLORE_OFF_KEY", mode: "normal", insertorder: 100, alwaysActive: false, secondkey: "", selective: false }, { key: "", comment: "끈규칙", content: "@@activate\n@@unrecursive\n@@dont_activate\nLORE_OFF_ALWAYS", mode: "normal", insertorder: 100, alwaysActive: true, secondkey: "", selective: false }];
    c.customscript = [{ comment: "out", in: "BADWORD", out: "GOODWORD", type: "editoutput" }, { comment: "in", in: "옛말", out: "새말", type: "editinput" }];
    c.triggerscript = [{ comment: "lua", type: "start", conditions: [], effect: [{ type: "triggerlua", code: 'function onStart(id)\n setChatVar(id, "lua_ran", "yes")\nend\nlistenEdit("editRequest", function(id, data)\n table.insert(data, {role="system", content="LUA_EDIT_REQUEST"})\n return data\nend)\nfunction onOutput(id)\n setChatVar(id, "lua_out", tostring(getChatLength(id)))\nend\nfunction myButton(id)\n setChatVar(id, "btn", "pressed")\nend' }] }];
    c.chats[0].fmIndex = -1; Object.assign(db, { risuBardAutoWikiEnabled: false, risuBardArcPlotterEnabled: false }); c.chats[0].message = [{ role: "user", data: "성당에 가자 옛말" }];
    db.characters.push(c); E.selectedCharID.set(0);
    db.modules = [{ id: "m1", name: "모듈", description: "", lorebook: [{ key: "", comment: "모듈로어", content: "MODULE_LORE", mode: "normal", insertorder: 50, alwaysActive: true, secondkey: "", selective: false }], regex: [{ comment: "m", in: "끝", out: "모듈정규식", type: "editoutput" }], trigger: [], customModuleToggle: "mood=기분\nsel=고르기=select=가,나" }, { id: "m2", name: "꺼진모듈", description: "", lorebook: [{ key: "", comment: "x", content: "MODULE_OFF", mode: "normal", insertorder: 50, alwaysActive: true, secondkey: "", selective: false }] }];
    db.enabledModules = ["m1"];
  });
  const cbs = await page.evaluate(() => duskEngine.risuChatParser("{{char}}|{{calc::2*(3+4)}}|{{#if 1}}A{{/if}}{{#if 0}}B{{/if}}|{{getglobalvar::toggle_mood}}", { chara: duskEngine.DBState.db.characters[0] }));
  ok("CBS", cbs === "마리|14|A|1", cbs);
  const tg = await page.evaluate(() => duskEngine.parseToggleSyntax(duskEngine.getModuleToggles())); ok("모듈 토글 해석", tg?.length === 2 && JSON.stringify(tg).includes("select"), tg);
  const r = await page.evaluate(() => duskEngine.sendChat(-1, {}).catch((e) => "ERR " + e.stack));
  const st = await page.evaluate(() => ({ alert: duskEngine.get(duskEngine.alertStore), chat: JSON.parse(JSON.stringify(duskEngine.DBState.db.characters[0].chats[0])) }));
  ok("전송 성공", r === true, JSON.stringify(r) + JSON.stringify(st.alert));
  const body = JSON.stringify(sent.at(-1)?.body ?? {});
  ok("모델 주소로 나감", sent.at(-1)?.url.startsWith("https://llm.test/"), sent);
  for (const [n, t] of [["설명 CBS 치환", "설명:마리/시험자 계산=5 토글=1"], ["토글 분기", "켜짐분기"], ["로어북 켜짐 + 안의 CBS", "LORE_HIT 마리"], ["켠 모듈 로어북", "MODULE_LORE"], ["Lua editRequest", "LUA_EDIT_REQUEST"]]) ok(n, body.includes(t), body.slice(Math.max(0, body.indexOf("설명:") - 5)).slice(0, 300));
  ok("안 맞는 로어북은 빠짐", !body.includes("LORE_MISS")); ok("끈 항목(@@dont_activate, enabled 필드 없이)은 빠짐", !body.includes("LORE_OFF_KEY") && !body.includes("LORE_OFF_ALWAYS")); ok("끈 모듈은 빠짐", !body.includes("MODULE_OFF"));
  const last = st.chat.message.at(-1)?.data ?? ""; ok("출력 정규식(봇+모듈)", last.includes("GOODWORD") && last.includes("모듈정규식"), last);
  ok("Lua onStart 변수", st.chat.scriptstate?.$lua_ran === "yes", st.chat.scriptstate); ok("Lua onOutput 변수", !!st.chat.scriptstate?.$lua_out, st.chat.scriptstate);
  const btn = await page.evaluate(async () => { const c = duskEngine.DBState.db.characters[0]; const r = await duskEngine.runTrigger(c, "manual", { chat: c.chats[0], manualName: "myButton" }).catch((e) => "ERR " + e); return JSON.stringify(r?.chat?.scriptstate ?? r); });
  console.log("· 버튼 트리거:", btn);
  const inp = await page.evaluate(() => duskEngine.processScript(duskEngine.DBState.db.characters[0], "옛말 하기", "editinput")); ok("입력 정규식", inp === "새말 하기", inp);
  const aux = await page.evaluate(async () => { const r = await duskEngine.requestChatDataMain({ formated: [{ role: "user", content: "봇 만들어줘" }], bias: {} }, "submodel"); return r?.type + ":" + (typeof r?.result === "string" ? r.result : "stream"); }); ok("AI 제작용 모델 호출", aux.startsWith("success:가짜응답"), aux);
  ok("화면 오류 없음", !errs.filter((e) => !e.startsWith("console:")).length, errs);
} catch (e) { ok("끝까지 진행", false, e.message); }
console.log("앱에 없는 경로:", [...missing].join(" ") || "없음"); console.log("콘솔 오류:", errs.slice(0, 8).join(" | ").slice(0, 1500) || "없음");
await b.close(); process.exit(bad ? 1 : 0);
