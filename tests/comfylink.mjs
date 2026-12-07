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
