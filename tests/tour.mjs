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
} catch (e) { bad++; console.log("✘ 오류", e.message); } finally { await app.close(); }
if (bad) { console.log(bad + "개 실패"); process.exit(1); } else console.log("튜토리얼 시험 통과");
