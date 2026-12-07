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
import { buildWorkflow, planJobs, drawOne, DEFAULT_OPTS } from "../src/ui/comfylink.js";
test("ComfyUI 워크플로: 기본 노드로 체크포인트→글→KSampler→저장, LoRA는 고를 때만", () => {
  const w = buildWorkflow({ ...DEFAULT_OPTS, ckpt: "ill.safetensors", positive: "1girl", negative: "bad", width: 832, height: 1216, seed: 7 });
  assert.equal(w["1"].class_type, "CheckpointLoaderSimple"); assert.equal(w["1"].inputs.ckpt_name, "ill.safetensors");
  assert.deepEqual(w["5"].inputs.model, ["1", 0]); assert.equal(w["5"].inputs.seed, 7); assert.equal(w["7"].class_type, "SaveImage"); assert.ok(!w["9"]);
  const l = buildWorkflow({ ...DEFAULT_OPTS, ckpt: "a", lora: "x.safetensors", positive: "", negative: "", width: 64, height: 64, seed: 1 });
  assert.equal(l["9"].class_type, "LoraLoader"); assert.deepEqual(l["5"].inputs.model, ["9", 0]); assert.deepEqual(l["2"].inputs.clip, ["9", 1]);
  assert.throws(() => buildWorkflow({ ...DEFAULT_OPTS, positive: "", negative: "", seed: 1 }), /체크포인트/);
});
test("맡길 일: 복장 × 씬, 씬 크기 우선, 태그는 Comfy 문법", () => {
  const j = planJobs({ character: "Ann", appearance: "{red hair}", outfits: [{ name: "default", tags: "dress" }, { name: "school", tags: "uniform" }], scenes: [{ name: "happy", prompt: "smile", size: "landscape" }, { name: "sad", prompt: "tears", size: "" }], opts: { quality: "best quality" } });
  assert.equal(j.length, 4); assert.equal(j[0].positive, "best quality, (red hair:1.05), dress, smile"); assert.deepEqual([j[0].width, j[0].height], [1216, 832]); assert.deepEqual([j[1].width, j[1].height], [832, 1216]); assert.equal(j[3].outfit, "school");
});
test("한 장 그리기: /prompt로 맡기고 기록에 결과가 생기면 /view로 받음", async () => {
  const calls = []; let n = 0;
  const api = async (m, p, b) => { calls.push([m, p]); if (p === "/prompt") { assert.equal(b.prompt["1"].inputs.ckpt_name, "c"); return { prompt_id: "abc" }; } if (p === "/history/abc") return ++n < 2 ? {} : { abc: { status: { status_str: "success" }, outputs: { 7: { images: [{ filename: "dusk_00001_.png", subfolder: "dusk/Ann", type: "output" }] } } } }; throw new Error(p); };
  const bytes = async (p) => { calls.push(["BYTES", p]); return new Uint8Array([1, 2]); };
  const g = await drawOne({ positive: "x", width: 64, height: 64, character: "Ann" }, { ckpt: "c" }, { api, bytes, poll: 1, rng: () => 0 });
  assert.equal(g.ext, "png"); assert.equal(g.bytes.length, 2); assert.match(calls.at(-1)[1], /^\/view\?filename=dusk_00001_.png&subfolder=dusk%2FAnn&type=output$/);
  const bad = async (m, p) => (p === "/prompt" ? { prompt_id: "e" } : { e: { status: { status_str: "error", messages: [["execution_error", { exception_message: "out of memory" }]] } } });
  await assert.rejects(drawOne({ positive: "x", width: 64, height: 64 }, { ckpt: "c" }, { api: bad, bytes, poll: 1 }), /out of memory/);
});
test("일괄 생성: 한 장씩 끝날 때마다 추가 에셋에 넣고, 멈추면 거기서 끝", async () => {
  const { comfyBatch, run, cancelRun } = await import("../src/ui/comfyrun.js");
  const o = { additionalAssets: [["Ann.happy", "old", "png"]] }, saved = [];
  const project = { chars: [{ id: "c1", scenes: [{ name: "happy", slots: [[{ prompt: "smile", on: true }]], size: "" }, { name: "sad", slots: [[{ prompt: "tears", on: true }]], size: "" }] }], pieces: [] };
  const deps = { status: async () => ({ running: true }), opts: { ckpt: "c" }, sendToSd: async () => ({ project, who: "Ann", look: "red hair", fits: [{ cid: "c1", name: "default", outfitTags: "dress" }] }), drawOne: async (j) => ({ bytes: new Uint8Array([1]), ext: "png" }) };
  const fin = new Promise((ok) => { const env = { o, saveAsset: async (b, n) => { saved.push(n); return "assets/" + n; }, change: (m, fn) => fn(), done: ok }; comfyBatch(env, deps).then((r) => assert.equal(r.total, 2)); });
  const r = await fin; assert.equal(r.added, 2); assert.deepEqual(saved, ["Ann.happy.png", "Ann.sad.png"]);
  assert.deepEqual(o.additionalAssets.map((a) => a[0]), ["Ann.happy", "Ann.sad"]); assert.equal(o.additionalAssets[0][1], "assets/Ann.happy.png", "같은 이름은 바꿔 끼움"); assert.equal(run.busy, false);
  let k = 0; const slow = { ...deps, drawOne: async () => { if (++k === 1) cancelRun(); return { bytes: new Uint8Array([1]), ext: "png" }; } };
  const r2 = await new Promise((ok) => comfyBatch({ o: {}, saveAsset: async (b, n) => n, change: (m, fn) => fn(), done: ok }, slow));
  assert.equal(r2.state, "cancelled"); assert.equal(r2.added, 1);
});
