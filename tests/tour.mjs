// 튜토리얼: 첫 실행 홈 안내 → 끝내면 다시 안 뜸 → 처음 봇 지도에서 지도 안내 → 다시 보기
import { createRequire } from "node:module"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const { _electron } = createRequire("/opt/npm-tools/node_modules/")("playwright");
const root = path.resolve(import.meta.dirname, ".."), dd = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-tour-")), bin = createRequire(import.meta.url)("electron"), shots = process.env.SHOTS;
let bad = 0; const ok = (n, c, x = "") => { if (!c) bad++; console.log((c ? "✔ " : "✘ ") + n + (c ? "" : " → " + x)); };
const app = await _electron.launch({ executablePath: bin, args: [root], env: { ...process.env, DUSK_DATA: dd, DUSK_COMFY_NO_AUTOSTART: "1" } });
const p = await app.firstWindow(); p.setDefaultTimeout(8000);
try {
  await p.waitForFunction(() => globalThis.__duskReady, null, { timeout: 40000 });
  const box = p.locator(".tour-box");
  await box.waitFor(); ok("첫 실행에 홈 안내", (await box.innerText()).includes("AI 연결"));
  shots && await p.screenshot({ path: path.join(shots, "tour-home.png") });
  await box.getByRole("button", { name: "다음" }).click(); ok("다음 단계", (await box.innerText()).includes("말로 만들기"));
  await p.keyboard.press("Escape"); ok("Esc로 닫힘", (await p.locator(".tour").count()) === 0);
  await p.evaluate(() => __dusk.draw()); await p.waitForTimeout(900); ok("본 안내는 다시 안 뜸", (await p.locator(".tour").count()) === 0);
  await p.getByRole("button", { name: "빈 봇", exact: true }).click(); await p.evaluate(() => { __dusk.S.view = "map"; __dusk.draw(); });
  await box.waitFor(); ok("처음 지도에서 지도 안내", (await box.innerText()).includes("카드와 지도"), await box.innerText());
  shots && await p.screenshot({ path: path.join(shots, "tour-map.png") });
  let n = 0; while ((await p.locator(".tour").count()) && n++ < 10) await box.locator(".pri").click();
  ok("끝까지 넘기면 닫힘", (await p.locator(".tour").count()) === 0 && n >= 4, String(n));
  await p.locator("header").getByRole("button", { name: "더 보기" }).click(); await p.locator(".menu").getByRole("menuitem", { name: "튜토리얼 다시 보기" }).click();
  await box.waitFor(); ok("더 보기 > 튜토리얼 다시 보기", (await box.innerText()).includes("카드와 지도"));
  await p.keyboard.press("Escape");
  // 예제: 홈 '예제' 버튼 → 등불섬 연대기. 한 화면 배치('전체 보기')로 열리고 예제 튜토리얼이 실제 노드를 짚어 끝까지 간다
  const walk = async (total) => { const seen = []; for (let n = 0; n < total + 3 && (await p.locator(".tour").count()); n++) { await box.locator(".pri").waitFor(); const t = await box.innerText(); seen.push(t.split("\n")[1]); await box.locator(".pri").click(); await p.waitForTimeout(150); } return seen; };
  const fits = () => p.evaluate(() => { const m = document.querySelector(".map").getBoundingClientRect(); return [...document.querySelectorAll(".map [data-key]")].filter((x) => !x.parentElement.closest("[data-box]")).every((x) => { const r = x.getBoundingClientRect(); return r.left >= m.left - 1 && r.right <= m.right + 1 && r.top >= m.top - 1 && r.bottom <= m.bottom + 1; }); });
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.getByRole("button", { name: "홈" }).first().click(); await p.getByRole("button", { name: "예제", exact: true }).click(); await p.locator(".menu").getByRole("menuitem", { name: /등불섬 연대기/ }).click();
  await box.waitFor({ timeout: 20000 }); ok("등불섬 예제 튜토리얼 시작", (await box.innerText()).includes("등불섬 연대기") && (await box.innerText()).includes("1 / 14"), await box.innerText());
  ok("등불섬: 전체 보기 한 화면", await fits());
  shots && await p.screenshot({ path: path.join(shots, "tour-ex-lamp.png") });
  let seen = await walk(14); ok("등불섬 14단계 끝까지", seen.length === 14 && (await p.locator(".tour").count()) === 0, seen.join(" / "));
  ok("등불섬 단계: 세계관→지역→인물→숨은 속성→연쇄→블럭→미리보기→AI가 받는 글→모순 검사→SD", ["세계관", "지역", "인물", "숨은", "연쇄", "블럭", "미리보기", "AI가 받는 글", "모순", "SD"].every((w, i, a) => seen.findIndex((t) => t.includes(w)) >= 0 && (i === 0 || seen.findIndex((t) => t.includes(w)) > seen.findIndex((t) => t.includes(a[i - 1])))), seen.join(" / "));
  await p.locator("header").getByRole("button", { name: "더 보기" }).click(); await p.locator(".menu").getByRole("menuitem", { name: "예제 튜토리얼 다시 보기" }).click();
  await box.waitFor(); ok("더 보기 > 예제 튜토리얼 다시 보기", (await box.innerText()).includes("1 / 14"));
  await box.getByRole("button", { name: "건너뛰기" }).click(); ok("건너뛰기로 닫힘", (await p.locator(".tour").count()) === 0);
  // 로어북 100개 시험 봇: 1280×800에서도 한 화면, 자기 기능만 10단계
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.getByRole("button", { name: "홈" }).first().click(); await p.getByRole("button", { name: "예제", exact: true }).click(); await p.locator(".menu").getByRole("menuitem", { name: /로어북 100개/ }).click();
  await box.waitFor({ timeout: 20000 }); ok("100개 봇 예제 튜토리얼 시작", (await box.innerText()).includes("1 / 10"), await box.innerText());
  ok("100개 봇: 1280×800 전체 보기 한 화면", await fits());
  seen = await walk(10); ok("100개 봇 10단계 끝까지", seen.length === 10, seen.join(" / "));
  ok("100개 봇 안내엔 SD·세계관 단계가 없음", !seen.some((t) => /SD|세계관 그룹|지역/.test(t)), seen.join(" / "));
} catch (e) { bad++; console.log("✘ 오류", e.message); } finally { await app.close(); }
if (bad) { console.log(bad + "개 실패"); process.exit(1); } else console.log("튜토리얼 시험 통과");
