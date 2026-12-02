// 지도 모델(순수): 폴더 나무·연쇄·조건·변수 선을 제대로 모으는지
import test from "node:test"; import assert from "node:assert/strict";
import { mapModel, varsIn } from "../src/ui/map.js";
const k = { lore: "globalLore", regex: "customscript", trig: "triggerscript" };
const L = (rid, name, parent, rule, content = "", x = {}) => ({ key: name, comment: name, content, mode: "normal", ...x, extentions: { da_rid: rid, ...(parent ? { da_parent: parent } : {}), ...(rule ? { da_rule: rule } : {}) } });
test("변수 읽기·쓰기 찾기", () => { assert.deepEqual(varsIn('{{getvar::a}} {{setvar::b::1}} getChatVar(id, "c") setChatVar(id,"d",1)'), { r: ["a", "c"], w: ["b", "d"] }); });
test("폴더 중첩과 선", () => {
  const o = { globalLore: [{ comment: "[소속] 게헨나", mode: "folder", key: "", extentions: { da_folder: { id: "g" } } }, { comment: "선도부", mode: "folder", key: "", extentions: { da_folder: { id: "p" }, da_parent: "g" } },
    L("h", "히나", "p", { chain: [{ rid: "a", prob: 60 }], set: [{ name: "긴장" }] }, "{{getvar::호감}}"), L("a", "아코", "p", { group: "부" }), L("i", "이오리", "g", { cond: [{ t: "without", rid: "h" }] }), L("x", "밖", null, null, "", { enabled: false })],
    customscript: [{ comment: "상태", in: "x", out: "{{getvar::호감}}", type: "editdisplay" }], triggerscript: [{ effect: [{ type: "triggerlua", code: 'function onInput(id) setChatVar(id,"호감",1) end' }] }] };
  const M = mapModel(o, k);
  assert.equal(M.top.length, 1); assert.equal(M.top[0].name, "게헨나"); assert.equal(M.top[0].subs[0].name, "선도부"); assert.equal(M.top[0].subs[0].kids.length, 2); assert.equal(M.top[0].kids[0].name, "이오리");
  assert.equal(M.free[0].state, "off"); assert.equal(M.nodes[1].group, "부");
  assert.deepEqual(M.edges.filter((e) => e.kind === "chain"), [{ kind: "chain", from: "l2", to: "l3", label: "60%" }]);
  assert.ok(M.edges.some((e) => e.kind === "without" && e.from === "l2" && e.to === "l4"));
  const v = M.vars.find((x) => x.name === "호감"); assert.deepEqual([v.r.sort(), v.w], [["l2", "r0"], ["lua"]]);
  assert.ok(M.vars.some((x) => x.name === "긴장" && x.w[0] === "l2"));
});
