import test from "node:test"; import assert from "node:assert/strict";
import * as S from "../src/ui/sop.js"; import { SOP_TEXT } from "../src/ui/sop/text.js";
const K = (s, f) => `${s}::${f}`;
test("원문의 섹션·칸을 다 읽고 모두 한국어 이름·예시가 있다", () => {
  assert.equal(S.SOP_SECS.length, (SOP_TEXT.match(/^### /gm) ?? []).length); assert.equal(S.SOP_SECS.flatMap((s) => s.fields).length, (SOP_TEXT.match(/^- /gm) ?? []).length);
  for (const s of S.SOP_SECS) { assert.notEqual(s.ko, s.title); for (const f of s.fields) { assert.notEqual(f.ko, f.label); assert.ok(f.hint && f.guide); } }
});
test("칸 ↔ 글: 모든 칸이 그대로 돌아온다(관계 여러 줄 포함)", () => {
  const v = {}; for (const s of S.SOP_SECS) for (const f of s.fields) v[K(s.title, f.label)] = f.label === S.SLOT ? "A / friend: close\nB / rival" : `${f.label}: value | second`;
  const t = S.writeSop(S.SOP_SECS, v, {}, S.READING_NOTE), r = S.readSop(t); assert.deepEqual(r.vals, v); assert.equal(r.note, S.READING_NOTE); assert.equal(r.lost, 0); assert.equal(t.match(/- Relationship Slot:/g).length, 2);
});
test("밖에서 만든 시트: 제목·굵은 글씨·하위 목록·Optional 머리말", () => {
  const r = S.readSop("# SOP: Sort Of Persona\n\n## Operating Profile\n\n### Basic Information\n- **Name:** Mira\n### Core Identity\n- Internal Drive:\n  - Want: leave\n  - Fear: alone\n### Optional: Key Relationships\n- Relationship Slot: A\n");
  assert.deepEqual(r.vals, { "Basic Information::Name": "Mira", "Core Identity::Internal Drive": "Want: leave | Fear: alone", "Key Relationships::Relationship Slot": "A" }); assert.equal(r.lost, 0);
  assert.ok(S.readSop("그냥 쓴 글이에요").lost > 0);
});
test("나이 읽기", () => {
  const m = (a, c) => S.looksMinor({ [K("Basic Information", "Age / Gender")]: a }, c);
  for (const a of ["17", "17살 | 여성", "천 살, 겉보기 14살", "300, looks 12", "고등학생", "16 years old"]) assert.equal(m(a), true, a);
  for (const a of ["27 | female", "27살 | 3월 5일생", "Born March 3, 1999 | 27", "1,200 years old", "3 centuries", "20s", "", "서른"]) assert.equal(m(a), false, a);
  assert.equal(m("", "고등학생 소녀"), true); assert.equal(m("", "high school teacher, 35 years old"), false); assert.equal(S.knownAdult({}), false); assert.equal(S.knownAdult({}, "27살 목수"), true); assert.equal(S.knownAdult({ [K("Basic Information", "Age / Gender")]: "성인 여성" }), true); assert.equal(S.knownAdult({ [K("Basic Information", "Age / Gender")]: "여성" }, "27살"), false);
});
test("성인 항목이 꺼진 초안 요청에는 성적 내용이 없다", () => {
  const secs = S.SOP_SECS.filter((s) => s.title !== S.ADULT_SEC).map((s) => ({ ...s, fields: s.fields.filter((f) => f.label !== "Genitals") })), t = JSON.stringify(S.draftPrompt({ secs, concept: "c" }));
  assert.ok(!/Penis|During Sex|Aftercare/.test(t)); assert.ok(t.includes("leave sexual content out"));
});
test("검토 보고서 읽기", () => {
  const r = S.readReport("## KEEP\n1. A — 필요함\n\n**CUT**\n2. B — 장식\n   이어진 줄\n### MACRO RISK (반복 위험)\n3. C — 반복\n4. Reading Note — 빼도 됨\n\n## 가장 영향이 큰 항목\n2, 3, 1");
  assert.deepEqual(r.items.map((x) => [x.n, x.cat, !!x.note]), [[1, "KEEP", false], [2, "CUT", false], [3, "MACRO RISK", false], [4, "", true]]); assert.match(r.items[1].text, /이어진 줄/); assert.deepEqual(r.top, [2, 3]);
});
test("다른 섹션 아래 적힌 칸도 버리지 않고 제 섹션으로", () => {
  const r = S.readSop("### Emotional / Stress Pattern\n- Mask / Leak System: hurt: joke / short\n- Recovery: walks"); assert.equal(r.lost, 0);
  assert.deepEqual(r.vals, { [K("Core Identity", "Mask / Leak System")]: "hurt: joke / short", [K("Emotional / Stress Pattern", "Recovery")]: "walks" });
  const only = S.SOP_SECS.filter((s) => s.title === "Emotional / Stress Pattern"); assert.deepEqual(S.readSop("### Emotional / Stress Pattern\n- Mask / Leak System: x", only).vals, {});
});
test("제목은 ‘이름’ 칸을 따라가고, 직접 적은 제목은 안 건드린다", () => {
  const t = (n) => (n ? `### Basic Information\n- Name: ${n}` : ""), p = { name: S.NO_NAME, personaPrompt: t("Han Mira | everyone calls her Mira") };
  assert.equal(S.syncTitle(p), true); assert.equal(p.name, "Han Mira"); p.personaPrompt = t("한미라"); S.syncTitle(p); assert.equal(p.name, "한미라");
  p.personaPrompt = ""; S.syncTitle(p); assert.equal(p.name, S.NO_NAME); p.personaPrompt = t("{{user}}"); S.syncTitle(p); assert.equal(p.name, S.NO_NAME);
  S.titleTyped(p, "내 부캐"); p.personaPrompt = t("Mira"); assert.equal(S.syncTitle(p), false); assert.equal(p.name, "내 부캐");
  S.titleTyped(p, ""); S.syncTitle(p); assert.equal(p.name, "Mira");
  const old = { name: "나", personaPrompt: t("Mira") }; assert.equal(S.syncTitle(old), false); assert.equal(old.name, "나");
});
test("성향 막대: 요청에 축이 들어가고 답에서 숫자만 읽는다", () => {
  const tend = [{ id: "warmth", low: "무심", high: "다정", now: 20 }, { id: "playfulness", low: "진지", high: "장난" }], secs = S.SOP_SECS.slice(0, 1);
  const d = JSON.stringify(S.draftPrompt({ secs, concept: "c", tend })), e = JSON.stringify(S.editPrompt({ secs: [], vals: {}, request: "다정하게", tend })); assert.ok(d.includes("- warmth: <<WRITE: one integer 0-100. 0 = 무심") && e.includes("- warmth: 0 = 무심 / 100 = 다정 (now 20)") && e.includes("only the gauges below")); assert.ok(!JSON.stringify(S.draftPrompt({ secs, concept: "c" })).includes("### Tendencies"));
  assert.deepEqual(S.readTend("### Tendencies\n- warmth: 80\n- **playfulness**: (remove)\n- other: 10\n- Lifestyle: 5 cats", ["warmth", "playfulness"]), { warmth: 80, playfulness: null }); assert.deepEqual(S.readTend("- warmth: 250", ["warmth"]), { warmth: 100 });
});
test("섹션별로 묶어 온 검토 답도 종류를 찾는다", () => {
  const r = S.readReport("## Basic Information\n1. Lifestyle — [MERGE] 겹침 → 한 곳에 두기\n2. Skin — \"x y\" 흔함 → 삭제하기\n3. Voice — [MACRO] 반복 → 줄이기\n4. Tells — 좋은 버릇 → 보존하기\n5. Scent — 겹침 → 삭제하고 규칙은 보존하기\n\nHighest-impact findings: 1, 3");
  assert.deepEqual(r.items.map((x) => x.cat), ["MERGE", "CUT", "MACRO RISK", "KEEP", "CUT"]); assert.equal(r.items[0].text, "Lifestyle — 겹침 → 한 곳에 두기"); assert.deepEqual(r.top, [1, 3]);
});
