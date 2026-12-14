// 지도 모델(순수): 폴더 나무·연쇄·조건·변수 선을 제대로 모으는지
import test from "node:test"; import assert from "node:assert/strict";
import { mapModel, varsIn, setChain, unlinkEdge, ruledView, userLua } from "../src/ui/map.js";
import { ruleOf } from "../vendor/atelier/src/engine/lorerules.js";
const k = { lore: "globalLore", regex: "customscript", trig: "triggerscript" };
const L = (rid, name, parent, rule, content = "", x = {}) => ({ key: name, comment: name, content, mode: "normal", ...x, extentions: { da_rid: rid, ...(parent ? { da_parent: parent } : {}), ...(rule ? { da_rule: rule } : {}) } });
test("변수 읽기·쓰기 찾기", () => { assert.deepEqual(varsIn('{{getvar::a}} {{setvar::b::1}} getChatVar(id, "c") setChatVar(id,"d",1)'), { r: ["a", "c"], w: ["b", "d"] }); });
test("폴더 중첩과 선", () => {
  const o = { globalLore: [{ comment: "[소속] 게헨나", mode: "folder", key: "", extentions: { da_folder: { id: "g" } } }, { comment: "선도부", mode: "folder", key: "", extentions: { da_folder: { id: "p" }, da_parent: "g" } },
    L("h", "히나", "p", { chain: [{ rid: "a", prob: 60 }], set: [{ name: "긴장" }] }, "{{getvar::호감}}"), L("a", "아코", "p", { group: "부" }), L("i", "이오리", "g", { cond: [{ t: "without", rid: "h" }] }), L("x", "밖", null, null, "", { enabled: false })],
    customscript: [{ comment: "상태", in: "x", out: "{{getvar::호감}}", type: "editdisplay" }], triggerscript: [{ effect: [{ type: "triggerlua", code: 'function onInput(id) setChatVar(id,"호감",1) end' }] }] };
  const M = mapModel(o, k);
  assert.equal(M.top.length, 1); assert.equal(M.top[0].name, "게헨나"); assert.equal(M.top[0].subs[0].name, "선도부"); assert.equal(M.top[0].subs[0].kids.filter((n) => !n.gdesc).length, 2); assert.equal(M.top[0].kids.find((n) => !n.gdesc).name, "이오리");
  assert.equal(M.free[0].state, "off"); assert.equal(M.nodes[1].group, "부");
  assert.deepEqual(M.edges.filter((e) => e.kind === "chain").map(({ from, to, label, both }) => ({ from, to, label, both })), [{ from: "l2", to: "l3", label: "60%", both: undefined }]);
  assert.ok(M.edges.some((e) => e.kind === "without" && e.from === "l2" && e.to === "l4"));
  const v = M.vars.find((x) => x.name === "호감"); assert.deepEqual([v.r.sort(), v.w], [["l2", "r0"], ["lua"]]);
  assert.ok(M.vars.some((x) => x.name === "긴장" && x.w[0] === "l2"));
});

test("연쇄 잇기: 규칙 없는 항목에 규칙을 붙이고 쌍방·끊기, Dusk 엔진 Lua를 넣고 뺀다", () => {
  const o = { globalLore: [{ key: "가", comment: "가", content: "본문A", mode: "normal" }, { key: "나", comment: "나", content: "본문B", mode: "normal" }], triggerscript: [{ effect: [{ type: "triggerlua", code: "function onStart(id) end" }] }] };
  setChain(o, k, 0, 1, { ab: 100, ba: null });
  assert.ok(ruleOf(o.globalLore[0]) && ruleOf(o.globalLore[1])); assert.match(o.globalLore[1].content, /^@@activate/); assert.equal(ruledView(o.globalLore[1]).content, "본문B");
  assert.equal(o.triggerscript.length, 2); assert.ok(userLua(o.triggerscript), "사용자 Lua는 맨 앞에 그대로");
  setChain(o, k, 0, 1, { ab: 40, ba: 70 }); let M = mapModel(o, k), e = M.edges.find((x) => x.kind === "chain");
  assert.ok(e.both); assert.equal(e.label, "40% ⇄ 70%");
  const v = ruledView(o.globalLore[0]); v.content = "새 본문"; assert.equal(ruledView(o.globalLore[0]).content, "새 본문"); assert.match(o.globalLore[0].content, /\{\{#if \{\{getvar::da_/);
  v.alwaysActive = true; assert.deepEqual(ruleOf(o.globalLore[0]).cond, []); v.alwaysActive = false; assert.deepEqual(ruleOf(o.globalLore[0]).cond, [{ t: "keys" }]);
  setChain(o, k, 0, 1, { ab: null, ba: null }); M = mapModel(o, k); assert.equal(M.edges.filter((x) => x.kind === "chain").length, 0);
});
test("연결 선 지우기: 연쇄·with/without 조건·장소→그룹을 데이터에서 빼고, 자동 연결은 남긴다", () => {
  const o = { globalLore: [{ comment: "[소속] 게헨나", mode: "folder", key: "", extentions: { da_folder: { id: "g" } } },
    L("a", "가", null, { chain: [{ rid: "b", prob: 60 }] }), L("b", "나", null, {}),
    L("c", "다", null, { cond: [{ t: "with", rid: "a" }, { t: "without", rid: "b" }, { t: "with", rid: "a", auto: "region" }] }),
    { key: "광장", comment: "[장소] 광장", content: "", mode: "normal", extentions: { da_rid: "p", da_place: { links: ["g"] } } }], triggerscript: [] };
  for (const e of o.globalLore) if (e.extentions?.da_rule) e.content = "본문";
  const find = (kind) => mapModel(o, k).edges.find((e) => e.kind === kind);
  assert.ok(find("chain") && find("with") && find("without") && find("place"));
  assert.equal(unlinkEdge(o, k, find("chain")), true); assert.equal(find("chain"), undefined); assert.deepEqual(ruleOf(o.globalLore[1]).chain, []);
  const before = o.globalLore[3].content;
  assert.equal(unlinkEdge(o, k, find("with")), true); assert.equal(find("with"), undefined); assert.notEqual(o.globalLore[3].content, before, "본문(리스 문법)도 다시 씀");
  assert.equal(unlinkEdge(o, k, find("without")), true); assert.equal(find("without"), undefined);
  assert.deepEqual(ruleOf(o.globalLore[3]).cond, [{ t: "with", rid: "a", auto: "region" }], "자동 연결은 그대로");
  assert.equal(unlinkEdge(o, k, find("place")), true); assert.equal(find("place"), undefined); assert.deepEqual(o.globalLore[4].extentions.da_place.links, []);
  assert.equal(unlinkEdge(o, k, { kind: "with", from: "l1", to: "l3" }), false, "이미 없으면 false");
});
import { mid, hits } from "../src/ui/preview.js";
test("미리보기: 바뀐 부분과 걸린 정규식", () => {
  assert.deepEqual(mid("안녕 (OOC: 메모) 끝", "안녕  끝"), ["안녕 ", "", " 끝", "(OOC: 메모)"]);
  const rx = [{ comment: "a", in: "\\[상태\\]", type: "editdisplay" }, { comment: "b", in: "x", type: "editoutput" }, { comment: "c", in: "(", type: "editdisplay" }];
  assert.deepEqual(hits(rx, "editdisplay", "글 [상태]").map((x) => x.x.comment), ["a"]);
  assert.equal(hits(rx, "editoutput", "글").length, 0);
});
import { liveTail, liveTargets } from "../src/ui/live.js";
import { changeItems, lineDiff, readExplain } from "../src/ui/review.js";
test("작업 중계·검토: 쓰는 중인 칸, 이름 찾기, 항목 나누기, 줄 차이, 설명 읽기", () => {
  assert.deepEqual(liveTail('{"task":"lorebook","data":{"upsert":[{"entry":{"comment":"히나","content":"첫 줄\\n둘'), { key: "content", body: "첫 줄\n둘", open: true });
  assert.deepEqual([...liveTargets('{"comment":"히나","x":"아코"}', new Set(["히나", "아코"]))], ["히나"]);
  const items = changeItems({ changed: ["globalLore", "firstMessage"], before: { globalLore: [{ comment: "가", content: "a" }, { comment: "나", content: "b" }], firstMessage: "안녕" }, after: { globalLore: [{ comment: "가", content: "a2" }, { comment: "다", content: "c" }], firstMessage: "반가워" } });
  assert.deepEqual(items.map((x) => [x.name, x.mark]), [["가", "chg"], ["다", "new"], ["나", "del"], ["첫 메시지", "chg"]]);
  assert.deepEqual(lineDiff("a\nb\nc", "a\nB\nc").map((o) => o.t), ["=", "-", "+", "="]);
  const ex = readExplain('설명: {"summary":"요약","items":[{"name":"[항목: 가 · 수정]","what":"무엇","why":"왜"}]}'); assert.equal(ex.summary, "요약"); assert.equal(ex.items.get("가").what, "무엇");
});
import { autoLayout, setParent, GRID } from "../src/ui/map.js";
test("자유 배치: 처음 배치는 격자 칸, 폴더 옮기기", () => {
  const o = { globalLore: [{ comment: "G", mode: "folder", key: "", extentions: { da_folder: { id: "g" } } }, { comment: "H", mode: "folder", key: "hk" }, { comment: "가", key: "가", content: "", extentions: { da_rid: "a", da_parent: "g" } }, { comment: "나", key: "나", content: "" }], customscript: [], triggerscript: [] };
  const M = mapModel(o, k), L = autoLayout(M);
  for (const v of Object.values(L)) for (const n of [v.x, v.y, v.w, v.h]) assert.equal(n % GRID, 0, JSON.stringify(v));
  assert.equal(L["n:a"].p, "f:g"); assert.equal(L["f:g"].p, ""); assert.equal(L["n:c:나"].p, "", "칸 구분 없이 판 기준");
  assert.ok(setParent(o, k, 3, "g")); assert.equal(o.globalLore[3].extentions.da_parent, "g");
  assert.ok(setParent(o, k, 3, "hk")); assert.equal(o.globalLore[3].folder, "hk"); assert.equal(o.globalLore[3].extentions.da_parent, undefined);
  assert.ok(setParent(o, k, 3, null)); assert.equal(o.globalLore[3].folder, "");
  assert.equal(setParent(o, k, 0, "g"), false, "폴더를 자기 안에 못 넣음");
});
import { newNode, newGroup, groupItems, ungroup, removeItems, applyKind, setGroupKind } from "../src/ui/mapedit.js";
test("지도 직접 편집: 종류별 노드·그룹, 묶기·풀기·지우기", () => {
  const o = { globalLore: [], customscript: [], triggerscript: [] };
  const p = newNode(o, k, "person", { name: "히나" }), s = newNode(o, k, "system", { name: "규칙" }), pl = newNode(o, k, "place", { name: "샬레" });
  const L = o.globalLore; assert.equal(ruleOf(L[p]).whole, true); assert.deepEqual(ruleOf(L[s]).cond, []); assert.equal(L[s].alwaysActive, true); assert.equal(L[pl].comment, "[장소] 샬레"); assert.ok(L[pl].extentions.da_place);
  assert.ok(o.triggerscript.some((t) => t.comment?.includes("Dusk")), "Dusk 엔진이 들어감");
  const fid = groupItems(o, k, [p, s], "aff", "게헨나"); const g = o.globalLore.find((x) => x.extentions?.da_folder?.id === fid);
  assert.equal(g.comment, "[소속] 게헨나"); assert.ok(g.extentions.da_folder.aff); assert.equal(o.globalLore[p].extentions.da_parent, fid);
  setGroupKind(o, k, o.globalLore.indexOf(g), "system"); assert.equal(g.comment, "게헨나"); assert.equal(g.extentions.da_folder.aff, undefined);
  applyKind(o.globalLore[p], "place"); assert.equal(o.globalLore[p].comment, "[장소] 히나"); applyKind(o.globalLore[p], "person"); assert.equal(o.globalLore[p].comment, "히나");
  const rid = o.globalLore[s].extentions.da_rid; o.globalLore[p].extentions.da_rule.chain = [{ rid, prob: 100 }];
  ungroup(o, k, o.globalLore.indexOf(g)); assert.equal(o.globalLore.some((x) => x.extentions?.da_folder), false); assert.equal(o.globalLore[0].extentions.da_parent, undefined);
  removeItems(o, k, [o.globalLore.findIndex((x) => x.extentions?.da_rid === rid)]); assert.deepEqual(o.globalLore[0].extentions.da_rule.chain, [], "지운 항목을 가리키던 연쇄 정리");
  const f2 = newGroup(o, k, "setting", { name: "세계" }); newNode(o, k, "setting", { parent: f2 }); removeItems(o, k, [o.globalLore.findIndex((x) => x.extentions?.da_folder?.id === f2)], { withKids: true }); assert.equal(o.globalLore.length, 2);
});
import { resolveOverlaps } from "../src/ui/map.js";
test("겹침 풀기: 옮긴 것은 그대로, 겹친 것은 밀어냄", () => {
  const items = [{ key: "a", x: 0, y: 0, w: 198, h: 66 }, { key: "b", x: 44, y: 22, w: 198, h: 66 }, { key: "c", x: 0, y: 110, w: 198, h: 66 }];
  const mv = resolveOverlaps(items, ["b"]); assert.equal(mv.b, undefined);
  const after = items.map((q) => ({ ...q, ...(mv[q.key] ?? {}) })), hit = (p, q) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.equal(hit(after[i], after[j]), false, JSON.stringify(after));
  for (const q of after) assert.equal(q.y % GRID, 0);
  assert.ok(resolveOverlaps([{ key: "L", x: 0, y: 0, w: 500, h: 300 }, { key: "R", x: 400, y: 0, w: 200, h: 200 }], ["L"], "x").R.x >= 522);
});
import { rename, nameChanged } from "../src/ui/mapedit.js";
test("인물 노드: 이름이 키워드로 따라감, 직접 고친 키워드는 유지", () => {
  const o = { globalLore: [], customscript: [], triggerscript: [] }, i = newNode(o, k, "person"), e = o.globalLore[i];
  assert.equal(e.comment, ""); assert.equal(e.key, ""); rename(o, k, i, "유우카"); assert.equal(e.key, "유우카");
  const old = e.comment; e.comment = "유우카 선배"; nameChanged(e, old); assert.equal(e.key, "유우카 선배");
  e.key = "유우카, 회계"; rename(o, k, i, "하야세 유우카"); assert.equal(e.key, "유우카, 회계");
  const s = newNode(o, k, "setting", { name: "학교" }); assert.equal(o.globalLore[s].key, "");
});
import { buildProposal, summarize } from "../src/ui/mcp.js";
test("외부 에이전트 수정안: 복사본에만 적용, 항목·설명, 없는 칸은 거부", () => {
  const o = { name: "마리", desc: "소개", globalLore: [{ key: "성당", comment: "성당", content: "a", mode: "normal" }], customscript: [], triggerscript: [] };
  const P = buildProposal(o, k, "bot", { summary: "s", changes: [{ type: "lore", op: "upsert", name: "성당", content: "a\nb", why: "더함" }, { type: "lore", op: "upsert", name: "유우카", kind: "person", group: "샬레", why: "새 인물" }, { type: "field", field: "desc", value: "새 소개", why: "고침" }] });
  assert.equal(o.globalLore.length, 1, "원본은 그대로"); assert.equal(o.desc, "소개");
  assert.deepEqual(P.items.map((x) => [x.name, x.mark]).sort(), [["샬레", "new"], ["성당", "chg"], ["설명", "chg"], ["유우카", "new"]].sort());
  assert.equal(P.ex.items.get("유우카").what, "새 인물"); assert.equal(P.after.globalLore.find((x) => x.comment === "유우카").key, "유우카");
  assert.throws(() => buildProposal(o, k, "bot", { changes: [{ type: "field", field: "chats", value: [] }] }), /고칠 수 없는 칸/);
  assert.throws(() => buildProposal(o, k, "bot", { changes: [{ type: "lore", op: "remove", name: "없음" }] }), /없는 로어북/);
  assert.equal(summarize(o, k, "bot").lorebook[0].name, "성당");
});
import { setChainPick, setAffPick, directSubAffs, shares } from "../src/ui/mapedit.js";
test("고르기 설정: 연쇄 n개, 하위 소속 n개와 확률, 비율 환산", () => {
  assert.deepEqual(shares([30, 50]).map((x) => +x.toFixed(1)), [37.5, 62.5]);
  const o = { globalLore: [], customscript: [], triggerscript: [] };
  const g = newGroup(o, k, "aff", { name: "게헨나" }), s1 = newGroup(o, k, "aff", { name: "선도부", parent: g }), s2 = newGroup(o, k, "aff", { name: "만마전", parent: g }); newGroup(o, k, "aff", { name: "더 아래", parent: s1 });
  const gi = o.globalLore.findIndex((e) => e.extentions?.da_folder?.id === g);
  assert.deepEqual(directSubAffs(o, k, gi).map((e) => e.comment), ["[소속] 선도부", "[소속] 만마전"], "바로 아래만");
  const r1 = o.globalLore.find((e) => e.extentions?.da_folder?.id === s1).extentions.da_rid;
  setAffPick(o, k, gi, 1, { [r1]: 30 }); const a = o.globalLore[gi].extentions.da_folder.aff; assert.deepEqual(a.pick, { n: 1 }); assert.equal(a.prob[r1], 30);
  assert.ok(o.triggerscript.some((t) => t.effect?.[0]?.code?.includes('"pick"')), "Lua 엔진 데이터에 고르기가 들어감");
  setAffPick(o, k, gi, 0); assert.equal(o.globalLore[gi].extentions.da_folder.aff.pick, undefined);
  const p = newNode(o, k, "setting", { name: "프라나" }); assert.ok(setChainPick(o, k, p, 2)); assert.deepEqual(ruleOf(o.globalLore[p]).chainPick, { n: 2 }); setChainPick(o, k, p, 0); assert.equal(ruleOf(o.globalLore[p]).chainPick, undefined);
});
import { setProb, newGauge, setDeck, directMembers } from "../src/ui/mapedit.js";
test("기믹 설정: 확률(숫자·수식), 게이지, 이벤트 덱", () => {
  const o = { globalLore: [], customscript: [], triggerscript: [], defaultVariables: "" };
  const a = newNode(o, k, "setting", { name: "고백" }); setProb(o, k, a, "aff_히나 / 3"); assert.equal(ruleOf(o.globalLore[a]).prob, "aff_히나 / 3"); setProb(o, k, a, "30"); assert.equal(ruleOf(o.globalLore[a]).prob, 30);
  const g = newGauge(o, k, { name: "배고픔", step: 5, every: 2, min: "0", max: "100", start: "20" });
  assert.deepEqual(ruleOf(o.globalLore[g]).set, [{ name: "배고픔", op: "+", val: "5", every: "2", min: "0", max: "100" }]); assert.deepEqual(ruleOf(o.globalLore[g]).cond, []); assert.match(o.defaultVariables, /^배고픔=20$/m);
  const fid = newGroup(o, k, "group", { name: "날씨" }); for (const n of ["맑음", "비"]) newNode(o, k, "setting", { name: n, parent: fid });
  const gi = o.globalLore.findIndex((e) => e.extentions?.da_folder?.id === fid); assert.equal(directMembers(o, k, gi).length, 2);
  setDeck(o, k, gi, { every: 3, n: 1, prob: {} }); assert.deepEqual(o.globalLore[gi].extentions.da_folder.deck, { every: 3, n: 1, prob: {} });
  assert.ok(o.triggerscript.some((t) => t.effect?.[0]?.code?.includes('"deck"')), "Lua 데이터에 덱");
  setDeck(o, k, gi, null); assert.equal(o.globalLore[gi].extentions.da_folder.deck, undefined);
});
import { parseFlow, flowText, newFlow, newClock, newAchievement, newEnding, setCheck, setFatigue, setTimeWindow, setPlaceLinks, buildReveal, readReveal, setChainDelay, parseCond } from "../src/ui/mapedit.js";
test("기믹 2 설정: 흐름 읽기, 시계·업적·엔딩·판정·피로·시간대·장소·단계 공개·예약", () => {
  assert.deepEqual(parseFlow("맑음 -> 흐림 30\n# 주석\n낯섦 → 친구 if aff_히나 >= 50\nA -> B"), [{ from: "맑음", to: "흐림", prob: 30 }, { from: "낯섦", to: "친구", when: { name: "aff_히나", op: ">=", val: "50" } }, { from: "A", to: "B" }]);
  assert.equal(flowText(parseFlow("a -> b 20 if x = 1")), "a -> b 20 if x = 1"); assert.throws(() => parseFlow("엉망"), /읽을 수 없는 줄/);
  const o = { globalLore: [], customscript: [], triggerscript: [] };
  const f = newFlow(o, k, { var: "날씨", start: "맑음", trans: parseFlow("맑음 -> 비 30") }); assert.equal(ruleOf(o.globalLore[f]).flow.var, "날씨"); assert.deepEqual(ruleOf(o.globalLore[f]).cond, []);
  const c = newClock(o, k, { step: 60, start: "07:00" }); assert.deepEqual(ruleOf(o.globalLore[c]).clock, { var: "시간", step: 60, start: "07:00" });
  const a = newAchievement(o, k, { name: "첫 만남", keys: "히나", cond: "aff_히나 >= 10" }); const ar = ruleOf(o.globalLore[a]);
  assert.equal(ar.once, "chat"); assert.deepEqual(ar.cond, [{ t: "keys" }, { t: "var", name: "aff_히나", op: ">=", val: "10" }]); assert.deepEqual(ar.set[0], { name: "ach_첫_만남", op: "=", val: "1" });
  const en = newEnding(o, k, { name: "해피", cond: "aff_히나 >= 200" }); assert.deepEqual(ruleOf(o.globalLore[en]).set, [{ name: "엔딩", op: "=", val: "해피" }]); assert.equal(o.globalLore[en].alwaysActive, true, "키워드 없으면 리스에 닿게");
  const hit = newNode(o, k, "setting", { name: "명중" }), atk = newNode(o, k, "setting", { name: "공격" });
  setCheck(o, k, atk, { roll: "rand(1,20)", dc: "12", ok: ["명중"], fail: [] }); assert.deepEqual(ruleOf(o.globalLore[atk]).check.ok, [o.globalLore[hit].extentions.da_rid]);
  assert.throws(() => setCheck(o, k, atk, { ok: ["없는노드"] }), /없는 노드/);
  setFatigue(o, k, atk, { per: 20, window: 5 }); assert.deepEqual(ruleOf(o.globalLore[atk]).fatigue, { per: 20, window: 5 }); setFatigue(o, k, atk, null); assert.equal(ruleOf(o.globalLore[atk]).fatigue, undefined);
  setTimeWindow(o, k, atk, { from: "18:00", to: "06:00" }); assert.ok(ruleOf(o.globalLore[atk]).cond.some((x) => x.t === "time" && x.from === "18:00"));
  const p1 = newNode(o, k, "place", { name: "광장" }), p2 = newNode(o, k, "place", { name: "시장" });
  setPlaceLinks(o, k, p1, [o.globalLore[p2].extentions.da_rid]); assert.deepEqual(o.globalLore[p2].extentions.da_place.adj, [o.globalLore[p1].extentions.da_rid], "양쪽에");
  const body = buildReveal("겉모습", "aff_히나", [{ min: 50, text: "과거" }, { min: 100, text: "비밀" }]); assert.match(body, /greater_equal::\{\{getvar::aff_히나\}\}::50/);
  assert.deepEqual(readReveal(body), { base: "겉모습", var: "aff_히나", tiers: [{ min: 50, text: "과거" }, { min: 100, text: "비밀" }] });
  setChain(o, k, atk, hit, { ab: 100, ba: null }); setChainDelay(o, k, atk, hit, 3); assert.equal(ruleOf(o.globalLore[atk]).chain[0].delay, 3);
  assert.equal(parseCond("x"), null);
});

test("항목 끄기: 리스·포켓도 끄도록 장식 줄 끝에 @@dont_activate, 다시 켜면 뗀다", async () => {
  const { syncRules, syncOff } = await import("../src/ui/map.js");
  // 리스 방식: 장식 줄을 위에서부터 읽고 뒤의 activate/dont_activate가 이긴다
  const force = (c) => { let f = "none"; for (const l of String(c).split("\n")) { const t = l.trim(); if (!t) continue; if (!t.startsWith("@@")) break; if (t === "@@activate") f = "on"; if (t === "@@dont_activate") f = "off"; } return f; };
  const o = { globalLore: [{ key: "가", comment: "가", content: "@@depth 2\n본문A", mode: "normal", alwaysActive: true }, L("r", "규칙", null, { cond: [] }, "", { content: "" }), { key: "다", comment: "다", content: "@@dont_activate\n본문C", mode: "normal" }], triggerscript: [] };
  ruledView(o.globalLore[1]).content = "본문R"; assert.equal(force(o.globalLore[1].content), "on");
  for (const e of o.globalLore) e.enabled = false;
  syncRules(o, k);
  const [a, r, c] = o.globalLore;
  assert.equal(a.content, "@@depth 2\n@@dont_activate\n본문A"); assert.equal(a.extentions.da_off, true);
  assert.equal(force(r.content), "off", "Dusk 규칙 항목은 @@activate 뒤에 붙어야 꺼진다"); assert.equal(ruledView(r).content, "본문R");
  assert.equal(c.extentions.da_off, "kept"); assert.equal(ruledView(a).content, "@@depth 2\n본문A", "편집 칸에는 안 보임");
  ruledView(r).content = "고친 본문"; assert.equal(force(r.content), "off", "꺼진 채 고쳐도 유지"); ruledView(a).content = "@@depth 2\n고친A"; assert.equal(force(a.content), "off");
  assert.equal(syncOff(o.globalLore), 0, "두 번 해도 그대로");
  for (const e of o.globalLore) e.enabled = true;
  syncRules(o, k);
  assert.equal(a.content, "@@depth 2\n고친A"); assert.equal(force(r.content), "on"); assert.equal(c.content, "@@dont_activate\n본문C", "작성자가 쓴 것은 남김");
  assert.ok(!a.extentions.da_off && !c.extentions.da_off);
});

test("블럭 저장: 숨은 항목·Lua 트리거·토글 묶음, 지도엔 안 보임", async () => {
  const { setBlocks, blocksOf, mergeToggleText, TEST_BOT } = await import("../src/ui/blockstore.js");
  const { syncRules, mapModel: mm } = await import("../src/ui/map.js");
  const kk = { lore: "globalLore", regex: "customscript", trig: "triggerscript" };
  const o = { globalLore: [{ key: "a", comment: "가", content: "x", mode: "normal" }], triggerscript: [], customModuleToggle: "mood=기분" };
  setBlocks(o, kk, { blocks: TEST_BOT.blocks, toggles: TEST_BOT.toggles }); syncRules(o, kk);
  assert.equal(blocksOf(o, kk).blocks.length, 3);
  assert.ok(o.triggerscript.some((t) => t.effect[0].code.startsWith("-- DUSK-BLOCKS")));
  assert.equal(o.customModuleToggle, "mood=기분\ndusk_blk=Dusk 블럭=group\ndusk_blk_memo=블럭 시험 메모\ndusk_blk_end=끝=groupEnd");
  assert.equal(mm(o, kk).nodes.length, 1, "숨은 항목은 노드가 아님");
  setBlocks(o, kk, { blocks: [], toggles: [] }); syncRules(o, kk);
  assert.equal(o.globalLore.length, 1); assert.equal(o.triggerscript.length, 0); assert.equal(o.customModuleToggle, "mood=기분");
  assert.equal(mergeToggleText("", ""), "");
});

test("블럭 검사: 절대 안 켜지는 조건", async () => {
  const { blockIssues } = await import("../src/ui/blockedit.js");
  const B = [
    { id: "a", name: "HP 깎기", when: { t: "tag", name: "HP" }, do: [{ t: "set", name: "HP", op: "tag", min: 0, max: 100 }] },
    { id: "b", name: "죽음", when: { t: "start" }, if: { list: [{ t: "var", name: "HP", op: "<", val: "0" }] }, do: [{ t: "prompt", text: "x" }] },
    { id: "c", name: "모순", when: { t: "start" }, if: { list: [{ t: "var", name: "돈", op: ">", val: "50" }, { t: "var", name: "돈", op: "<", val: "30" }] }, do: [{ t: "prompt", text: "x" }] },
    { id: "d", name: "0%", when: { t: "start" }, if: { list: [{ t: "prob", p: 0 }, { t: "toggle", key: "dusk_lv", op: "is", val: "5" }] }, do: [{ t: "prompt", text: "x" }] },
    { id: "e", name: "괜찮음", when: { t: "start" }, if: { mode: "any", list: [{ t: "var", name: "HP", op: "<=", val: "0" }, { t: "var", name: "돈", op: ">", val: "50" }] }, do: [{ t: "prompt", text: "x" }] }
  ];
  const T = [{ key: "dusk_lv", name: "난이도", kind: "select", opts: ["쉬움", "어려움"], def: 0 }];
  const m = blockIssues(B, T, { w: new Set(["HP", "돈"]), r: new Set(), init: { HP: "50" }, ext: new Set(["돈"]) }).filter((x) => /절대 안 켜지는/.test(x.msg));
  const by = (id) => m.filter((x) => x.id === id).map((x) => x.msg).join(" | ");
  assert.match(by("b"), /0~100 사이로만/); assert.match(by("c"), /조건끼리 맞을 수 없어요/); assert.match(by("d"), /확률이 0%/); assert.match(by("d"), /없는 항목/);
  assert.equal(by("e"), "", "또는 묶음·범위 안의 조건은 경고 안 함");
});

test("AI 수정안: 블럭·토글 변경을 문장으로 비교, 틀린 블럭은 거절", async () => {
  const { buildProposal } = await import("../src/ui/mcp.js");
  const kk = { lore: "globalLore", regex: "customscript", trig: "triggerscript" };
  const { setBlocks } = await import("../src/ui/blockstore.js");
  const o = { name: "봇", globalLore: [], customscript: [], triggerscript: [] };
  setBlocks(o, kk, { blocks: [{ id: "x1", name: "턴 세기", when: { t: "end" }, if: { mode: "all", list: [] }, do: [{ t: "set", name: "턴수", op: "+", val: "1" }] }], toggles: [] });
  const P = buildProposal(o, kk, "bot", { summary: "s", changes: [
    { type: "block", op: "upsert", id: "x1", block: { do: [{ t: "set", name: "턴수", op: "+", val: "2" }] }, why: "두 배로" },
    { type: "block", op: "upsert", name: "비", block: { when: { t: "start" }, if: { list: [{ t: "prob", p: 30 }, { t: "toggle", key: "dusk_rain", op: "on" }] }, do: [{ t: "prompt", text: "비가 온다" }] }, why: "날씨" },
    { type: "toggle", op: "upsert", key: "dusk_rain", name: "비 연출", kind: "check", def: "1", why: "끄고 켜게" }] });
  const by = (n) => P.items.find((x) => x.name === n);
  assert.equal(by("턴 세기").mark, "chg"); assert.match(by("턴 세기").before, /턴수에 1 더하기/); assert.match(by("턴 세기").after, /턴수에 2 더하기/);
  assert.equal(by("비").mark, "new"); assert.match(by("비").after, /30% 확률로/); assert.match(by("비").after, /토글 비 연출이\(가\) 켜져 있으면/);
  assert.equal(by("토글 비 연출").mark, "new"); assert.ok(!P.items.some((x) => /Dusk 블럭 \(자동/.test(x.name) || x.group === "lua"), "숨은 항목·자동 Lua는 항목으로 안 보임");
  assert.equal(P.ex.items.get("비").what, "날씨");
  assert.throws(() => buildProposal(o, kk, "bot", { changes: [{ type: "block", op: "upsert", name: "나쁨", block: { when: { t: "start" }, do: [{ t: "call", id: "없음" }] } }] }), /고칠 곳/);
});

test("꾸러미 E 연출 감독 · H 문체: 턴 흐름(JS 엔진)", async () => {
  const { buildDirectorPack, DIRECTOR_DEFAULT, buildStylePack, STYLE_DEFAULT } = await import("../src/ui/packs.js");
  const { blockData, onStartJs, onOutputJs } = await import("../vendor/atelier/src/engine/blocks.js");
  const E = buildDirectorPack(DIRECTOR_DEFAULT), H = buildStylePack({ ...STYLE_DEFAULT, memo: "대사는 짧게" });
  const d = blockData([...E.blocks, ...H.blocks], [...E.toggles, ...H.toggles]);
  const c = { message: [], scriptstate: { $긴장: "20", $평온턴: "0", $고조턴: "0" } }, prompts = [];
  const turn = (reply, tg = {}) => { c.message.push({ role: "user", data: "x" }); onStartJs(d, c, { toggles: tg, rng: () => 0.5 }); prompts.push(JSON.parse(c.scriptstate.$da_bp)); c.message.push({ role: "char", data: reply }); onOutputJs(d, c, { toggles: tg, rng: () => 0.5 }); };
  turn("조용 [긴장:10]"); turn("조용 [긴장:15]");
  assert.equal(c.scriptstate.$평온턴, "2"); assert.ok(!prompts[1].some((p) => p.includes("사건")));
  turn("싸움 [긴장:90]");
  assert.ok(prompts[2].some((p) => p.includes("[연출] 평온이 오래")), "평온 3턴째에 사건");
  assert.ok(prompts[2].some((p) => p.includes("지금 긴장도 15 · 평온 3턴째")), "지금 값 알림");
  turn("x", { dusk_pov: "1", dusk_len: "2" }); turn("x [긴장:95]"); turn("x");
  assert.equal(c.scriptstate.$평온턴, "0"); assert.ok(prompts[5].some((p) => p.includes("[연출] 긴장이 오래")), "고조 3턴째에 쉬어 가기");
  assert.ok(prompts[0].some((p) => p.includes("[문체] 3인칭")) && prompts[0].some((p) => p.includes("[분량] 대답은 2~4문단")) && prompts[0].some((p) => p.includes("대사는 짧게")), "기본 시점·분량·메모");
  assert.ok(prompts[3].some((p) => p.includes("1인칭")) && prompts[3].some((p) => p.includes("5문단 이상")), "토글로 바꾼 시점·분량");
  assert.ok(prompts[3].some((p) => p.includes("[템포] 지금은 긴장이 높다")) && prompts[0].some((p) => p.includes("[템포] 지금은 평온")));
  assert.equal(c.message.at(-2).data !== undefined, true);
});

test("꾸러미 C 소지품 · D 퀘스트: 턴 흐름(JS 엔진)", async () => {
  const { buildInventoryPack, INV_DEFAULT, buildQuestPack, QUEST_DEFAULT } = await import("../src/ui/packs.js");
  const { blockData, onStartJs, onOutputJs } = await import("../vendor/atelier/src/engine/blocks.js");
  const C = buildInventoryPack(INV_DEFAULT), D = buildQuestPack(QUEST_DEFAULT), d = blockData([...C.blocks, ...D.blocks], [...C.toggles, ...D.toggles]);
  const c = { message: [], scriptstate: { $물약: "2", $열쇠: "0", $돈: "0", $퀘스트: "0" } }, P = [];
  const turn = (reply) => { c.message.push({ role: "user", data: "x" }); onStartJs(d, c, { rng: () => 0.5 }); P.push(JSON.parse(c.scriptstate.$da_bp).join("\n")); c.message.push({ role: "char", data: reply }); onOutputJs(d, c, { rng: () => 0.5 }); };
  turn("물약을 셋 마셨다 [물약-3] [돈+40] [열쇠+1]");
  assert.deepEqual([c.scriptstate.$물약, c.scriptstate.$돈, c.scriptstate.$열쇠], ["0", "40", "1"], "0 아래로 안 감");
  assert.match(P[0], /가진 것: 물약 2개 · 열쇠 0개 · 돈 0/); assert.match(P[0], /\[목표 1\/3\] 지금 할 일: 마을 사람/);
  turn("들었다 [퀘스트+1]"); assert.match(P[1], /가진 것: 물약 0개 · 열쇠 1개 · 돈 40/); turn("[퀘스트+1]"); turn("[퀘스트+5]"); turn("끝");
  assert.match(P[2], /목표 2\/3/); assert.match(P[3], /목표 3\/3/); assert.match(P[4], /모든 단계를 끝냈다/); turn("x"); assert.ok(!/모든 단계를 끝냈다/.test(P[5]), "완료 알림은 한 번");
  assert.equal(buildInventoryPack(INV_DEFAULT, { hasMoneyTag: true }).blocks.filter((b) => b.when.name === "돈").length, 0);
});

test("꾸러미 F NPC 화면 밖 · I 출력 검사: 턴 흐름(JS 엔진)", async () => {
  const { buildNpcPack, buildLintPack } = await import("../src/ui/packs.js");
  const { blockData, onStartJs, onOutputJs } = await import("../vendor/atelier/src/engine/blocks.js");
  const F = buildNpcPack([{ name: "레이나", goal: "도둑 길드를 뒤쫓는다", turns: "2" }]), I = buildLintPack({ words: "갑자기, 순간", me: "유우", rule: "1" });
  const d = blockData([...F.blocks, ...I.blocks], [...F.toggles, ...I.toggles]), c = { message: [], scriptstate: { "$부재_레이나": "0" } }, P = [];
  const turn = (reply) => { c.message.push({ role: "user", data: "x" }); onStartJs(d, c, { rng: () => 0.5 }); P.push(JSON.parse(c.scriptstate.$da_bp).join("\n")); c.message.push({ role: "char", data: reply }); onOutputJs(d, c, { rng: () => 0.5 }); };
  turn("레이나가 웃었다 [레이나:등장]"); turn("조용"); turn("갑자기 비가 왔다"); turn("유우: 가자"); turn("조용");
  assert.ok(!/\[화면 밖\]/.test(P[2]) && /\[화면 밖\] 레이나은\(는\) .*도둑 길드/.test(P[3]), "2턴 넘게 안 나오면 화면 밖 지시");
  assert.match(P[0], /\[출력 규칙\] 사용자\(유우\)/); assert.match(P[3], /\[검사\] 지난 대답에 쓰지 말아야 할 말/); assert.match(P[4], /사용자\(유우\)의 말을 대신 썼다/);
  assert.equal(c.scriptstate.$검사_금지어, "1"); assert.equal(c.scriptstate.$검사_대신쓰기, "1");
  turn("레이나 [레이나:등장]"); assert.equal(c.scriptstate["$부재_레이나"], "0");
});

test("겹치면 옮긴 것이 가장 가까운 빈칸으로(다른 것은 그대로)", async () => {
  const { placeFree, GRID: G } = await import("../src/ui/map.js");
  const items = [{ key: "a", x: 0, y: 44, w: 198, h: 66 }, { key: "b", x: 220, y: 44, w: 198, h: 66 }, { key: "m", x: 22, y: 66, w: 198, h: 66 }];
  const mv = placeFree(items, ["m"], { minY: 44 });
  assert.ok(!mv.a && !mv.b, "다른 노드는 안 움직임"); assert.ok(mv.m);
  const m = { ...items[2], ...mv.m }, hit = (p, q) => p.x < q.x + q.w + G && q.x < p.x + p.w + G && p.y < q.y + q.h + G && q.y < p.y + p.h + G;
  assert.ok(!hit(m, items[0]) && !hit(m, items[1]));
  assert.deepEqual(placeFree([{ key: "m", x: 500, y: 500, w: 10, h: 10 }, items[0]], ["m"]), {}, "안 겹치면 그대로");
});

test("소속 그룹 장소 노드: 그룹 안 맨 앞, 그룹 항목 프롬프트를 보여 줌, 그룹과 함께만 사라짐", () => {
  const o = { globalLore: [], customscript: [], triggerscript: [] }, fid = newGroup(o, k, "aff", { name: "게헨나" }), g = o.globalLore.find((e) => e.extentions?.da_folder?.id === fid);
  newNode(o, k, "person", { parent: fid, name: "히나" });
  ruledView(g).content = "게헨나는 자유로운 학교다";
  let M = mapModel(o, k), f = M.folders.get(fid);
  assert.equal(f.kids[0].gdesc, true); assert.equal(f.kids[0].desc, "게헨나는 자유로운 학교다"); assert.equal(f.kids[0].name, "게헨나"); assert.equal(f.kids[0].kind, "place");
  assert.ok(!M.nodes.some((n) => n.gdesc), "로어북 노드 목록(선·개수)에는 안 들어감");
  const plain = newGroup(o, k, "group", { name: "그냥 그룹" }); assert.ok(!mapModel(o, k).folders.get(plain).kids.some((n) => n.gdesc), "보통 그룹엔 없음");
  removeItems(o, k, [o.globalLore.indexOf(g)], { withKids: true }); M = mapModel(o, k);
  assert.ok(!M.folders.has(fid) && !o.globalLore.some((e) => /게헨나는/.test(e.content)), "그룹을 지우면 설명도 사라짐");
});

test("지역 그룹: 장소가 켜지면 지역 설명, 하위 지역이면 상위 지역까지 (인물은 안 데려옴)", async () => {
  const { newGroup, newNode, setGroupKind } = await import("../src/ui/mapedit.js");
  const { collectManaged, evaluate } = await import("../vendor/atelier/src/engine/lorerules.js");
  const o = { globalLore: [], triggerscript: [] };
  const land = newGroup(o, k, "region", { name: "아르덴 대륙" }), city = newGroup(o, k, "region", { name: "벨록 시", parent: land });
  const pi = newNode(o, k, "place", { parent: city, name: "항구 시장" }); o.globalLore[pi].key = "시장";
  const ni = newNode(o, k, "person", { parent: land, name: "레아" });
  const { syncRules } = await import("../src/ui/map.js"); syncRules(o, k);
  const L = o.globalLore, cityE = L.find((e) => e.extentions?.da_folder?.id === city), landE = L.find((e) => e.extentions?.da_folder?.id === land);
  assert.equal(cityE.comment, "벨록 시"); assert.equal(cityE.extentions.da_folder.aff.def, 0);
  assert.deepEqual(cityE.extentions.da_rule.chain, [{ rid: landE.extentions.da_rid, prob: 100, auto: "region" }]);
  const M = mapModel(o, k); assert.equal(M.top[0].kind, "region"); assert.ok(M.top[0].kids[0].gdesc && M.top[0].kids[0].region);
  const items = collectManaged(L), r = evaluate({ items, messages: [{ role: "user", data: "시장에 가 보자" }], turn: 1, rng: () => 0.5 });
  const fired = r.fired.map((x) => x.rid ?? x);
  assert.ok(fired.includes(cityE.extentions.da_rid), "도시 지역 켜짐"); assert.ok(fired.includes(landE.extentions.da_rid), "상위 대륙도 켜짐");
  assert.ok(!fired.includes(L[ni].extentions.da_rid), "인물은 안 데려옴");
  setGroupKind(o, k, L.indexOf(cityE), "group"); assert.ok(!(cityE.extentions.da_rule?.chain ?? []).some((c) => c.auto === "region"), "지역이 아니면 자동 연쇄 뺌");
});

test("세계관 노드: 틀로 만들기·세트 깔기·지도 배지", async () => {
  const { WORLDS, newWorldNode, installWorlds, wnodeName } = await import("../src/ui/worlds.js");
  const ids = new Set(); for (const w of WORLDS) for (const t of w.nodes) { const id = w.id + "." + t.id; assert.ok(!ids.has(id), id); ids.add(id); assert.ok(/^(person|setting|place|system|g:aff|g:region)$/.test(t.base), id); }
  const o = { globalLore: [], triggerscript: [] };
  const r = newWorldNode(o, k, "fantasy.race"); const e = o.globalLore[r.i];
  assert.equal(e.extentions.da_kind, "setting"); assert.equal(wnodeName(e), "종족"); assert.ok((await import("../src/ui/wfields.js")).fieldsOf(e).includes("수명"));
  const g = newWorldNode(o, k, "scifi.planet"); assert.ok(g.fid); assert.equal(o.globalLore[g.i].extentions.da_folder.kind, "region"); assert.ok((await import("../src/ui/wfields.js")).fieldsOf(o.globalLore[g.i]).includes("중력·대기"));
  const s = installWorlds(o, k, ["fantasy", "power"]); const fant = WORLDS.find((w) => w.id === "fantasy"), pow = WORLDS.find((w) => w.id === "power");
  assert.equal(s.made.length, fant.nodes.length + pow.nodes.length + 2); assert.deepEqual(s.packs, ["inventory", "quest", "status", "hud"]);
  const again = installWorlds(o, k, ["slice"]); assert.equal(again.fid, s.fid, "세계관 그룹은 하나만");
  const M = mapModel(o, k); const top = M.top.find((f) => f.fid === s.fid); assert.equal(top.name, "세계관"); assert.ok(top.kids.some((n) => wnodeName(n.x) === "세계관 개요"));
});

test("지역 정보: 고른 값·칸이 지역 설명 끝 자동 글로, 사람이 쓴 글은 그대로", async () => {
  const { regionBlock, withRegion, stripRegion, gaugeWord } = await import("../src/ui/region.js");
  const { newGroup } = await import("../src/ui/mapedit.js");
  const r = { scale: "나라", climate: "온대", season: "사계절 뚜렷", terrain: ["숲", "산맥"], g: { temp: 50, rain: 85, danger: 30 }, info: { species: "늑대, 은빛 사슴", detail: " " } };
  const b = regionBlock("에르딘", r);
  assert.match(b, /규모: 나라 \/ 기후: 온대 \(사계절 뚜렷\)/); assert.match(b, /지형: 숲, 산맥/); assert.match(b, /강수 늘 비·안개 \/ 위험도 대체로 안전/);
  assert.ok(!/기온/.test(b), "보통(50)은 안 넣음"); assert.match(b, /서식종: 늑대, 은빛 사슴/); assert.ok(!/세부 정보/.test(b), "빈 칸은 안 넣음");
  assert.equal(gaugeWord("temp", 10), "혹한"); assert.equal(regionBlock("x", { g: { temp: 55 } }), "");
  const t = withRegion("안개 낀 왕국.", "에르딘", r); assert.equal(stripRegion(t), "안개 낀 왕국."); assert.equal(stripRegion(withRegion(t, "에르딘", r)), "안개 낀 왕국.");
  const o = { globalLore: [], triggerscript: [] }, fid = newGroup(o, k, "region", { name: "에르딘" }), e = o.globalLore[0];
  ruledView(e).content = withRegion("", "에르딘", r); const M = mapModel(o, k); const g = M.top[0].kids[0];
  assert.ok(g.gdesc && /규모: 나라/.test(g.desc) && !g.desc.includes("{{"), g.desc);
});

test("인물에 붙은 노드: 내용이 인물 로어북에 합쳐지고, 지도에는 선 없이 붙은 표시만", async () => {
  const { newNode } = await import("../src/ui/mapedit.js");
  const { newWorldNode, canAttach } = await import("../src/ui/worlds.js");
  const { syncRules } = await import("../src/ui/map.js");
  const { collectManaged, evaluate } = await import("../vendor/atelier/src/engine/lorerules.js");
  assert.ok(canAttach("power.ability") && canAttach("fantasy.race") && canAttach("slice.haunt") && !canAttach("fantasy.realm") && !canAttach("fantasy.magic") && !canAttach("scifi.android"));
  const o = { globalLore: [], triggerscript: [] }, L = o.globalLore;
  const pi = newNode(o, k, "person", { name: "유나" }); L[pi].key = "유나";
  const { i: ai } = newWorldNode(o, k, "power.ability", { name: "염동력" }); L[ai].key = "염동력";
  L[ai].extentions.da_attach = L[pi].extentions.da_rid; syncRules(o, k);
  assert.ok(!(L[pi].extentions.da_rule.chain ?? []).length, "자동 연쇄 없음(합쳐서 들어감)");
  const M = mapModel(o, k); assert.equal(M.edges.filter((e) => e.kind === "chain").length, 0); assert.equal(M.nodes.find((n) => n.i === ai).attach, L[pi].extentions.da_rid);
  const r = evaluate({ items: collectManaged(L), messages: [{ role: "user", data: "유나야 안녕" }], turn: 1, rng: () => 0.5 });
  assert.ok(!r.fired.map((x) => x.rid ?? x).includes(L[ai].extentions.da_rid), "붙은 능력은 따로 안 켜짐");
  delete L[ai].extentions.da_attach; syncRules(o, k); assert.doesNotMatch(L[pi].content, /dusk-attrs/, "떼면 인물 글에서 빠짐");
});

test("붙은 노드는 인물의 속성: 인물 로어북 한 항목에 합쳐 들어가고, 따로는 안 들어가고, 떼면 원래대로", async () => {
  const { newNode, newGroup } = await import("../src/ui/mapedit.js");
  const { syncRules } = await import("../src/ui/map.js");
  const { newWorldNode } = await import("../src/ui/worlds.js");
  const { collectManaged, evaluate } = await import("../vendor/atelier/src/engine/lorerules.js");
  const o = { globalLore: [], triggerscript: [] }, L = o.globalLore;
  const g = newGroup(o, k, "aff", { name: "엘프 마을" }); const gi = L.findIndex((x) => x.extentions?.da_folder?.id === g); L[gi].key = "마을";
  const pi = newNode(o, k, "person", { name: "유나", parent: g }); L[pi].key = "유나"; ruledView(L[pi]).content = "숲지기 소녀.";
  const ri = newNode(o, k, "setting", { name: "숲의 맹세", parent: g }); L[ri].key = "맹세"; ruledView(L[ri]).content = "숲을 지키겠다고 맹세했다.";
  const { i: wi } = newWorldNode(o, k, "fantasy.race", { name: "엘프", parent: g }); L[wi].key = "엘프"; L[wi].extentions.da_wfields = { "종족 이름": "엘프", "수명": "700년" };
  syncRules(o, k); const aff = L[gi].extentions.da_folder.aff; aff.def = 100;
  const fired = (t) => evaluate({ items: collectManaged(L), messages: [{ role: "user", data: t }], turn: 1, rng: () => 0.5 }).fired.map((x) => x.rid ?? x);
  const rr = L[ri].extentions.da_rid, prid = L[pi].extentions.da_rid;
  assert.ok(fired("맹세 이야기").includes(rr), "붙이기 전엔 혼자 켜짐");
  L[ri].extentions.da_attach = prid; L[wi].extentions.da_attach = "유나"; syncRules(o, k);
  const pc = ruleOf(L[pi]) ? L[pi].content : ""; 
  assert.match(pc, /\[유나의 속성[^\]]*\]/); assert.match(pc, /숲을 지키겠다고 맹세했다/); assert.match(pc, /\[설정 — 숲의 맹세\]/);
  assert.ok(/수명: 700년/.test(pc) || /엘프/.test(pc), "세계관 노드 칸 값도 합쳐짐");
  assert.doesNotMatch(pc.match(/dusk-attrs[\s\S]*\/dusk-attrs/)[0].replace(/^dusk-attrs|\/dusk-attrs$/g, ""), /\{\{\/\/ dusk-fields/, "안쪽에 CBS 주석 블록 안 남김");
  assert.equal(ruledView(L[pi]).content.trim(), "숲지기 소녀.", "인물 편집 칸엔 합친 덩어리 안 보임");
  ruledView(L[pi]).content = "숲지기 소녀. 활을 잘 쏜다."; assert.match(L[pi].content, /활을 잘 쏜다[\s\S]*\[유나의 속성/, "인물 글을 고쳐도 덩어리 유지");
  for (const t of ["맹세 이야기", "마을에 갔다", "유나야", "엘프"]) { const f = fired(t); assert.ok(!f.includes(rr) && !f.includes(L[wi].extentions.da_rid), t + ": 붙은 노드는 따로 안 들어감"); }
  assert.ok(fired("유나야").includes(prid)); assert.equal(aff.prob[rr], 0);
  ruledView(L[ri]).content = "숲과 강을 지키겠다고 맹세했다."; syncRules(o, k); assert.match(L[pi].content, /숲과 강을/, "붙은 노드를 고치면 인물 글도 따라감");
  L[pi].comment = "유나리"; syncRules(o, k); assert.match(L[pi].content, /\[유나리의 속성/);
  assert.equal(mapModel(o, k).edges.filter((e) => e.kind !== "member" && e.kind !== "place").filter((e) => e.from === L[pi].extentions.da_rid || e.to === "l:" + ri).length, 0);
  delete L[ri].extentions.da_attach; delete L[wi].extentions.da_attach; syncRules(o, k);
  assert.ok(L[ri].extentions.da_rule.cond.some((c) => c.t === "keys") && !L[ri].extentions.da_rule.cond.some((c) => c.auto));
  assert.equal(aff.prob[rr], undefined); assert.doesNotMatch(L[pi].content, /dusk-attrs/); assert.ok(!L[ri].extentions.da_attach_cond);
  assert.ok(fired("맹세 이야기").includes(rr), "떼면 다시 혼자 켜짐");
});

test("세계관 노드 칸: 새 노드는 칸으로, 예전 본문은 칸으로 옮기고, 적은 칸만 붙음", async () => {
  const { newWorldNode } = await import("../src/ui/worlds.js");
  const { fieldsOf, migrateFields, withFields, stripFields } = await import("../src/ui/wfields.js");
  const o = { globalLore: [], triggerscript: [] }, L = o.globalLore;
  const { i } = newWorldNode(o, k, "modern.job", { name: "바리스타" }), e = L[i];
  assert.deepEqual(fieldsOf(e), ["직업 이름", "하루 일과", "근무 시간", "벌이", "위험도", "이 직업 사람들의 말투·버릇"]); assert.equal(ruledView(e).content, ""); assert.deepEqual(e.extentions.da_wfields, {});
  e.extentions.da_wfields["하루 일과"] = "새벽 6시 오픈"; ruledView(e).content = withFields("단골이 많다.", "직업", "바리스타", fieldsOf(e), e.extentions.da_wfields);
  assert.match(ruledView(e).content, /\[직업 — 바리스타\]\n하루 일과: 새벽 6시 오픈/); assert.ok(!/벌이/.test(ruledView(e).content)); assert.equal(stripFields(ruledView(e).content), "단골이 많다.");
  const old = { comment: "엘프", content: "", extentions: { da_wnode: "fantasy.race" } }, view = { content: "숲에 사는 종족.\n\n종족 이름: 엘프\n외형: 뾰족한 귀\n은빛 머리\n수명:\n성향·문화:" };
  assert.ok(migrateFields(old, view, "엘프")); assert.deepEqual(old.extentions.da_wfields, { "종족 이름": "엘프", "외형": "뾰족한 귀\n은빛 머리" });
  assert.equal(stripFields(view.content), "숲에 사는 종족."); assert.ok(!migrateFields(old, view, "엘프"), "한 번만");
});

test("세계관 노드 칸 종류: 고르기·여러 개·막대·별·등급·숫자·태그 → AI 글, 무작위는 범위 안", async () => {
  const { parseSpec, valueText, fieldsBlock, randomValue, specsOf } = await import("../src/ui/wfields.js");
  const { WORLDS } = await import("../src/ui/worlds.js");
  const sp = parseSpec("벌이|bar:빠듯함,넉넉함:"); assert.deepEqual([sp.label, sp.type, sp.args], ["벌이", "bar", ["빠듯함", "넉넉함"]]);
  assert.deepEqual(parseSpec("직업 이름~바리스타/형사:").ex, ["바리스타", "형사"]);
  assert.equal(valueText(sp, 90), "아주 넉넉함 (빠듯함~넉넉함 중 90)"); assert.equal(valueText(sp, 50), "중간 (빠듯함~넉넉함 중 50)");
  assert.equal(valueText(parseSpec("위험도|stars"), 3), "★★★☆☆ (5단계 중 3)");
  assert.equal(valueText(parseSpec("등급|tier:F,E,D,C,B,A,S"), "B"), "B (F→S 중)");
  assert.equal(valueText(parseSpec("수명|num:년"), "700"), "700년"); assert.equal(valueText(parseSpec("계열|multi:불,물"), ["불", "물"]), "불, 물");
  const specs = [parseSpec("성향|multi:평화로움,호전적"), parseSpec("체격|bar:작음,큼"), parseSpec("메모")];
  assert.equal(fieldsBlock("종족", "엘프", specs, { 성향: ["평화로움"], 체격: 20 }), "{{// dusk-fields}}\n[종족 — 엘프]\n성향: 평화로움\n체격: 작음 쪽 (작음~큼 중 20)\n{{// /dusk-fields}}");
  for (let n = 0; n < 30; n++) { const t = parseSpec("등급|tier:F,E,S"); assert.ok(["F", "E", "S"].includes(randomValue(t))); const b = randomValue(sp); assert.ok(b >= 0 && b <= 100); const m = randomValue(specs[0]); assert.ok(m.length >= 1 && m.every((x) => specs[0].args.includes(x))); }
  const bad = []; for (const w of WORLDS) for (const t of w.nodes) for (const s of specsOf({ extentions: { da_wnode: w.id + "." + t.id } })) { if (!["text", "pick", "multi", "bar", "stars", "tier", "num", "tags"].includes(s.type)) bad.push(w.id + "." + t.id + ":" + s.label); if (["pick", "multi", "tier"].includes(s.type) && s.args.length < 2) bad.push("args " + s.label); if (s.type === "bar" && s.args.length !== 2) bad.push("bar " + s.label); }
  assert.deepEqual(bad, []);
});

test("AI 표시: {{// dusk:world=…}}는 세계관 노드(칸 값 읽기), {{// dusk:attach=이름}}은 인물에 붙이기", async () => {
  const { newNode, newGroup } = await import("../src/ui/mapedit.js");
  const { syncRules, worldRef } = await import("../src/ui/map.js");
  const { parseValue, parseSpec } = await import("../src/ui/wfields.js");
  assert.equal(worldRef("판타지.종족"), "fantasy.race"); assert.equal(worldRef("종족"), "fantasy.race"); assert.equal(worldRef("이름"), null);
  assert.equal(parseValue(parseSpec("위험도|stars"), "★★★★☆"), 4); assert.deepEqual(parseValue(parseSpec("계열|multi:불,물,빛"), "불, 빛"), ["불", "빛"]);
  assert.equal(parseValue(parseSpec("벌이|bar:빠듯함,넉넉함"), "넉넉함 쪽"), 75); assert.equal(parseValue(parseSpec("등급|tier:F,E,S"), "S급"), "S");
  const o = { globalLore: [], triggerscript: [] }, L = o.globalLore, g = newGroup(o, k, "group", { name: "인물들" });
  const pi = newNode(o, k, "person", { parent: g, name: "리아" }); L[pi].key = "리아";
  const ei = newNode(o, k, "setting", { name: "엘프" });
  ruledView(L[ei]).content = "{{// dusk:world=판타지.종족}}\n{{// dusk:attach=리아}}\n숲의 종족.\n종족 이름: 엘프\n수명: 700년\n체격: 작음 쪽\n사는 곳: 숲, 산";
  syncRules(o, k); const e = L[ei];
  assert.equal(e.extentions.da_wnode, "fantasy.race"); assert.equal(e.extentions.da_attach, L[pi].extentions.da_rid); assert.equal(e.extentions.da_parent, g, "인물과 같은 그룹으로");
  assert.deepEqual(e.extentions.da_wfields, { "종족 이름": "엘프", "체격": 25, "수명": "700", "사는 곳": ["숲", "산"] });
  assert.ok(!/dusk:/.test(e.content)); assert.match(ruledView(e).content, /^숲의 종족\./); assert.match(ruledView(e).content, /수명: 700년/);
  assert.match(L[pi].content, /dusk-attrs/, "인물 글에 합쳐짐");
});

test("AI 안내: 앱 고유 기능 조각은 늘, 세계관 틀 목록은 관련 요청에", async () => {
  const { pickFragments, worldsCatalog, APP_FEATURES } = await import("../src/ui/fragments.js");
  const ids = (t, task) => pickFragments({ text: t, task }).map((p) => p.id);
  assert.ok(ids("안녕").includes("core.app-features")); assert.ok(!ids("안녕").includes("terms.worlds")); assert.ok(ids("엘프 종족 설정 만들어 줘").includes("terms.worlds"));
  assert.match(APP_FEATURES, /필요한 상황에서만/); assert.match(APP_FEATURES, /dusk:attach=/);
  const c = worldsCatalog(); assert.match(c, /종족\*\{종족 이름/); assert.match(c, /왕국·세력\(그룹\)/);
  assert.match(c, /여는 시간\[24시간\/낮 장사/);
});
test("인물에 이어진 것 모으기와 둘레 자리", async () => {
  const { fanOf, fanLayout } = await import("../src/ui/peoplemap.js");
  const P = (rid, name, parent, rule) => { const x = L(rid, name, parent, rule, rid === "a" ? "{{getvar::호감}}" : ""); x.extentions.da_kind = "person"; return x; }, R = L("r", "둘 사이"); R.extentions.da_rel = { a: "a", b: "b", type: "친구" };
  const D = L("d", "외투"); D.extentions.da_attach = "a";
  const M = mapModel({ globalLore: [P("a", "미라", null, { chain: [{ rid: "c" }] }), P("b", "하루"), L("c", "등대"), R, D, L("z", "상관없음")] }, k), f = fanOf(M, "l0");
  assert.deepEqual(f.map((x) => [x.id, x.kind, x.label, x.via]), [["l4", "attach", "붙음", undefined], ["l3", "rel", "친구", undefined], ["l1", "rel", "", "l3"], ["l2", "chain", "켜면", undefined], ["v:호감", "var", "읽음", undefined]]);
  assert.deepEqual(fanOf(M, "l5"), []);
  const c = { x: 0, y: 0, w: 240, h: 120 }, items = Array.from({ length: 14 }, (_, i) => ({ id: "n" + i, w: 240, h: 90 + (i % 3) * 60, via: i === 13 ? "n0" : undefined })), at = fanLayout(c, items), all = [c, ...items.map((x) => ({ ...x, ...at[x.id] }))];
  for (const a of all) for (const b of all) if (a !== b) assert.ok(a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h, "겹침");
});
