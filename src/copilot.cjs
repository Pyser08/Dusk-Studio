// GitHub Copilot 중계: 앱의 요청기(OpenAI 호환 형식)가 이 컴퓨터 안 주소(/copilot/…)로 보내면,
// GitHub 토큰(키 칸)으로 Copilot 임시 토큰(약 30분)을 받아 붙이고 Copilot API(기본 https://api.githubcopilot.com)로 넘긴다.
// 프로토콜·헤더는 vendor/atelier/src/data/pot/copilot-client.js(risupot 2.3.0 이식, 원작자 허락)와 같다.
// GitHub 토큰은 앱의 암호화 저장소(secrets.bin)에만 있고, 임시 토큰은 메모리에만 둔다.
const crypto = require("node:crypto");
const DEFAULT_API = "https://api.githubcopilot.com";
const CLIENT_ID = "01ab8ac9400c4e429b23", SCOPE = "read:user";
const UA = "GitHubCopilotChat/0.56.0";
const okOrigin = (v) => { const u = new URL(v); if (u.protocol !== "https:" || !(u.hostname === "api.githubcopilot.com" || /^api\.(?:individual|business|enterprise)\.githubcopilot\.com$/.test(u.hostname))) throw new Error("Copilot API 주소가 올바르지 않아요"); return u.origin; };
const session = { sessionId: crypto.randomUUID(), deviceId: crypto.randomUUID(), machineId: crypto.randomBytes(32).toString("hex") };
function headers(token, modelList = false) {
  const id = crypto.randomUUID();
  const h = { "content-type": "application/json", accept: "application/json", authorization: "Bearer " + token, "Copilot-Integration-Id": "vscode-chat", "Editor-Device-Id": session.deviceId, "Editor-plugin-version": "copilot-chat/0.56.0", "Editor-version": "vscode/1.128.0", "Openai-Intent": modelList ? "model-access" : "conversation-agent", "User-Agent": UA, "Vscode-Machineid": session.machineId, "Vscode-Sessionid": session.sessionId, "X-Agent-Task-Id": id, "X-Github-Api-Version": "2026-06-01", "X-Request-Id": id, "X-Interaction-Type": modelList ? "model-access" : "conversation-agent", "X-Vscode-User-Agent-Library-Version": "electron-fetch" };
  if (!modelList) { h["X-Initiator"] = "user"; h["X-Interaction-Id"] = id; }
  return h;
}
const ghKey = (auth) => { const k = String(auth ?? "").replace(/^Bearer\s+/i, "").trim(); if (!k || /[\r\n\0\s]/.test(k)) throw new Error("GitHub 로그인이 필요해요. 설정 › AI 연결에서 Copilot의 ‘GitHub로 로그인’을 눌러 주세요."); return k; };
const cache = new Map();
async function access(gh, fetchFn = fetch) {
  const hit = cache.get(gh);
  if (hit && hit.exp - 60_000 > Date.now()) return hit;
  const auth = { accept: "application/json", "user-agent": UA };
  const u = await fetchFn("https://api.github.com/copilot_internal/user", { headers: { ...auth, authorization: "Bearer " + gh } });
  if (!u.ok) throw new Error(u.status === 401 ? "GitHub 로그인이 만료됐어요. 다시 로그인해 주세요." : `Copilot 계정 확인 실패 (HTTP ${u.status}) — Copilot 구독을 확인해 주세요.`);
  const uj = await u.json().catch(() => ({}));
  const origin = okOrigin(uj?.endpoints?.api || DEFAULT_API);
  const t = await fetchFn("https://api.github.com/copilot_internal/v2/token", { headers: { ...auth, authorization: "token " + gh, "X-Github-Api-Version": "2025-04-01" } });
  if (!t.ok) throw new Error(`Copilot 토큰 발급 실패 (HTTP ${t.status}) — Copilot 구독을 확인해 주세요.`);
  const tj = await t.json().catch(() => ({}));
  const exp = Number(tj.refresh_in) > 0 ? Date.now() + tj.refresh_in * 1000 : Number(tj.expires_at) > 0 ? tj.expires_at * 1000 : Date.now() + 20 * 60_000;
  if (typeof tj.token !== "string" || !tj.token) throw new Error("Copilot 임시 토큰을 받지 못했어요");
  const v = { token: tj.token, origin, exp }; if (cache.size > 4) cache.delete(cache.keys().next().value); cache.set(gh, v); return v;
}
// /copilot/chat/completions · /copilot/models
async function handle(req, res, u, fetchFn = fetch) {
  const send = (code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
  try {
    const op = u.pathname.replace(/^\/copilot\/?/, ""), gh = ghKey(req.headers.authorization), a = await access(gh, fetchFn);
    if (req.method === "GET" && op === "models") {
      const r = await fetchFn(a.origin + "/models", { headers: headers(a.token, true) }), j = await r.json().catch(() => ({}));
      if (!r.ok) { if (r.status === 401) cache.delete(gh); return send(r.status, { error: { message: j?.error?.message || `모델 목록 실패 (HTTP ${r.status})` } }); }
      // 채팅에 쓸 수 있는 것만(임베딩 등 제외), /chat/completions를 받는 것만
      const data = (j.data ?? []).filter((m) => m?.id && (m.capabilities?.type ?? "chat") === "chat" && (!m.supported_endpoints?.length || m.supported_endpoints.includes("/chat/completions")) && m.model_picker_enabled !== false).map((m) => ({ id: m.id, name: m.name }));
      return send(200, { data });
    }
    if (req.method !== "POST" || op !== "chat/completions") return send(404, { error: { message: "없는 주소" } });
    let b = ""; for await (const d of req) b += d;
    const r = await fetchFn(a.origin + "/chat/completions", { method: "POST", headers: headers(a.token), body: b });
    if (r.status === 401) cache.delete(gh);
    res.writeHead(r.status, { "content-type": r.headers.get("content-type") || "application/json" });
    if (r.body) for await (const c of r.body) res.write(c);
    res.end();
  } catch (e) { if (!res.headersSent) send(400, { error: { message: String(e?.message ?? e) } }); else res.end(); }
}
// GitHub 기기 로그인: 코드를 받아 사용자가 github.com/login/device에 입력 → 승인되면 GitHub 토큰
async function loginStart(fetchFn = fetch) {
  const r = await fetchFn("https://github.com/login/device/code", { method: "POST", headers: { accept: "application/json", "content-type": "application/json" }, body: JSON.stringify({ client_id: CLIENT_ID, scope: SCOPE }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || typeof j.device_code !== "string" || typeof j.user_code !== "string") throw new Error(`GitHub 인증 코드를 받지 못했어요 (HTTP ${r.status})`);
  return { deviceCode: j.device_code, userCode: String(j.user_code).slice(0, 20), url: "https://github.com/login/device", interval: Math.max(5, Number(j.interval) || 5), expiresIn: Number(j.expires_in) || 900 };
}
// 한 번 확인: { token } 또는 { pending: true, slow?: true }
async function loginPoll(deviceCode, fetchFn = fetch) {
  const r = await fetchFn("https://github.com/login/oauth/access_token", { method: "POST", headers: { accept: "application/json", "content-type": "application/json" }, body: JSON.stringify({ client_id: CLIENT_ID, device_code: String(deviceCode), grant_type: "urn:ietf:params:oauth:grant-type:device_code" }) });
  const j = await r.json().catch(() => ({}));
  if (j.error === "authorization_pending") return { pending: true };
  if (j.error === "slow_down") return { pending: true, slow: true };
  if (j.error || typeof j.access_token !== "string" || /[\r\n\0]/.test(j.access_token)) throw new Error(j.error === "expired_token" ? "인증 코드가 만료됐어요. 다시 로그인해 주세요." : "GitHub 인증이 거절됐거나 만료됐어요.");
  return { token: j.access_token };
}
module.exports = { handle, access, loginStart, loginPoll, DEFAULT_API };
