// 앱 안 ComfyUI: Dusk Studio가 ComfyUI(GPL-3.0, github.com/comfyanonymous/ComfyUI)를 직접 설치·실행·종료한다.
// 따로 도는 프로그램·화면 없이, 앱이 켜 둔 ComfyUI(127.0.0.1)에 그림 순서를 직접 맡긴다. 앱을 끄면 같이 꺼진다.
// 설치: uv(파이썬·패키지 관리자)를 받고 → ComfyUI를 정해진 버전으로 git clone → uv로 Python 3.12 가상환경과 패키지 설치.
const { app, net, shell } = require("electron");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), { spawn, execFile } = require("node:child_process");

const COMFY_TAG = process.env.DUSK_COMFY_TAG || "v0.47.3";
const UV_VER = "0.13.13";
const PORT = Number(process.env.DUSK_COMFY_PORT) || 8188;
const BASE = `http://127.0.0.1:${PORT}`;
const root = () => process.env.DUSK_COMFY_DIR || path.join(app.getPath("userData"), "comfyui");
const P = {
  comfy: () => path.join(root(), "ComfyUI"),
  venv: () => path.join(root(), ".venv"),
  py: () => (process.platform === "win32" ? path.join(root(), ".venv", "Scripts", "python.exe") : path.join(root(), ".venv", "bin", "python")),
  uv: () => path.join(root(), ".tools", process.platform === "win32" ? "uv.exe" : "uv"),
  log: () => path.join(root(), "comfyui.log"),
  ckpt: () => path.join(root(), "ComfyUI", "models", "checkpoints"),
  lora: () => path.join(root(), "ComfyUI", "models", "loras"),
};
const run = (cmd, args, opt = {}, log) => new Promise((res, rej) => {
  const c = spawn(cmd, args, { windowsHide: true, ...opt, env: { ...process.env, UV_NO_MODIFY_PATH: "1", ...(opt.env || {}) } });
  let tailBuf = "";
  const on = (b) => { const t = String(b); tailBuf = (tailBuf + t).slice(-1500); for (const l of t.split(/\r?\n/)) if (l.trim()) log?.(l.trim().slice(0, 300)); };
  c.stdout?.on("data", on); c.stderr?.on("data", on);
  c.on("error", (e) => rej(e)); c.on("close", (code) => (code === 0 ? res() : rej(new Error(`${path.basename(cmd)} 실패 (${code}): ${tailBuf.trim().slice(-500)}`))));
});
const hasGit = () => new Promise((r) => execFile("git", ["--version"], (e) => r(!e)));
const installed = () => fs.existsSync(path.join(P.comfy(), "main.py")) && fs.existsSync(P.py()) && fs.existsSync(path.join(root(), ".ready"));

async function alive() { try { const r = await net.fetch(BASE + "/system_stats", { cache: "no-store" }); return r.ok ? await r.json() : null; } catch { return null; } }
const listModels = (dir) => { try { return fs.readdirSync(dir).filter((f) => /\.(safetensors|ckpt|pt)$/i.test(f)).sort(); } catch { return []; } };
async function status() {
  const s = await alive();
  return { dir: root(), installed: installed(), git: await hasGit(), running: !!s, starting: !!(child && child.exitCode === null && !s), device: s?.devices?.[0]?.name ?? "", version: COMFY_TAG, checkpoints: listModels(P.ckpt()), loras: listModels(P.lora()), platform: process.platform };
}

// uv 받기: GitHub 릴리스의 정해진 버전(플랫폼별 묶음)
function uvAsset() {
  const a = process.arch === "arm64" ? "aarch64" : "x86_64";
  if (process.platform === "darwin") return `uv-${a}-apple-darwin.tar.gz`;
  if (process.platform === "win32") return `uv-${a}-pc-windows-msvc.zip`;
  return `uv-${a}-unknown-linux-gnu.tar.gz`;
}
async function ensureUv(log) {
  if (fs.existsSync(P.uv())) return;
  const name = uvAsset(), url = `https://github.com/astral-sh/uv/releases/download/${UV_VER}/${name}`;
  log?.(`uv ${UV_VER} 받는 중…`);
  const r = await net.fetch(url); if (!r.ok) throw new Error(`uv를 받지 못했어요 (${r.status})`);
  const tmp = path.join(os.tmpdir(), `dusk-${Date.now()}-${name}`), out = path.join(root(), ".tools");
  fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer())); fs.mkdirSync(out, { recursive: true });
  const x = path.join(out, "x"); fs.rmSync(x, { recursive: true, force: true }); fs.mkdirSync(x);
  await run("tar", ["-xf", tmp, "-C", x]); fs.rmSync(tmp, { force: true });
  const find = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { const q = find(p); if (q) return q; } else if (f.name === path.basename(P.uv())) return p; } return null; };
  const got = find(x); if (!got) throw new Error("받은 uv 묶음에서 실행 파일을 찾지 못했어요");
  fs.renameSync(got, P.uv()); fs.chmodSync(P.uv(), 0o755); fs.rmSync(x, { recursive: true, force: true });
}
// PyTorch: macOS는 기본(MPS), 윈도·리눅스는 NVIDIA가 보이면 CUDA, 아니면 CPU
const hasNvidia = () => new Promise((r) => execFile("nvidia-smi", ["-L"], (e) => r(!e)));
async function torchArgs() {
  const pkgs = ["torch", "torchvision", "torchaudio"];
  if (process.platform === "darwin") return pkgs;
  if (await hasNvidia()) return [...pkgs, "--index-url", "https://download.pytorch.org/whl/cu128"];
  return [...pkgs, "--index-url", "https://download.pytorch.org/whl/cpu"];
}
let installing = null;
function install(log) {
  if (installing) return installing;
  installing = (async () => {
    if (installed()) return { already: true };
    if (!(await hasGit())) throw new Error(process.platform === "darwin" ? "Git이 필요해요. 터미널에서 xcode-select --install 로 설치해 주세요." : "Git이 필요해요. https://git-scm.com 에서 설치해 주세요.");
    fs.mkdirSync(root(), { recursive: true });
    await ensureUv(log);
    if (!fs.existsSync(path.join(P.comfy(), "main.py"))) { log?.(`ComfyUI ${COMFY_TAG} 받는 중…`); await run("git", ["clone", "--depth", "1", "--branch", COMFY_TAG, "https://github.com/comfyanonymous/ComfyUI", P.comfy()], {}, log); }
    if (!fs.existsSync(P.py())) { log?.("Python 3.12 가상환경 만드는 중…"); await run(P.uv(), ["venv", "--python", "3.12", P.venv()], { cwd: root() }, log); }
    log?.("PyTorch 설치 중… (수 GB, 오래 걸려요)"); await run(P.uv(), ["pip", "install", "--python", P.py(), ...(await torchArgs())], { cwd: root() }, log);
    log?.("ComfyUI 패키지 설치 중…"); await run(P.uv(), ["pip", "install", "--python", P.py(), "-r", path.join(P.comfy(), "requirements.txt")], { cwd: root() }, log);
    fs.mkdirSync(P.ckpt(), { recursive: true }); fs.mkdirSync(P.lora(), { recursive: true });
    fs.writeFileSync(path.join(root(), ".ready"), COMFY_TAG);
    log?.("설치 끝. 모델 폴더에 체크포인트(.safetensors)를 넣고 실행해 주세요.");
    return { installed: true };
  })().finally(() => { installing = null; });
  return installing;
}

let child = null;
function start() {
  if (!installed()) throw new Error("먼저 설치해 주세요.");
  if (child && child.exitCode === null) return { already: true };
  const out = fs.openSync(P.log(), "a");
  fs.writeSync(out, `\n── ${new Date().toISOString()} ComfyUI ${COMFY_TAG} 시작\n`);
  const args = [path.join(P.comfy(), "main.py"), "--listen", "127.0.0.1", "--port", String(PORT), "--disable-auto-launch"];
  child = spawn(P.py(), args, { cwd: P.comfy(), stdio: ["ignore", out, out], windowsHide: true, env: { ...process.env, PYTORCH_ENABLE_MPS_FALLBACK: "1" } });
  child.on("exit", () => { try { fs.closeSync(out); } catch {} });
  return { started: true };
}
function stop() { if (child && child.exitCode === null) { child.kill(); return { stopped: true }; } return { stopped: false }; }
app.on("will-quit", () => { try { stop(); } catch {} });
function tail(n = 60) { try { return fs.readFileSync(P.log(), "utf8").split(/\r?\n/).slice(-n).join("\n"); } catch { return ""; } }
function openFolder(which) { const d = which === "lora" ? P.lora() : P.ckpt(); fs.mkdirSync(d, { recursive: true }); return shell.openPath(d); }

// ComfyUI API 중계: 그림 맡기기·기록·결과만, 주소는 127.0.0.1 고정
const ALLOW = /^\/(prompt|queue|interrupt|system_stats|history(\/[\w-]+)?|view\?[^#]*|object_info(\/\w+)?)$/;
const safe = (p) => { if (typeof p !== "string" || !ALLOW.test(p) || p.includes("..")) throw new Error("허용되지 않은 경로예요"); return BASE + p; };
async function api(method, p, body) {
  const r = await net.fetch(safe(p), { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { text: t }; }
  if (!r.ok) { const d = Object.values(j?.node_errors ?? {}).flatMap((n) => n.errors ?? []).map((x) => x.details || x.message).filter(Boolean)[0]; throw new Error([j?.error?.message || j?.error || `ComfyUI 오류 (${r.status})`, d].filter(Boolean).join(": ").slice(0, 400)); }
  return j;
}
async function bytes(p) { const r = await net.fetch(safe(p)); if (!r.ok) throw new Error(`그림을 받지 못했어요 (${r.status})`); return new Uint8Array(await r.arrayBuffer()); }
module.exports = { status, install, start, stop, tail, api, bytes, openFolder, BASE, PORT, ALLOW };
