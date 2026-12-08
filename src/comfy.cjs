// Dusk Comfy(로컬 그림 만들기, soya님 Comfy공방 개조판 · 앱 안에 함께 들어 있음 · AGPL-3.0) 관리:
// 설치(= 앱에 들어 있는 comfy/를 사용자 폴더로 복사), 실행(원본 실행 스크립트), 상태, 그리고 127.0.0.1 API 중계.
// 앱이 켜질 때 Python 환경이 이미 있으면 뒤에서 바로 켜고(브라우저 안 열림, autostart) 앱을 끄면 같이 끈다. 화면은 앱 창 안에 띄운다(comfyui.js). 비밀번호 없이 127.0.0.1에서만 열린다.
// 소스에서 실행 중(개발)이면 저장소의 comfy/ 폴더를 그대로 쓴다(복사 없음).
// 앱이 새 판으로 바뀌면 코드만 다시 덮어쓴다(data/·config/·Python 환경·ComfyUI·모델은 그대로). Git·내려받기 필요 없음.
const { app, net } = require("electron");
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto"), { spawn, execFile } = require("node:child_process");

const PORT = Number(process.env.DUSK_COMFY_PORT) || 8189;
const BASE = `http://127.0.0.1:${PORT}`;
const devDir = () => { if (app.isPackaged) return null; const d = path.join(app.getAppPath(), "comfy"); return fs.existsSync(path.join(d, "src", "server.py")) ? d : null; };
// 설치 위치: 기본은 앱 데이터 폴더 안. 사용자가 고른 폴더는 앱 데이터의 comfy-location.json에 적어 둔다(설정 › 로컬 그림 › 위치 바꾸기)
const defaultDir = () => path.join(app.getPath("userData"), "dusk-comfy");
const locFile = () => path.join(app.getPath("userData"), "comfy-location.json");
const chosen = () => { try { const d = JSON.parse(fs.readFileSync(locFile(), "utf8"))?.dir; return typeof d === "string" && path.isAbsolute(d) ? d : null; } catch { return null; } };
const dir = () => process.env.DUSK_COMFY_DIR || devDir() || chosen() || defaultDir();
// 설치판에 같이 들어 있는 원본(electron-builder extraResources)
const bundled = () => { if (!app.isPackaged) return null; const d = path.join(process.resourcesPath, "comfy"); return fs.existsSync(path.join(d, "src", "server.py")) ? d : null; };
const STAMP = ".dusk-bundle";
const want = () => `${app.getVersion()}+${require("../package.json").studioVersion || ""}`;
const logFile = () => path.join(dir(), "data", "logs", "dusk-launch.log");

async function health() {
  try { const r = await net.fetch(BASE + "/api/dusk/health", { cache: "no-store" }); return r.ok ? await r.json() : null; } catch { return null; }
}
// 예전 판(비밀번호 있는 것)이 뒤에 남아 있는지: 이 판은 /api/frontend-auth/status가 state "disabled"를 준다
async function stale() {
  try { const r = await net.fetch(BASE + "/api/frontend-auth/status", { cache: "no-store" }); if (r.status === 404) return false; const j = await r.json(); return j?.state !== "disabled"; } catch { return false; }
}
// 이 포트(Dusk Comfy 전용)를 잡고 있는 프로세스를 끈다 — 앱 밖에서 켜졌거나 예전에 앱이 남겨 둔 것
async function killPort() {
  const pids = await new Promise((res) => {
    if (process.platform === "win32") execFile("powershell", ["-NoProfile", "-Command", `(Get-NetTCPConnection -LocalPort ${PORT} -State Listen -ErrorAction SilentlyContinue).OwningProcess`], (e, out) => res(String(out || "").split(/\s+/).filter(Boolean)));
    else execFile("lsof", ["-ti", `tcp:${PORT}`, "-sTCP:LISTEN"], (e, out) => res(String(out || "").split(/\s+/).filter(Boolean)));
  });
  for (const pid of new Set(pids)) { try { if (process.platform === "win32") execFile("taskkill", ["/pid", pid, "/T", "/F"]); else process.kill(Number(pid), "SIGTERM"); } catch {} }
  for (let i = 0; i < 20 && (await health()); i++) await new Promise((r) => setTimeout(r, 500));
  return pids.length;
}
async function status() {
  const d = dir(), installed = fs.existsSync(path.join(d, "src", "server.py")) || !!bundled();
  return { dir: d, custom: !!chosen() && d === chosen(), fixed: !!(process.env.DUSK_COMFY_DIR || devDir()), defaultDir: defaultDir(), installed, dev: d === devDir(), bundled: !!bundled(), running: !!(await health()) && !(await stale()), starting: !!(child && child.exitCode === null), mode, prepared: prepared(), url: BASE, ui: BASE + "/?app=asset", platform: process.platform };
}
let child = null, llmBase64 = false, llmRisu64 = null, mode = "";
// 빠른 길: 준비 단계(uv sync·영상 도구·모델·폴더)는 처음 설치 때와 코드·패키지 목록이 바뀌었을 때만 돈다.
// 한 번 끝까지 준비해서 서버가 떴으면 .venv 안에 표식을 남기고, 다음부터는 .venv의 python으로 launch.py를 바로 실행한다.
const UV_VERSION = "0.11.8";
const srcDir = () => path.join(dir(), "src");
const venvPy = () => path.join(srcDir(), ".venv", ...(process.platform === "win32" ? ["Scripts", "python.exe"] : ["bin", "python"]));
const readyFile = () => path.join(srcDir(), ".venv", ".dusk-ready");
const PREP = ["pyproject.toml", "uv.lock", "ensure_models.py", "ensure_video_tools.py", "app_paths.py", "run_en.sh", "run_en.bat"];
function fingerprint() {
  const h = crypto.createHash("sha256").update(want());
  for (const f of PREP) { h.update("\0" + f + "\0"); try { h.update(fs.readFileSync(path.join(srcDir(), f))); } catch {} }
  return h.digest("hex");
}
const prepared = () => { try { return fs.existsSync(venvPy()) && fs.readFileSync(readyFile(), "utf8").trim() === fingerprint(); } catch { return false; } };
const markReady = () => { try { fs.writeFileSync(readyFile(), fingerprint()); } catch {} };
const unmark = () => { try { fs.rmSync(readyFile(), { force: true }); } catch {} };
// 원본 실행 스크립트(uv run)가 만들어 주는 환경을 똑같이: .venv·uv를 PATH 앞에, Windows는 ffmpeg·임시 폴더·UTF-8까지
function fastEnv() {
  const s = srcDir(), win = process.platform === "win32", sep = win ? ";" : ":";
  const pre = [path.join(s, ".venv", win ? "Scripts" : "bin"), path.join(s, ".tools", "uv-" + UV_VERSION)];
  const env = { ...process.env, NO_BROWSER: "1", VIRTUAL_ENV: path.join(s, ".venv") };
  if (win) {
    pre.push(path.join(s, ".tools", "ffmpeg", "bin"));
    const tmp = path.join(s, ".tools", "tmp"); fs.mkdirSync(tmp, { recursive: true });
    Object.assign(env, { UV_CACHE_DIR: path.join(s, ".tools", "uv-cache"), TEMP: tmp, TMP: tmp, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8:backslashreplace" });
  }
  const key = Object.keys(env).find((k) => k.toUpperCase() === "PATH") || "PATH";
  env[key] = [...pre, env[key] || ""].join(sep);
  return env;
}
// 앱에 들어 있는 코드를 사용자 폴더로(처음 한 번, 그리고 앱이 새 판일 때). 몇 초면 끝난다
function sync(log) {
  const src = bundled(), d = dir();
  if (!src || d === devDir() || process.env.DUSK_COMFY_DIR) return { skipped: true };
  const stamp = path.join(d, STAMP);
  let cur = ""; try { cur = fs.readFileSync(stamp, "utf8").trim(); } catch {}
  if (cur === want() && fs.existsSync(path.join(d, "src", "server.py"))) return { already: true };
  log?.(cur ? "새 판으로 코드 바꾸는 중…" : "준비하는 중…");
  fs.mkdirSync(d, { recursive: true });
  fs.cpSync(src, d, { recursive: true, force: true });
  if (process.platform !== "win32") try { fs.chmodSync(path.join(d, "src", "run_en.sh"), 0o755); } catch {}
  fs.writeFileSync(stamp, want());
  return { installed: true };
}
async function install(log) {
  if (fs.existsSync(path.join(dir(), "src", "server.py")) && !bundled()) return { already: true };
  if (!bundled() && !devDir() && !process.env.DUSK_COMFY_DIR) throw new Error("이 판에는 Dusk Comfy가 들어 있지 않아요.");
  return sync(log);
}
async function start() {
  const d = dir();
  if (child && child.exitCode === null) return { already: true };
  sync();
  if (!fs.existsSync(path.join(d, "src", "server.py"))) throw new Error("Dusk Comfy 파일을 찾지 못했어요.");
  if (child && child.exitCode === null) return { already: true };
  if (await health()) { if (!(await stale())) return { already: true }; await killPort(); }
  fs.mkdirSync(path.dirname(logFile()), { recursive: true });
  const fast = prepared();
  log(fast ? "--- 빠른 실행(.venv python → launch.py) ---" : "--- 전체 준비 후 실행(run_en) ---");
  spawnServer(fast);
  if (llmBase64) {
    const timer = setInterval(async () => {
      try { if (await health()) { clearInterval(timer); await setLlmBase64(true); } } catch {}
    }, 1000);
    setTimeout(() => clearInterval(timer), 120000);
  }
  if (llmRisu64?.enabled) {
    const timer = setInterval(async () => {
      try { if (await health()) { clearInterval(timer); await setLlmRisu64(llmRisu64); } } catch {}
    }, 1000);
    setTimeout(() => clearInterval(timer), 120000);
  }
  return { started: true, fast: mode === "fast", log: logFile() };
}
const log = (m) => { try { fs.mkdirSync(path.dirname(logFile()), { recursive: true }); fs.appendFileSync(logFile(), `[DUSK ${new Date().toISOString()}] ${m}\n`); } catch {} };
function spawnServer(fast) {
  const d = dir(), s = srcDir(), win = process.platform === "win32";
  const out = fs.openSync(logFile(), "a");
  mode = fast ? "fast" : "full";
  if (fast) {
    // run_en 끝부분과 같은 호출: python -u launch.py asset
    child = spawn(venvPy(), ["-u", path.join(s, "launch.py"), "asset"], { cwd: s, detached: !win, stdio: ["ignore", out, out], windowsHide: true, env: fastEnv() });
  } else {
    // 원본 실행 스크립트가 uv·Python 3.12·패키지·모델 준비를 맡는다(처음엔 오래 걸림). 브라우저는 열지 않는다(NO_BROWSER)
    const env = { ...process.env, NO_BROWSER: "1" };
    child = win
      ? spawn("cmd.exe", ["/c", path.join(s, "run_en.bat"), "asset"], { cwd: d, stdio: ["ignore", out, out], windowsHide: true, env })
      : spawn("/bin/bash", [path.join(s, "run_en.sh"), "asset"], { cwd: s, detached: true, stdio: ["ignore", out, out], env });
  }
  const me = child, t0 = Date.now(); let up = false;
  // 서버가 건강해지면: 전체 준비가 끝까지 됐다는 뜻이니 표식을 남긴다(다음부터 빠른 길)
  const watch = setInterval(async () => {
    if (me.exitCode !== null || Date.now() - t0 > 60 * 60e3) return clearInterval(watch);
    if (await health()) { clearInterval(watch); up = true; if (!fast) markReady(); }
  }, 500);
  me.on("exit", (code) => {
    clearInterval(watch); try { fs.closeSync(out); } catch {}
    // 빠른 길이 서버를 못 띄우고 끝났으면 표식을 지우고 전체 준비로 한 번 더(패키지가 깨졌거나 모델이 빠진 경우)
    if (fast && !up && !stopping && child === me) { log(`빠른 실행이 끝남(code ${code}) → 전체 준비로 다시`); unmark(); spawnServer(false); }
  });
}
let stopping = false;
// 앱이 켜질 때: 설치돼 있고 Python 환경이 이미 있으면 서버를 뒤에서 바로 켠다(처음 설치는 사용자가 누를 때만)
async function autostart() {
  if (process.env.DUSK_COMFY_NO_AUTOSTART) return { skipped: true };
  try { sync(); } catch {}
  if (!fs.existsSync(path.join(srcDir(), "server.py")) || !fs.existsSync(venvPy())) return { skipped: true };
  return start();
}
async function setLlmBase64(enabled) {
  llmBase64 = !!enabled;
  if (!(await health())) return { running: false };
  await api("POST", "/api/config", { dusk_gemini_base64: llmBase64 });
  return { running: true, enabled: llmBase64 };
}
async function setLlmRisu64(config) {
  llmRisu64 = config && typeof config === "object" ? structuredClone(config) : { enabled: false };
  if (!(await health())) return { running: false };
  await api("POST", "/api/config", { dusk_risu64: llmRisu64 });
  return { running: true, enabled: !!llmRisu64.enabled };
}
// 끄기: 실행 스크립트와 그 아래 Python·ComfyUI까지 통째로
function stop() {
  if (!child || child.exitCode !== null) return { stopped: false };
  stopping = true; setTimeout(() => { stopping = false; }, 3000);
  try { if (process.platform === "win32") execFile("taskkill", ["/pid", String(child.pid), "/T", "/F"]); else process.kill(-child.pid, "SIGTERM"); } catch { try { child.kill(); } catch {} }
  return { stopped: true };
}
app.on("will-quit", () => { try { stop(); } catch {} });
function tail(n = 60) { try { return fs.readFileSync(logFile(), "utf8").split(/\r?\n/).slice(-n).join("\n"); } catch { return ""; } }

// API 중계: 경로는 /api/ 아래만, 주소는 127.0.0.1 고정
const safe = (p) => { if (typeof p !== "string" || !p.startsWith("/api/") || p.includes("..")) throw new Error("허용되지 않은 경로예요"); return BASE + p; };
async function api(method, p, body) {
  const r = await net.fetch(safe(p), { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { text: t }; }
  if (!r.ok) throw new Error(j?.error || `Dusk Comfy 오류 (${r.status})`);
  return j;
}
async function bytes(p) {
  const r = await net.fetch(safe(p));
  if (!r.ok) throw new Error(`그림을 받지 못했어요 (${r.status})`);
  return new Uint8Array(await r.arrayBuffer());
}
// ---- 설치 위치 바꾸기 ----
// 고른 폴더가 이미 Dusk Comfy 폴더(src/server.py가 있음)거나 이름이 dusk-comfy면 그대로, 아니면 그 안에 dusk-comfy를 만든다
const target = (picked) => { const d = path.resolve(String(picked || "")); return fs.existsSync(path.join(d, "src", "server.py")) || path.basename(d).toLowerCase() === "dusk-comfy" ? d : path.join(d, "dusk-comfy"); };
const existingParent = (d) => { let x = d; while (!fs.existsSync(x)) { const up = path.dirname(x); if (up === x) return null; x = up; } return x; };
const freeBytes = (d) => { try { const st = fs.statfsSync(existingParent(d)); return st.bavail * st.bsize; } catch { return null; } };
function sizeOf(d) { let n = 0; const walk = (x) => { let es = []; try { es = fs.readdirSync(x, { withFileTypes: true }); } catch { return; } for (const e of es) { const f = path.join(x, e.name); if (e.isSymbolicLink()) continue; if (e.isDirectory()) walk(f); else try { n += fs.statSync(f).size; } catch {} } }; walk(d); return n; }
const NEED = 15 * 1024 ** 3;   // 처음 설치(Python·ComfyUI·기본 모델)에 대략 필요한 자리
const inside = (a, b) => { const r = path.relative(b, a); return r === "" || (!!r && !r.startsWith("..") && !path.isAbsolute(r)); };
function checkDir(picked) {
  if (!picked || !path.isAbsolute(String(picked))) return { ok: false, error: "폴더를 골라 주세요." };
  const d = target(picked), cur = dir(), warns = [], win = process.platform === "win32";
  if (process.env.DUSK_COMFY_DIR || devDir()) return { ok: false, dir: d, error: "지금은 위치가 고정돼 있어요(소스 실행 또는 DUSK_COMFY_DIR)." };
  if (app.isPackaged && inside(d, path.dirname(process.resourcesPath))) return { ok: false, dir: d, error: "앱 설치 폴더 안에는 둘 수 없어요(업데이트 때 지워져요)." };
  if (d !== cur && (inside(d, cur) || inside(cur, d))) return { ok: false, dir: d, error: "지금 설치 폴더의 안이나 바깥 폴더로는 옮길 수 없어요. 다른 폴더를 골라 주세요." };
  const base = existingParent(d); if (!base) return { ok: false, dir: d, error: "그 드라이브를 찾지 못했어요." };
  try { const t = path.join(base, `.dusk-write-test-${process.pid}`); fs.writeFileSync(t, "x"); fs.rmSync(t, { force: true }); } catch { return { ok: false, dir: d, error: "그 폴더에 쓸 수 없어요(권한). 다른 폴더를 골라 주세요." }; }
  if (/[^\x00-\x7f]/.test(d)) warns.push(win ? "경로에 한글 같은 영문 밖 글자가 있어요. 윈도우에서 Python·ComfyUI가 이런 경로에서 깨질 수 있어요. 영문 경로(예: D:\\DuskComfy)를 권해요." : "경로에 영문 밖 글자가 있어요. 대부분 괜찮지만, 문제가 생기면 영문 경로로 옮겨 주세요.");
  if (/\s/.test(d)) warns.push("경로에 띄어쓰기가 있어요. 대부분 괜찮지만 일부 확장 노드가 깨질 수 있어요.");
  if (win && d.length > 80) warns.push("경로가 길어요. 윈도우는 긴 경로에서 패키지 설치가 실패할 수 있어 짧은 경로를 권해요.");
  const exists = fs.existsSync(path.join(d, "src", "server.py")), installed = fs.existsSync(path.join(cur, "src", "server.py")) && cur !== d;
  const free = freeBytes(d); let sameDisk = false; try { sameDisk = fs.statSync(base).dev === fs.statSync(existingParent(cur) ?? base).dev; } catch {}
  const size = installed && !sameDisk ? sizeOf(cur) : 0, need = Math.max(exists ? 0 : NEED, size * 1.05);
  if (free != null && free < need) warns.push(`남은 자리가 ${(free / 1024 ** 3).toFixed(1)}GB예요. ${installed && !sameDisk ? "옮기려면" : "설치하려면"} 약 ${Math.ceil(need / 1024 ** 3)}GB가 필요해요.`);
  const busy = fs.existsSync(d) && !exists && fs.readdirSync(d).filter((x) => !x.startsWith(".")).length > 0;
  return { ok: true, dir: d, cur, warns, free, size, sameDisk, exists, installed, busy };
}
const writeLoc = (d) => { if (!d || d === defaultDir()) { fs.rmSync(locFile(), { force: true }); return; } fs.mkdirSync(path.dirname(locFile()), { recursive: true }); fs.writeFileSync(locFile() + ".tmp", JSON.stringify({ dir: d })); fs.renameSync(locFile() + ".tmp", locFile()); };
// how: "move"(지금 설치를 통째로 옮김) · "fresh"(새 위치에 새로 설치, 기존 폴더는 그대로 둠) · "use"(그 폴더에 이미 있는 설치를 씀)
// picked가 null이면 기본 위치로 돌아간다
async function setDir(picked, how, say = () => {}) {
  const d = picked == null ? defaultDir() : target(picked), cur = dir();
  if (picked != null) { const c = checkDir(picked); if (!c.ok) throw new Error(c.error); }
  if (d === cur) { writeLoc(d); return { dir: d, same: true }; }
  const wasUp = !!(child && child.exitCode === null) || !!(await health());
  if (wasUp) { say("Dusk Comfy를 끄는 중…"); stop(); await killPort(); for (let i = 0; i < 20 && child && child.exitCode === null; i++) await new Promise((r) => setTimeout(r, 300)); }
  if (how === "move" && fs.existsSync(path.join(cur, "src", "server.py"))) {
    if (fs.existsSync(path.join(d, "src", "server.py")) || (fs.existsSync(d) && fs.readdirSync(d).filter((x) => !x.startsWith(".")).length)) throw new Error("옮길 폴더가 비어 있지 않아요. 빈 폴더를 골라 주세요.");
    fs.mkdirSync(path.dirname(d), { recursive: true }); if (fs.existsSync(d)) fs.rmSync(d, { recursive: true, force: true });
    say("옮기는 중… (모델이 많으면 오래 걸려요)");
    try { fs.renameSync(cur, d); } catch (e) { if (e.code !== "EXDEV" && e.code !== "EPERM") throw e; await fs.promises.cp(cur, d, { recursive: true, force: true, verbatimSymlinks: true }); say("옛 폴더 정리 중…"); fs.rmSync(cur, { recursive: true, force: true }); }
    // Python 가상환경(.venv)은 경로가 박혀 있어 옮기면 깨진다 → 지우고 다음 실행 때 다시 만든다(패키지 받은 캐시가 있어 금방). 모델·설정·결과물은 그대로
    fs.rmSync(path.join(d, "src", ".venv"), { recursive: true, force: true });
  }
  writeLoc(d);
  if (how !== "use" || !fs.existsSync(path.join(d, "src", "server.py"))) { try { sync(say); } catch (e) { say(String(e?.message ?? e)); } }
  if (wasUp && fs.existsSync(path.join(d, "src", "server.py"))) { start().catch(() => {}); }
  return { dir: d, moved: how === "move", restarted: wasUp };
}
module.exports = { status, checkDir, setDir, install, start, autostart, stop, tail, api, bytes, setLlmBase64, setLlmRisu64, BASE, PORT };
