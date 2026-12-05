// 설치판 연기 시험: 만든 앱을 켜서 엔진이 준비되고 홈이 뜨는지만 본다. node tools/smoke.mjs <실행 파일> [스크린샷]
// playwright-core가 필요하다(CI: npm i --no-save playwright-core). PLAYWRIGHT_DIR로 다른 곳의 것을 쓸 수 있다.
import { createRequire } from "node:module"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const req = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, "x.js") : import.meta.url);
const { _electron } = (() => { try { return req("playwright-core"); } catch { return req("playwright"); } })();
const exe = process.argv[2], dd = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-smoke-"));
const app = await _electron.launch({ executablePath: exe, args: process.platform === "linux" ? ["--no-sandbox"] : [], env: { ...process.env, DUSK_DATA: dd } });
const p = await app.firstWindow(); const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
await p.waitForFunction(() => globalThis.__duskReady === true, null, { timeout: 30000 });
const t = await p.evaluate(() => [document.title, document.body.innerText.slice(0, 120), typeof duskEngine]);
const info = await app.evaluate(({ app }) => [app.getName(), app.getPath("userData"), app.isPackaged]);
if (process.argv[3]) await p.screenshot({ path: process.argv[3] });
console.log(JSON.stringify({ t, info, errs })); await app.close();
if (errs.length || t[2] !== "object" || !t[1].includes("빈 봇")) { console.error("연기 시험 실패"); process.exit(1); }
