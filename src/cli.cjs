// 구독 CLI(Claude Code·Codex)를 모델처럼 쓰기: 이 컴퓨터 안(127.0.0.1)에 OpenAI 호환 주소를 열고,
// 요청이 오면 CLI를 한 번 실행해(도구 없이) 답을 돌려준다. 앱의 모든 AI 요청(제작·수정·시험 대화·보조 모델)이 이 주소로 갈 수 있다.
// 모델 칸은 "claude-cli|sonnet|high" · "codex-cli||" 처럼 "종류|모델|노력"(비면 CLI 기본값).
const http = require("node:http"), { spawn, execFile } = require("node:child_process"), crypto = require("node:crypto");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");

const BIN = { "claude-cli": "claude", "codex-cli": "codex" };
const ENV_BIN = { "claude-cli": "DUSK_CLAUDE_BIN", "codex-cli": "DUSK_CODEX_BIN" };
const TIMEOUT = 10 * 60 * 1000;
// CLI가 Claude Code 안에서 실행됐다고 착각하지 않게 몇몇 변수는 뺀다
const cleanEnv = () => { const e = { ...process.env }; for (const k of ["CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT", "ELECTRON_RUN_AS_NODE"]) delete e[k]; return e; };

// 따로 설치하지 않았으면 데스크톱 앱에 든 CLI를 쓴다(맥만). 공식 문서에 없는 위치라 PATH·설치 위치를 먼저 본다.
// - Codex: ChatGPT.app 안(판 번호 없음)
// - Claude Code: Claude.app이 받아 두는 ~/Library/Application Support/Claude/claude-code/<판>/<해시>/claude.app → 가장 높은 판
const verNum = (v) => v.split(".").map((x) => parseInt(x, 10) || 0);
const newer = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0); return 0; };
function inApp(kind, home = os.homedir(), platform = process.platform) {
  if (platform !== "darwin") return undefined;
  const ok = (p) => { try { fs.accessSync(p, fs.constants.X_OK); return fs.statSync(p).isFile(); } catch { return false; } };
  if (kind === "codex-cli") return ["/Applications/ChatGPT.app", `${home}/Applications/ChatGPT.app`].map((a) => a + "/Contents/Resources/codex-cli/bin/codex").find(ok);
  if (kind === "claude-cli") {
    const root = `${home}/Library/Application Support/Claude/claude-code`;
    let vers = []; try { vers = fs.readdirSync(root).filter((v) => /^\d+(\.\d+)*$/.test(v)).sort(newer).reverse(); } catch { return undefined; }
    for (const v of vers) { let hs = []; try { hs = fs.readdirSync(path.join(root, v)); } catch { continue; } for (const h of hs) { const p = path.join(root, v, h, "claude.app/Contents/MacOS/claude"); if (ok(p)) return p; } }
  }
  return undefined;
}
// 어디서 찾았는지(설정 화면 표시용)
const fromApp = (p) => (!p ? null : p.includes("/ChatGPT.app/") ? "ChatGPT 앱" : p.includes("/Application Support/Claude/claude-code/") ? "Claude 앱" : null);

// 윈도우: 앱이 켜진 뒤 설치하면 이 프로세스의 PATH에는 아직 없다 → 레지스트리의 사용자·시스템 PATH와 공식 설치 위치를 본다
function winFallback(name) {
  return new Promise((res) => execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "[Environment]::GetEnvironmentVariable('Path','User') + ';' + [Environment]::GetEnvironmentVariable('Path','Machine')"], { windowsHide: true, timeout: 8000 }, (e, out) => {
    const home = os.homedir(), dirs = [...String(out ?? "").split(";").map((d) => d.trim().replace(/%([^%]+)%/g, (_, v) => process.env[v] ?? "")).filter(Boolean), path.join(home, ".local", "bin"), path.join(process.env.LOCALAPPDATA ?? path.join(home, "AppData", "Local"), "Programs", "codex"), path.join(process.env.APPDATA ?? path.join(home, "AppData", "Roaming"), "npm")];
    res(dirs.flatMap((d) => [name + ".exe", name + ".cmd"].map((f) => path.join(d, f))).find((x) => fs.existsSync(x)) ?? null);
  }));
}
// 없으면 공식 설치 스크립트로 깐다(설정의 ‘설치하기’ 단추). 출처: code.claude.com/docs/en/setup, github.com/openai/codex
const INSTALL = {
  "claude-cli": { win: "irm https://claude.ai/install.ps1 | iex", unix: "curl -fsSL https://claude.ai/install.sh | bash" },
  "codex-cli": { win: "irm https://chatgpt.com/codex/install.ps1 | iex", unix: "curl -fsSL https://chatgpt.com/codex/install.sh | sh" },
};
const installCommand = (kind, platform = process.platform) => { const c = INSTALL[kind]; if (!c) throw new Error("알 수 없는 CLI예요"); return platform === "win32" ? { bin: "powershell.exe", args: ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", c.win] } : { bin: "/bin/sh", args: ["-c", c.unix] }; };
let installing = null;
function install(kind, onLine = () => {}, cmd = installCommand(kind)) {
  if (installing) return Promise.reject(new Error("이미 설치하는 중이에요"));
  const { bin, args } = cmd;
  installing = new Promise((ok, no) => {
    const p = spawn(bin, args, { env: cleanEnv(), cwd: os.homedir(), windowsHide: true });
    const tail = []; const line = (b) => { for (const l of String(b).split(/\r?\n/)) if (l.trim()) { tail.push(l); if (tail.length > 20) tail.shift(); onLine(l); } };
    p.stdout.on("data", line); p.stderr.on("data", line);
    const t = setTimeout(() => p.kill(), TIMEOUT);
    p.on("error", (e) => { clearTimeout(t); no(new Error("설치를 시작하지 못했어요: " + e.message)); });
    p.on("close", async (code) => { clearTimeout(t); found.delete(kind); if (code) return no(new Error(`설치에 실패했어요 (코드 ${code})\n` + tail.slice(-5).join("\n"))); const st = await status(kind); if (st.found) ok(st); else no(new Error("설치는 끝났는데 실행 파일을 찾지 못했어요. 앱을 다시 켜 주세요.")); });
  }).finally(() => { installing = null; });
  return installing;
}

// 맥·리눅스의 앱은 터미널 PATH를 모른다 → 로그인 셸에게 물어본다. 흔한 설치 위치도 본다.
const found = new Map();
function which(kind) {
  if (process.env[ENV_BIN[kind]]) return Promise.resolve(process.env[ENV_BIN[kind]]);
  if (found.has(kind)) return Promise.resolve(found.get(kind));
  const name = BIN[kind];
  return new Promise((res) => {
    const done = (p) => { const v = p && fs.existsSync(p) ? p : null; if (v) found.set(kind, v); res(v); };
    if (process.platform === "win32") return execFile("where", [name], { windowsHide: true }, (e, out) => { const p = e ? null : String(out).split(/\r?\n/).find((l) => /\.(cmd|exe)$/i.test(l.trim()))?.trim(); if (p) return done(p); winFallback(name).then(done); });
    const sh = process.env.SHELL || "/bin/zsh";
    execFile(sh, ["-lc", `command -v ${name}`], { timeout: 8000, env: cleanEnv() }, (e, out) => {
      const p = String(out ?? "").trim().split("\n").pop();
      if (!e && p) return done(p);
      const home = os.homedir();
      done([`${home}/.local/bin/${name}`, `/opt/homebrew/bin/${name}`, `/usr/local/bin/${name}`, `${home}/.npm-global/bin/${name}`, `${home}/.bun/bin/${name}`].find((x) => fs.existsSync(x)) ?? inApp(kind));
    });
  });
}

// onLine: 한 줄씩 올 때마다. signal: 화면에서 멈추면 CLI도 끈다
function run(bin, args, input, cwd, { onLine, signal } = {}) {
  return new Promise((res, rej) => {
    const p = spawn(bin, args, { cwd, env: cleanEnv(), windowsHide: true, shell: process.platform === "win32" && /\.cmd$/i.test(bin) });
    let out = "", err = "", rest = ""; p.stdout.setEncoding("utf8"); p.stderr.setEncoding("utf8");   // 한글이 조각 경계에서 깨지지 않게
    const stop = () => { p.kill(); rej(new Error("멈췄어요")); }; if (signal?.aborted) return stop(); signal?.addEventListener("abort", stop, { once: true });
    const t = setTimeout(() => { p.kill(); rej(new Error("CLI가 10분 안에 답하지 않았어요")); }, TIMEOUT);
    p.stdout.on("data", (d) => { out += d; if (!onLine) return; const ls = (rest + d).split("\n"); rest = ls.pop(); ls.forEach(onLine); }); p.stderr.on("data", (d) => (err += d));
    p.on("error", (e) => { clearTimeout(t); rej(e); });
    p.on("close", (code) => { clearTimeout(t); signal?.removeEventListener("abort", stop); if (onLine && rest) onLine(rest); res({ code, out, err }); });
    p.stdin.on("error", () => {}); p.stdin.end(input);
  });
}

async function status(kind) {
  const bin = await which(kind);
  if (!bin) return { found: false };
  try { const r = await run(bin, ["--version"], "", os.tmpdir()); return { found: true, path: bin, app: fromApp(bin), version: (r.out || r.err).trim().split("\n")[0] }; }
  catch (e) { return { found: false, path: bin, error: String(e.message ?? e) }; }
}

const textOf = (c) => (typeof c === "string" ? c : Array.isArray(c) ? c.map((x) => (typeof x === "string" ? x : x?.text ?? "")).join("") : "");
// 대화 기록을 CLI 한 번 실행용 글로: system은 따로, 나머지는 역할 머리를 붙여 잇는다
function flatten(messages) {
  const sys = messages.filter((m) => m.role === "system").map((m) => textOf(m.content)).join("\n\n");
  const rest = messages.filter((m) => m.role !== "system");
  const prompt = rest.length === 1 && rest[0].role === "user" ? textOf(rest[0].content)
    : rest.map((m) => `[${m.role === "assistant" ? "assistant" : "user"}]\n${textOf(m.content)}`).join("\n\n") + "\n\n[assistant]\n";
  return { sys, prompt };
}

// Codex가 이 컴퓨터에 저장해 둔 모델 목록(계정마다 다르고 자주 바뀐다). 없으면 null
function codexModels() {
  try { const j = JSON.parse(fs.readFileSync(path.join(process.env.CODEX_HOME || path.join(os.homedir(), ".codex"), "models_cache.json"), "utf8"));
    const l = (j.models ?? []).filter((m) => m?.slug && m.visibility === "list").map((m) => ({ id: String(m.slug), efforts: (m.supported_reasoning_levels ?? []).map((e) => String(e?.effort ?? e)) })); return l.length ? l : null; } catch { return null; }
}
const codexEffort = (model, effort) => { const l = codexModels() ?? [], m = l.find((x) => x.id === model), can = m ? m.efforts : model ? [] : l.flatMap((x) => x.efforts); return can.includes(effort) ? effort : { xhigh: "high", max: "high" }[effort] ?? effort; };

// onStart: 모델이 답하기 시작함(생각하는 중일 수 있다) / onText: 새로 온 글 조각. Codex는 조각을 안 줘서 다 쓴 뒤 한 번에 온다
async function complete(kind, model, messages, effort = "", { onStart, onText, signal } = {}) {
  const bin = await which(kind);
  if (!bin) throw new Error(kind === "claude-cli" ? "Claude Code를 찾지 못했어요. 설치한 뒤 터미널에서 claude로 한 번 로그인해 주세요." : "Codex를 찾지 못했어요. 설치한 뒤 터미널에서 codex로 한 번 로그인해 주세요.");
  const { sys, prompt } = flatten(messages);
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-cli-"));
  try {
    if (kind === "claude-cli") {
      // --tools ""는 기본 도구만 끈다. 계정에 연결된 MCP 도구까지 딸려 가지 않게 --strict-mcp-config도 준다
      const args = ["-p", "--output-format", "stream-json", "--include-partial-messages", "--verbose", "--tools", "", "--strict-mcp-config", "--no-session-persistence", ...(sys ? ["--system-prompt", sys] : []), ...(model ? ["--model", model] : []), ...(effort ? ["--effort", effort] : [])];
      let j = null, got = "";
      const r = await run(bin, args, prompt, cwd, { signal, onLine: (l) => { let e; try { e = JSON.parse(l); } catch { return; } if (e?.type === "result") { j = e; return; } if (e?.type !== "stream_event" || e.parent_tool_use_id) return;
        if (e.event?.type === "message_start") onStart?.(); const d = e.event?.type === "content_block_delta" && e.event.delta; if (d && d.type === "text_delta" && d.text) { got += d.text; onText?.(d.text); } } });
      if (!j) { throw new Error((r.err || r.out || `Claude Code가 끝났어요 (코드 ${r.code})`).trim().slice(0, 400)); }
      if (j.is_error) throw new Error(/log ?in/i.test(String(j.result)) ? "Claude Code에 로그인돼 있지 않아요. 터미널에서 claude를 실행해 로그인해 주세요." : String(j.result ?? "Claude Code 오류").slice(0, 400));
      if (!got && j.result) onText?.(String(j.result));
      return { text: got || String(j.result ?? ""), usage: j.usage };
    }
    const last = path.join(cwd, "last.txt");
    const args = ["exec", "--skip-git-repo-check", "--sandbox", "read-only", "--color", "never", "--output-last-message", last, ...(model ? ["-m", model] : []), ...(effort ? ["-c", `model_reasoning_effort="${codexEffort(model, effort)}"`] : []), "-"];
    const r = await run(bin, args, (sys ? `[지시]\n${sys}\n\n` : "") + prompt, cwd, { signal });
    const text = fs.existsSync(last) ? fs.readFileSync(last, "utf8") : "";
    if (r.code !== 0 && !text) throw new Error((/log ?in|auth/i.test(r.err) ? "Codex에 로그인돼 있지 않아요. 터미널에서 codex를 실행해 로그인해 주세요.\n" : "") + (r.err || r.out).trim().slice(-400));
    onText?.(text); return { text };
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
}

// OpenAI 호환 주소 (/v1/chat/completions, /v1/models). 토큰이 맞아야 받는다.
function createCliServer() {
  const token = crypto.randomBytes(24).toString("base64url");
  let port = 0;
  const send = (res, code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
  const srv = http.createServer((req, res) => {
    if (req.url.startsWith("/vertex/")) return require("./vertex.cjs").handle(req, res, new URL(req.url, "http://x")); // 키 = 서비스 계정(이 컴퓨터 안에서만)
    if (req.url.startsWith("/copilot/")) return require("./copilot.cjs").handle(req, res, new URL(req.url, "http://x")); // 키 = GitHub 토큰(이 컴퓨터 안에서만)
    if (req.headers.authorization !== "Bearer " + token) return send(res, 401, { error: { message: "토큰이 맞지 않아요" } });
    const u = new URL(req.url, "http://x");
    if (req.method === "GET" && u.pathname === "/v1/models") return send(res, 200, { data: [] });
    if (req.method !== "POST" || u.pathname !== "/v1/chat/completions") return send(res, 404, { error: { message: "없는 주소" } });
    let b = ""; req.on("data", (d) => (b += d));
    req.on("end", async () => {
      let body; try { body = JSON.parse(b); } catch { return send(res, 400, { error: { message: "JSON이 아니에요" } }); }
      const [kind, model = "", effort = ""] = String(body.model ?? "").split("|");
      if (!BIN[kind]) return send(res, 400, { error: { message: "모르는 CLI: " + kind } });
      const id = "dusk-" + crypto.randomUUID(), created = Math.floor(Date.now() / 1000), ac = new AbortController(); res.on("close", () => { if (!res.writableEnded) ac.abort(); });   // 받는 쪽이 끊으면 CLI도 끈다
      // 머리말은 모델이 답을 시작한 뒤에 보낸다: 로그인 안 됨 같은 오류를 그 전에 502로 알릴 수 있게
      const head = () => { if (!res.headersSent) res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" }), res.flushHeaders(); };
      const chunk = (delta, finish_reason = null) => { head(); res.write(`data: ${JSON.stringify({ id, object: "chat.completion.chunk", created, model: body.model, choices: [{ index: 0, delta, finish_reason }] })}\n\n`); };
      try {
        const { text } = await complete(kind, model.trim(), body.messages ?? [], /^(low|medium|high|xhigh|max)$/.test(effort) ? effort : "", { signal: ac.signal, ...(body.stream ? { onStart: head, onText: (t) => chunk({ role: "assistant", content: t }) } : {}) });
        if (body.stream) { chunk({}, "stop"); return res.end("data: [DONE]\n\n"); }
        send(res, 200, { id, object: "chat.completion", created, model: body.model, choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: text } }] });
      } catch (e) { if (ac.signal.aborted) return; if (res.headersSent) { console.error("CLI 스트림이 끊김:", e?.message); return res.destroy(); } send(res, 502, { error: { message: String(e?.message ?? e) } }); }
    });
  });
  const ready = new Promise((r) => srv.listen(0, "127.0.0.1", () => { port = srv.address().port; r(); }));
  return { ready, token, get url() { return port ? `http://127.0.0.1:${port}/v1` : null; }, close: () => srv.close() };
}

module.exports = { createCliServer, status, complete, flatten, codexModels, inApp, fromApp, install, installCommand };
