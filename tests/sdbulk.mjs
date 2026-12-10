// 그림 보기: 모든 캐릭터에 씬 한 번에 추가·관리
import test from "node:test";
import assert from "node:assert/strict";
import * as P from "../vendor/atelier/src/engine/sdstudio/project.js";
import { sceneTable, addSceneAll, addScenesAll, reserveAll, clearReserves, renameAll, removeAll, copyPromptAll, fillMissing, keyOf, setNegAll } from "../src/ui/sdbulk.js";

const base = () => {
  let p = P.emptyProject();
  for (const n of ["리아", "카엘", "미나"]) p = P.addChar(p, { name: n });
  for (const c of p.chars) p = P.updateChar(p, c.id, { scenes: [] });
  const [a, b] = p.chars;
  p = P.addScene(p, a.id, { name: "smile", prompt: "smile" });
  p = P.addScene(p, b.id, { name: "Smile", prompt: "grin" });
  p = P.addScene(p, b.id, { name: "angry", prompt: "angry" });
  return p;
};
const names = (p) => p.chars.map((c) => c.scenes.map((s) => s.name));

test("모든 캐릭터에 씬 추가, 같은 이름 있으면 건너뜀(대소문자 무시)", () => {
  const r = addSceneAll(base(), { name: "smile", prompt: "x" });
  assert.equal(r.added, 1); assert.equal(r.skipped, 2);
  assert.deepEqual(names(r.project), [["smile"], ["Smile", "angry"], ["smile"]]);
  const r2 = addSceneAll(base(), { name: " sleep ", prompt: "sleeping" });
  assert.equal(r2.added, 3); assert.deepEqual(r2.project.chars.map((c) => c.scenes.at(-1).slots[0][0].prompt), ["sleeping", "sleeping", "sleeping"]);
  assert.equal(addSceneAll(base(), { name: "  " }).added, 0);
});
test("고른 캐릭터에만, 여러 씬 한꺼번에", () => {
  const p = base(), only = [p.chars[2].id];
  const r = addScenesAll(p, [{ name: "smile" }, { name: "sad", prompt: "sad" }], only);
  assert.equal(r.added, 2); assert.deepEqual(names(r.project), [["smile"], ["Smile", "angry"], ["smile", "sad"]]);
});
test("표: 이름별로 누가 있고 빠졌는지, 예약·그림 합계", () => {
  let p = base(); p = P.setReserve(p, p.chars[0].id, p.chars[0].scenes[0].id, 2);
  const t = sceneTable(p);
  assert.deepEqual(t.map((r) => [r.name, r.have, r.missing.map((c) => c.name), r.reserve]), [["smile", 2, ["미나"], 2], ["angry", 1, ["리아", "미나"], 0]]);
});
test("예약 한 번에: 늘리기·정하기·모두 0", () => {
  let p = reserveAll(base(), "smile", { add: 1 });
  assert.deepEqual(sceneTable(p).map((r) => r.reserve), [2, 0]);
  p = reserveAll(p, "smile", { add: -5 }); assert.equal(sceneTable(p)[0].reserve, 0);
  p = reserveAll(p, "angry", { to: 3 }); assert.equal(P.planJobs(p).length, 3);
  assert.equal(P.planJobs(clearReserves(p)).length, 0);
});
test("이름 바꾸기: 겹치면 번호, 지우기", () => {
  let p = base(); p = P.addScene(p, p.chars[1].id, { name: "happy" });
  p = renameAll(p, "smile", "happy");
  assert.deepEqual(names(p), [["happy"], ["happy 2", "angry", "happy"], []]);
  assert.deepEqual(names(removeAll(p, keyOf("Angry"))), [["happy"], ["happy 2", "happy"], []]);
});
test("프롬프트를 같은 이름 씬 모두에 복사, 빠진 캐릭터 채우기", () => {
  let p = base(); const [a, b, c] = p.chars;
  p = copyPromptAll(p, "smile", a.id);
  assert.equal(P.charOf(p, b.id).scenes[0].slots[0][0].prompt, "smile");
  const r = fillMissing(p, "angry");
  assert.equal(r.added, 2);
  assert.deepEqual([a, c].map((x) => P.charOf(r.project, x.id).scenes.at(-1).slots[0][0].prompt), ["angry", "angry"]);
  assert.equal(P.charOf(r.project, b.id).scenes.length, 2, "원래 있던 캐릭터는 그대로");
});
test("씬 네거티브: 추가 때 넣고, 모두 바꾸기, 복사·채우기에도 따라감", () => {
  let p = base(); const [a, b, c] = p.chars;
  const r = addSceneAll(p, { name: "sleep", prompt: "sleeping", neg: " open eyes " });
  assert.deepEqual(r.project.chars.map((x) => x.scenes.at(-1).neg), ["open eyes", "open eyes", "open eyes"]);
  assert.equal(addSceneAll(p, { name: "x" }).project.chars[0].scenes.at(-1).neg ?? "", "", "비우면 없음");
  p = setNegAll(p, "smile", "teeth");
  assert.deepEqual([a, b].map((x) => P.charOf(p, x.id).scenes[0].neg), ["teeth", "teeth"]);
  p = P.updateScene(p, a.id, P.charOf(p, a.id).scenes[0].id, { neg: "only a" });
  p = copyPromptAll(p, "smile", a.id); assert.equal(P.charOf(p, b.id).scenes[0].neg, "only a");
  p = P.updateScene(p, b.id, P.charOf(p, b.id).scenes[1].id, { neg: "calm" });
  const f = fillMissing(p, "angry"); assert.equal(P.charOf(f.project, c.id).scenes.at(-1).neg, "calm");
  assert.equal(P.negFor("lowres", P.charOf(f.project, c.id).scenes.at(-1)), "lowres, calm", "그릴 때 전체 네거티브 뒤에 붙음");
});
test("그림 보기가 그릴 때 씬 네거티브를 씀", async () => {
  const src = (await import("node:fs")).readFileSync(new URL("../src/ui/sdview.js", import.meta.url), "utf8");
  assert.match(src, /uc = buildNegative\(P\.negFor\(s\.neg, sc\), cur\.proj\.pieces\)/);
  assert.match(src, /lab\("씬 네거티브", area\(sc\.neg/);
});
