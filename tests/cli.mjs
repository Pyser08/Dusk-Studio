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
  ok("입력줄에 모델·노력 고르기", await p.locator(".dock:not(.pdock) .mdl select").count() === 2 && (await p.locator(".dock:not(.pdock) .cmp select[aria-label=모델]").inputValue()) === "sonnet");
  await p.locator(".dock:not(.pdock) .cmp select[aria-label=노력]").selectOption("high"); await p.locator(".dock:not(.pdock) .cmp select[aria-label=모델]").selectOption("opus"); if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, "cli-bar.png") });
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
  // 스트리밍: 시험 대화는 쓰는 동안 글이 자란다
  const grows = async (read, ms = 15000) => { const l = []; const end = Date.now() + ms; while (Date.now() < end) { const n = await read().catch(() => 0); if (n && n !== l.at(-1)) l.push(n); if (l.length >= 3) break; await new Promise((r) => setTimeout(r, 40)); } return l; };
  await p.waitForFunction(() => !__dusk.S.busy); await p.getByLabel("봇에게 말 걸기").fill("길게 말해 줘"); await p.getByLabel("봇에게 말 걸기").press("Enter");
  { const l = await grows(() => p.evaluate(() => document.querySelector(".risuhost").shadowRoot.querySelector(".msg.streaming .chattext")?.innerText.length ?? 0)); ok("시험 대화: 쓰는 대로 보임", l.length >= 3 && l[0] < l.at(-1), l); }
  await p.waitForFunction(() => !__dusk.S.busy); ok("다 쓴 뒤 말풍선 하나", await p.evaluate(() => { const r = document.querySelector(".risuhost").shadowRoot; return !r.querySelector(".msg.streaming") && r.querySelectorAll(".msg").length === duskEngine.DBState.db.characters.at(-1).chats[0].message.length + 1; }));
  // 페르소나 입력줄: 모델·노력, 쓰는 중 화면, 멈추기
  await p.locator("#app").getByRole("button", { name: "홈", exact: true }).first().click(); await p.locator("#app").getByRole("button", { name: "페르소나", exact: true }).first().click();
  const D = p.locator(".pdock"); ok("페르소나 입력줄에 모델·노력", (await D.locator(".mdl select").count()) === 2 && (await D.getByLabel("모델", { exact: true }).inputValue()) === "opus");
  await D.getByLabel("모델", { exact: true }).selectOption("haiku"); ok("고르면 그대로 남음", (await p.locator(".pdock").getByLabel("모델", { exact: true }).inputValue()) === "haiku");
  const PT = () => p.evaluate(() => duskEngine.DBState.db.personas.at(-1).personaPrompt);
  await D.getByLabel("AI에게 시키기").fill("느리게 쓰는 인물"); await D.getByLabel("AI에게 시키기").press("Enter");
  { const l = await grows(() => D.locator(".livebox .lt pre").evaluate((e) => e.textContent.length)); ok("페르소나: 쓰는 대로 보임", l.length >= 3, l); }
  ok("지도에서 쓰는 섹션이 깜빡임", await until(() => p.locator(".pm-s.live[data-key='Basic Information']").count())); if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, "cli-persona-live.png") });
  await D.getByRole("button", { name: "멈추기" }).click(); ok("멈추기: 글은 그대로, 알림", await until(() => D.locator(".talk").innerText().then((t) => t.includes("멈췄어요"))) && !(await PT())); ok("멈추면 CLI도 꺼짐", await until(async () => calls().some((c) => c.killed)));
  await D.getByLabel("AI에게 시키기").fill("27살 우편배달부"); await D.getByLabel("AI에게 시키기").press("Enter"); ok("다 받으면 칸에 들어감", await until(() => PT().then((t) => t.includes("- Name: Han Mira") && t.includes("- Core Premise: Mira delivers words.")))); await p.waitForTimeout(400); if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, "cli-persona.png") });
  { const c = calls().filter((c) => c.args?.length).at(-1); ok("고른 모델로 보냄·MCP 도구 안 딸려 감", c.args[c.args.indexOf("--model") + 1] === "haiku" && c.args.includes("--strict-mcp-config"), JSON.stringify(c.args.filter((x) => x.length < 40))); }
  // 성향 막대도 AI가
  const PP = () => p.evaluate(() => { const x = duskEngine.DBState.db.personas.at(-1); return { ax: { ...x.da_axes }, t: x.personaPrompt }; });
  ok("초안이 성향도 정함", await PP().then((x) => x.ax.warmth === 75 && x.ax.expressionDirectness === 25 && x.t.includes("- Tendencies: ") && x.t.includes("다정함")), JSON.stringify(await PP()));
  ok("기본 성향: 10개 모두 정하고, 빠진 막대는 다시 물음", await PP().then((x) => Object.keys(x.ax).length === 10 && x.ax.playfulness === 50 && x.ax.guardedness === 50), JSON.stringify(await PP()));
  // 결과 창을 읽는 동안 번역이 와도 자리가 그대로, 확정하기
  await p.evaluate(() => { const f = fetch; globalThis.fetch = async (u, o) => { if (!String(u).includes("translate.googleapis")) return f(u, o); const q = new URL(u).searchParams.get("q"); await new Promise((r) => setTimeout(r, 1200)); return new Response(JSON.stringify([q.split("\n").map((l, i, a) => ["번역된 글 " + l.slice(0, 200).replace(/[a-z]/gi, "가") + (i < a.length - 1 ? "\n" : "")])])); }; });
  await D.getByLabel("AI에게 시키기").fill("모두 길게"); await D.getByLabel("AI에게 시키기").press("Enter"); await until(() => D.getByRole("button", { name: "확정하기" }).count());
  { const at = () => p.evaluate(() => { const t = document.querySelector(".pdock .talk .tb"); return [t.scrollTop, (t.innerText.match(/번역된 글/g) ?? []).length, t.scrollHeight - t.clientHeight]; }); await p.evaluate(() => { const t = document.querySelector(".pdock .talk .tb"); t.scrollTop = 150; t.__same = 1; }); const a0 = await at(); await until(() => at().then((x) => x[1] > a0[1])); await new Promise((r) => setTimeout(r, 1500)); const a1 = await at(); ok("번역이 와도 보던 자리 그대로", a0[0] === 150 && a1[1] > a0[1] && a1[0] > 60 && await p.evaluate(() => document.querySelector(".pdock .talk .tb").__same === 1), JSON.stringify([a0, a1])); if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, "cli-confirm.png") }); }
  await D.getByRole("button", { name: "확정하기" }).click(); ok("확정하면 바뀐 글이 남고 창이 닫힘", !(await D.locator(".talk").count()) && (await PP()).t.includes("changed line 0") && await p.evaluate(() => !("da_prev" in duskEngine.DBState.db.personas.at(-1))));
  await p.locator(".pm-s[data-key=__tend] .pm-hit").click(); ok("성향을 고르면 성향만", (await D.locator(".scope").innerText()).includes("성향"));
  await D.getByLabel("AI에게 시키기").fill("더 장난스럽게"); await D.getByLabel("AI에게 시키기").press("Enter"); ok("말로 성향 고치기", await until(() => PP().then((x) => x.ax.playfulness === 85 && !("warmth" in x.ax) && x.t.includes("장난기")))); if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, "cli-tend.png") });
  await D.getByRole("button", { name: "바꾸기 전으로" }).click(); ok("성향도 되돌림", await until(() => PP().then((x) => x.ax.warmth === 75 && x.ax.playfulness === 50)));
  // 작업 중 막대: 그 자리 표시가 안 보이면 위쪽에 뜨고, 멈출 수 있다
  await D.getByLabel("AI에게 시키기").fill("느리게 다시"); await D.getByLabel("AI에게 시키기").press("Enter"); await D.locator(".livebox").waitFor(); ok("그 자리에 보이면 막대는 숨김", !(await p.locator(".aijob").count()));
  await p.locator("#app").getByRole("button", { name: "홈", exact: true }).first().click(); ok("화면을 떠나면 작업 중 막대", await until(() => p.locator(".aijob").innerText().then((t) => t.includes("페르소나 쓰기") && t.includes("haiku") && /\d+자/.test(t)))); if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, "cli-job.png") });
  { const k = calls().filter((c) => c.killed).length; await p.getByRole("button", { name: "AI 작업 멈추기" }).click(); ok("막대에서 멈추기", await until(async () => !(await p.locator(".aijob").count()) && calls().filter((c) => c.killed).length > k)); }
  // 모순 검사·시험 대화·플러그인 설명에도
  await p.locator(".tile").filter({ hasText: "CLI 봇" }).click(); ok("시험 대화에도 모델 고르기", (await p.locator(".test .mdl select").count()) === 2); await p.getByRole("button", { name: "시험", exact: true }).first().click();
  await p.evaluate(() => { const c = duskEngine.DBState.db.characters.at(-1); c.globalLore.push({ key: "숲", comment: "숲", content: "숲 설명", mode: "normal", insertorder: 100, alwaysActive: false, secondkey: "", selective: false }); __dusk.S.view = "map"; __dusk.draw(); }); await p.getByRole("button", { name: "모순 검사" }).first().click(); ok("모순 검사도 작업 중 막대", await until(() => p.locator(".aijob").innerText().then((t) => t.includes("모순 검사")), 5000)); await until(async () => !(await p.locator(".aijob").count())); await p.keyboard.press("Escape");
} catch (e) { bad++; console.log("✘ 오류", e.message); } finally { await app.close(); }
if (bad) { console.log(bad + "개 실패"); process.exit(1); } else console.log("CLI 연결 시험 통과");
