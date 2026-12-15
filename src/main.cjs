const { app, BrowserWindow, protocol, net, ipcMain, shell, safeStorage, dialog } = require("electron");
const fs = require("node:fs"), path = require("node:path"), { pathToFileURL } = require("node:url");
if (process.env.DUSK_DATA) app.setPath("userData", path.resolve(process.env.DUSK_DATA));
protocol.registerSchemesAsPrivileged([{ scheme: "dusk", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
const OUT = path.join(__dirname, "../out"), ORIGIN = "dusk://app";
const kvDir = () => path.join(app.getPath("userData"), "kv"), secretFile = () => path.join(app.getPath("userData"), "secrets.bin");
const MIME = { ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".mp3": "audio/mpeg", ".webp": "image/webp" };
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline' https:; img-src * data: blob:; media-src * data: blob:; font-src * data:; connect-src 'self' data: blob:; frame-src http://127.0.0.1:*; object-src 'none'; base-uri 'none'";
// 엔진의 /proxy2: 모델·NAI 요청을 메인 프로세스가 대신 보낸다(CORS 없음). 앱 화면에서 온 것만 받는다.
// 화면이 요청을 끊어도 이 통로(protocol)는 메인에 알려 주지 않는다 → 화면이 번호를 붙여 보내고, 멈추면 proxy:abort로 직접 끊는다
const inflight = new Map();
async function proxy(req) {
  if (req.headers.get("origin") && req.headers.get("origin") !== ORIGIN) return new Response("", { status: 403 });
  const url = decodeURIComponent(req.headers.get("risu-url") ?? ""), headers = JSON.parse(decodeURIComponent(req.headers.get("risu-header") ?? "%7B%7D"));
  if (!/^https?:\/\//.test(url)) return new Response("주소가 올바르지 않아요", { status: 400 });
  const body = ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.from(await req.arrayBuffer());
  const id = req.headers.get("x-dusk-req"), ac = new AbortController(); if (id) { inflight.set(id, ac); if (inflight.size > 200) inflight.delete(inflight.keys().next().value); }
  try { const r = await net.fetch(url, { method: req.method, headers, body, bypassCustomProtocolHandlers: true, signal: ac.signal }); const h = new Headers(r.headers); for (const k of ["content-encoding", "content-length", "transfer-encoding", "set-cookie"]) h.delete(k); return new Response(r.body, { status: r.status, headers: h }); }
  catch (e) { return new Response(JSON.stringify({ error: { message: String(e?.message ?? e) } }), { status: 502, headers: { "content-type": "application/json" } }); }
}
function serve(req) {
  const u = new URL(req.url);
  if (u.host !== "app") return new Response("", { status: 404 });
  if (u.pathname === "/proxy2") return proxy(req);
  const f = path.normalize(path.join(OUT, u.pathname === "/" ? "index.html" : decodeURIComponent(u.pathname)));
  if (!f.startsWith(OUT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return new Response("", { status: 404 });
  return new Response(fs.readFileSync(f), { headers: { "content-type": MIME[path.extname(f)] ?? "application/octet-stream", ...(f.endsWith(".html") ? { "content-security-policy": CSP } : {}) } });
}
const own = (e) => { if (!e.senderFrame?.url.startsWith(ORIGIN + "/") || e.senderFrame.parent) throw new Error("허용되지 않은 창이에요"); };
const file = (k) => { if (typeof k !== "string" || !k || k.length > 110) throw new Error("저장 이름이 올바르지 않아요"); return path.join(kvDir(), Buffer.from(k).toString("hex")); };
const atomic = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 }); fs.writeFileSync(f + ".tmp", d, { mode: 0o600 }); fs.renameSync(f + ".tmp", f); };
const on = (n, f) => ipcMain.handle(n, (e, ...a) => { own(e); return f(...a); });
on("proxy:abort", (id) => { inflight.get(String(id))?.abort(); inflight.delete(String(id)); });
on("kv:get", (k) => (fs.existsSync(file(k)) ? new Uint8Array(fs.readFileSync(file(k))) : null));
on("kv:set", (k, v) => atomic(file(k), Buffer.from(v)));
on("kv:del", (k) => fs.rmSync(file(k), { force: true }));
on("kv:keys", (p) => (fs.existsSync(kvDir()) ? fs.readdirSync(kvDir()) : []).filter((f) => /^[0-9a-f]+$/.test(f)).map((f) => Buffer.from(f, "hex").toString()).filter((k) => k.startsWith(p ?? "")));
on("secret:load", () => { if (!fs.existsSync(secretFile())) return {}; try { return JSON.parse(safeStorage.decryptString(fs.readFileSync(secretFile()))); } catch { return {}; } });
on("secret:save", (o) => { if (!safeStorage.isEncryptionAvailable()) return false; atomic(secretFile(), safeStorage.encryptString(JSON.stringify(o))); return true; });
// ---- 구독 CLI(Claude Code·Codex)를 모델처럼: 이 컴퓨터 안 OpenAI 호환 주소 ----
const cliMod = require("./cli.cjs"), cli = cliMod.createCliServer();
on("cli:runtime", async () => { await cli.ready; return { url: cli.url, token: cli.token, codexModels: cliMod.codexModels() }; });
on("cli:state", async () => { await cli.ready; const [claude, codex] = await Promise.all([cliMod.status("claude-cli"), cliMod.status("codex-cli")]); return { url: cli.url, token: cli.token, claude, codex }; });
on("cli:install", (kind) => cliMod.install(kind, (l) => { for (const w of BrowserWindow.getAllWindows()) w.webContents.send("cli:install-line", kind, l); }));
on("cli:test", async (kind, model) => (await cliMod.complete(kind, model, [{ role: "user", content: "연결 시험이에요. '연결됨'이라고만 답해 주세요." }])).text);
// ---- GitHub Copilot 로그인(기기 코드). 받은 GitHub 토큰은 화면이 암호화 저장소에 넣는다 ----
const copilot = require("./copilot.cjs");
on("copilot:login-start", async () => { const r = await copilot.loginStart(net.fetch.bind(net)); shell.openExternal(r.url); return r; });
on("copilot:login-poll", (code) => copilot.loginPoll(code, net.fetch.bind(net)));
// ---- Comfy공방(로컬 ComfyUI 에셋 생성, 앱에 함께 들어 있음) ----
const comfy = require("./comfy.cjs");
on("comfy:status", () => comfy.status());
ipcMain.handle("comfy:install", (e) => { own(e); return comfy.install((m) => { if (!e.sender.isDestroyed()) e.sender.send("comfy:log", m); }); });
on("comfy:start", () => comfy.start());
on("comfy:stop", () => comfy.stop());
on("comfy:tail", (n) => comfy.tail(n));
on("comfy:api", (method, p, body) => comfy.api(String(method || "GET").toUpperCase(), p, body));
on("comfy:llm-base64", (enabled) => comfy.setLlmBase64(enabled));
on("comfy:llm-risu64", (config) => comfy.setLlmRisu64(config));
on("comfy:bytes", (p) => comfy.bytes(p));
// 설치 위치: 폴더 고르기 창 → 검사(쓰기 권한·남은 자리·경로 경고) → 옮기기/새로 설치/있는 것 쓰기
ipcMain.handle("comfy:pick-dir", async (e) => { own(e); const w = BrowserWindow.fromWebContents(e.sender); const r = await dialog.showOpenDialog(w, { title: "Comfy공방 설치 폴더", properties: ["openDirectory", "createDirectory"] }); return r.canceled || !r.filePaths[0] ? null : comfy.checkDir(r.filePaths[0]); });
on("comfy:check-dir", (d) => comfy.checkDir(d));
ipcMain.handle("comfy:set-dir", (e, d, how) => { own(e); return comfy.setDir(d ?? null, String(how || "fresh"), (m) => { if (!e.sender.isDestroyed()) e.sender.send("comfy:log", m); }); });
// ---- 앱 자동 업데이트(GitHub 최신 릴리스) ----
const upd = require("./updater.cjs");
on("upd:check", () => upd.check());
ipcMain.handle("upd:install", (e) => { own(e); return upd.install((p) => { if (!e.sender.isDestroyed()) e.sender.send("upd:progress", p); }); });
on("upd:auto", () => app.isPackaged && !process.env.DUSK_NO_UPDATE);
app.whenReady().then(() => {
  protocol.handle("dusk", serve);
  // Comfy공방: 이미 한 번 준비된 컴퓨터면 앱이 켜지자마자 뒤에서 서버를 켜 둔다(탭을 누르면 바로 열리게)
  setTimeout(() => comfy.autostart().catch((e) => console.warn("Comfy공방 autostart:", e?.message ?? e)), 0);
  const win = new BrowserWindow({ width: 1500, height: 940, minWidth: 900, minHeight: 560, title: "Dusk Studio", backgroundColor: "#17161d", webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  win.webContents.session.setPermissionRequestHandler((_w, p, cb) => cb(p === "clipboard-sanitized-write"));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith(ORIGIN + "/")) e.preventDefault(); });
  win.loadURL(ORIGIN + "/" + (() => { const q = [process.env.DUSK_ALL && "all=1", process.env.DUSK_NO_TOUR && "notour=1", process.env.DUSK_BARE_BOT && "bare=1"].filter(Boolean).join("&"); return q ? "?" + q : ""; })()); // 베타: 모듈·페르소나·플러그인은 숨김(DUSK_ALL=1이면 보임)
}).catch((e) => { dialog.showErrorBox("시작하지 못했어요", String(e?.message ?? e)); app.quit(); });
app.on("window-all-closed", () => { cli.close(); app.quit(); });
