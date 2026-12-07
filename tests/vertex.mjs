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
// 제미나이 요청 주소: 엔진이 models/<모델>:generateContent를 붙이므로 기본 주소까지만 (ו-1은 …/models/models/…로 404)
{ const m = await import("../src/ui/aisettings.js"), F = { OpenAICompatible: 1, Anthropic: 2, GoogleCloud: 3 };
  assert.equal(m.requestUrl({ kind: "google", format: "gemini" }), "https://generativelanguage.googleapis.com/v1beta");
  assert.equal(m.requestUrl({ kind: "custom", format: "gemini", fullUrl: true, baseUrl: "https://x/v1beta/models" }), "https://x/v1beta");
  assert.equal(m.requestUrl({ kind: "custom", format: "gemini", fullUrl: true, baseUrl: "https://x/v1beta/models/g:generateContent?key=a" }), "https://x/v1beta");
  const a = m.normalizeAi({ conns: [{ id: "g", kind: "google", key: "k", format: "gemini" }], main: { conn: "g", model: "gemini-2.5-flash" } });
  const d = m.dbFields(a, "main", F); assert.equal(d.customAPIFormat, 3); assert.ok(!/\/models\/?$/.test(d.forceReplaceUrl), d.forceReplaceUrl);
  const H = await import("../src/ui/host.js"); assert.match(H.failText(""), /거절/); assert.match(H.failText(null), /거절/); assert.equal(H.failText("boom"), "boom");
  console.log("제미나이 주소·빈 실패 이유 ok"); }
// 설치판에 빠진 파일이 없게: src/*.cjs가 require하는 ./파일은 package.json build.files에 다 있어야 한다 (ו-1에서 vertex.cjs가 빠졌었다)
{ const fs = await import("node:fs"), path = await import("node:path"), root = path.resolve(import.meta.dirname, "..");
  const files = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).build.files;
  const need = new Set(["src/main.cjs"]), seen = new Set();
  while (need.size) { const f = [...need][0]; need.delete(f); if (seen.has(f)) continue; seen.add(f);
    for (const m of fs.readFileSync(path.join(root, f), "utf8").matchAll(/require\("\.\/([^"]+\.cjs)"\)/g)) need.add("src/" + m[1]); }
  const miss = [...seen].filter((f) => !files.includes(f)); assert.deepEqual(miss, [], "설치판 files에 빠짐: " + miss.join(", "));
  console.log("설치판 files ok"); }
