import test from "node:test"; import assert from "node:assert/strict";
import { naiToComfy, assetName } from "../src/ui/comfylink.js";
test("NAI 강조 → Comfy 가중치", () => {
  assert.equal(naiToComfy("1girl, {smile}, [[blush]]"), "1girl, (smile:1.05), (blush:0.91)");
  assert.equal(naiToComfy("a (b)"), "a \\(b\\)");
});
test("에셋 이름", () => {
  assert.equal(assetName("Ann", { outfit: "default", scene: "happy.clear" }), "Ann.happy.clear");
  assert.equal(assetName("Ann", { outfit: "school", scene: "happy.clear" }), "Ann.school.happy.clear");
});
import { planComfy, P } from "../src/ui/comfylink.js";
test("SD 규칙으로 그릴 목록: 복장마다 그 캐릭터 씬, 조합 전부, 상위·폴더·캐릭터·하위, 네거티브·시드·크기, 복장 태그는 빼기", () => {
  const scene = (id, name, slots, size) => ({ id, name, slots, size, reserve: 0, images: [] });
  const proj = { ...P.emptyProject(), settings: { ...P.emptySettings(), top: "best quality", back: "simple background", neg: "lowres, <나쁜.손>", seed: { mode: "chain", value: 5 }, size: { mode: "scene" } },
    pieces: [{ name: "나쁜", pieces: [{ name: "손", prompt: "bad hands" }] }],
    chars: [{ id: "a", name: "A·교복", en: "ann.school", prompt: "red hair", scenes: [scene("s1", "smile", [[{ prompt: "smile, {school uniform}", on: true }, { prompt: "grin", on: true }]], "landscape"), scene("s0", "default", [[{ prompt: "x", on: true }]])] },
      { id: "b", name: "A·수영복", en: "ann.swim", prompt: "red hair", scenes: [scene("s2", "cry", [[{ prompt: "crying", on: true }]], "")] }],
    folders: [{ id: "f", name: "학교", en: "school", members: ["a"], prompt: "classroom", parent: null }] };
  const { items, capped } = planComfy(proj, [{ cid: "a", name: "school", outfitTags: "school uniform" }, { cid: "b", name: "swim", outfitTags: "swimsuit" }], { count: 2, rng: () => 0 });
  assert.equal(capped, false);
  assert.deepEqual(items.map((x) => [x.outfit, x.scene, x.combo, x.rep]), [["school", "smile", 0, 0], ["school", "smile", 1, 0], ["school", "smile", 0, 1], ["school", "smile", 1, 1], ["swim", "cry", 0, 0], ["swim", "cry", 0, 1]]);
  assert.ok(items[0].prompt.startsWith("best quality"), items[0].prompt);
  assert.match(items[0].prompt, /classroom/); assert.match(items[0].prompt, /red hair/); assert.match(items[0].prompt, /simple background$/);
  assert.ok(!items[0].prompt.includes("school uniform"), "복장 태그는 복장 프리셋으로");
  assert.equal(items[0].outfit_tags, "school uniform");
  assert.match(items[0].negative, /bad hands/);
  assert.equal(items[0].seed, 5); assert.notEqual(items[1].seed, 5, "이어서 시드는 장마다 바뀜");
  assert.deepEqual([items[0].w, items[0].h], [1216, 832]); assert.deepEqual([items[4].w, items[4].h], [832, 1216]);
  assert.equal(items[0].cid, "a"); assert.equal(items[4].sid, "s2");
  const random = planComfy({ ...proj, settings: { ...proj.settings, seed: { mode: "random", value: 0 } } }, [{ cid: "b", name: "swim" }]);
  assert.equal(random.items[0].seed, null);
  assert.equal(planComfy(proj, [{ cid: "a", name: "school" }], { max: 1 }).capped, true);
});
test("씬 네거티브: 전체 네거티브 뒤에 붙고, 저장·템플릿을 거쳐도 남음", async () => {
  assert.equal(P.negFor("lowres", { neg: "tears" }), "lowres, tears");
  assert.equal(P.negFor("", { neg: "tears" }), "tears");
  assert.equal(P.negFor("lowres", {}), "lowres");
  const proj = P.normalizeProject({ ...P.emptyProject(), chars: [{ id: "a", name: "A", prompt: "", scenes: [{ id: "s", name: "cry", slots: [[{ prompt: "crying", on: true }]], neg: "smile" }] }] });
  assert.equal(P.sceneOf(proj, "a", "s").neg, "smile");
  const { items } = planComfy({ ...proj, settings: { ...proj.settings, neg: "lowres" } }, [{ cid: "a", name: "" }], { rng: () => 0 });
  assert.equal(items[0].negative, "lowres, smile");
  const { templateFromChar } = await import("../vendor/atelier/src/engine/sdstudio/template.js");
  assert.equal(templateFromChar(P.charOf(proj, "a"), "t", []).scenes[0].neg, "smile");
});
