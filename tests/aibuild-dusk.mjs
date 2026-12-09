// AI 제작(Dusk 방식)이 지도 노드(설정·시스템·붙이기·관계·숨은 속성·업적/엔딩·세계관)를 알아듣는지.
// 앱과 같은 순서로 끝까지 돌린다: 설계 변환 → 다듬기·검사 → 바뀐 것만 남기기 → 적용 → 저장 때 정리(syncMarkers·syncAttach).
import test from "node:test";
import assert from "node:assert/strict";
import { applyDesignToResponse, duskContext } from "../vendor/atelier/src/dev/aibuild/duskdesign.js";
import { parseResponse, applyPacket } from "../vendor/atelier/src/dev/aibuild/core.js";
import { compactLorePacket } from "../vendor/atelier/src/dev/aibuild/loreselect.js";
import { ruleOf, bodyOf } from "../vendor/atelier/src/engine/lorerules.js";
import { syncMarkers, syncAttach } from "../src/ui/map.js";
import { useStudioExtras } from "../src/ui/aiextras.js";

useStudioExtras();
const P = (rid, name, x = {}) => ({ key: name, comment: name, secondkey: "", content: name + " 본문", mode: "normal", insertorder: 100, alwaysActive: false, selective: false, useRegex: false, extentions: { da_rid: rid, da_kind: "person", ...x } });
const base = () => [P("y", "유나"), P("k", "카이"), { key: "엘프", comment: "엘프", secondkey: "", content: "숲의 종족", mode: "normal", insertorder: 100, alwaysActive: false, selective: false, useRegex: false, extentions: { da_rid: "w", da_kind: "setting", da_wnode: "fantasy.race", da_wfields: { 수명: "길다" }, da_off: "kept" } }];
const body = (e) => (ruleOf(e) ? bodyOf(e.content) : e.content);
const byName = (lore, n) => lore.find((e) => e.comment === n || e.comment?.endsWith("] " + n));

// 앱(controller.sendRequest)과 같은 순서. dusk=false면 일반 로어북 방식
function run(resp, { lore = base(), dusk = true } = {}) {
  const draft = { globalLore: structuredClone(lore), customscript: [], triggerscript: [] };
  let raw = resp, info = { errors: [], warnings: [], fixes: [] };
  if (dusk) { info = applyDesignToResponse(structuredClone(resp), draft.globalLore); if (info.errors.length) return { errors: info.errors }; raw = info.response; }
  const ex = {};
  let packet = parseResponse(JSON.stringify(raw), raw.task, draft, dusk, ex);
  packet = compactLorePacket(packet, draft.globalLore);
  const out = applyPacket(draft, packet);
  syncMarkers(out.globalLore); syncAttach(out.globalLore);
  return { packet, lore: out.globalLore, notes: [...info.warnings, ...info.fixes, ...(ex.fixes ?? [])], reply: packet.data.reply };
}
const ws = (data, extra = {}) => ({ schemaVersion: 1, task: "workshop", data: { reply: "ok", changes: [{ task: "lorebook", data }] }, ...extra });
const lb = (data) => ({ schemaVersion: 1, task: "lorebook", data });

test("세계관 노드(da_wnode)가 달린 기존 항목 고치기: 빠지지 않고 노드 정보도 그대로", () => {
  for (const r of [run(ws({ design: { entries: [{ ref: "l2", content: "숲에 사는 장수 종족" }] } })), run(lb({ design: { entries: [{ ref: "l2", content: "숲에 사는 장수 종족" }] } }))]) {
    assert.doesNotMatch(r.reply ?? "", /뺀 수정안/);
    const e = r.lore[2];
    assert.match(body(e), /숲에 사는 장수 종족/);
    assert.equal(e.extentions.da_wnode, "fantasy.race"); assert.deepEqual(e.extentions.da_wfields, { 수명: "길다" }); assert.equal(e.extentions.da_off, "kept");
  }
});

test("설계 kind: setting·system 노드 (시스템은 키 없이 언제나 활성화)", () => {
  const r = run(ws({ design: { entries: [{ ref: null, kind: "setting", name: "마법학교", keys: "마법학교", content: "왕립 마법학교" }, { ref: null, kind: "system", name: "문체 지시", content: "3인칭으로 쓴다" }] } }));
  assert.equal(r.packet.data.changes.length, 1);
  assert.equal(byName(r.lore, "마법학교").extentions.da_kind, "setting");
  const s = byName(r.lore, "문체 지시");
  assert.equal(s.extentions.da_kind, "system"); assert.equal(s.alwaysActive, true); assert.deepEqual(ruleOf(s).cond, []);
});

test("기존 노드 종류만 바꾸기 (ref + kind)", () => {
  const r = run(ws({ design: { entries: [{ ref: "l2", kind: "system" }] } }));
  assert.equal(r.lore[2].extentions.da_kind, "system"); assert.equal(r.lore[2].alwaysActive, true);
});

test("붙이기·숨은 속성·관계·업적: 설계 필드로 쓰면 저장 때 인물 id로 이어짐", () => {
  const r = run(ws({ design: { entries: [
    { ref: null, kind: "setting", name: "진짜 정체", keys: "정체", content: "사실 왕녀다", attach: "유나", hide: "호감>=50" },
    { ref: null, kind: "setting", name: "[관계] 유나 ↔ 카이", keys: "유나,카이", content: "어릴 적부터 친구", rel: { a: "유나", b: "카이", type: "소꿉친구" } },
    { ref: null, kind: "system", name: "첫 키스", content: "[업적 달성: 첫 키스]", gimmick: "업적" }
  ] } }));
  const sec = byName(r.lore, "진짜 정체"), rel = byName(r.lore, "[관계] 유나 ↔ 카이"), g = byName(r.lore, "첫 키스");
  assert.equal(sec.extentions.da_attach, "y"); assert.deepEqual(sec.extentions.da_hide, { v: "aff", op: ">=", val: "50" });
  assert.equal(rel.extentions.da_rel.a, "y"); assert.equal(rel.extentions.da_rel.b, "k"); assert.equal(rel.extentions.da_rel.type, "소꿉친구");
  assert.equal(g.extentions.da_gimmick, "achieve");
  assert.match(body(r.lore[0]), /사실 왕녀다/); assert.match(body(r.lore[0]), /관계 — 카이/);
});

test("세계관 노드 만들기: world 필드 → 노드 틀", () => {
  const r = run(ws({ design: { entries: [{ ref: null, kind: "setting", name: "드워프", keys: "드워프", content: "산의 종족", world: "판타지.종족" }] } }));
  assert.equal(byName(r.lore, "드워프").extentions.da_wnode, "fantasy.race");
});

test("앱 용어 사전대로 extentions(da_*)를 직접 쓴 수정안: 아는 건 옮기고 모르는 것만 빼기", () => {
  const r = run(ws({ upsert: [{ ref: null, entry: { comment: "보물", key: "보물", content: "유나의 펜던트", extentions: { da_kind: "setting", da_attach: "유나", da_gimmick: "ending", da_blocks: { blocks: [] }, da_whatever: 1 } } }], remove: [] }));
  assert.equal(r.packet.data.changes.length, 1);
  const e = byName(r.lore, "보물");
  assert.equal(e.extentions.da_kind, "setting"); assert.equal(e.extentions.da_attach, "y"); assert.equal(e.extentions.da_gimmick, "ending");
  assert.equal(e.extentions.da_blocks, undefined); assert.equal(e.extentions.da_whatever, undefined);
  assert.ok(r.notes.some((n) => /da_blocks/.test(n)) && r.notes.some((n) => /da_whatever/.test(n)), "뺀 필드는 알림으로");
});

test("흔한 실수도 받기: kind 'entry'·필드 별칭·design 안 감쌈·모르는 필드", () => {
  const r = run(lb({ entries: [{ ref: null, kind: "entry", comment: "카페", key: ["카페", "커피"], content: "단골 카페", emoji: "☕" }] }));
  const e = byName(r.lore, "카페");
  assert.equal(e.key, "카페,커피"); assert.match(body(e), /단골 카페/);
  assert.ok(r.notes.some((n) => /emoji/.test(n)));
});

test("값을 바꿀 수 없는 Dusk 필드를 AI가 바꾸면 그 필드만 원래대로", () => {
  const r = run(ws({ upsert: [{ ref: "l2", entry: { content: "바뀐 본문", extentions: { da_rid: "w", da_kind: "setting", da_off: true, da_blocks: { x: 1 } } } }], remove: [] }));
  assert.equal(r.lore[2].extentions.da_off, "kept"); assert.equal(r.lore[2].extentions.da_blocks, undefined); assert.equal(r.lore[2].extentions.da_wnode, "fantasy.race");
  assert.match(body(r.lore[2]), /바뀐 본문/);
});

test("일반 로어북 방식에서 Dusk 필드를 쓰면: 필드만 빼고 수정안은 살림", () => {
  const r = run(ws({ upsert: [{ ref: null, entry: { comment: "항구", key: "항구", content: "달빛 항구", extentions: { da_kind: "place" } } }], remove: [] }), { dusk: false });
  assert.equal(r.packet.data.changes.length, 1);
  assert.equal(byName(r.lore, "항구").extentions, undefined);
});

test("AI가 보는 요약에 노드 정보가 있고, 그대로 돌려줘도 바뀌지 않음", () => {
  const lore = base(); lore.push({ key: "정체", comment: "정체", secondkey: "", content: "왕녀", mode: "normal", insertorder: 100, alwaysActive: false, selective: false, useRegex: false, extentions: { da_rid: "s", da_kind: "setting", da_attach: "y", da_hide: { v: "aff", op: ">=", val: "50" } } });
  const ctx = duskContext(lore);
  assert.equal(ctx[3].attach, "유나"); assert.equal(ctx[3].hide, "호감>=50"); assert.equal(ctx[3].kind, "setting"); assert.equal(ctx[2].world, "fantasy.race");
  const { ref, kind, name, attach, hide } = ctx[3];
  const r = run(ws({ design: { entries: [{ ref, kind, name, attach, hide, content: "사실 왕녀" }] } }), { lore });
  const e = r.lore[3];
  assert.equal(e.extentions.da_attach, "y"); assert.deepEqual(e.extentions.da_hide, { v: "aff", op: ">=", val: "50" });
});

test("노드 안내는 Dusk 방식 요청에만 붙음", async () => {
  const { composeMessages, newSession, defaultPrompt } = await import("../vendor/atelier/src/dev/aibuild/core.js");
  const s = newSession({ name: "t", globalLore: base() });
  const text = (lore, task) => composeMessages(s, task, "관계 노드 만들어 줘", defaultPrompt(task), { lore }).map((m) => m.content).join("\n");
  for (const task of ["workshop", "lorebook"]) { assert.match(text("dusk", task), /Dusk Studio 지도 노드/); assert.doesNotMatch(text("plain", task), /Dusk Studio 지도 노드/); }
});
