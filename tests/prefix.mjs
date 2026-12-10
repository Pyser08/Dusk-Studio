// 맨 앞 지침: 프리셋을 골라 넣었다 빼고, 프리셋 안의 칸은 켜고 끄며 순서대로 이어 붙인다
import test from "node:test";
import assert from "node:assert/strict";
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { readPrefix, savePrefix, withPrefix, prefixText, newPreset, newItem, moveItem, normalizePrefix, exportPresets, parsePresets, addPresets } = await import("../src/ui/prefix.js");

const setup = () => {
  const a = newPreset("작업용", [newItem("말투", "담백하게", true), newItem("금지", "새 설정 지어내지 마", false), newItem("언어", "한국어로", true)]);
  const b = newPreset("짧게", [newItem("", "짧게 답해", true)]);
  return { active: a.id, presets: [a, b] };
};

test("고른 프리셋에서 켠 칸만, 위에서부터 차례로", () => {
  const p = setup();
  assert.equal(prefixText(p), "담백하게\n\n한국어로");
  p.presets[0].items[1].on = true; assert.equal(prefixText(p), "담백하게\n\n새 설정 지어내지 마\n\n한국어로");
});
test("순서 바꾸기", () => {
  const p = setup(), it = p.presets[0].items;
  assert.ok(moveItem(it, 2, -1)); assert.equal(prefixText(p), "담백하게\n\n한국어로");
  assert.ok(moveItem(it, 0, 1)); assert.equal(prefixText(p), "한국어로\n\n담백하게");
  assert.equal(moveItem(it, 0, -1), false); assert.equal(moveItem(it, it.length - 1, 1), false);
});
test("프리셋 바꾸기·끄기(넣었다 빼기)", () => {
  const p = setup();
  p.active = p.presets[1].id; assert.equal(prefixText(p), "짧게 답해");
  p.active = ""; assert.equal(prefixText(p), "");
  const m = [{ role: "user", content: "요청" }]; assert.equal(withPrefix(m, p), m);
});
test("요청 맨 앞에: 시스템 메시지가 있으면 그 앞에 붙여 하나로, 없으면 새로", () => {
  const p = setup(), m = [{ role: "system", content: "앱 지침" }, { role: "user", content: "요청" }];
  const out = withPrefix(m, p);
  assert.equal(out.length, 2); assert.equal(out[0].content, "담백하게\n\n한국어로\n\n앱 지침"); assert.equal(m[0].content, "앱 지침", "원본은 안 바뀜");
  assert.deepEqual(withPrefix([{ role: "user", content: "x" }], p)[0], { role: "system", content: "담백하게\n\n한국어로" });
  p.presets[0].items.forEach((x) => (x.text = "  ")); assert.equal(withPrefix(m, p), m, "켠 칸이 다 비면 그대로");
});
test("저장·읽기, 예전 모양({on,text})은 '기본' 프리셋으로", () => {
  assert.deepEqual(readPrefix(), { active: "", presets: [] });
  const p = setup(); savePrefix(p); assert.deepEqual(readPrefix(), p);
  assert.equal(withPrefix([{ role: "user", content: "x" }])[0].content, "담백하게\n\n한국어로");
  mem.set("dusk.prefixPrompt", JSON.stringify({ on: true, text: "옛 지침" }));
  const old = readPrefix(); assert.equal(old.presets[0].name, "기본"); assert.equal(old.active, old.presets[0].id); assert.equal(prefixText(old), "옛 지침");
  assert.equal(normalizePrefix({ on: false, text: "옛 지침" }).active, "");
  assert.equal(normalizePrefix({ active: "없는 id", presets: [] }).active, "");
  mem.set("dusk.prefixPrompt", "{깨짐"); assert.deepEqual(readPrefix(), { active: "", presets: [] });
});
test("내보내기 → 가져오기: 이름·칸·켜짐·순서 그대로, id는 새로", () => {
  const p = setup(), file = exportPresets(p.presets);
  assert.doesNotMatch(file, /"id"/);
  const back = parsePresets(file);
  assert.equal(back.length, 2); assert.equal(back[0].name, "작업용");
  assert.deepEqual(back[0].items.map((x) => [x.name, x.text, x.on]), [["말투", "담백하게", true], ["금지", "새 설정 지어내지 마", false], ["언어", "한국어로", true]]);
  assert.notEqual(back[0].id, p.presets[0].id);
  assert.equal(prefixText({ active: back[0].id, presets: back }), "담백하게\n\n한국어로");
});
test("가져오기: 여러 모양을 받고, 아닌 건 거절", () => {
  assert.equal(parsePresets("그냥 글 지침\n둘째 줄", "메모")[0].items[0].text, "그냥 글 지침\n둘째 줄");
  assert.equal(parsePresets("그냥 글", "메모")[0].name, "메모");
  assert.equal(parsePresets(JSON.stringify({ on: true, text: "옛 지침" }))[0].items[0].text, "옛 지침");
  assert.equal(parsePresets(JSON.stringify({ name: "하나", items: [{ text: "a" }] }))[0].name, "하나");
  assert.equal(parsePresets(JSON.stringify([{ name: "x", items: [] }]))[0].items.length, 1, "빈 프리셋엔 칸 하나");
  const saved = setup(); assert.equal(parsePresets(JSON.stringify(saved)).length, 2, "저장값 통째");
  assert.throws(() => parsePresets(JSON.stringify({ foo: 1 })), /프리셋 파일이 아니에요/);
  assert.throws(() => parsePresets("   "), /빈 파일/);
});
test("같은 이름으로 가져오면 번호를 붙여 따로 둠", () => {
  const p = setup(), n = addPresets(p, parsePresets(exportPresets([p.presets[0], p.presets[0]])));
  assert.equal(n, 2); assert.deepEqual(p.presets.map((x) => x.name), ["작업용", "짧게", "작업용 (2)", "작업용 (3)"]);
});
test("AI 작업 요청 길목(host.js callLLM)에 연결돼 있음", async () => {
  const src = (await import("node:fs")).readFileSync(new URL("../src/ui/host.js", import.meta.url), "utf8");
  assert.match(src, /const callLLM = async \(o\) => \{ const formated = withPrefix\(o\.messages\);/);
  assert.doesNotMatch(src.slice(src.indexOf("const callLLM")).split("\n")[0], /formated: o\.messages/);
});
