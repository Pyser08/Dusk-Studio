// 모듈·페르소나·플러그인 e2e (DUSK_ALL 없이 기본으로 켜져 있어야 한다)
//   모듈: 홈에서 ‘모듈’ 고르고 말로 만들기 → 모듈에 로어북이 들어감 → 시험 봇에 켜면 미리보기 ‘AI가 받는 글’에 보임
//   페르소나: ‘AI로 채우기’ → 양식 칸이 채워짐 / 플러그인: 화면·검사·더 보기 메뉴 / ⌘K에 세 종류가 다 나옴
import { createRequire } from "node:module"; import fs from "node:fs"; import http from "node:http"; import os from "node:os"; import path from "node:path";
const R = createRequire(import.meta.url); let pw; try { pw = R("playwright"); } catch { pw = createRequire("/opt/npm-tools/node_modules/")("playwright"); }
const root = path.resolve(import.meta.dirname, ".."), dd = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-kinds-")), shots = process.env.SHOTS;
let bad = 0, answer = ""; const got = [];
const ok = (n, c, x = "") => { if (!c) bad++; console.log((c ? "✔ " : "✘ ") + n + (c ? "" : " → " + (typeof x === "string" ? x : JSON.stringify(x) ?? "").slice(0, 600))); };
const srv = http.createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { got.push(b); const sse = /"stream":\s*true/.test(b); r.setHeader("content-type", sse ? "text/event-stream" : "application/json"); r.end(sse ? "data: " + JSON.stringify({ choices: [{ index: 0, delta: { content: answer } }] }) + "\n\ndata: [DONE]\n\n" : JSON.stringify({ choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: answer } }] })); }); });
await new Promise((r) => srv.listen(0, "127.0.0.1", r)); const llm = `http://127.0.0.1:${srv.address().port}/v1`;
const until = async (f, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await f().catch(() => null); if (v) return v; if (Date.now() > end) return null; await new Promise((r) => setTimeout(r, 200)); } };
const env = { ...process.env, DUSK_DATA: dd, DUSK_COMFY_NO_AUTOSTART: "1", DUSK_NO_TOUR: "1", DUSK_BARE_BOT: "1" }; delete env.DUSK_ALL;
const app = await pw._electron.launch({ executablePath: R("electron"), args: [root], env, timeout: 60000 });
const errs = []; let p;
const btn = (t, where = "#app") => p.locator(where).getByRole("button", { name: t, exact: true }).first();
const db = (f, arg) => p.evaluate(f, arg);
const shot = async (n) => shots && (await p.evaluate(() => document.getElementById("toasts")?.replaceChildren()), await p.screenshot({ path: path.join(shots, n + ".png") }));
try {
  p = await app.firstWindow(); p.setDefaultTimeout(10000); p.on("pageerror", (e) => errs.push(e.message)); await p.setViewportSize({ width: 1400, height: 880 });
  await until(() => p.evaluate(() => !!globalThis.__duskReady), 40000);
  ok("홈에 빈 모듈·페르소나·플러그인 (DUSK_ALL 없이)", (await btn("빈 모듈").count()) && (await btn("페르소나").count()) && (await btn("플러그인").count()));
  await btn("AI 연결하기").click(); await p.locator(".setpage").getByRole("button", { name: "+ 연결 추가" }).click(); await p.locator(".menu").getByRole("menuitem", { name: "직접 입력(OpenAI 호환)" }).click();
  await p.getByLabel("주소").fill(llm); await p.getByLabel("API 키").fill("sk-test"); await p.locator(".sp-nav").getByRole("button", { name: "메인·보조 모델" }).click(); await p.getByLabel("메인 모델 모델").fill("fake"); await p.locator(".setpage").getByRole("button", { name: "닫기" }).click();
  await db(() => { duskEngine.DBState.db.maxContext = 32000; });
  // 시험 봇 하나
  await btn("빈 봇").click(); await btn("홈").click();
  // 모듈: 말로 만들기
  answer = JSON.stringify({ schemaVersion: 1, task: "workshop", data: { reply: "날씨 모듈을 만들었어요.", changes: [{ task: "lorebook", data: { upsert: [{ ref: null, entry: { comment: "날씨 규칙", key: "비, 날씨", content: "WEATHER_RULE" } }], remove: [] } }] } });
  await p.locator(".seg.kind").getByRole("button", { name: "모듈" }).click(); await p.getByLabel("만들고 싶은 것").fill("날씨 시스템 모듈"); await p.getByLabel("만들고 싶은 것").press("Enter");
  ok("모듈 종류로 말로 만들기 → 새 모듈", await until(() => db(() => duskEngine.DBState.db.modules?.length === 1)), await db(() => duskEngine.DBState.db.modules?.map((m) => m.name)));
  ok("요청에 모듈이라고 알림", await until(async () => got.some((b) => /모듈/.test(b))));
  await until(() => p.locator(".talk").getByRole("button", { name: "적용", exact: true }).count());
  await p.locator(".talk").getByRole("button", { name: "적용", exact: true }).first().click();
  ok("수정안 적용 → 모듈 로어북", await until(() => db(() => duskEngine.DBState.db.modules[0].lorebook?.some((l) => l.comment === "날씨 규칙"))), await db(() => duskEngine.DBState.db.modules[0].lorebook));
  ok("봇에는 안 들어감", await db(() => !duskEngine.DBState.db.characters[0].globalLore?.some((l) => l.comment === "날씨 규칙")));
  await shot("kinds-module"); await p.locator(".dock").getByRole("button", { name: "대화 닫기" }).click().catch(() => {});
  // 미리보기: 켜기 전엔 안내, 켜면 시험 봇으로
  await p.getByRole("button", { name: "미리보기", exact: true }).first().click(); await p.locator(".pvh").getByRole("button", { name: "AI가 받는 글" }).click();
  ok("모듈 미리보기: 켜기 전 안내", await until(() => p.locator(".pv").innerText().then((t) => t.includes("시험 봇에 켜"))), await p.locator(".pv").innerText().catch(() => ""));
  await p.locator(".pv").getByRole("button", { name: "모든 봇에서 켜기" }).click(); ok("미리보기에서 모듈 켜기", await until(() => db(() => duskEngine.DBState.db.enabledModules?.includes(duskEngine.DBState.db.modules[0].id))));
  await p.getByLabel("AI가 받는 글 문장").fill("비가 온다");
  ok("모듈 켜면 AI가 받는 글에 모듈 로어북", await until(() => p.locator(".pv").innerText().then((t) => t.includes("WEATHER_RULE") && t.includes("날씨 규칙"))), await p.locator(".pv").innerText().catch(() => ""));
  await shot("kinds-module-pv");
  await p.locator(".pvh button[aria-label='미리보기 닫기']").click(); ok("미리보기 닫힘", await until(() => p.locator(".pvh").isHidden()));
  // 모듈 지도: 시험 문장이 켜져 있고, 넣으면 모듈 로어북에 불
  const probe = p.getByLabel("지도 시험 문장");
  ok("모듈 지도 시험 문장 켜짐(모듈이 켜진 시험 봇)", await probe.isEnabled());
  await probe.fill("비가 와"); ok("모듈 지도 시험 문장 → 불 켜짐", await until(() => p.locator(".mapbar").innerText().then((t) => t.includes("1개 켜짐"))), await p.locator(".mapbar").innerText());
  await probe.fill("");
  // 모듈 꾸러미: 기본 변수가 없으니 시작값은 '처음 값 넣기' 블럭으로
  await p.getByRole("button", { name: "+ 꾸러미" }).click(); await p.locator(".menu").getByRole("menuitem", { name: "상태 태그" }).click(); await p.locator("dialog[open]").getByRole("button", { name: "넣기" }).click();
  const mb = () => db(() => { const m = duskEngine.DBState.db.modules[0]; return { blocks: m.lorebook.find((e) => e.extentions?.da_blocks)?.extentions.da_blocks.blocks ?? [], dv: m.defaultVariables, trig: JSON.stringify(m.trigger) }; });
  ok("모듈 꾸러미 시작값 → 처음 값 블럭(맨 앞)", await until(async () => { const r = await mb(); return r.blocks[0]?.name === "처음 값 넣기" && r.blocks[0].do.some((d) => d.t === "set" && d.op === "=") && r.dv === undefined; }), await mb());
  ok("처음 값 블럭이 Lua로 들어감", await until(async () => (await mb()).trig.includes("da_init_status")), (await mb()).trig.slice(0, 300));
  // 토글을 블럭에 붙이기: 토글 줄을 끌어 블럭 줄에 놓기 → 칩, ×로 떼기
  await p.getByRole("button", { name: "+ 자동 규칙" }).click(); await p.locator(".menu").getByRole("menuitem").first().click();
  await p.keyboard.press("Escape"); await p.mouse.click(1000, 300);   // 옆 패널 닫고 빈 곳: 고른 블럭 풀기
  await p.locator(".bpal .pi").filter({ hasText: "토글 만들기 (켜기/끄기)" }).first().click();
  await p.locator("dialog[open] input").fill("날씨 보기"); await p.locator("dialog[open]").getByRole("button", { name: "확인" }).click();
  ok("토글 만들기", await until(() => p.locator(".rowb.tgr").count()), await p.locator(".bpal").innerText());
  await p.keyboard.press("Escape"); await p.mouse.click(1000, 300); await p.getByRole("button", { name: "전체 보기" }).click(); await p.waitForTimeout(400);
  const tgt = p.locator(".rowb[data-id^='b:']").filter({ hasNotText: "처음 값" }).first(), bid = (await tgt.getAttribute("data-id")).slice(2);
  for (let i = 0; i < 4 && !((await p.locator(".rowb.tgr").first().isVisible()) && (await tgt.isVisible())); i++) { await p.getByRole("button", { name: "확대" }).click(); await p.waitForTimeout(300); }   // 많이 줄이면 줄 내용이 숨는다
  { const a = await p.locator(".rowb.tgr").first().boundingBox(), b = await tgt.boundingBox(); await p.mouse.move(a.x + 20, a.y + 10); await p.mouse.down(); await p.mouse.move(a.x + 60, a.y + 30, { steps: 5 }); await p.mouse.move(b.x + 40, b.y + 8, { steps: 10 }); await p.mouse.up(); }
  const ifOf = () => db((id) => duskEngine.DBState.db.modules[0].lorebook.find((e) => e.extentions?.da_blocks).extentions.da_blocks.blocks.find((b) => b.id === id)?.if, bid);
  ok("토글 끌어 붙이기 → 조건", await until(async () => (await ifOf())?.list?.[0]?.t === "toggle"), await ifOf());
  ok("붙은 토글이 칩으로", await until(() => p.locator(`.rowb[data-id='b:${bid}'] .tchip`).count()));
  ok("토글 줄에 붙은 블럭 수", (await p.locator(".rowb.tgr .tuse").innerText()).includes("1"));
  await shot("kinds-toggle");
  ok("블럭 색(무엇을 하나) + 범례", (await p.locator(".rowb[class*='bk-']").count()) > 0 && (await p.locator(".legend .bkdot").count()) > 0);
  { for (let i = 0; i < 4; i++) await p.getByRole("button", { name: "축소" }).click(); const bg = await p.locator(`.rowb[data-id='b:${bid}']`).evaluate((e) => [e.closest(".map").classList.contains("far"), getComputedStyle(e).backgroundColor, getComputedStyle(e.querySelector("span") ?? e).display]);
    ok("줄이면 블럭이 색 칸으로", bg[0] && bg[1] !== "rgba(0, 0, 0, 0)" && bg[2] === "none", bg); for (let i = 0; i < 4; i++) await p.getByRole("button", { name: "확대" }).click(); }
  // 줌을 되돌린 뒤 줄이 화면 밖일 수 있어 보이는지와 상관없이 누른다(여기선 떼기 동작만 본다)
  await until(() => p.locator(".map").evaluate((e) => !e.classList.contains("far")));
  await p.locator(`.rowb[data-id='b:${bid}'] .tchip .tx`).evaluate((e) => e.click());
  ok("× 로 토글 떼기", await until(async () => !(await ifOf())?.list?.some((c) => c.t === "toggle")), await ifOf());
  await btn("홈").click();
  // 페르소나: AI로 채우기
  await btn("페르소나").click();
  answer = "### Basic Info\n* Name: Mira\n* Age: 27\n* Sex: female\n### Personality\n* Core traits: blunt, kind underneath";
  ok("페르소나에는 SD 탭 없음", await p.locator(".stab.sd").isHidden());
  await p.getByLabel("페르소나 콘셉트").fill("무뚝뚝한 우편배달부"); const n0 = got.length; await btn("AI로 채우기").click();
  ok("페르소나 AI로 채우기", await until(() => db(() => { const t = duskEngine.DBState.db.personas.at(-1).personaPrompt; return t.includes("* Name: Mira") && t.includes("* Sex: female") && t.includes("* Core traits: blunt"); })), await db(() => duskEngine.DBState.db.personas.at(-1).personaPrompt));
  ok("페르소나 요청에 콘셉트", got.slice(n0).some((b) => b.includes("우편배달부")));
  const PT = () => db(() => duskEngine.DBState.db.personas.at(-1).personaPrompt);
  // 지도(기본 보기)
  ok("페르소나는 지도로 열림 + 섹션 노드", (await p.locator(".pm-map").count()) === 1 && (await p.locator(".pm-s").count()) >= 8, await p.locator(".pm-s").count());
  ok("노드에 채운 칸 수·요약", /3\/6/.test(await p.locator(".pm-s[data-key='Basic Info']").innerText()) && (await p.locator(".pm-s[data-key='Basic Info'] .pm-sum").innerText()).includes("Mira"), await p.locator(".pm-s[data-key='Basic Info']").innerText());
  ok("빈 섹션은 흐리게", (await p.locator(".pm-s.pm-empty").count()) > 0);
  await btn("성향 열기").click();
  { const tr = p.getByRole("slider", { name: "다정함" }); await tr.focus(); for (let i = 0; i < 8; i++) await p.keyboard.press("ArrowRight");
    ok("성향 막대 → 성격 칸 끝 한 줄", await until(() => PT().then((t) => /\* Tendencies: .*다정함/.test(t))), await PT()); }
  ok("성향 노드에 바로 반영", (await p.locator(".pm-s[data-key='__tend'] .pm-sum").innerText()).includes("다정함"));
  await btn("기본 정보 열기").click();
  ok("노드 → 패널에 그 카드", (await p.locator(".pm-panel .pa-card").count()) === 1 && (await p.locator(".pm-panel").innerText()).includes("기본 정보"));
  await p.locator(".pm-panel").getByRole("button", { name: "여성" }).click();
  ok("성별 빠른 선택", await until(() => PT().then((t) => t.includes("* Sex: 여성"))));
  await p.evaluate(() => document.activeElement?.blur()); await shot("kinds-persona-map");
  await p.getByLabel("기본 정보 글에 넣기").uncheck();
  ok("섹션 끄기 → 글에서 빠짐", await until(() => PT().then((t) => !t.includes("* Name: Mira") && t.includes("* Core traits: blunt"))), await PT());
  ok("꺼진 노드 표시", (await p.locator(".pm-s.pm-off[data-key='Basic Info']").count()) === 1);
  await p.getByLabel("기본 정보 글에 넣기").check();
  ok("다시 켜면 값 그대로", await until(() => PT().then((t) => t.includes("* Name: Mira") && t.includes("* Sex: 여성"))), await PT());
  { for (let i = 0; i < 5; i++) await p.locator(".pm-left").getByRole("button", { name: "축소" }).click();
    const st = await p.locator(".pm-s[data-key='Basic Info']").evaluate((e) => [e.closest(".pm-map").classList.contains("far"), getComputedStyle(e).backgroundColor, getComputedStyle(e.querySelector(".pm-far")).display]);
    ok("줄이면 섹션이 색 칸으로", st[0] && st[1] !== "rgb(255, 255, 255)" && st[2] === "block", st); await p.locator(".pm-left").getByRole("button", { name: "전체 보기" }).click(); }
  // 카드 보기로 바꾸면 기억
  await p.locator(".pmwrap .seg").getByRole("button", { name: "카드" }).click();
  ok("카드 보기 + 채운 칸 수", (await p.locator(".pa-cards .pa-card").count()) >= 6 && /채운 칸 [1-9]/.test(await p.locator(".pa-meter").innerText()), await p.locator(".pa-meter").innerText());
  await p.locator(".pa-card .pg-grid").evaluate((e) => { document.activeElement?.blur(); e.closest(".pa-card").scrollIntoView({ block: "center" }); }); await shot("kinds-persona-gauge");
  await p.locator(".board").evaluate((e) => (e.scrollTop = 0));
  await p.locator("header").getByRole("button", { name: "더 보기" }).click();
  ok("페르소나 더 보기에 봇 내보내기 없음", !(await p.locator(".menu").innerText()).includes("charx"), await p.locator(".menu").innerText()); await p.keyboard.press("Escape");
  await shot("kinds-persona");
  await btn("홈").click(); await p.locator(".tiles .tile.per").last().click();
  ok("마지막 보기(카드) 기억", await until(() => p.locator(".pa-cards").count()), await p.locator(".board").innerText().then((t) => t.slice(0, 200)));
  await btn("홈").click();
  // 플러그인
  await btn("플러그인").click();
  ok("플러그인 검사 통과", await until(() => p.locator(".pl-check").innerText().then((t) => t.includes("검사 통과"))), await p.locator(".pl-check").innerText().catch(() => ""));
  // 코드 구조 지도(기본 보기)
  const N = (id) => p.locator(`.plm-n[data-id='${id}']`), selLine = () => p.locator(".pl-code").evaluate((e) => { const v = e.value, a = e.selectionStart, s0 = v.lastIndexOf("\n", a - 1) + 1, e0 = v.indexOf("\n", a); return v.slice(0, a).split("\n").length + "|" + v.slice(s0, e0 < 0 ? v.length : e0); }); // 커서가 있는 줄
  ok("플러그인은 지도로 열림", (await p.locator(".plm").count()) === 1 && (await N("top").count()) === 1);
  ok("훅·함수·API 노드", (await p.locator(".plm-n[data-id^='hook:']").innerText()).includes("Dusk 연동 등록") && (await N("fn:loadSettings").count()) === 1 && (await N("api:storage").count()) === 1);
  ok("관계 선", (await p.locator(".plm-e").count()) >= 5 && (await p.locator(".plm-e[data-from='hook:0'][data-to='fn:loadSettings']").count()) === 1);
  await btn("loadSettings 코드로 가기").click();
  ok("노드 → 그 줄로", (await selLine()).includes("async function loadSettings"), await selLine());
  ok("이어진 것만 또렷하게", (await p.locator(".plm-n.dim").count()) > 0 && (await N("fn:loadSettings").getAttribute("class")).includes("sel"));
  { await btn("저장소 코드로 가기").click(); const a = await selLine(); await btn("저장소 코드로 가기").click(); const b = await selLine(); ok("API는 누를 때마다 다음 쓰는 곳", a !== b && a.includes("pluginStorage") && b.includes("pluginStorage"), [a, b]); }
  const orig = await p.locator(".pl-code").inputValue();
  await p.locator(".pl-code").fill(orig + "\n//@arg lang string\nconst tr = async (body) => { const l = await risu.getArgument('my_plugin::lang'); return fixUp(body, l); };\nfunction fixUp(b) { return b; }\nrisu.addRisuReplacer('beforeRequest', tr);\nrisu.addRisuScriptHandler('display', (t) => fixUp(t));\n");
  ok("코드를 고치면 지도도", await until(() => p.locator(".plm-n[data-id^='hook:']").allInnerTexts().then((t) => t.join().includes("보내기 전 바꾸기") && t.join().includes("스크립트 · 화면"))));
  ok("설정 인자·호출 선", (await N("arg:lang").count()) === 1 && (await p.locator(".plm-e[data-from='arg:lang'][data-to='fn:tr']").count()) === 1 && (await p.locator(".plm-e[data-from='fn:tr'][data-to='fn:fixUp']").count()) === 1);
  await p.locator(".plm-n", { hasText: "보내기 전 바꾸기" }).locator(".pm-hit").click();
  ok("훅 → 등록한 줄로", (await selLine()).includes("addRisuReplacer"), await selLine());
  await shot("kinds-plugin-map");
  await p.locator(".pl-code").fill(orig + "\nfunction broken() {\n  const s = 1;\n");
  ok("안 읽히는 코드 → 알림 + 읽은 만큼", await until(() => p.locator(".plm-err").isVisible()) && (await p.locator(".plm-err").innerText()).includes("닫히지 않았어요") && (await N("fn:loadSettings").count()) === 1, await p.locator(".plm-err").innerText().catch(() => ""));
  // 전체 테스트(느릴 때)에서 한 번 안 먹은 적이 있어 3초 뒤 한 번 더 눌러 본다
  for (let k = 0; k < 2 && !(await selLine()).includes("function broken"); k++) { await p.locator(".plm-err").getByRole("button", { name: "그 줄로" }).click(); await until(() => selLine().then((t) => t.includes("function broken")), 3000); }
  ok("알림 → 그 줄로", await until(() => selLine().then((t) => t.includes("function broken"))), [await selLine(), await p.locator(".plm-err").innerText(), await p.locator(".pl-code").count(), await p.evaluate(() => document.activeElement?.outerHTML.slice(0, 80))]);
  await p.locator(".pl-code").fill(orig);
  ok("고치면 알림 사라짐", await until(() => p.locator(".plm-err").isHidden()));
  ok("저장은 코드 그대로", (await db(() => duskEngine.DBState.db.plugins.at(-1).script)) === orig);
  { for (let i = 0; i < 5; i++) await p.locator(".pm-left").getByRole("button", { name: "축소" }).click();
    const st = await N("fn:loadSettings").evaluate((e) => [e.closest(".pm-map").classList.contains("far"), getComputedStyle(e.querySelector(".pm-far")).display]);
    ok("줄이면 색 칸", st[0] && st[1] === "block", st); }
  await p.locator(".plwrap .seg").getByRole("button", { name: "코드" }).click();
  ok("플러그인 코드 칸이 안 잘림", await p.locator(".pl-code").evaluate((e) => e.getBoundingClientRect().height >= 400 && getComputedStyle(e.parentElement).overflow === "visible"));
  await shot("kinds-plugin");
  await btn("홈").click(); await p.locator(".tiles .tile", { hasText: "내 플러그인" }).first().click();
  ok("플러그인 마지막 보기(코드) 기억", await until(() => p.locator(".pl-title").count()));
  // ⌘K: 세 종류가 다 나오고, 플러그인 화면에선 봇 전용 명령이 없다
  await p.keyboard.press("ControlOrMeta+k"); await p.locator(".pal input").fill("");
  const pal = await p.locator(".pal").innerText();
  ok("⌘K에 모듈·페르소나·플러그인", ["새 모듈", "새 페르소나", "내 플러그인"].every((x) => pal.includes(x)) && !pal.includes("로어북 추가"), pal);
  await p.keyboard.press("Escape");
  await btn("홈").click(); await p.locator(".shelf .seg").getByRole("button", { name: "페르소나" }).click();
  ok("홈 거르기: 페르소나만", (await p.locator(".tiles .tile").count()) === (await db(() => duskEngine.DBState.db.personas.length)) && (await p.locator(".tiles .tile.per").count()) > 0);
  ok("페이지 오류 없음", errs.length === 0, errs);
} catch (e) { bad++; console.log("✘ 예외", e?.stack ?? e); await shot("kinds-fail"); }
await app.close().catch(() => {}); srv.close();
console.log(bad ? `\n${bad}개 실패` : "\n모두 통과"); process.exit(bad ? 1 : 0);
