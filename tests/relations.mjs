// 관계 노드·숨은 속성·현재 위치: 인물 로어북 한 항목(dusk-attrs 블록)에 제대로 합쳐지는지
import test from "node:test"; import assert from "node:assert/strict";
import { syncAttach, syncMarkers, ruledView, mapModel } from "../src/ui/map.js";
import { relText, parseHide, hideWrap, whereText } from "../src/ui/relations.js";
import { ruleOf, bodyOf } from "../vendor/atelier/src/engine/lorerules.js";

const P = (rid, name, x = {}) => ({ key: name, comment: name, content: name + " 본문", mode: "normal", extentions: { da_rid: rid, da_kind: "person", ...x } });
const S = (rid, name, content, x = {}) => ({ key: name, comment: name, content, mode: "normal", extentions: { da_rid: rid, da_kind: "setting", ...x } });
const body = (e) => (ruleOf(e) ? bodyOf(e.content) : e.content);

test("관계 노드: 양쪽 인물 덩어리에 각자 시점으로, 관계 노드 자신은 따로 안 들어감", () => {
  const lore = [P("y", "유나"), P("k", "카이"), S("r", "[관계] 유나 ↔ 카이", "비밀을 나눈 사이", { da_rel: { a: "y", b: "k", type: "소꿉친구", aff: { ab: 80, ba: 30 }, call: { ab: "카이야", ba: "유나" }, events: "어릴 적 같은 마을" } })];
  syncAttach(lore);
  const yb = body(lore[0]), kb = body(lore[1]);
  assert.match(yb, /\[관계 — 카이\]/); assert.match(yb, /유나이\(가\) 카이을\(를\) 부르는 호칭: 카이야/); assert.match(yb, /유나이\(가\) 카이에게 품은 마음: 많이 좋아함 \(0~100 중 80\)/);
  assert.match(kb, /\[관계 — 유나\]/); assert.match(kb, /카이이\(가\) 유나에게 품은 마음: 싫어하는 편 \(0~100 중 30\)/); assert.match(kb, /비밀을 나눈 사이/);
  assert.equal(ruledView(lore[0]).content.trim(), "유나 본문", "편집 칸엔 자동 글이 안 보임");
  assert.ok(ruleOf(lore[2]).cond.some((c) => c.auto === "attach"), "관계 노드는 늘 거짓 조건");
  // 인물을 지우면 관계 노드는 원래대로
  lore.splice(1, 1); syncAttach(lore);
  assert.doesNotMatch(body(lore[0]), /관계 —/); assert.ok(!ruleOf(lore[1]).cond.some((c) => c.auto === "attach"));
  const M = mapModel({ globalLore: [P("y", "유나"), P("k", "카이"), S("r", "[관계] 유나 ↔ 카이", "", { da_rel: { a: "y", b: "k", type: "연인" } })] }, { lore: "globalLore", regex: "x", trig: "t" });
  assert.equal(M.edges.filter((e) => e.kind === "rel").length, 2); assert.equal(M.nodes[2].name, "유나 ↔ 카이");
});

test("숨은 속성: 조건 CBS로 감싸고, 호감도는 그 인물 변수", () => {
  const lore = [P("y", "유나"), S("s", "진짜 정체", "사실 왕녀다", { da_attach: "y", da_hide: { v: "aff", op: ">=", val: "50" } }), S("j", "직업", "숲지기", { da_attach: "y" })];
  syncAttach(lore); const b = body(lore[0]);
  assert.match(b, /\{\{#if \{\{greater_equal::\{\{getvar::aff_유나\}\}::50\}\}\}\}\n\[설정 — 진짜 정체\]\n사실 왕녀다\n\{\{\/if\}\}/);
  assert.match(b, /\[설정 — 직업\]\n숲지기/); assert.doesNotMatch(b, /\{\{#if[^\n]*\n\[설정 — 직업\]/);
  assert.deepEqual(parseHide("호감>=50"), { v: "aff", op: ">=", val: "50" }); assert.deepEqual(parseHide("신뢰도 3 이상"), { v: "신뢰도", op: ">=", val: "3" }); assert.equal(parseHide("아무 말"), null);
  assert.equal(hideWrap("글", { v: "aff", op: ">=", val: "1" }, { comment: "x", extentions: { da_aff: { off: true } } }), "글", "호감도 꺼진 인물이면 그대로");
});

test("현재 위치: 지역 그룹의 기후·지형·분위기가 짧게 붙고, 들어 있는 지역이 기본", () => {
  const R = (id, name, parent, r) => ({ key: "", comment: name, content: "", mode: "normal", extentions: { da_folder: { id, kind: "region" }, ...(parent ? { da_parent: parent } : {}), da_region: r } });
  const lore = [R("c", "실바니아", null, {}), R("f", "엘프 숲", "c", { climate: "온대", terrain: ["숲", "강"], g: { temp: 30, danger: 50 }, info: { mood: "새소리와 이끼 냄새" } }), P("y", "유나", { da_parent: "f" }), P("k", "카이", { da_at: "f" })];
  const t = whereText(lore[2], lore);
  assert.equal(t, "[현재 위치 — 엘프 숲 (실바니아)]\n유나은(는) 지금 이 지역에 있다. 온대, 숲·강, 쌀쌀함.\n분위기: 새소리와 이끼 냄새");
  syncAttach(lore); assert.match(body(lore[3]), /\[현재 위치 — 엘프 숲/);
  // AI 표시
  const l2 = [R("f", "엘프 숲", null, { climate: "온대" }), P("z", "제나"), S("rr", "x", "{{// dusk:rel=제나,유나,라이벌}}\n앙숙", {}), P("y", "유나")]; l2[1].content = "{{// dusk:at=엘프 숲}}\n제나 본문";
  syncMarkers(l2); syncAttach(l2);
  assert.equal(l2[1].extentions.da_at, "f"); assert.match(body(l2[1]), /현재 위치 — 엘프 숲/); assert.match(body(l2[1]), /\[관계 — 유나\]\n관계: 라이벌\n앙숙/);
  assert.equal(l2[2].extentions.da_rel.a, "z", "이름을 rid로");
});

test("relText: 빈 관계는 글이 없음", () => { assert.equal(relText({ extentions: { da_rel: { a: "a", b: "b" } } }, P("a", "가"), P("b", "나")), ""); });
