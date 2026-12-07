// 앱 자동 업데이트: 가짜 릴리스 주소의 latest.json으로 '업데이트 확인' → 새 버전 물음 / 최신이면 알림
import { createRequire } from "node:module"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import http from "node:http";
const { _electron } = createRequire("/opt/npm-tools/node_modules/")("playwright");
const root = path.resolve(import.meta.dirname, ".."), dd = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-upd-")), bin = createRequire(import.meta.url)("electron");
let bad = 0; const ok = (n, c, x = "") => { if (!c) bad++; console.log((c ? "✔ " : "✘ ") + n + (c ? "" : " → " + x)); };
const build = JSON.parse(fs.readFileSync(path.join(root, "out/build.json"), "utf8"));
let latest = { sha: "ffff", date: "2999-01-01T00:00:00Z", tag: "ו-1", assets: {} }, hits = 0;
const srv = http.createServer((q, s) => { hits++; if (q.url === "/latest.json") { s.writeHead(200, { "content-type": "application/json" }); s.end(JSON.stringify(latest)); } else { s.writeHead(404); s.end(); } });
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const app = await _electron.launch({ executablePath: bin, args: [root], env: { ...process.env, DUSK_DATA: dd, DUSK_COMFY_NO_AUTOSTART: "1", DUSK_NO_TOUR: "1", DUSK_UPDATE_URL: `http://127.0.0.1:${srv.address().port}/` } });
const p = await app.firstWindow(); p.setDefaultTimeout(8000);
const menuCheck = async () => { await p.locator("header").getByRole("button", { name: "더 보기" }).click(); await p.locator(".menu").getByRole("menuitem", { name: "업데이트 확인" }).click(); };
try {
  await p.waitForFunction(() => globalThis.__duskReady, null, { timeout: 40000 });
  await p.waitForTimeout(4500); ok("개발판은 켤 때 확인하지 않음", hits === 0, String(hits));
  await p.getByRole("button", { name: "빈 봇", exact: true }).click();
  await menuCheck();
  const dlg = p.locator("dialog[open]"); await dlg.waitFor();
  ok("새 빌드면 물어봄", (await dlg.innerText()).includes("새 버전이 있어요") && (await dlg.innerText()).replace(/\u200E/g, "").includes("ו-1"), await dlg.innerText()); if (process.env.SHOTS) await dlg.screenshot({ path: process.env.SHOTS + "/update-dlg.png" });
  await dlg.getByRole("button", { name: "업데이트" }).click();
  ok("개발판은 설치 안 함", await p.locator(".toast", { hasText: "개발판에서는" }).waitFor().then(() => true, () => false));
  latest = { ...latest, sha: build.sha }; await menuCheck();
  ok("같은 빌드면 최신", await p.locator(".toast", { hasText: "최신 버전이에요" }).waitFor().then(() => true, () => false));
} catch (e) { bad++; console.log("✘ 오류", e.message); } finally { await app.close(); srv.close(); }
if (bad) { console.log(bad + "개 실패"); process.exit(1); } else console.log("자동 업데이트 시험 통과");
