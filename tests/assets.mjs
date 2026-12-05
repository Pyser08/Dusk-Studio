// 에셋 이미지 기본 묶음(지침·정규식·복장)과 SDStudio 기본 프리셋
import test from "node:test";
import assert from "node:assert/strict";
import { ensureAssetKit, syncAssets, commandList, newOutfitNode, outfitsOf, GUIDE_NAME, REGEX_NAME } from "../src/ui/assetkit.js";
import { addDefaultChar, templateFor, assetNameFor, CLOTHED } from "../src/ui/sdseed.js";
import { SD_DEFAULT } from "../src/ui/sddefault.js";
import { emptyProject } from "../vendor/atelier/src/engine/sdstudio/project.js";
import { riskReach } from "../src/ui/map.js";

const K = { lore: "globalLore", regex: "customscript" };
const person = (name, p) => ({ key: name, comment: name, content: "", extentions: { da_kind: "person", da_person: p } });

test("새 봇 기본: 지침 로어북 + 정규식, 두 번 넣어도 하나", () => {
  const o = {};
  ensureAssetKit(o, K); ensureAssetKit(o, K);
  assert.equal(o.globalLore.filter((e) => e.comment === GUIDE_NAME).length, 1);
  assert.equal(o.customscript.filter((r) => r.comment === REGEX_NAME).length, 1);
  const rx = o.customscript[0];
  const out = '<img="alice.school.happy.clear">'.replace(new RegExp(rx.in, "g"), rx.out);
  assert.ok(out.includes("{{raw::alice.school.happy.clear}}") && out.includes("image-container"));
});
test("인물·복장 이름이 지침 커맨드 목록에 자동으로", () => {
  const o = { globalLore: [person("앨리스", { en: "alice", outfit: { name: "casual", parts: { top: { s: "후드티" } } } }), person("밥", { outfit: { parts: {} } })] };
  ensureAssetKit(o, K);
  const i = newOutfitNode(o.globalLore, "교복"); const fit = o.globalLore[i];
  fit.extentions.da_outfit.name = "school"; o.globalLore[0].extentions.da_person.wear = [fit.extentions.da_rid];
  syncAssets(o, K);
  const g = o.globalLore.find((e) => e.comment === GUIDE_NAME).content;
  assert.ok(g.includes("'alice.casual.' / 'alice.school.'"), g);
  assert.ok(g.includes("- 밥: '밥.'"), g);
  assert.equal(outfitsOf(o.globalLore, o.globalLore[0]).length, 2);
  fit.extentions.da_outfit.name = "uniform"; assert.ok(syncAssets(o, K)); assert.ok(o.globalLore.find((e) => e.comment === GUIDE_NAME).content.includes("alice.uniform.")); assert.ok(!syncAssets(o, K));
  assert.equal(o.globalLore.find((e) => e.comment === GUIDE_NAME).content.match(/dusk-assets\}\}/g).length, 2);
});
test("직접 넣은 씬 에셋도 지침에 추가 커맨드로", () => {
  const o = { globalLore: [person("앨리스", { en: "alice", outfit: { name: "casual", parts: { top: { s: "후드티" } } } })] };
  ensureAssetKit(o, K);
  o.additionalAssets = [["alice.casual.happy.clear", "a", "png"], ["alice.casual.swimming", "b", "png"], ["bob.dance", "c", "png"]];
  assert.ok(syncAssets(o, K));
  const g = o.globalLore.find((e) => e.comment === GUIDE_NAME).content;
  assert.ok(g.includes("extra commands (only for this character): swimming"), g);
  assert.ok(!g.includes("happy.clear,") && !g.includes("dance"), g);
  o.additionalAssets.pop(); o.additionalAssets.pop(); assert.ok(syncAssets(o, K)); assert.ok(!o.globalLore.find((e) => e.comment === GUIDE_NAME).content.includes("extra commands"));
});
test("복장 노드는 AI에게 안 켜진다", () => {
  const lore = []; newOutfitNode(lore); riskReach(lore);
  assert.equal(lore[0].alwaysActive, false); assert.equal(lore[0].key, ""); assert.equal(lore[0].content, "");
});
test("SD 기본: 씬 241개 + 조각 2모음, 복장 태그가 clothed 자리에", () => {
  assert.equal(SD_DEFAULT.scenes.length, 241);
  const { project, id } = addDefaultChar(emptyProject(), { name: "앨리스 · school", en: "alice.school" }, "school uniform, red ribbon");
  const c = project.chars.find((x) => x.id === id);
  assert.equal(c.scenes.length, 241);
  assert.deepEqual(project.pieces.map((l) => l.name), ["에셋봇 프롬프트조각", "상호작용 프롬프트조각"]);
  const all = JSON.stringify(c.scenes);
  assert.ok(!all.includes(CLOTHED) && all.includes("school uniform, red ribbon"));
  assert.ok(JSON.stringify(templateFor("").scenes).includes(CLOTHED));
  assert.equal(assetNameFor(c, c.scenes.find((s) => s.name === "happy.clear")), "alice.school.happy.clear");
});
