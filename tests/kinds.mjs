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
const db = (f) => p.evaluate(f);
const shot = async (n) => shots && p.screenshot({ path: path.join(shots, n + ".png") });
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
  await btn("홈").click();
  // 페르소나: AI로 채우기
  await btn("페르소나").click();
  answer = "### Basic Info\n* Name: Mira\n* Age: 27\n* Sex: female\n### Personality\n* Core traits: blunt, kind underneath";
  ok("페르소나에는 SD 탭 없음", await p.locator(".stab.sd").isHidden());
  await p.getByLabel("페르소나 콘셉트").fill("무뚝뚝한 우편배달부"); const n0 = got.length; await btn("AI로 채우기").click();
  ok("페르소나 AI로 채우기", await until(() => db(() => { const t = duskEngine.DBState.db.personas.at(-1).personaPrompt; return t.includes("* Name: Mira") && t.includes("* Sex: female") && t.includes("* Core traits: blunt"); })), await db(() => duskEngine.DBState.db.personas.at(-1).personaPrompt));
  ok("페르소나 요청에 콘셉트", got.slice(n0).some((b) => b.includes("우편배달부")));
  await p.locator("header").getByRole("button", { name: "더 보기" }).click();
  ok("페르소나 더 보기에 봇 내보내기 없음", !(await p.locator(".menu").innerText()).includes("charx"), await p.locator(".menu").innerText()); await p.keyboard.press("Escape");
  await shot("kinds-persona");
  await btn("홈").click();
  // 플러그인
  await btn("플러그인").click();
  ok("플러그인 검사 통과", await until(() => p.locator(".pl-check").innerText().then((t) => t.includes("검사 통과"))), await p.locator(".pl-check").innerText().catch(() => ""));
  ok("플러그인 코드 칸이 안 잘림", await p.locator(".pl-code").evaluate((e) => e.getBoundingClientRect().height >= 400 && getComputedStyle(e.parentElement).overflow === "visible"));
  await shot("kinds-plugin");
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
