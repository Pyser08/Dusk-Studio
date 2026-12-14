// 사이드 패널 가로 크기 조절: 블럭 팔레트·노드 패널·시험 대화를 가장자리로 끌어 넓히고, 다시 그려도 폭이 남는다
import { createRequire } from "node:module"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const { _electron } = createRequire("/opt/npm-tools/node_modules/")("playwright");
const root = path.resolve(import.meta.dirname, ".."), dd = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-sizer-")), bin = createRequire(import.meta.url)("electron"), shots = process.env.SHOTS;
let bad = 0; const ok = (n, c, x = "") => { if (!c) bad++; console.log((c ? "✔ " : "✘ ") + n + (c ? "" : " → " + x)); };
const app = await _electron.launch({ executablePath: bin, args: [root], env: { ...process.env, DUSK_DATA: dd, DUSK_COMFY_NO_AUTOSTART: "1", DUSK_NO_TOUR: "1" } });
const p = await app.firstWindow(); p.setDefaultTimeout(8000);
await p.setViewportSize({ width: 1500, height: 900 });
const drag = async (sel, edge, dx) => { const r = await p.locator(sel).first().boundingBox(); const x = edge === "left" ? r.x + 3 : r.x + r.width - 3, y = r.y + r.height / 2; await p.mouse.move(x, y); await p.mouse.move(x + 1, y); await p.mouse.down(); await p.mouse.move(x + dx / 2, y); await p.mouse.move(x + dx, y); await p.mouse.up(); return r.width; };
const width = async (sel) => (await p.locator(sel).first().boundingBox()).width;
try {
  await p.waitForFunction(() => globalThis.__duskReady, null, { timeout: 40000 });
  await p.getByRole("button", { name: "빈 봇", exact: true }).click(); await p.evaluate(() => { __dusk.S.view = "map"; __dusk.draw(); });
  await p.locator(".bpal").waitFor();
  let w0 = await drag(".bpal", "right", 120); ok("블럭 팔레트 넓히기", Math.abs((await width(".bpal")) - (w0 + 120)) < 6, `${w0} → ${await width(".bpal")}`);
  await p.evaluate(() => __dusk.draw()); ok("다시 그려도 팔레트 폭 유지", Math.abs((await width(".bpal")) - (w0 + 120)) < 6);
  await p.locator(".bpal .pi", { hasText: "턴 시작에" }).first().click();
  await p.locator(".sheet.side").waitFor(); await new Promise((r) => setTimeout(r, 450)); // 들어오는 움직임이 끝난 뒤
  w0 = await drag(".sheet.side", "left", -150); ok("노드 패널 넓히기", Math.abs((await width(".sheet.side")) - (w0 + 150)) < 6, `${w0} → ${await width(".sheet.side")}`);
  shots && await p.screenshot({ path: path.join(shots, "sizer-map.png") });
  await p.locator(".fab").getByRole("button", { name: "시험" }).click(); await p.locator(".test").waitFor(); await new Promise((r) => setTimeout(r, 450));
  w0 = await drag(".test", "left", -100); ok("시험 대화 넓히기", Math.abs((await width(".test")) - (w0 + 100)) < 6, `${w0} → ${await width(".test")}`);
  const r = await p.locator(".test").boundingBox(); await p.mouse.dblclick(r.x + 3, r.y + r.height / 2); ok("가장자리 두 번 누르면 기본 폭", Math.abs((await width(".test")) - 400) < 6, String(await width(".test")));
} catch (e) { bad++; console.log("✘ 오류", e.message); } finally { await app.close(); }
if (bad) { console.log(bad + "개 실패"); process.exit(1); } else console.log("패널 크기 조절 시험 통과");
