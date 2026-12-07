// Dusk Comfy(로컬 ComfyUI 에셋 생성, 저장소 comfy/ 폴더의 별도 프로그램 · CC BY-NC-SA 4.0) 관리:
// 설치(= Dusk-Studio 저장소의 comfy-dist 브랜치를 git으로 받기), 실행(원본 실행 스크립트), 상태, 그리고 127.0.0.1 API 중계.
// 앱이 뒤에서 켜고(브라우저 안 열림) 앱을 끄면 같이 끈다. 화면은 앱 창 안에 띄운다(comfyui.js). 비밀번호 없이 127.0.0.1에서만 열린다.
// 소스에서 실행 중(개발)이면 저장소의 comfy/ 폴더를 그대로 쓴다(받기 없음).
// 코드는 섞지 않고 HTTP로만 이야기한다. 개조판 안의 업데이트(설정 › 업데이트)는 이 git 폴더를 그대로 fast-forward 한다.
const { app, net } = require("electron");
const fs = require("node:fs"), path = require("node:path"), { spawn, execFile } = require("node:child_process");

const REPO = process.env.DUSK_COMFY_REPO || "https://github.com/Pyser08/Dusk-Studio";
const BRANCH = process.env.DUSK_COMFY_BRANCH || "comfy-dist";
const PORT = Number(process.env.DUSK_COMFY_PORT) || 8189;
const BASE = `http://127.0.0.1:${PORT}`;
const devDir = () => { if (app.isPackaged) return null; const d = path.join(app.getAppPath(), "comfy"); return fs.existsSync(path.join(d, "src", "server.py")) ? d : null; };
const dir = () => process.env.DUSK_COMFY_DIR || devDir() || path.join(app.getPath("userData"), "dusk-comfy");
const logFile = () => path.join(dir(), "data", "logs", "dusk-launch.log");

const run = (cmd, args, opt = {}) => new Promise((res, rej) => execFile(cmd, args, { timeout: 0, ...opt }, (e, out, err) => (e ? rej(new Error(String(err || e.message).trim().slice(-600))) : res(String(out)))));
const hasGit = () => run("git", ["--version"]).then(() => true, () => false);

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
  const d = dir(), installed = fs.existsSync(path.join(d, "src", "server.py"));
  return { dir: d, installed, dev: d === devDir(), git: await hasGit(), running: !!(await health()) && !(await stale()), starting: !!(child && child.exitCode === null), url: BASE, ui: BASE + "/?app=asset", platform: process.platform };
}
let child = null;
async function install(log) {
  const d = dir();
  if (fs.existsSync(path.join(d, "src", "server.py"))) return { already: true };
  if (!(await hasGit())) throw new Error(process.platform === "darwin" ? "Git이 필요해요. 터미널에서 xcode-select --install 로 설치해 주세요." : "Git이 필요해요. https://git-scm.com 에서 설치해 주세요.");
  fs.mkdirSync(path.dirname(d), { recursive: true });
  log?.("내려받는 중… (처음 한 번, 수백 MB)");
  await run("git", ["clone", "--branch", BRANCH, "--single-branch", REPO, d]);
  log?.("내려받기 끝");
  return { installed: true };
}
async function start() {
  const d = dir();
  if (!fs.existsSync(path.join(d, "src", "server.py"))) throw new Error("먼저 설치해 주세요.");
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
  return { started: true, log: logFile() };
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
module.exports = { status, install, start, stop, tail, api, bytes, BASE, PORT };
