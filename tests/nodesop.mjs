// 인물 노드 SOP: 한 명 켜기 → 시트 쓰기 → 프롬프트 반영, 전체 켜기 → AI가 만든 새 인물도 시트로, 1차·2차 검토, 끄기
import { createRequire } from "node:module"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const { _electron } = createRequire("/opt/npm-tools/node_modules/")("playwright");
const root = path.resolve(import.meta.dirname, ".."), dd = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-nodesop-")), bin = createRequire(import.meta.url)("electron"), log = path.join(dd, "fake.log");
let bad = 0; const ok = (n, c, x = "") => { if (!c) bad++; console.log((c ? "✔ " : "✘ ") + n + (c ? "" : " → " + String(x).slice(0, 900))); };
const calls = () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const until = async (f, ms = 20000) => { const end = Date.now() + ms; for (;;) { const v = await f().catch(() => null); if (v) return v; if (Date.now() > end) return null; await new Promise((r) => setTimeout(r, 150)); } };
const app = await _electron.launch({ executablePath: bin, args: [root], env: { ...process.env, DUSK_DATA: dd, DUSK_COMFY_NO_AUTOSTART: "1", DUSK_NO_TOUR: "1", DUSK_CLAUDE_BIN: path.join(root, "tests/fake/claude.mjs"), DUSK_FAKE_LOG: log } });
const p = await app.firstWindow(); p.setDefaultTimeout(10000); p.on("pageerror", (e) => ok("화면 오류 없음", false, e.stack)); const shot = (n) => process.env.SHOTS ? p.screenshot({ path: path.join(process.env.SHOTS, n + ".png") }) : null;
const lore = () => p.evaluate(() => JSON.parse(JSON.stringify(duskEngine.DBState.db.characters.at(-1).globalLore))), one = async (n) => (await lore()).find((x) => x.comment === n);
const openNode = (n) => p.evaluate((n) => { const S = __dusk.S; S.ltab = "info"; S.open = { t: "lore", i: duskEngine.DBState.db.characters.at(-1).globalLore.findIndex((x) => x.comment === n) }; __dusk.draw(); }, n);
try {
  await p.waitForFunction(() => globalThis.__duskReady, null, { timeout: 40000 });
  await p.getByRole("button", { name: "AI 연결하기" }).click(); await p.locator(".setpage").getByRole("button", { name: "+ 연결 추가" }).click(); await p.locator(".menu").getByRole("menuitem", { name: "Claude Code (구독)" }).click();
  await until(() => p.locator(".setpage").innerText().then((t) => t.includes("9.9.9"))); await p.locator(".setpage").getByRole("button", { name: "메인·보조 모델" }).click(); await p.locator(".setpage").getByRole("button", { name: "haiku", exact: true }).first().click(); await p.locator(".setpage").getByRole("button", { name: "닫기" }).click();
  await p.evaluate(() => { const c = duskEngine.createBlankChar(); c.name = "SOP 봇"; c.desc = "바닷가 마을 이야기"; c.firstMessage = "안녕"; const L = (n, person) => ({ key: n, comment: n, content: n + "은 우편배달부다.", mode: "normal", insertorder: 100, alwaysActive: false, secondkey: "", selective: false, extentions: { da_rid: "rid" + person, da_kind: "person", da_person: { age: person === 1 ? "30" : "17", summary: "무뚝뚝함", callUser: "선배", axes: {} } } }); c.globalLore = [L("미라", 1), L("하루", 2)]; duskEngine.DBState.db.characters.push(c); __dusk.draw(); });
  await p.locator(".tile").filter({ hasText: "SOP 봇" }).click(); await openNode("미라");
  ok("처음엔 예전 인물 정보 칸", await p.locator(".sopsw").count() === 1 && await p.locator(".ndock").count() === 0 && await p.getByLabel("성격 요약").count() === 1);
  await p.getByLabel("이 인물에 SOP 쓰기").check(); ok("켜면 SOP 칸과 입력줄", await until(() => p.locator(".ndock").count())); await shot("node-empty");
  await p.locator(".ndock").getByRole("button", { name: "지금 설정으로 채우기" }).click();
  ok("시트가 프롬프트 끝에 들어감", await until(async () => { const x = await one("미라"); return x.content.includes("- Core Premise: 미라 is, above all else, drafted") && x.content.includes("미라은 우편배달부다.") && x.content.includes("다정함") && x.content.includes("선배") && !x.content.includes("무뚝뚝함"); }), JSON.stringify(await one("미라")));
  { const c = calls().at(-1), t = c.args.join(" ") + c.input; ok("요청: 인물용 지시 + 노드 글 + 예전 칸 + 작품 맥락", t.includes("You write character sheets") && t.includes("무뚝뚝함") && t.includes("바닷가 마을 이야기") && !t.includes("You write user persona")); ok("30살이면 성인 항목 허용", t.includes("Optional Module: Sexuality")); }
  await until(() => p.locator(".ndock .talk").count()); await shot("node-filled"); ok("다른 인물은 그대로", !(await one("하루")).extentions.da_person.sop?.text);
  await p.locator(".ndock").getByRole("button", { name: "바꾸기 전으로" }).click(); ok("되돌리면 예전 칸이 들어감", await until(() => one("미라").then((x) => x.content.includes("무뚝뚝함") && !x.content.includes("Core Premise"))));
  // 전체 켜기 → AI가 만든 새 인물도
  await p.getByLabel("전체 인물 SOP 켜기").check(); await openNode("하루"); ok("다른 인물도 SOP로", await until(() => p.locator(".ndock").count())); await p.evaluate(() => { document.querySelector(".sb").scrollTop = 0; }); await shot("node-top"); ok("맨 위에 스위치, 글이 안 넘침", await p.evaluate(() => { const e = document.querySelector(".sopsw"), s = document.querySelector(".sb"); return e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= s.getBoundingClientRect().right && e.clientHeight < 200; }));
  await p.locator(".sheet, aside").getByRole("button", { name: "닫기" }).first().click().catch(() => {}); await p.evaluate(() => { __dusk.S.open = null; __dusk.draw(); });
  await p.locator(".dock:not(.pdock)").getByLabel("AI에게 시키기").fill("인물 둘 만들어 줘"); await p.locator(".dock:not(.pdock)").getByLabel("AI에게 시키기").press("Enter");
  ok("AI에게 전체 SOP 안내가 감", await until(async () => calls().some((c) => c.input.includes("인물 둘 만들어") && (c.args.join(" ") + c.input).includes("전체 인물 SOP 켜짐"))));
  await p.locator(".talk").getByRole("button", { name: "적용", exact: true }).click({ timeout: 30000 });
  ok("새 인물 둘 다 시트로", await until(async () => { const a = await one("리아"), b = await one("노엘"); return [a, b].every((x) => x?.content.includes("above all else, drafted") && x.extentions.da_person.sop.on && !("sopAsk" in x.extentions.da_person)); }, 40000), JSON.stringify([await one("리아"), await one("노엘")]));
  ok("이미 있던 인물은 안 건드림", !(await one("하루")).extentions.da_person.sop?.text);
  ok("AI가 적은 개념이 초안 자료로", calls().some((c) => c.args.join(" ").includes("You write character sheets") && c.input.includes("30살 여성 대장장이")));
  // 입력줄은 스크롤과 상관없이 패널 맨 아래, 시트는 지도로 크게
  await openNode("미라"); const seen = (top) => p.evaluate((top) => { const s = document.querySelector(".sb"); s.scrollTop = top; const d = s.querySelector(".ndock .cmp").getBoundingClientRect(), b = s.getBoundingClientRect(); return d.top >= b.top && d.bottom <= b.bottom + 1 && b.bottom - d.bottom < 40; }, top);
  ok("입력줄이 위·중간·끝에서 다 보임", await seen(0) && await seen(900) && await seen(1e6)); await seen(900); await shot("node-dock");
  await p.evaluate(() => { document.querySelector(".sb").scrollTop = 0; }); await p.getByRole("button", { name: "시트 크게 보기 (지도)" }).click(); ok("인물 시트 지도", await until(async () => (await p.locator(".sopmapw .pm-s").count()) >= 12 && (await p.locator(".sopmapw .pdock").count()) === 1 && !(await p.locator(".dock:not(.pdock)").isVisible())));
  await p.locator(".sopmapw .pm-s[data-key='Basic Information'] .pm-hit").click(); await p.getByLabel("사는 곳", { exact: true }).fill("등대 옆"); await new Promise((r) => setTimeout(r, 900)); ok("지도에서 고치면 노드에 들어가고 쓰던 칸이 그대로", (await one("미라")).content.includes("- Residence: 등대 옆") && await p.evaluate(() => document.activeElement?.getAttribute("aria-label") === "사는 곳")); await shot("node-map");
  await p.getByRole("button", { name: "인물 노드로" }).click(); ok("노드로 돌아옴", await until(() => p.locator(".ndock").count()) && !(await p.locator(".sopmapw").count()));
  // 전체 창: 채우기 → 1차 → 2차
  await openNode("하루"); await p.getByRole("button", { name: "전체 인물 채우기 · 검토…" }).click(); const D = p.locator(".sopdlg"); ok("인물 넷", await until(async () => (await D.locator(".sopp").count()) === 4));
  await D.getByRole("button", { name: "빈 인물 채우기" }).click(); ok("빈 인물만 채움", await until(async () => (await one("하루")).content.includes("drafted") && (await one("미라")).content.includes("등대 옆")), await D.innerText());
  { const c = calls().find((c) => c.args.join(" ").includes("You write character sheets") && c.input.includes("Name: 하루")); ok("17살이면 성인 항목을 안 보냄", c && !c.input.includes("Sexual History")); }
  await D.getByRole("button", { name: "1차 검토", exact: true }).and(p.locator(":enabled")).click(); ok("1차: 넷 다 검토, 처음엔 안 골라짐", await until(async () => (await D.locator(".pa-rvi input").count()) === 4 && (await D.locator(".pa-rvi input:checked").count()) === 0 && (await D.getByRole("button", { name: "모두 고르기" }).isEnabled())), await D.innerText());
  ok("1차만으로는 안 바뀜", (await lore()).every((x) => x.extentions?.da_kind !== "person" || (x.content.includes("drafted") || x.content.includes("등대 옆"))));
  const rows = D.locator(".sopp"); await rows.filter({ hasText: "리아" }).locator("input").check(); await until(() => D.getByRole("button", { name: "2차 검토", exact: true }).isEnabled()); await shot("node-all");
  await D.getByRole("button", { name: "2차 검토", exact: true }).click(); ok("2차: 고른 인물만 고침", await until(async () => (await one("리아")).content.includes("above all else, revised")) && (await one("노엘")).content.includes("drafted"), await D.innerText());
  ok("검토 결과는 봇 데이터에 안 남음", !JSON.stringify(await lore()).includes("da_review") && !JSON.stringify(await lore()).includes("da_prev"));
  await until(() => D.getByRole("button", { name: "1차 검토", exact: true }).isEnabled()); const n0 = calls().length; await D.getByRole("button", { name: "1차 검토", exact: true }).click(); await D.getByRole("button", { name: "멈추기" }).first().click(); await until(() => D.getByRole("button", { name: "1차 검토", exact: true }).isEnabled()); await new Promise((r) => setTimeout(r, 800)); ok("멈추면 남은 인물도 안 함", calls().filter((c) => c.args.length).length - n0 <= 2, calls().length - n0);
  await D.getByRole("button", { name: "닫기" }).first().click();
  // 말로 고치기, 끄기
  await openNode("노엘"); await p.locator(".ndock").getByLabel("AI에게 시키기").fill("바꿔 줘"); await p.locator(".ndock").getByLabel("AI에게 시키기").press("Enter"); ok("말로 고치기", await until(() => one("노엘").then((x) => x.content.includes("changed by words"))));
  await p.getByLabel("전체 인물 SOP 켜기").uncheck(); ok("끄면 시트는 빠지고 남아 있음", await until(() => one("노엘").then((x) => !x.content.includes("Core Premise") && x.extentions.da_person.sop.text.includes("changed by words"))));
  await p.getByLabel("전체 인물 SOP 켜기").check(); ok("다시 켜면 돌아옴", await until(() => one("노엘").then((x) => x.content.includes("changed by words"))));
} catch (e) { bad++; console.log("✘ 오류", e.message); await shot("node-fail"); } finally { await app.close(); }
if (bad) { console.log(bad + "개 실패"); process.exit(1); } else console.log("인물 노드 SOP 시험 통과");
