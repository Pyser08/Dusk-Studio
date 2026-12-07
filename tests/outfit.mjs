// 복장 노드·이미지 커맨드 지침을 실제 앱에서: 새 봇에 지침·정규식 → 인물·복장 노드 만들고 입히기 → 지침 목록이 바뀜
import { createRequire } from "node:module"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const { _electron } = createRequire("/opt/npm-tools/node_modules/")("playwright");
const root = path.resolve(import.meta.dirname, ".."), dd = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-outfit-")), bin = createRequire(import.meta.url)("electron"), shots = process.env.SHOTS;
let bad = 0; const ok = (n, c, x = "") => { if (!c) bad++; console.log((c ? "✔ " : "✘ ") + n + (c ? "" : " → " + x)); };
const until = async (f, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await f().catch(() => false); if (v) return v; await new Promise((r) => setTimeout(r, 150)); } return f().catch(() => false); };
const app = await _electron.launch({ executablePath: bin, args: [root], env: { ...process.env, DUSK_DATA: dd, DUSK_COMFY_NO_AUTOSTART: "1", DUSK_NO_TOUR: "1" } });
const p = await app.firstWindow(); p.setDefaultTimeout(8000); await p.setViewportSize({ width: 1500, height: 950 });
try {
  await p.waitForFunction(() => globalThis.__duskReady, null, { timeout: 40000 });
  await p.getByRole("button", { name: "빈 봇", exact: true }).click(); await p.evaluate(() => { __dusk.S.view = "map"; __dusk.draw(); });
  const cur = () => p.evaluate(() => { const o = __dusk.cur(); return { lore: o.globalLore, rx: o.customscript }; });
  let o = await cur();
  ok("새 봇에 지침 로어북·정규식", o.lore.some((e) => e.comment === "[에셋] 이미지 지침") && o.rx.some((r) => r.comment === "에셋 이미지"));
  const add = async (label) => { await p.getByRole("button", { name: "+ 로어북" }).click(); await p.locator(".menu button", { hasText: label }).first().click(); await p.locator(".sheet.side").waitFor(); };
  await add("인물 로어북"); await p.locator(".sheet.side input.name").fill("앨리스");
  await p.locator(".sheet.side").getByRole("tab", { name: "프롬프트·인물 정보" }).click();
  await p.getByLabel("영어 이름 (이미지 커맨드용)").fill("alice");
  await p.getByLabel("복장 이름", { exact: true }).fill("casual"); await p.getByLabel("상의 간단히").fill("후드티");
  await add("복장"); await p.locator(".sheet.side input.name").fill("교복");
  ok("복장 노드 패널", (await p.locator(".sheet.side").innerText()).includes("입는 인물"));
  await p.getByLabel("복장 이름", { exact: true }).fill("school"); await p.locator(".sheet.side .sp-chips button", { hasText: "앨리스" }).click();
  shots && await p.screenshot({ path: path.join(shots, "outfit-node.png") });
  const g = await until(async () => { const l = (await cur()).lore.find((e) => e.comment === "[에셋] 이미지 지침")?.content ?? ""; return l.includes("'alice.casual.' / 'alice.school.'") && l; }, 6000);
  ok("지침에 인물·복장 커맨드 자동 반영", !!g, (await cur()).lore.find((e) => e.comment === "[에셋] 이미지 지침")?.content.slice(-300));
  o = await cur(); const fit = o.lore.find((e) => e.extentions?.da_kind === "outfit");
  ok("복장 노드는 AI에 안 켜짐", fit && !fit.alwaysActive && !fit.key && !String(fit.content ?? "").trim(), JSON.stringify(fit));
} catch (e) { bad++; console.log("✘ 오류", e.message); } finally { await app.close(); }
if (bad) { console.log(bad + "개 실패"); process.exit(1); } else console.log("복장·에셋 지침 시험 통과");
