// Dusk Comfy(로컬 그림 만들기, soya님 Comfy공방 개조판 · 앱 안에 함께 들어 있음 · AGPL-3.0) 관리:
// 설치(= 앱에 들어 있는 comfy/를 사용자 폴더로 복사), 실행(원본 실행 스크립트), 상태, 그리고 127.0.0.1 API 중계.
// 앱이 뒤에서 켜고(브라우저 안 열림) 앱을 끄면 같이 끈다. 화면은 앱 창 안에 띄운다(comfyui.js). 비밀번호 없이 127.0.0.1에서만 열린다.
// 소스에서 실행 중(개발)이면 저장소의 comfy/ 폴더를 그대로 쓴다(복사 없음).
// 앱이 새 판으로 바뀌면 코드만 다시 덮어쓴다(data/·config/·Python 환경·ComfyUI·모델은 그대로). Git·내려받기 필요 없음.
const { app, net } = require("electron");
const fs = require("node:fs"), path = require("node:path"), { spawn, execFile } = require("node:child_process");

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
  return { dir: d, installed, dev: d === devDir(), bundled: !!bundled(), running: !!(await health()) && !(await stale()), starting: !!(child && child.exitCode === null), url: BASE, ui: BASE + "/?app=asset", platform: process.platform };
}
let child = null, llmBase64 = false;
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
  const out = fs.openSync(logFile(), "a");
  // 원본 실행 스크립트가 uv·Python 3.12·패키지·모델 준비를 맡는다(처음엔 오래 걸림). 브라우저는 열지 않는다(NO_BROWSER)
  const env = { ...process.env, NO_BROWSER: "1" };
  child = process.platform === "win32"
    ? spawn("cmd.exe", ["/c", path.join(d, "src", "run_en.bat"), "asset"], { cwd: d, stdio: ["ignore", out, out], windowsHide: true, env })
    : spawn("/bin/bash", [path.join(d, "src", "run_en.sh"), "asset"], { cwd: path.join(d, "src"), detached: true, stdio: ["ignore", out, out], env });
  child.on("exit", () => { try { fs.closeSync(out); } catch {} });
  if (llmBase64) {
    const timer = setInterval(async () => {
      try { if (await health()) { clearInterval(timer); await setLlmBase64(true); } } catch {}
    }, 1000);
    setTimeout(() => clearInterval(timer), 120000);
  }
  return { started: true, log: logFile() };
}
async function setLlmBase64(enabled) {
  llmBase64 = !!enabled;
  if (!(await health())) return { running: false };
  await api("POST", "/api/config", { dusk_gemini_base64: llmBase64 });
  return { running: true, enabled: llmBase64 };
}
// 끄기: 실행 스크립트와 그 아래 Python·ComfyUI까지 통째로
function stop() {
  if (!child || child.exitCode !== null) return { stopped: false };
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
module.exports = { status, install, start, stop, tail, api, bytes, setLlmBase64, BASE, PORT };
