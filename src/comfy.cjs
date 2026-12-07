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
const dir = () => process.env.DUSK_COMFY_DIR || devDir() || path.join(app.getPath("userData"), "dusk-comfy");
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
  return { dir: d, installed, dev: d === devDir(), bundled: !!bundled(), running: !!(await health()) && !(await stale()), starting: !!(child && child.exitCode === null), mode, prepared: prepared(), url: BASE, ui: BASE + "/?app=asset", platform: process.platform };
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
module.exports = { status, install, start, autostart, stop, tail, api, bytes, setLlmBase64, setLlmRisu64, BASE, PORT };
