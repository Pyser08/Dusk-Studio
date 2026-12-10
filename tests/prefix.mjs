// 맨 앞 지침: 켜면 모든 AI 작업 요청의 맨 앞에 들어가고, 끄거나 비우면 그대로
import test from "node:test";
import assert from "node:assert/strict";
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { readPrefix, savePrefix, withPrefix } = await import("../src/ui/prefix.js");

test("맨 앞 시스템 메시지가 있으면 그 앞에 붙여 하나로", () => {
  const m = [{ role: "system", content: "앱 지침" }, { role: "user", content: "요청" }];
  const out = withPrefix(m, { on: true, text: "  한국어로 답해  " });
  assert.equal(out.length, 2); assert.equal(out[0].role, "system"); assert.equal(out[0].content, "한국어로 답해\n\n앱 지침"); assert.equal(out[1], m[1]);
  assert.equal(m[0].content, "앱 지침", "원본은 안 바뀜");
});
test("맨 앞이 시스템이 아니면 시스템 메시지를 새로 맨 앞에", () => {
  const out = withPrefix([{ role: "user", content: "요청" }], { on: true, text: "지침" });
  assert.deepEqual(out, [{ role: "system", content: "지침" }, { role: "user", content: "요청" }]);
});
test("꺼 두거나 비어 있으면 그대로", () => {
  const m = [{ role: "user", content: "요청" }];
  assert.equal(withPrefix(m, { on: false, text: "지침" }), m);
  assert.equal(withPrefix(m, { on: true, text: "   " }), m);
});
test("저장한 설정을 읽어 기본으로 씀", () => {
  assert.deepEqual(readPrefix(), { on: false, text: "" });
  savePrefix({ on: true, text: "담백하게" });
  assert.deepEqual(readPrefix(), { on: true, text: "담백하게" });
  assert.equal(withPrefix([{ role: "user", content: "x" }])[0].content, "담백하게");
  mem.set("dusk.prefixPrompt", "{깨짐"); assert.deepEqual(readPrefix(), { on: false, text: "" });
});
test("AI 작업 요청 길목(host.js callLLM)에 연결돼 있음", async () => {
  const src = (await import("node:fs")).readFileSync(new URL("../src/ui/host.js", import.meta.url), "utf8");
  assert.match(src, /const callLLM = async \(o\) => \{ const formated = withPrefix\(o\.messages\);/);
  assert.doesNotMatch(src.slice(src.indexOf("const callLLM")).split("\n")[0], /formated: o\.messages/);
});
