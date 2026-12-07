// 설정 모순 검사(순수): 글 모으기·앱이 바로 찾는 나이>수명·AI 대답 읽기
import test from "node:test"; import assert from "node:assert/strict";
import { loreDigest, quickCheck, checkMessages, readCheckAnswer, mergeChecks } from "../src/ui/lorecheck.js";
const k = { lore: "globalLore", regex: "customscript", trig: "triggerscript" };
const bot = () => ({ desc: "숲의 이야기.", firstMessage: "유나가 인사한다.", globalLore: [
  { comment: "[소속] 숲", mode: "folder", key: "", content: "", extentions: { da_folder: { id: "g" } } },
  { comment: "유나", key: "유나", mode: "normal", content: "숲지기 소녀.\n\n{{// dusk-person}}\n[유나 — 인물 정보]\n나이: 900 / 성별: 여\n{{// /dusk-person}}\n\n{{// dusk-attrs}}\n[유나의 속성]\n수명: 700년\n{{// /dusk-attrs}}", extentions: { da_rid: "p", da_kind: "person", da_parent: "g" } },
  { comment: "엘프", key: "엘프", mode: "normal", content: "종족 이름: 엘프\n수명: 700년", extentions: { da_rid: "r", da_attach: "p", da_parent: "g" } },
  { comment: "미라", key: "미라", mode: "normal", content: "{{// dusk-person}}\n나이: 1,200\n종족: 드워프\n{{// /dusk-person}}", extentions: { da_rid: "m", da_kind: "person" } },
  { comment: "드워프", key: "드워프", mode: "normal", content: "수명: 약 300년", extentions: { da_rid: "d" } },
  { comment: "꺼짐", key: "x", mode: "normal", enabled: false, content: "나이: 5", extentions: {} } ] });

test("글 모으기: 설명·첫 메시지·노드, 폴더·꺼진 것 빼고 붙은 인물·그룹 적기, 인물 글엔 붙은 블록 안 섞음", () => {
  const dg = loreDigest(bot(), k), refs = dg.items.map((x) => x.ref);
  assert.deepEqual(refs, ["D", "F", "L1", "L2", "L3", "L4"]);
  const yuna = dg.items.find((x) => x.ref === "L1"), elf = dg.items.find((x) => x.ref === "L2");
  assert.ok(yuna.person); assert.equal(yuna.group, "숲"); assert.doesNotMatch(yuna.text, /수명/); assert.match(yuna.text, /나이: 900/);
  assert.equal(elf.of, "유나"); assert.deepEqual([elf.t, elf.i], ["lore", 2]);
  assert.equal(loreDigest(bot(), k, { kind: "module" }).items[0].ref, "L1");
  const small = loreDigest(bot(), k, { budget: 20 }); assert.ok(small.skipped > 0);
});
test("앱이 바로 찾기: 붙은 종족·'종족: X' 이름이 같은 노드의 수명보다 나이가 많으면", () => {
  const q = quickCheck(loreDigest(bot(), k));
  assert.equal(q.length, 2); assert.match(q[0].title, /유나의 나이\(900\)가 엘프의 수명\(700년\)/); assert.deepEqual(q[0].refs.map((r) => r.ref), ["L1", "L2"]);
  assert.match(q[1].title, /미라.*1200.*드워프.*300/);
  const ok = bot(); ok.globalLore[1].content = "나이: 90"; ok.globalLore[3].content = "나이: 100\n종족: 드워프"; assert.equal(quickCheck(loreDigest(ok, k)).length, 0);
});
test("AI에 보내는 글과 대답 읽기·합치기", () => {
  const dg = loreDigest(bot(), k), m = checkMessages(dg);
  assert.equal(m.length, 2); assert.match(m[1].content, /## L2 · 설정 · 엘프 \(유나에게 딸린 속성\) \[그룹: 숲\]/);
  const ai = readCheckAnswer('```json\n{"issues":[{"level":"err","title":"나이 충돌","refs":["l1","L2","Z9"],"why":"900 vs 700","fix":"줄이기"},{"level":"warn","title":"첫 메시지 장소","refs":["F","D"],"why":"…"}]}\n```', dg);
  assert.equal(ai.length, 2); assert.deepEqual(ai[0].refs.map((r) => r.ref), ["L1", "L2"]); assert.equal(ai[1].level, "warn");
  const all = mergeChecks(quickCheck(dg), ai); assert.equal(all.length, 3, "같은 조각 묶음은 앱 것만"); assert.equal(all[2].title, "첫 메시지 장소");
  assert.deepEqual(readCheckAnswer('{"issues":[]}', dg), []);
  assert.throws(() => readCheckAnswer("모순 없음", dg), /JSON/);
});
