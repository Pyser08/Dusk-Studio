// Vertex AI 중계: 앱의 요청기(OpenAI 호환 형식)가 이 컴퓨터 안 주소(/vertex/<지역>/…)로 보내면,
// 서비스 계정 JSON으로 Google 접근 토큰(1시간)을 만들어 붙이고 Vertex의 OpenAI 호환 주소로 넘긴다.
// 키 칸 = "dvx." + base64url(서비스 계정 JSON). 토큰은 메모리에만 두고 만료 5분 전에 새로 받는다.
const crypto = require("node:crypto");
const PREFIX = "dvx.";
const b64u = (s) => Buffer.from(s).toString("base64url");
const encodeKey = (json) => PREFIX + b64u(typeof json === "string" ? json : JSON.stringify(json));
function decodeKey(auth) {
  const k = String(auth ?? "").replace(/^Bearer\s+/i, "");
  if (!k.startsWith(PREFIX)) throw new Error("Vertex 서비스 계정 JSON이 없어요");
  const j = JSON.parse(Buffer.from(k.slice(PREFIX.length), "base64url").toString("utf8"));
  if (!j.client_email || !j.private_key || !j.project_id) throw new Error("서비스 계정 JSON에 client_email·private_key·project_id가 있어야 해요");
  return j;
}
const cache = new Map();
async function accessToken(sa, fetchFn = fetch) {
  const hit = cache.get(sa.client_email);
  if (hit && hit.exp - 300_000 > Date.now()) return hit.token;
  const now = Math.floor(Date.now() / 1000), aud = sa.token_uri || "https://oauth2.googleapis.com/token";
  const head = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" })), claim = b64u(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/cloud-platform", aud, iat: now, exp: now + 3600 }));
  const sig = crypto.createSign("RSA-SHA256").update(`${head}.${claim}`).sign(sa.private_key, "base64url");
  const r = await fetchFn(aud, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${sig}` }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error("Google 인증 실패: " + (j.error_description || j.error || r.status));
  cache.set(sa.client_email, { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 });
  return j.access_token;
}
const host = (loc) => (loc === "global" ? "https://aiplatform.googleapis.com" : `https://${loc}-aiplatform.googleapis.com`);
const modelId = (m) => { const s = String(m ?? "").trim(); return s.includes("/") ? s : "google/" + s; };
// /vertex/<지역>/chat/completions · /vertex/<지역>/models
async function handle(req, res, u, fetchFn = fetch) {
  const send = (code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
  try {
    const [, , loc0, ...rest] = u.pathname.split("/"), loc = /^[a-z0-9-]+$/.test(loc0 || "") ? loc0 : "global", op = rest.join("/");
    const sa = decodeKey(req.headers.authorization), tok = await accessToken(sa, fetchFn);
    if (req.method === "GET" && op === "models") {
      const r = await fetchFn(`${host(loc)}/v1beta1/publishers/google/models?pageSize=200`, { headers: { authorization: "Bearer " + tok, "x-goog-user-project": sa.project_id } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return send(r.status, { error: { message: j.error?.message || "모델 목록 실패" } });
      return send(200, { data: (j.publisherModels ?? []).map((m) => ({ id: String(m.name ?? "").replace(/^publishers\/google\/models\//, "") })).filter((m) => /gemini/i.test(m.id)) });
    }
    if (req.method !== "POST" || op !== "chat/completions") return send(404, { error: { message: "없는 주소" } });
    let b = ""; for await (const d of req) b += d;
    const body = JSON.parse(b || "{}"); body.model = modelId(body.model);
    const r = await fetchFn(`${host(loc)}/v1/projects/${encodeURIComponent(sa.project_id)}/locations/${loc}/endpoints/openapi/chat/completions`, { method: "POST", headers: { authorization: "Bearer " + tok, "content-type": "application/json" }, body: JSON.stringify(body) });
    res.writeHead(r.status, { "content-type": r.headers.get("content-type") || "application/json" });
    if (r.body) for await (const c of r.body) res.write(c);
    res.end();
  } catch (e) { if (!res.headersSent) send(400, { error: { message: String(e?.message ?? e) } }); else res.end(); }
}
module.exports = { handle, encodeKey, decodeKey, accessToken, modelId };
