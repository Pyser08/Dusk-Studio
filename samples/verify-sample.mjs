// 견본 봇 확인 + 리스 형식 내보내기: 임시 데이터로 앱을 띄워 lamplight-isles.bot.json을 봇에 넣고
//   ① 앱의 'charx 내보내기'·'JSON 내보내기'로 samples/lamplight-isles.charx·.json을 만든다
//   ② 그 charx를 '파일 가져오기'로 다시 넣어 Dusk 데이터(노드·그룹·인물 칸·연쇄·블럭·Lua)가 살아 있는지 본다
//   ③ 지도에 노드가 다 뜨는지, 모순 검사, 미리보기(리스 화면·AI가 받는 글), SD 스튜디오 백업 가져오기를 확인한다
// 모델은 가짜 서버(고정 답)라 돈이 들지 않는다. 실행: node samples/verify-sample.mjs  (SHOTS=폴더 주면 화면도 저장)
import { createRequire } from "node:module"; import fs from "node:fs"; import http from "node:http"; import os from "node:os"; import path from "node:path";
const root = path.resolve(import.meta.dirname, ".."), here = import.meta.dirname, R = createRequire(root + "/package.json");
let pw; try { pw = R("playwright"); } catch { pw = createRequire("/opt/npm-tools/node_modules/")("playwright"); }
const dd = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-sample-")), shots = process.env.SHOTS;
const data = JSON.parse(fs.readFileSync(path.join(here, "lamplight-isles.bot.json"), "utf8"));
const got = []; let bad = 0; const ok = (n, c, x = "") => { if (!c) bad++; console.log((c ? "✔ " : "✘ ") + n + (c ? "" : " → " + (typeof x === "string" ? x : JSON.stringify(x) ?? "").slice(0, 600))); return c; };
const srv = http.createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { got.push(b); r.setHeader("content-type", "application/json"); r.end(JSON.stringify({ choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: '{"issues":[]}' } }] })); }); });
await new Promise((r) => srv.listen(0, "127.0.0.1", r)); const llm = `http://127.0.0.1:${srv.address().port}/v1`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 20000) => { const end = Date.now() + ms; for (;;) { const v = await f().catch(() => null); if (v) return v; if (Date.now() > end) return null; await sleep(200); } };
const app = await pw._electron.launch({ executablePath: R("electron"), args: [root], env: { ...process.env, DUSK_DATA: dd, DUSK_COMFY_NO_AUTOSTART: "1", DUSK_NO_TOUR: "1", DUSK_BARE_BOT: "1" }, timeout: 60000 });
const p = await app.firstWindow(); p.setDefaultTimeout(10000); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.setViewportSize({ width: 1500, height: 950 });
const shot = (n) => shots && p.screenshot({ path: path.join(shots, n + ".png") });
const btn = (t, where = "#app") => p.locator(where).getByRole("button", { name: t, exact: true }).first();
const item = (t) => p.locator(".menu").getByRole("menuitem", { name: t, exact: true }).click();
const more = async (t) => { await p.locator("header").getByRole("button", { name: "더 보기" }).click(); await item(t); };
const save = async (click) => { await app.evaluate(({ session }, dir) => { globalThis.__dl = null; session.defaultSession.once("will-download", (_e, it) => { const f = dir + "/dl-" + it.getFilename(); it.setSavePath(f); it.once("done", (_x, st) => (globalThis.__dl = { f, st })); }); }, dd); await click(); const r = await until(() => app.evaluate(() => globalThis.__dl), 20000); if (r?.st !== "completed") throw new Error("저장 안 됨 " + JSON.stringify(r)); return r.f; };
const closeDialogs = async () => { for (const d of await p.locator("dialog[open]").all()) await d.getByRole("button").first().click().catch(() => {}); };
try {
  ok("앱 시작", await until(() => p.evaluate(() => !!globalThis.__duskReady), 40000));
  // 가짜 모델 연결 (모순 검사·AI가 받는 글에 필요)
  await btn("AI 연결하기").click(); await p.locator(".setpage").getByRole("button", { name: "+ 연결 추가" }).click(); await p.locator(".menu").getByRole("menuitem", { name: "직접 입력(OpenAI 호환)" }).click();
  await p.getByLabel("주소").fill(llm); await p.getByLabel("API 키").fill("sk-test"); await p.locator(".sp-nav").getByRole("button", { name: "메인·보조 모델" }).click(); await p.getByLabel("메인 모델 모델").fill("fake"); await p.locator(".setpage").getByRole("button", { name: "닫기" }).click();
  // 큰 로어북(토큰 한도 6000)이 들어가게 최대 컨텍스트를 넉넉히 (리스 기본 4000이면 요청을 못 만든다)
  await p.evaluate(() => { duskEngine.DBState.db.maxContext = 32000; });
  // ① 견본 데이터를 빈 봇에 넣고 내보내기
  await p.evaluate(() => { __dusk.S.view = "cards"; }); await btn("빈 봇").click(); await sleep(400);
  await p.evaluate(async (d) => { const c = __dusk.cur(); const { extentions, ...rest } = d; Object.assign(c, rest); c.extentions = { ...(c.extentions ?? {}), ...(extentions ?? {}) }; await __dusk.write(); __dusk.draw(); }, data);
  await sleep(800);
  ok("견본 봇 로어북 수", await p.evaluate((n) => __dusk.cur().globalLore.length === n, data.globalLore.length), await p.evaluate(() => __dusk.cur().globalLore.length));
  const outs = {};
  for (const [label, ext] of [["charx", "charx"], ["JSON", "json"]]) { const f = await save(() => more(label + " 내보내기")); await closeDialogs(); const to = path.join(here, "lamplight-isles." + ext); fs.copyFileSync(f, to); outs[ext] = to; ok(`${label} 내보내기 → samples/${path.basename(to)} (${Math.round(fs.statSync(to).size / 1024)}KB)`, fs.statSync(to).size > 1000); }
  // SD 스튜디오: 봇 안 사본으로 열림 + 백업 zip 가져오기
  await p.getByRole("button", { name: "에셋 추가", exact: true }).click().catch(() => {});
  ok("SD 스튜디오: 봇 안 설정(인물·복장별 캐릭터)으로 열림", await until(() => p.evaluate(() => /세린/.test(document.querySelector(".rb-root")?.innerText ?? "")), 20000), await p.evaluate(() => document.querySelector(".rb-root")?.innerText?.slice(0, 300) ?? "창 없음"));
  await sleep(500); await p.locator(".rb-root button", { hasText: "건너뛰기" }).first().click({ timeout: 1500 }).catch(() => {});
  await shot("sample-sd");
  await p.locator(".rb-root").evaluate((e) => { e.hidden = true; }).catch(() => {}); await sleep(600); await p.evaluate(() => { __dusk.S.view = "cards"; __dusk.S.open = null; __dusk.draw(); });
  // SD 백업 zip: 앱의 백업 읽기 함수로 읽어 캐릭터·씬 네거티브 확인
  { const { unzipSync, strFromU8 } = await import("../vendor/atelier/src/vendor/fflate-full.js"); const FB = await import("../vendor/atelier/src/engine/sdstudio/fullbackup.js");
    const z = unzipSync(fs.readFileSync(path.join(here, "lamplight-isles.sd-backup.zip"))), b = FB.readBackup(JSON.parse(strFromU8(z[FB.BACKUP_NAME])));
    const negs = (b?.project.chars ?? []).flatMap((c) => c.scenes.filter((x) => x.neg).map((x) => `${c.name}/${x.name}`));
    ok(`SD 백업 zip: 캐릭터 ${b?.project.chars.length}명 · 씬 네거티브 ${negs.length}개`, b && b.project.chars.length >= 9 && negs.length >= 8, negs); }
  // ② charx 다시 가져오기
  const n0 = await p.evaluate(() => duskEngine.DBState.db.characters.length);
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), (async () => { await btn("홈").click(); await btn("파일 가져오기").click(); })()]); await fc.setFiles(outs.charx);
  await until(async () => (await p.evaluate((n) => duskEngine.DBState.db.characters.length > n, n0)) || (await p.locator("dialog button").count()) > 0, 15000);
  if (!(await p.evaluate((n) => duskEngine.DBState.db.characters.length > n, n0))) { const d = p.locator("dialog button", { hasText: "새로 추가" }); if (await d.count()) await d.first().click(); }
  const back = await until(() => p.evaluate((n) => { const cs = duskEngine.DBState.db.characters; if (cs.length <= n) return null; const c = cs.at(-1), L = c.globalLore ?? [];
    return { lore: L.length, folders: L.filter((e) => e.extentions?.da_folder).length, persons: L.filter((e) => e.extentions?.da_person).length, regions: L.filter((e) => e.extentions?.da_region).length, wnodes: L.filter((e) => e.extentions?.da_wnode).length, rels: L.filter((e) => e.extentions?.da_rel).length, attach: L.filter((e) => e.extentions?.da_attach).length, chains: L.reduce((s, e) => s + (e.extentions?.da_rule?.chain?.length ?? 0), 0), blocks: L.find((e) => e.extentions?.da_blocks)?.extentions.da_blocks.blocks.length ?? 0, toggles: L.find((e) => e.extentions?.da_blocks)?.extentions.da_blocks.toggles.length ?? 0, lua: (c.triggerscript ?? []).map((t) => t.comment), regex: (c.customscript ?? []).length, sd: !!c.extentions?.dusk_sdstudio?.z, budget: c.loreSettings?.tokenBudget, first: (c.firstMessage ?? "").includes("lamp-card"), bg: (c.backgroundHTML ?? "").includes("lamp-hud"), vars: c.defaultVariables }; }, n0), 15000);
  ok("charx 다시 가져오기: Dusk 데이터 보존", back && back.lore === data.globalLore.length && back.folders === 18 && back.persons === 16 && back.regions === 5 && back.rels === 7 && back.attach >= 7 && back.blocks === 7 && back.toggles === 2 && back.lua.includes("등불 기록(Lua)") && back.first && back.bg && back.sd && back.budget === 6000, back);
  console.log("  · 가져온 봇:", JSON.stringify(back));
  await closeDialogs();
  // ③ 지도
  await p.evaluate(() => { __dusk.S.view = "map"; __dusk.draw(); }); await sleep(2500);
  const map = await p.evaluate(() => ({ nodes: document.querySelectorAll(".nd").length, groups: document.querySelectorAll(".grp, .fold, [data-fid]").length, wires: document.querySelectorAll(".wires path, .wires line, .wires .w").length, text: document.querySelector(".board")?.innerText?.slice(0, 200) }));
  ok(`지도: 노드 ${map.nodes}개 · 선 ${map.wires}개`, map.nodes >= 100 && map.wires > 10, map);
  await shot("sample-map");
  // 모순 검사 (앱 숫자 검사 + 가짜 AI '없음')
  const lc = p.getByRole("button", { name: "모순 검사" }); ok("모순 검사 버튼", await until(() => lc.count(), 5000));
  await lc.first().click(); ok("모순 검사 결과 창", await until(() => p.locator("dialog.lcheck[open]").count(), 30000), await p.locator("#toasts").innerText().catch(() => ""));
  console.log("  · 모순 검사:", (await p.locator("dialog.lcheck").innerText().catch(() => "")).replace(/\n+/g, " | ").slice(0, 300));
  await shot("sample-lorecheck"); await p.keyboard.press("Escape"); await sleep(300);
  // 미리보기: 리스 화면(첫 메시지·상태창 HTML/CSS) → AI가 받는 글
  await btn("미리보기").click(); await sleep(1500);
  const pvHtml = () => p.evaluate(() => [...document.querySelectorAll(".pv *")].filter((e) => e.shadowRoot).map((e) => e.shadowRoot.innerHTML).join("\n"));
  ok("미리보기 화면: 첫 메시지 카드(HTML/CSS)", await until(async () => (await pvHtml()).includes("lamp-card"), 10000), (await pvHtml()).slice(0, 300));
  ok("미리보기 화면: 상태창(배경 HTML, 변수·토글)", await until(async () => /lamp-hud[\s\S]*안개/.test(await pvHtml()), 5000), (await pvHtml()).match(/risu-bg[\s\S]{0,400}/)?.[0] ?? "배경 없음");
  await shot("sample-preview");
  await p.locator(".pv").getByRole("button", { name: "AI가 받는 글" }).click(); await sleep(800);
  await p.getByLabel("AI가 받는 글 문장").fill("세린, 안개 종이 울리는데 은방울이 또 나타났어요. 렌즈 방에 가 봐야 해요?");
  const ai = await until(() => p.evaluate(() => { const t = document.querySelector(".pv")?.innerText ?? ""; const m = /켜진 설정 (\d+)개/.exec(t); return m && Number(m[1]) > 0 ? { n: Number(m[1]), chips: [...document.querySelectorAll(".pv .aichips button")].map((b) => b.innerText).slice(0, 30) } : null; }), 25000);
  ok(`AI가 받는 글: 요청 조립·켜진 설정 ${ai?.n ?? 0}개 표시`, !!ai, await p.evaluate(() => document.querySelector(".pv")?.innerText?.slice(0, 500)));
  const aiText = await p.evaluate(() => document.querySelector(".pv .aiflow")?.innerText ?? "");
  console.log(`  · 참고: 미리보기 조립 글 ${aiText.length}자, 인물 정보 글 ${/인물 정보/.test(aiText) ? "있음" : "없음"} (Dusk 규칙 항목은 Lua가 켜서 미리보기에 안 보일 수 있음)`);
  await shot("sample-ai");
  // 시험 대화: 실제 요청에 Dusk 규칙으로 켜진 인물 정보·속성·관계·지역이 들어가는지
  await btn("미리보기").click().catch(() => {}); await btn("시험").click(); await sleep(800);
  const g0 = got.length; await p.getByLabel("봇에게 말 걸기").fill("세린, 안개 종이 울려요. 렌즈 방에 같이 가요."); await p.getByLabel("봇에게 말 걸기").press("Enter");
  const req = await until(async () => (got.length > g0 ? got.slice(g0).find((b) => b.includes("세린")) : null), 30000);
  const reqText = req ? JSON.parse(req).messages.map((m) => m.content).join("\n") : "";
  ok("시험 대화 요청: 세린 인물 정보", reqText.includes("[세린 — 인물 정보"), reqText.slice(0, 300));
  ok("시험 대화 요청: 붙은 속성(은등)·관계·현재 위치", reqText.includes("세린의 속성") && reqText.includes("은등") && reqText.includes("[관계 — 노아]") && reqText.includes("[현재 위치 — 등불섬"), reqText.slice(0, 300));
  ok("시험 대화 요청: 숨은 속성은 조건 전엔 안 보임", !reqText.includes("[관계 — 은방울]") && !reqText.includes("리아"));
  ok("시험 대화 요청: 렌즈 방 규칙(단어+함께 켜짐)·조합 규약(함께 켜짐)", reqText.includes("렌즈 방에는 수석과 정비공만") , reqText.length);
  ok("시험 대화 요청: 늘 켜지는 시스템·세계관 개요", reqText.includes("[안개+3]") && reqText.includes("등불섬 군도") && reqText.includes("진상은 단서로만"));
  console.log(`  · 요청 글 ${reqText.length}자`);
  await shot("sample-chat");
  // JSON 내보낸 것도 가져와지는지
  const n1 = await p.evaluate(() => duskEngine.DBState.db.characters.length);
  const [fc2] = await Promise.all([p.waitForEvent("filechooser"), (async () => { await btn("홈").click(); await btn("파일 가져오기").click(); })()]); await fc2.setFiles(outs.json);
  await until(async () => (await p.evaluate((n) => duskEngine.DBState.db.characters.length > n, n1)) || (await p.locator("dialog button", { hasText: "새로 추가" }).count()) > 0, 15000);
  if (!(await p.evaluate((n) => duskEngine.DBState.db.characters.length > n, n1))) await p.locator("dialog button", { hasText: "새로 추가" }).first().click().catch(() => {});
  ok("JSON 다시 가져오기", await until(() => p.evaluate((n) => { const c = duskEngine.DBState.db.characters; return c.length > n && c.at(-1).globalLore?.length > 100; }, n1), 15000), await p.evaluate(() => duskEngine.DBState.db.characters.map((c) => [c.name, c.globalLore?.length])));
} catch (e) { bad++; console.log("✘ 오류", e.message.split("\n")[0]); await shot("sample-error").catch(() => {}); }
ok("화면 오류 없음", !errs.length, errs.join(" ## "));
await app.close().catch(() => {}); srv.close(); fs.rmSync(dd, { recursive: true, force: true });
console.log(bad ? `${bad}개 실패` : "모두 통과"); process.exit(bad ? 1 : 0);
