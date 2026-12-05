const { app, BrowserWindow, protocol, net, ipcMain, shell, safeStorage, dialog } = require("electron");
const fs = require("node:fs"), path = require("node:path"), { pathToFileURL } = require("node:url");
if (process.env.DUSK_DATA) app.setPath("userData", path.resolve(process.env.DUSK_DATA));
protocol.registerSchemesAsPrivileged([{ scheme: "dusk", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
const OUT = path.join(__dirname, "../out"), ORIGIN = "dusk://app";
const kvDir = () => path.join(app.getPath("userData"), "kv"), secretFile = () => path.join(app.getPath("userData"), "secrets.bin");
const MIME = { ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".mp3": "audio/mpeg", ".webp": "image/webp" };
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline' https:; img-src * data: blob:; media-src * data: blob:; font-src * data:; connect-src 'self' data: blob:; frame-src 'none'; object-src 'none'; base-uri 'none'";
// 엔진의 /proxy2: 모델·NAI 요청을 메인 프로세스가 대신 보낸다(CORS 없음). 앱 화면에서 온 것만 받는다.
async function proxy(req) {
  if (req.headers.get("origin") && req.headers.get("origin") !== ORIGIN) return new Response("", { status: 403 });
  const url = decodeURIComponent(req.headers.get("risu-url") ?? ""), headers = JSON.parse(decodeURIComponent(req.headers.get("risu-header") ?? "%7B%7D"));
  if (!/^https?:\/\//.test(url)) return new Response("주소가 올바르지 않아요", { status: 400 });
  const body = ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.from(await req.arrayBuffer());
  try { const r = await net.fetch(url, { method: req.method, headers, body, bypassCustomProtocolHandlers: true, signal: req.signal }); const h = new Headers(r.headers); for (const k of ["content-encoding", "content-length", "transfer-encoding", "set-cookie"]) h.delete(k); return new Response(r.body, { status: r.status, headers: h }); }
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
on("kv:get", (k) => (fs.existsSync(file(k)) ? new Uint8Array(fs.readFileSync(file(k))) : null));
on("kv:set", (k, v) => atomic(file(k), Buffer.from(v)));
on("kv:del", (k) => fs.rmSync(file(k), { force: true }));
on("kv:keys", (p) => (fs.existsSync(kvDir()) ? fs.readdirSync(kvDir()) : []).filter((f) => /^[0-9a-f]+$/.test(f)).map((f) => Buffer.from(f, "hex").toString()).filter((k) => k.startsWith(p ?? "")));
on("secret:load", () => { if (!fs.existsSync(secretFile())) return {}; try { return JSON.parse(safeStorage.decryptString(fs.readFileSync(secretFile()))); } catch { return {}; } });
on("secret:save", (o) => { if (!safeStorage.isEncryptionAvailable()) return false; atomic(secretFile(), safeStorage.encryptString(JSON.stringify(o))); return true; });
// ---- 외부 에이전트 연결 (MCP) ----
const { createMcpServer } = require("./mcp/server.cjs"), MCP_TOOLS = require("./mcp/tools.cjs");
const mcpFile = () => path.join(app.getPath("userData"), "mcp.json"), pend = new Map(); let mainWin = null, seq = 0;
const mcpConf = () => { try { return JSON.parse(fs.readFileSync(mcpFile(), "utf8")); } catch { return {}; } };
const mcp = createMcpServer({ tools: MCP_TOOLS, info: { name: "dusk-atelier", title: "Dusk Atelier", version: app.getVersion() },
  call: (name, args, meta) => new Promise((resolve, reject) => { if (!mainWin || mainWin.isDestroyed()) return reject(new Error("앱 화면이 없어요")); const id = ++seq, t = setTimeout(() => { pend.delete(id); reject(new Error("앱이 60초 안에 답하지 않았어요")); }, 60000); pend.set(id, { resolve, reject, t }); mainWin.webContents.send("mcp:call", { id, name, args, client: meta.client }); }) });
ipcMain.on("mcp:reply", (e, { id, result, error }) => { try { own(e); } catch { return; } const p = pend.get(id); if (!p) return; clearTimeout(p.t); pend.delete(id); error ? p.reject(new Error(error)) : p.resolve(result); });
const mcpState = () => ({ on: mcp.running, port: mcp.port, token: mcp.token, url: mcp.port ? `http://127.0.0.1:${mcp.port}/mcp` : null, exec: process.execPath, bridge: path.join(__dirname, "mcp", "bridge.cjs").replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`) });   // 설치판: 다른 앱이 node로 실행하므로 asar 밖 사본
async function mcpSet(on, regen) { const c = mcpConf(); if (regen || !c.token) c.token = require("node:crypto").randomBytes(24).toString("base64url"); c.on = !!on; mcp.token = c.token; await mcp.stop(); if (on) { const r = await mcp.start(c.port || 39251); c.port = r.port; } atomic(mcpFile(), JSON.stringify(c)); return mcpState(); }
on("mcp:state", () => mcpState()); on("mcp:set", (v, regen) => mcpSet(v, regen));
app.whenReady().then(() => {
  protocol.handle("dusk", serve);
  const win = new BrowserWindow({ width: 1500, height: 940, minWidth: 900, minHeight: 560, title: "Dusk Studio", backgroundColor: "#17161d", webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  win.webContents.session.setPermissionRequestHandler((_w, p, cb) => cb(p === "clipboard-sanitized-write"));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith(ORIGIN + "/")) e.preventDefault(); });
  win.loadURL(ORIGIN + "/" + (() => { const q = [process.env.DUSK_ALL && "all=1", process.env.DUSK_NO_TOUR && "notour=1"].filter(Boolean).join("&"); return q ? "?" + q : ""; })()); // 베타: 모듈·페르소나·플러그인은 숨김(DUSK_ALL=1이면 보임) mainWin = win;
  if (mcpConf().on) mcpSet(true).catch((e) => console.error("MCP", e));
}).catch((e) => { dialog.showErrorBox("시작하지 못했어요", String(e?.message ?? e)); app.quit(); });
app.on("window-all-closed", () => { mcp.stop(); app.quit(); });
