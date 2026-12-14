// 움직임: 열고·바꾸고·옮길 때만 움직이고, 글 쓰기·저장으로 다시 그릴 때는 가만히
import { createRequire } from "node:module"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const { _electron } = createRequire("/opt/npm-tools/node_modules/")("playwright");
const root = path.resolve(import.meta.dirname, ".."), dd = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-motion-")), bin = createRequire(import.meta.url)("electron");
let bad = 0; const ok = (n, c, x = "") => { if (!c) bad++; console.log((c ? "✔ " : "✘ ") + n + (c ? "" : " → " + String(x).slice(0, 900))); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, ms = 8000) => { const end = Date.now() + ms; for (;;) { const v = await f().catch(() => null); if (v) return v; if (Date.now() > end) return null; await wait(100); } };
const app = await _electron.launch({ executablePath: bin, args: [root], env: { ...process.env, DUSK_DATA: dd, DUSK_COMFY_NO_AUTOSTART: "1", DUSK_NO_TOUR: "1" } });
const p = await app.firstWindow(); p.setDefaultTimeout(10000); p.on("pageerror", (e) => ok("화면 오류 없음", false, e.stack)); const shot = (n) => process.env.SHOTS ? p.screenshot({ path: path.join(process.env.SHOTS, n + ".png") }) : null;
const reset = () => p.evaluate(() => { globalThis.__an = []; }), got = () => p.evaluate(() => __an);
const of = async (f, ms = 600) => { await reset(); await f(); await wait(ms); return got(); }, has = (l, re) => l.some((x) => re.test(x));
try {
  await p.waitForFunction(() => globalThis.__duskReady, null, { timeout: 40000 });
  await p.evaluate(() => { const c = duskEngine.createBlankChar(); c.name = "인물 봇"; const L = (rid, n, ext = {}, content = n + " 설명") => ({ key: n, comment: n, content, mode: "normal", insertorder: 100, alwaysActive: false, secondkey: "", selective: false, extentions: { da_rid: rid, ...ext } }), P = { da_kind: "person" };
    c.globalLore = [{ ...L("f1", "등대 마을"), key: "", mode: "folder", extentions: { da_folder: { id: "g1", kind: "aff" } } },
      L("mira", "미라", { ...P, da_parent: "g1", da_rule: { chain: [{ rid: "lamp" }, { rid: "storm", prob: 40 }], set: [{ name: "긴장", op: "+", val: "1" }] } }, "미라 {{getvar::날씨}}"), L("haru", "하루", { ...P, da_parent: "g1" }), L("seo", "서진", P), L("yuna", "유나", P),
      L("lamp", "등대", { da_kind: "place" }), L("storm", "폭풍", { da_kind: "setting" }), L("coat", "낡은 외투", { da_kind: "setting", da_attach: "mira", da_parent: "g1" }), L("rel1", "미라와 서진", { da_rel: { a: "mira", b: "seo", type: "옛 친구" } }), L("secret", "비밀 편지", { da_kind: "setting", da_rule: { cond: [{ t: "with", rid: "mira" }] } }), ...["시장", "우체국", "항구", "축제"].map((n, i) => L("o" + i, n, { da_kind: "setting" }))];
    duskEngine.DBState.db.characters.push(c); __dusk.draw(); });
  await p.evaluate(() => { const A = Element.prototype.animate; globalThis.__an = []; Element.prototype.animate = function (...x) { __an.push((this.className?.baseVal ?? this.className) + (x[1]?.pseudoElement ?? "")); return A.apply(this, x); }; });
  let l = await of(() => p.locator(".tile").filter({ hasText: "인물 봇" }).click(), 1200); ok("지도를 열면 노드가 차례로", l.filter((x) => /\bnd\b/.test(x)).length >= 10, l);
  l = await of(() => p.evaluate(() => __dusk.draw()), 900); ok("다시 그리기만 하면 가만히", !l.length, l);
  l = await of(async () => { p.locator(".fb .fold").first().click(); await wait(140); await shot("mo-fold"); }); ok("폴더를 접으면 나머지가 미끄러짐", has(l, /\bnd\b/), l); await p.locator(".fb .fold").first().click(); await wait(700);
  ok("움직임 뒤 선이 노드에 붙어 있음", await p.evaluate(() => { const q = document.querySelector('.nd[data-person="mira"]').getBoundingClientRect(); return [...document.querySelectorAll(".w.chain")].some((w) => { const s = w.getPointAtLength(0).matrixTransform(w.getScreenCTM()); return Math.abs(s.x - (q.left + q.width / 2)) < 3 && Math.abs(s.y - q.top) < 3; }); }));
  l = await of(async () => { await p.locator('.nd[data-person="mira"]').click(); }); ok("누르면 패널이 튀어 들어옴", has(l, /^sheet/), l); await wait(300);
  l = await of(async () => { await p.evaluate(() => { __dusk.S.open = null; __dusk.draw(); __dusk.S.ltab = "info"; __dusk.S.open = { t: "lore", i: 1 }; __dusk.draw(); }); }); await wait(400);
  const box = p.locator(".sheet textarea:visible").first(); await box.click(); await wait(500); l = await of(async () => { await box.press("End"); await box.pressSequentially("글을 길게 써도 안 튄다", { delay: 40 }); }, 1600); ok("글 쓰는 동안 화면이 안 튐", !has(l, /\bnd\b|sheet|tile|talk/), l);
  l = await of(() => p.evaluate(() => { __dusk.S.ltab = "set"; __dusk.draw(); })); ok("탭을 바꾸면 내용이 밀려 들어옴", l.length > 2, l);
  l = await of(async () => { await p.locator(".sheet input[type=checkbox]:visible").first().click(); }); ok("스위치 동그라미", has(l, /::after/), l);
  l = await of(async () => { p.locator(".sheet").getByRole("button", { name: "닫기" }).first().click(); await wait(70); await shot("mo-close"); }); ok("닫으면 밀려 나가고 흔적 없음", has(l, /leaving/) && !(await p.locator(".leaving").count()), l);
  l = await of(async () => { p.getByRole("button", { name: "+ 로어북" }).click(); await wait(110); await shot("mo-menu"); }); ok("메뉴가 누른 곳에서 펼쳐짐", has(l, /^menu/), l);
  l = await of(() => p.getByRole("menuitem", { name: "설정 로어북" }).click(), 1000); ok("새 노드는 튀어나옴", has(l, /\bnd\b/), l); await p.evaluate(() => { __dusk.S.open = null; __dusk.draw(); }); await wait(500);
  l = await of(async () => { p.getByRole("button", { name: "카드", exact: true }).click(); await wait(170); await shot("mo-cards"); }, 900); ok("카드 보기로 바꾸면 카드가 차례로", l.filter((x) => /^cd/.test(x)).length >= 8, l);
  l = await of(async () => { p.locator("#app").getByRole("button", { name: "홈", exact: true }).first().click(); await wait(130); await shot("mo-home"); }, 900); ok("홈 타일이 차례로", l.filter((x) => /tile/.test(x)).length >= 2, l);
  await p.emulateMedia({ reducedMotion: "reduce" }); l = await of(() => p.locator(".tile").filter({ hasText: "인물 봇" }).click(), 900); ok("동작 줄이기를 켜면 하나도 안 움직임", !l.length, l);
} catch (e) { ok("끝까지", false, e.stack); await shot("mo-fail"); }
await app.close(); fs.rmSync(dd, { recursive: true, force: true }); console.log(bad ? `${bad}개 실패` : "움직임 시험 통과"); process.exit(bad ? 1 : 0);
