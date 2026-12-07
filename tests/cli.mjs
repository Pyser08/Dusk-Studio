// 구독 CLI 연결: 가짜 claude로 설정 → 연결 시험 → AI 수정안(말 + 변경점) → 시험 대화까지 CLI를 거치는지
import { createRequire } from "node:module"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const { _electron } = createRequire("/opt/npm-tools/node_modules/")("playwright");
const root = path.resolve(import.meta.dirname, ".."), dd = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-cli-")), bin = createRequire(import.meta.url)("electron"), log = path.join(dd, "fake.log");
let bad = 0; const ok = (n, c, x = "") => { if (!c) bad++; console.log((c ? "✔ " : "✘ ") + n + (c ? "" : " → " + String(x).slice(0, 600))); };
const calls = () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const until = async (f, ms = 20000) => { const end = Date.now() + ms; for (;;) { const v = await f().catch(() => null); if (v) return v; if (Date.now() > end) return null; await new Promise((r) => setTimeout(r, 200)); } };
const app = await _electron.launch({ executablePath: bin, args: [root], env: { ...process.env, DUSK_DATA: dd, DUSK_COMFY_NO_AUTOSTART: "1", DUSK_NO_TOUR: "1", DUSK_CLAUDE_BIN: path.join(root, "tests/fake/claude.mjs"), DUSK_FAKE_LOG: log } });
const p = await app.firstWindow(); p.setDefaultTimeout(10000);
try {
  await p.waitForFunction(() => globalThis.__duskReady, null, { timeout: 40000 });
  await p.getByRole("button", { name: "AI 연결하기" }).click();
  await p.locator(".setpage").getByRole("button", { name: "+ 연결 추가" }).click();
  await p.locator(".menu").getByRole("menuitem", { name: "Claude Code (구독)" }).click();
  ok("CLI 찾음·버전 표시", await until(() => p.locator(".setpage").innerText().then((t) => t.includes("9.9.9"))), await p.locator(".setpage").innerText());
  await p.locator(".setpage").getByRole("button", { name: "연결 시험" }).click();
  ok("연결 시험 → CLI 답", await until(() => p.locator(".setpage").innerText().then((t) => t.includes("답: 연결됨"))), await p.locator(".setpage").innerText());
  await p.locator(".setpage").getByRole("button", { name: "메인·보조 모델" }).click();
  await p.locator(".setpage").getByRole("button", { name: "sonnet", exact: true }).first().click();
  await p.locator(".setpage").getByRole("button", { name: "닫기" }).click();
  ok("홈에 연결 표시", (await p.locator(".aistat").innerText()).includes("sonnet"), await p.locator(".aistat").innerText());
  await p.evaluate(() => { const c = duskEngine.createBlankChar(); c.name = "CLI 봇"; c.firstMessage = "안녕"; c.chats[0].fmIndex = -1; c.globalLore = [{ key: "성당", comment: "성당", content: "성당 원본", mode: "normal", insertorder: 100, alwaysActive: false, secondkey: "", selective: false }]; duskEngine.DBState.db.characters.push(c); __dusk.S.view = "cards"; __dusk.draw(); });
  await p.locator(".tile").filter({ hasText: "CLI 봇" }).click(); await p.locator(".cd").filter({ hasText: "성당" }).first().click();
  ok("입력줄에 모델·노력 고르기", await p.locator(".cmp .mdl select").count() === 2 && (await p.locator(".cmp select[aria-label=모델]").inputValue()) === "sonnet");
  await p.locator(".cmp select[aria-label=노력]").selectOption("high"); await p.locator(".cmp select[aria-label=모델]").selectOption("opus"); if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, "cli-bar.png") });
  await p.getByLabel("AI에게 시키기").fill("성당 고쳐 줘"); await p.getByLabel("AI에게 시키기").press("Enter");
  ok("AI 수정안: CLI의 말 + 변경점", await until(async () => (await p.locator(".talk .tb").innerText()).includes("CLI가 성당을 고쳤어요") && (await p.locator(".talk .dl.add").count()) > 0, 30000), await p.locator(".talk").innerText().catch(() => ""));
  const c1 = calls().find((c) => c.input.includes("성당 고쳐 줘") || (c.args.join(" ").includes("성당 고쳐 줘")));
  ok("CLI 실행 인자: -p·도구 끔·모델·시스템 프롬프트", c1 && c1.args.includes("-p") && c1.args[c1.args.indexOf("--tools") + 1] === "" && c1.args[c1.args.indexOf("--model") + 1] === "opus" && c1.args[c1.args.indexOf("--effort") + 1] === "high" && c1.args.includes("--system-prompt"), JSON.stringify(c1?.args?.filter((a) => a.length < 40)));
  await p.locator(".talk").getByRole("button", { name: "적용", exact: true }).click();
  ok("적용", await until(() => p.evaluate(() => duskEngine.DBState.db.characters.at(-1).globalLore[0].content === "고친 성당 CLI")));
  await p.keyboard.press("Escape"); if (!(await p.locator(".test").isVisible())) await p.locator("#app").getByRole("button", { name: "시험", exact: true }).first().click();
  const n0 = calls().length; await p.getByLabel("봇에게 말 걸기").fill("안녕?"); await p.getByLabel("봇에게 말 걸기").press("Enter");
  ok("시험 대화도 CLI로", await until(() => p.locator(".test .msg").last().innerText().then((t) => t.includes("시험 응답이에요")), 30000), await p.locator(".test").innerText().catch(() => ""));
  ok("시험 대화 요청이 CLI를 거침", calls().length > n0);
} catch (e) { bad++; console.log("✘ 오류", e.message); } finally { await app.close(); }
if (bad) { console.log(bad + "개 실패"); process.exit(1); } else console.log("CLI 연결 시험 통과");
