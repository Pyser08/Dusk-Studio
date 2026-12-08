// Dusk Comfy 설치 위치 바꾸기: 가짜 electron으로 comfy.cjs의 checkDir·setDir을 시험한다 (옮기기·새로 설치·있는 것 쓰기·기본으로)
import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { createRequire } from "node:module"; import Module from "node:module";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-comfydir-")), ud = path.join(tmp, "userData"), res = path.join(tmp, "app", "resources");
fs.mkdirSync(path.join(res, "comfy", "src"), { recursive: true }); fs.writeFileSync(path.join(res, "comfy", "src", "server.py"), "#"); fs.writeFileSync(path.join(res, "comfy", "src", "run_en.sh"), "#");
process.resourcesPath = res;
const fakeApp = { isPackaged: true, getPath: () => ud, getVersion: () => "0.0.1", getAppPath: () => tmp, on: () => {} };
const load = Module._load; Module._load = function (req, ...a) { if (req === "electron") return { app: fakeApp, net: { fetch: async () => { throw new Error("off"); } } }; return load.call(this, req, ...a); };
const C = createRequire(import.meta.url)("../src/comfy.cjs");
const log = []; const say = (m) => log.push(m);
let s = await C.status(); assert.equal(s.dir, path.join(ud, "dusk-comfy")); assert.equal(s.custom, false);
await C.install(say); assert.ok(fs.existsSync(path.join(ud, "dusk-comfy", "src", "server.py")));
// 설치된 것에 모델·가상환경이 있다고 치고
fs.mkdirSync(path.join(ud, "dusk-comfy", "models"), { recursive: true }); fs.writeFileSync(path.join(ud, "dusk-comfy", "models", "m.safetensors"), "M");
fs.mkdirSync(path.join(ud, "dusk-comfy", "src", ".venv"), { recursive: true }); fs.writeFileSync(path.join(ud, "dusk-comfy", "src", ".venv", "x"), "v");
// 검사: 지금 폴더 안 금지, 앱 폴더 안 금지, 띄어쓰기·한글 경고
assert.equal(C.checkDir(path.join(ud, "dusk-comfy", "sub")).ok, false);
assert.equal(C.checkDir(path.join(res, "x")).ok, false);
const pick = path.join(tmp, "내 폴더"); fs.mkdirSync(pick); const c = C.checkDir(pick);
assert.ok(c.ok, c.error); assert.equal(c.dir, path.join(pick, "dusk-comfy")); assert.ok(c.installed); assert.ok(c.warns.some((w) => /띄어쓰기/.test(w)) && c.warns.some((w) => /영문 밖/.test(w)), c.warns);
// 옮기기: 모델은 그대로, .venv는 지움, 위치 기억
let r = await C.setDir(pick, "move", say); assert.equal(r.dir, path.join(pick, "dusk-comfy"));
assert.ok(fs.existsSync(path.join(r.dir, "models", "m.safetensors"))); assert.ok(!fs.existsSync(path.join(r.dir, "src", ".venv"))); assert.ok(!fs.existsSync(path.join(ud, "dusk-comfy")));
s = await C.status(); assert.equal(s.dir, r.dir); assert.equal(s.custom, true); assert.ok(s.installed);
// 새로 설치: 새 곳에 코드 복사, 지금 폴더는 그대로
const p2 = path.join(tmp, "D2"); fs.mkdirSync(p2); r = await C.setDir(p2, "fresh", say);
assert.ok(fs.existsSync(path.join(p2, "dusk-comfy", "src", "server.py"))); assert.ok(fs.existsSync(path.join(pick, "dusk-comfy", "models", "m.safetensors")));
// 있는 것 쓰기: 이미 설치된 폴더를 고르면 그 폴더 그대로
const c3 = C.checkDir(path.join(pick, "dusk-comfy")); assert.ok(c3.exists); r = await C.setDir(path.join(pick, "dusk-comfy"), "use", say); assert.equal((await C.status()).dir, path.join(pick, "dusk-comfy"));
// 비어 있지 않은 곳으로 옮기기는 거절
const p4 = path.join(tmp, "dusk-comfy"); fs.mkdirSync(p4); fs.writeFileSync(path.join(p4, "a.txt"), "a"); await assert.rejects(C.setDir(p4, "move", say), /비어 있지 않/);
// 기본 위치로
r = await C.setDir(null, "fresh", say); s = await C.status(); assert.equal(s.dir, path.join(ud, "dusk-comfy")); assert.equal(s.custom, false); assert.ok(!fs.existsSync(path.join(ud, "comfy-location.json")));
fs.rmSync(tmp, { recursive: true, force: true });
console.log("Comfy 설치 위치 ok");
