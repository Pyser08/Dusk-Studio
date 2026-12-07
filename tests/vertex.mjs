import { createRequire } from "node:module"; import crypto from "node:crypto"; import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const V = require("../src/vertex.cjs");
const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const sa = { client_email: "a@p.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }), project_id: "proj" };
const calls = [];
const fake = async (url, o) => { calls.push([url, o]); if (url.includes("oauth2")) return new Response(JSON.stringify({ access_token: "TOK", expires_in: 3600 })); return new Response(JSON.stringify({ choices: [{ message: { content: "hi" } }] }), { headers: { "content-type": "application/json" } }); };
const { Readable } = await import("node:stream");
const req = Readable.from([JSON.stringify({ model: "gemini-2.5-flash", messages: [] })]); req.method = "POST"; req.headers = { authorization: "Bearer " + V.encodeKey(sa) };
let out = ""; const res = { headersSent: false, writeHead(c) { this.code = c; this.headersSent = true; }, write(c) { out += Buffer.from(c); }, end(c) { if (c) out += c; } };
await V.handle(req, res, new URL("http://x/vertex/us-central1/chat/completions"), fake);
assert.equal(res.code, 200); assert.ok(out.includes("hi"));
assert.equal(calls[1][0], "https://us-central1-aiplatform.googleapis.com/v1/projects/proj/locations/us-central1/endpoints/openapi/chat/completions");
assert.equal(JSON.parse(calls[1][1].body).model, "google/gemini-2.5-flash"); assert.equal(calls[1][1].headers.authorization, "Bearer TOK");
const jwt = new URLSearchParams(calls[0][1].body).get("assertion").split("."); assert.equal(jwt.length, 3);
console.log("vertex ok");
const { vertexKey, USABLE_API } = await import("../src/ui/aisettings.js");
assert.equal(V.decodeKey("Bearer " + vertexKey(JSON.stringify({ ...sa, type: "service_account" }))).project_id, "proj");
const ks = USABLE_API.map(([k]) => k); assert.equal(ks.indexOf("vertex"), ks.indexOf("google") + 1);
console.log("vertex 설정 ok");
// Base64 계열(Risu64·Gemini Base64)은 API 연결에서만, 구독 CLI 에이전트 연결이면 끈다 (설정 값은 그대로)
{ const m = await import("../src/ui/aisettings.js"), F = { OpenAICompatible: 1, Anthropic: 2, GoogleCloud: 3 };
  const a = m.normalizeAi({ conns: [{ id: "g", kind: "gemini", key: "k", format: "gemini" }, { id: "c", kind: Object.keys(m.CLI)[0] }], main: { conn: "g", model: "x" }, sub: { conn: "c", model: "" }, geminiBase64: true, risu64: { enabled: true } });
  const api = m.dbFields(a, "main", F), cli = m.dbFields(a, "sub", F);
  assert.equal(api.duskGeminiBase64, true); assert.equal(api.duskRisu64.enabled, true);
  assert.equal(cli.duskGeminiBase64, false); assert.equal(cli.duskRisu64.enabled, false);
  assert.equal(a.geminiBase64, true); assert.equal(a.risu64.enabled, true);
  console.log("base64는 에이전트 연결에서 꺼짐 ok"); }
