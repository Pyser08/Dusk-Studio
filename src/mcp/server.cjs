// 외부 에이전트 연결 (MCP, Streamable HTTP의 단순한 JSON 응답 방식)
// - 127.0.0.1에서만 받는다. 접속 토큰(Authorization: Bearer)이 맞아야 하고, 브라우저에서 온 요청(Origin 머리)은 막는다.
// - 도구 실행은 앱 화면(렌더러)에 맡긴다: mcp:call로 보내고 mcp:reply로 받는다. 화면이 지도·검토 창에 바로 보여 준다.
// - 외부 에이전트는 수정안만 낼 수 있다. 적용은 사용자가 앱에서 누른다.
const http = require("node:http"), crypto = require("node:crypto");
const PROTOCOL = "2025-06-18";
function createMcpServer({ call, tools, info, log = () => {} }) {
  let srv = null, token = null, port = null; const sessions = new Map();
  const send = (res, code, body, headers = {}) => { res.writeHead(code, { "content-type": "application/json", ...headers }); res.end(body == null ? "" : JSON.stringify(body)); };
  const ok = (id, result) => ({ jsonrpc: "2.0", id, result }), err = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
  async function handle(msg, sid) {
    const { id, method, params } = msg ?? {};
    if (method === "initialize") { const s = crypto.randomUUID(); sessions.set(s, { client: params?.clientInfo?.name ?? "외부 에이전트" }); return { body: ok(id, { protocolVersion: params?.protocolVersion || PROTOCOL, capabilities: { tools: {} }, serverInfo: info, instructions: "Dusk Atelier 데스크톱 앱의 봇·모듈을 읽고, 수정안을 낸다. 수정은 propose_changes로만 하고, 사용자가 앱에서 적용한다. 먼저 list_works → get_work로 구조를 본 뒤 read_items로 필요한 본문만 읽어라." }), session: s }; }
    if (id === undefined) return { body: null }; // 알림
    if (method === "ping") return { body: ok(id, {}) };
    if (method === "tools/list") return { body: ok(id, { tools }) };
    if (method === "tools/call") {
      const name = params?.name, args = params?.arguments ?? {}; if (!tools.some((t) => t.name === name)) return { body: err(id, -32602, "없는 도구: " + name) };
      try { const r = await call(name, args, { client: sessions.get(sid)?.client ?? "외부 에이전트" }); return { body: ok(id, { content: [{ type: "text", text: typeof r === "string" ? r : JSON.stringify(r, null, 1) }] }) }; }
      catch (e) { return { body: ok(id, { content: [{ type: "text", text: String(e?.message ?? e) }], isError: true }) }; }
    }
    return { body: err(id, -32601, "지원하지 않는 메서드: " + method) };
  }
  function start(want = 39251) {
    return new Promise((resolve, reject) => {
      token ??= crypto.randomBytes(24).toString("base64url");
      srv = http.createServer((req, res) => {
        const host = String(req.headers.host ?? "").replace(/:\d+$/, "");
        if (!["127.0.0.1", "localhost"].includes(host)) return send(res, 403, { error: "host" });
        if (req.headers.origin) return send(res, 403, { error: "브라우저 요청은 받지 않아요" });
        if (new URL(req.url, "http://x").pathname !== "/mcp") return send(res, 404, { error: "not found" });
        if (req.headers.authorization !== "Bearer " + token) return send(res, 401, { error: "토큰이 맞지 않아요" });
        if (req.method === "DELETE") { sessions.delete(req.headers["mcp-session-id"]); return send(res, 200, null); }
        if (req.method !== "POST") return send(res, 405, { error: "POST만 받아요" }, { allow: "POST, DELETE" });
        let b = ""; req.on("data", (d) => { b += d; if (b.length > 4e6) req.destroy(); });
        req.on("end", async () => {
          let msg; try { msg = JSON.parse(b); } catch { return send(res, 400, err(null, -32700, "JSON이 아니에요")); }
          const sid = req.headers["mcp-session-id"];
          if (Array.isArray(msg)) { const out = (await Promise.all(msg.map((m) => handle(m, sid)))).map((x) => x.body).filter(Boolean); return out.length ? send(res, 200, out) : send(res, 202, null); }
          const r = await handle(msg, sid); log(msg.method, msg.params?.name);
          if (!r.body) return send(res, 202, null);
          send(res, 200, r.body, r.session ? { "mcp-session-id": r.session } : {});
        });
      });
      srv.on("error", (e) => { if (e.code === "EADDRINUSE" && want) { srv = null; start(0).then(resolve, reject); } else reject(e); });
      srv.listen(want, "127.0.0.1", () => { port = srv.address().port; resolve({ port, token }); });
    });
  }
  const stop = () => new Promise((r) => { if (!srv) return r(); srv.close(() => r()); srv = null; port = null; sessions.clear(); });
  return { start, stop, get port() { return port; }, get token() { return token; }, set token(v) { token = v; }, get running() { return !!srv; } };
}
module.exports = { createMcpServer };
