// 지도 보기: 로어북·꾸미기(정규식)·동작(Lua·트리거)·변수를 한 판에 노드로 보여 준다.
// 배치는 브라우저 레이아웃(폴더 = 상자, 노드 = 칩)에 맡기고, 그린 뒤 위치를 재서 SVG로 선을 긋는다.
//   실선 화살표  : 연쇄(rule.chain) — 켜지면 대상도 확률로 같이 켠다
//   점선         : 조건(rule.cond with/without) — 다른 항목이 켜졌는지/안 켜졌는지 본다
//   가는 선      : 변수 읽기·쓰기 — 고른 노드의 것만 그린다(전부 그리면 읽을 수 없다)
import { peopleView } from "./peoplemap.js";
import { shot, settle } from "./motion.js";
import { h, ic } from "./lib.js";
import { shares, syncRegions } from "./mapedit.js";
import { personAff } from "../../vendor/atelier/src/engine/lorerules.js";
import { ruleOf, ridOf, folderIdOf, parentOf, defaultRule, nativeContent, bodyOf } from "../../vendor/atelier/src/engine/lorerules.js";
import { syncLoreTrigger, isLoreTrigger } from "../../vendor/atelier/src/engine/lorelua.js";
import { newId } from "../../vendor/atelier/src/engine/util.js";
import { syncBlocks, isBlockStore, blocksOf, isBlockTrigger, attachedToggles } from "./blockstore.js";
import { sentence, blockTitle, blockLinks, blockText, VAR_OP_TEXT, SET_TEXT, getAt } from "./blockedit.js";
import { PACKS } from "./packs.js";
import { WORLDS, wnodeName, canAttach, templateOf } from "./worlds.js";
import { stripRegion } from "./region.js";
import { stripFields, migrateFields, fieldsBlock, hasFields, specsOf, titleOf } from "./wfields.js";
import { relOf, relEnds, relText, hideOf, hideWrap, parseHide, whereText, regionsOf, nm as relNm } from "./relations.js";
const PACK_NAME = Object.fromEntries(PACKS.map((p) => [p.id, p.name]));
// 맨 앞 트리거가 사용자가 쓴 Lua인가 (Dusk가 만든 로어북 규칙 Lua는 빼고)
export const userLua = (trig) => trig?.[0]?.effect?.[0]?.type === "triggerlua" && !isLoreTrigger(trig[0]) && !String(trig[0].effect[0].code ?? "").startsWith("-- DUSK-BLOCKS");

// ---- 연쇄 고치기 (순수: 배열을 바로 바꾼다. 화면은 app.js의 change()로 감싼다) ----
// 연쇄는 Dusk 규칙이 붙은 항목에서만 돈다 → 규칙이 없으면 기본 규칙(키워드로 켜짐, 확률 100%)을 붙이고
// 내용을 리스가 읽는 모양(@@activate + 변수 문)으로 감싼다. 규칙 계산은 봇에 같이 들어가는 Lua 트리거가 한다.
export function ensureRule(e) {
  const x = (e.extentions ??= {}); if (!x.da_rid) x.da_rid = newId();
  if (!ruleOf(e)) { const rule = { ...defaultRule(), scan: Math.max(1, Number(e.scanDepth) || 4) }; x.da_rule = rule; e.content = nativeContent(e.content ?? "", rule, x.da_rid); }
  return x.da_rid;
}
// 인물에 붙은 노드(da_attach = 인물 rid): 인물이 켜지면 같이 켜지게 인물 규칙에 자동 연쇄(auto: "attach")를 단다. 지도에는 선 대신 인물 옆에 붙여 보여 준다
// da_attach에 인물 이름이 적혀 있으면(AI가 쓴 것) 그 인물의 rid로 바꾼다. 붙은 노드는 인물과 같은 그룹에 둔다(옆에 붙여 보이게)
const plainNm = (e) => String(e?.comment ?? "").replace(/^\[(소속|장소)\]\s*/, "").trim();
// 붙은 노드 = 그 인물의 속성. AI가 따로 된 로어북으로 헷갈리지 않게 내용을 인물 로어북 안에 합친다:
//  ① 인물 본문 끝에 dusk-attrs 블록([인물의 속성] + 붙은 노드들의 글)을 앱이 만들어 둔다 (편집 칸에는 안 보임, 저장할 때마다 다시 맞춤)
//  ② 붙은 노드 자신은 따로 안 들어간다(조건을 늘 거짓인 auto 조건으로, 원래 조건은 da_attach_cond). 소속 그룹도 따로 안 뽑는다(소속 확률 0)
//  떼면 원래 조건·소속 확률로 돌아가고 인물 블록에서 빠진다
const AUTO_RE = /\{\{\/\/ (dusk-attrs?)\}\}[\s\S]*?\{\{\/\/ \/\1\}\}\n?/g;
export const stripAttr = (t) => String(t ?? "").replace(AUTO_RE, "").replace(/\n{3,}$/, "\n\n");
const attrsTail = (t) => (String(t ?? "").match(/\{\{\/\/ dusk-attrs\}\}[\s\S]*?\{\{\/\/ \/dusk-attrs\}\}/) ?? [""])[0];
const NEVER = { t: "turn", min: 1, max: 0, auto: "attach" }; // 늘 거짓: 붙은 노드는 인물 글 안에서만 들어간다
const isCmt = (l) => /^\{\{\/\/[^}]*\}\}$/.test(l.trim());
const rawBody = (e) => (ruleOf(e) ? bodyOf(e.content) : String(e.content ?? ""));
const relBody = (e) => stripAttr(rawBody(e)).split("\n").filter((l) => !isCmt(l)).join("\n").trim();
// 노드가 AI에게 주는 글(규칙 머리·주석 줄·붙은 속성 블록을 뺀 본문 + 칸 값). 모순 검사도 이것을 읽는다
export function nodeText(e) { const noC = (x) => x.split("\n").filter((l) => !isCmt(l)).join("\n").trim();
  const t = stripAttr(rawBody(e)); if (!hasFields(e)) return noC(t); const own = noC(stripFields(t)), fb = noC(fieldsBlock(titleOf(e), plainNm(e), specsOf(e), e.extentions?.da_wfields)); return [fb, own].filter(Boolean).join("\n"); }
export function attrText(e) { const t = nodeText(e); if (!t) return "";
  return t.startsWith("[") ? t : `[${wnodeName(e) ?? (e.extentions?.da_kind === "place" ? "장소" : "설정")} — ${plainNm(e) || "이름 없음"}]\n${t}`; }
const attrsBlock = (name, parts) => { parts = parts.filter(Boolean); return parts.length ? `{{// dusk-attrs}}\n[${name}의 속성 — 아래는 모두 ${name}에게 딸린 설정이다]\n${parts.join("\n\n")}\n{{// /dusk-attrs}}` : ""; };
function setBody(e, body) { const r = ruleOf(e); const c = r ? nativeContent(body, r, ridOf(e)) : body; if (c !== e.content) { e.content = c; return 1; } return 0; }
function affUp(lore, e, fn) { const seen = new Set(); let fid = parentOf(e);
  while (fid && !seen.has(fid)) { seen.add(fid); const F = (lore ?? []).find((x) => folderIdOf(x) === fid); if (!F) break; const a = F.extentions?.da_folder?.aff; if (a) fn(a, fid); fid = parentOf(F); } }
const affById = (lore, fid) => (lore ?? []).find((y) => folderIdOf(y) === fid)?.extentions?.da_folder?.aff;
function unAttr(lore, e) { const x = e.extentions, me = x?.da_rid; let n = 0; if (!x) return 0;
  if (x.da_attach_cond) { const r = x.da_rule; if (r) { r.cond = x.da_attach_cond.cond ?? []; r.mode = x.da_attach_cond.mode ?? "all"; } delete x.da_attach_cond; n++; }
  else if (x.da_rule?.cond?.some((c) => c.auto === "attach")) { x.da_rule.cond = x.da_rule.cond.filter((c) => c.auto !== "attach"); n++; }
  if (x.da_attach_aff) { for (const fid of x.da_attach_aff) { const a = affById(lore, fid); if (a?.prob?.[me] === 0) delete a.prob[me]; } delete x.da_attach_aff; n++; }
  if (/\{\{\/\/ dusk-attr\}\}/.test(rawBody(e))) n += setBody(e, stripAttr(rawBody(e)).replace(/^\n+/, ""));
  return n; }
function asAttr(lore, e) { const x = e.extentions, me = x.da_rid, r = x.da_rule; let n = 0;
  if (!x.da_attach_cond) { x.da_attach_cond = { cond: (r.cond ?? []).filter((c) => !c.auto), mode: r.mode ?? "all" }; n++; }
  if (JSON.stringify(r.cond) !== JSON.stringify([NEVER]) || r.mode !== "all") { r.cond = [{ ...NEVER }]; r.mode = "all"; n++; }
  const got = []; affUp(lore, e, (a, fid) => { got.push(fid); a.prob ??= {}; if (a.prob[me] !== 0) { a.prob[me] = 0; n++; } });
  for (const fid of x.da_attach_aff ?? []) if (!got.includes(fid)) { const a = affById(lore, fid); if (a?.prob?.[me] === 0) { delete a.prob[me]; n++; } }
  x.da_attach_aff = got; if (!got.length) delete x.da_attach_aff;
  if (/\{\{\/\/ dusk-attr\}\}/.test(rawBody(e))) n += setBody(e, stripAttr(rawBody(e)).replace(/^\n+/, "")); // 예전 머리줄 걷기
  return n; }
export function syncAttach(lore) {
  let n = 0; const byRid = new Map(); for (const e of lore ?? []) { const r = e?.extentions?.da_rid; if (r) byRid.set(r, e); }
  const want = new Map(); // 인물 rid → [붙은 항목]
  for (const e of lore ?? []) { let pr = e?.extentions?.da_attach; if (!pr) continue;
    if (!byRid.has(pr)) { const byName = (lore ?? []).find((x) => x !== e && x.extentions?.da_kind === "person" && !folderIdOf(x) && (plainNm(x) === String(pr).trim() || String(x.key ?? "").split(",").map((q) => q.trim()).includes(String(pr).trim()))); if (byName) { pr = e.extentions.da_attach = ensureRule(byName); byRid.set(pr, byName); n++; } }
    const p = byRid.get(pr); if (!p || p === e || p.extentions?.da_kind !== "person" || folderIdOf(e)) { delete e.extentions.da_attach; n++; continue; }
    if ((parentOf(e) || null) !== (parentOf(p) || null)) { const pp = parentOf(p); delete e.extentions.da_parent; e.folder = ""; if (pp) { e.extentions.da_parent = pp; const F = (lore ?? []).find((x) => folderIdOf(x) === pp); if (F?.mode === "folder" && F.key && !F.extentions?.da_folder?.id) e.folder = F.key; } n++; }
    ensureRule(e); n += asAttr(lore, e); if (!want.has(pr)) want.set(pr, []); want.get(pr).push(e); }
  // 관계 노드: 두 인물 양쪽 덩어리에 각자 시점으로 (이름으로 적혀 있으면 rid로 바꾼다)
  const rels = new Map(), relSet = new Set(), byNm = (s) => (lore ?? []).find((x) => x.extentions?.da_kind === "person" && !folderIdOf(x) && (plainNm(x) === String(s).trim() || String(x.key ?? "").split(",").map((q) => q.trim()).includes(String(s).trim())));
  for (const e of lore ?? []) { const r = relOf(e); if (!r || e.extentions.da_attach) continue;
    for (const s of ["a", "b"]) if (r[s] && !byRid.has(r[s])) { const q = byNm(r[s]); if (q) { r[s] = ensureRule(q); byRid.set(r[s], q); n++; } }
    const ends = relEnds(e, byRid); if (!ends) continue; relSet.add(e);
    ensureRule(e); n += asAttr(lore, e); for (const [me, other] of [ends, [ends[1], ends[0]]]) { const rid = me.extentions.da_rid; if (!rels.has(rid)) rels.set(rid, []); rels.get(rid).push([e, other]); } }
  for (const e of lore ?? []) if (e?.extentions && !e.extentions.da_attach && !relSet.has(e) && (e.extentions.da_attach_cond || e.extentions.da_attach_aff || e.extentions.da_rule?.cond?.some((c) => c.auto === "attach") || /\{\{\/\/ dusk-attr\}\}/.test(rawBody(e)))) n += unAttr(lore, e);
  for (const p of lore ?? []) { if (!p || folderIdOf(p)) continue; const rid = p.extentions?.da_rid, list = (rid && want.get(rid)) || [], rl = (rid && rels.get(rid)) || [], rr = p.extentions?.da_rule;
    if (rr?.chain?.some((c) => c.auto === "attach")) { rr.chain = rr.chain.filter((c) => c.auto !== "attach"); if (!rr.chain.length) delete rr.chain; n++; } // 예전 방식(자동 연쇄) 걷기
    const parts = p.extentions?.da_kind === "person" ? [...list.map((t) => hideWrap(attrText(t), hideOf(t), p)), ...rl.map(([e, o]) => hideWrap(relText(e, p, o, relBody(e)), hideOf(e), p)), whereText(p, lore)] : list.map(attrText);
    const blk = attrsBlock(plainNm(p) || "인물", parts), cur = attrsTail(rawBody(p));
    if (blk === cur) continue; if (blk && !ruleOf(p)) ensureRule(p);
    const own = stripAttr(rawBody(p)).replace(/\s+$/, ""); n += setBody(p, blk ? (own ? own + "\n\n" + blk : blk) : own); }
  return n;
}
// AI가 본문에 남기는 표시를 앱 기능으로 바꾸고 지운다 (CBS 주석이라 리스에서는 원래 안 보임):
//   {{// dusk:world=판타지.종족 또는 fantasy.race}} → 세계관 노드(본문의 "칸 이름: 값" 줄은 칸으로) · {{// dusk:attach=인물 이름}} → 그 인물에 붙이기
const MARK = /\{\{\/\/\s*dusk:(world|attach|hide|at|rel)\s*=\s*([^}]*?)\s*\}\}\n?/g;
export function syncMarkers(lore) {
  let n = 0;
  for (const e of lore ?? []) { if (folderIdOf(e) && !String(e.content ?? "").includes("dusk:")) continue; const c = String(e.content ?? ""); if (!c.includes("dusk:")) continue;
    const got = {}; const stripped = c.replace(MARK, (_, k, v) => { got[k] = v; return ""; }); if (stripped === c) continue;
    e.content = stripped; const x = (e.extentions ??= {}); n++;
    if (got.world) { const ref = worldRef(got.world); if (ref) { x.da_wnode = ref; delete x.da_wfields; migrateFields(e, ruledView(e), plainNm(e)); } }
    if (got.attach && !folderIdOf(e)) x.da_attach = got.attach;
    if (got.hide !== undefined && !folderIdOf(e)) { const c = parseHide(got.hide); if (c) x.da_hide = c; else delete x.da_hide; }
    if (got.at && !folderIdOf(e)) { const f = regionsOf(lore).find((g) => relNm(g) === got.at.trim()); if (f) x.da_at = folderIdOf(f); }
    if (got.rel && !folderIdOf(e)) { const [a, b, type] = got.rel.split(/\s*(?:↔|<->|,|，)\s*/); if (a && b) { x.da_rel = { ...(x.da_rel ?? {}), a, b }; if (type) x.da_rel.type = type; x.da_kind = "setting"; } } }
  return n;
}
// "fantasy.race" · "판타지.종족" · "종족"(이름이 하나뿐이면) → 틀 id
export function worldRef(t) { t = String(t ?? "").trim(); if (templateOf(t)) return t; const [a, b] = t.includes(".") ? t.split(".") : [null, t];
  const hits = []; for (const w of WORLDS) { if (a && w.id !== a && w.name !== a) continue; for (const n of w.nodes) if (n.id === b || n.name === b) hits.push(w.id + "." + n.id); } return hits.length === 1 ? hits[0] : null; }
// 편집 칸에서는 본문만 보여 주고, 고치면 다시 감싼다. '언제나 활성화'는 규칙의 조건을 비우는 것(빈 조건 = 매 턴 켜짐)
export function ruledView(e) {
  return {
    get content() { return stripAttr(ruleOf(e) ? bodyOf(e.content) : e.extentions?.da_off === true ? unOff(e.content) : e.content ?? ""); },
    set content(v) { const r = ruleOf(e), tail = attrsTail(r ? bodyOf(e.content) : e.content), own = stripAttr(v), nv = tail ? (own.trim() ? own.replace(/\s+$/, "") + "\n\n" + tail : tail) : own; e.content = r ? nativeContent(nv, r, ridOf(e)) : nv; if (e.enabled === false) syncOff([e]); },
    get alwaysActive() { const r = ruleOf(e); return r ? !(r.cond ?? []).some((c) => c.t === "keys") : !!e.alwaysActive; },
    set alwaysActive(v) { e.alwaysActive = !!v; const r = e.extentions?.da_rule; if (!r) return; const rest = (r.cond ?? []).filter((c) => c.t !== "keys"); r.cond = v ? rest : [{ t: "keys" }, ...rest]; }
  };
}
// 로어북이 바뀌면 봇에 같이 들어가는 규칙 Lua를 맞춘다 (바뀐 게 없으면 그대로)
// 리스는 키워드가 비고 '항상 켜짐'도 아닌 항목을 아예 살펴보지 않아서(@@activate가 안 먹는다) 키워드 없는 Dusk 항목(덱 카드·조건만 있는 항목)이 안 들어갔다.
// 규칙이 켜진 항목은 키워드가 비면 리스용 '항상 켜짐'을 붙인다. 실제로 글이 들어갈지는 Dusk 조건 변수(@@activate + {{#if da_…}})가 정하므로 동작은 같다.
export function riskReach(lore) { let n = 0; for (const e of lore ?? []) { if (folderIdOf(e) || e.enabled === false) continue; const r = ruleOf(e); if (r && r.on !== false && !String(e.key ?? "").trim() && !e.alwaysActive) { e.alwaysActive = true; n++; } } return n; }
// ---- 항목 끄기 ----
// 로어북 enabled:false는 리스바드에만 있는 필드라 리스·포켓리스에서는 꺼 둔 항목이 그대로 켜졌다.
// 세 앱 모두 장식 줄 @@dont_activate를 읽고, 이것이 '항상 켜짐'·키워드보다 이긴다. 단 장식 줄은 위에서부터 읽어 뒤의 것이 이기므로
// @@activate(Dusk 규칙 항목 머리)보다 뒤, 곧 장식 줄 묶음의 맨 끝에 둔다. enabled:false도 그대로 둔다(바드·앱 화면용).
// extentions.da_off: true = 우리가 붙임(다시 켜면 뗌), "kept" = 작성자가 원래 써 둔 것(다시 켜도 남김).
const OFF = "@@dont_activate", DECO = /^@@@?[a-z_]+(?:\s.*)?$/;
const headLen = (lines) => { let i = 0; while (i < lines.length && (!lines[i].trim() || DECO.test(lines[i].trim()))) i++; return i; };
const hasOff = (c) => { const l = String(c ?? "").split("\n"); return l.slice(0, headLen(l)).some((x) => x.trim() === OFF); };
function unOff(c) { const l = String(c ?? "").split("\n"), n = headLen(l); return [...l.slice(0, n).filter((x) => x.trim() !== OFF), ...l.slice(n)].join("\n"); }
function withOff(c) { const l = String(unOff(c)).split("\n"), n = headLen(l); let m = n; while (m > 0 && !l[m - 1].trim()) m--; return [...l.slice(0, m), OFF, ...l.slice(m)].join("\n"); }
export function syncOff(lore) {
  let n = 0;
  for (const e of lore ?? []) {
    if (!e || folderIdOf(e)) continue;
    const mark = e.extentions?.da_off;
    if (e.enabled === false) {
      const c = withOff(e.content);
      if (!mark) (e.extentions ??= {}).da_off = hasOff(e.content) ? "kept" : true;
      if (c !== e.content || !mark) { e.content = c; n++; }
    } else if (mark) {
      if (mark === true) e.content = unOff(e.content);
      delete e.extentions.da_off; n++;
    }
  }
  return n;
}
export function syncRules(o, k) { const fixed = syncMarkers(o[k.lore]) + syncRegions(o[k.lore]) + syncAttach(o[k.lore]) + riskReach(o[k.lore]) + syncOff(o[k.lore]) + (syncBlocks(o, k) ? 1 : 0); const r = syncLoreTrigger(o[k.trig] ?? [], o[k.lore] ?? []); if (r.changed) o[k.trig] = r.triggers; return r.changed || fixed > 0; }
export const chainOf = (a, b) => (ruleOf(a)?.chain ?? []).find((c) => c.rid === ridOf(b)) ?? null;
// dir: { ab: 확률|null, ba: 확률|null } — null이면 그 방향을 없앤다
export function setChain(o, k, ai, bi, dir) {
  const lore = o[k.lore], a = lore[ai], b = lore[bi]; if (!a || !b || a === b) return;
  const one = (s, t, prob) => { if (prob == null && !ruleOf(s)) return; const rid = ensureRule(t); ensureRule(s); const r = s.extentions.da_rule, l = (r.chain ??= []).filter((c) => c.rid !== rid); if (prob != null) l.push({ rid, prob: isNaN(Number(prob)) && String(prob).trim() ? String(prob).trim() : Math.max(1, Math.min(100, Math.round(Number(prob) || 100))) }); r.chain = l; };
  one(a, b, dir.ab); one(b, a, dir.ba);
  o[k.trig] = syncLoreTrigger(o[k.trig] ?? [], lore).triggers;
}
// 지도의 연결 선 하나 지우기(사람이 만든 것만: 연쇄·with/without 조건·장소→그룹). 자동 연결(auto)은 건드리지 않는다. 바뀌었으면 true
const idx = (id) => (/^l\d+$/.test(id ?? "") ? Number(id.slice(1)) : -1);
export function unlinkEdge(o, k, e) {
  const lore = o[k.lore] ?? [], a = lore[idx(e?.from)];
  if (e?.kind === "chain") { const b = lore[idx(e.to)]; if (!a || !b) return false; const had = !!(chainOf(a, b) || chainOf(b, a)); setChain(o, k, idx(e.from), idx(e.to), { ab: null, ba: null }); return had; }
  if (e?.kind === "with" || e?.kind === "without") {
    const t = lore[idx(e.to)], r = t?.extentions?.da_rule, rid = a && ridOf(a); if (!r || !rid) return false;
    const before = (r.cond ?? []).length; r.cond = (r.cond ?? []).filter((c) => c.auto || c.t !== e.kind || c.rid !== rid); if (r.cond.length === before) return false;
    t.content = nativeContent(t.content ?? "", ruleOf(t), ridOf(t)); syncRules(o, k); return true;
  }
  if (e?.kind === "place") {
    const p = a?.extentions?.da_place, fid = String(e.to ?? "").replace(/^f:/, ""); if (!p?.links?.includes(fid)) return false;
    p.links = p.links.filter((x) => x !== fid); return true;
  }
  return false;
}
const DROPPABLE = new Set(["chain", "with", "without", "place"]);

const NAME = (x) => x.comment || x.key || "(이름 없음)";
const WHEN = { editdisplay: "디스플레이 수정", editoutput: "출력문 수정", editinput: "입력문 수정", editprocess: "리퀘스트 데이터 수정", edittrans: "번역문 수정", disabled: "비활성화됨" };
const uniq = (a) => [...new Set(a.filter(Boolean))];
// 글에서 변수 읽기·쓰기 찾기 (CBS와 Lua)
export function varsIn(text) {
  const t = String(text ?? ""), r = [], w = [];
  for (const m of t.matchAll(/\{\{\s*(getvar|getglobalvar|setvar|addvar|setdefaultvar)::([^:}]+)/g)) (m[1].startsWith("get") ? r : w).push(m[2].trim());
  for (const m of t.matchAll(/\b(getChatVar|getGlobalVar|setChatVar|setGlobalVar)\s*\(\s*[^,]+,\s*["']([^"']+)["']/g)) (m[1].startsWith("get") ? r : w).push(m[2].trim());
  const mine = (x) => !/^da_/.test(x); // da_로 시작하는 건 Dusk 규칙이 쓰는 내부 변수
  return { r: uniq(r).filter(mine), w: uniq(w).filter(mine) };
}

// 그룹 설명 노드에 보일 글: 지역은 자동 글(지역 정보)을 빼고, 사람이 쓴 글이 없으면 자동 글의 첫 줄들
const gdescText = (f) => { const c = ruledView(f.x).content?.trim() ?? "", own = stripFields(stripRegion(c)); if (own) return own; return c.split("\n").filter((l) => l && !l.startsWith("{{") && !l.startsWith("[")).slice(0, 3).join(" · "); };
// 판에 올릴 것 모으기 (순수: 시험할 수 있게 DOM 없이)
export function mapModel(o, k) {
  const lore = o[k.lore] ?? [], nodes = [], folders = new Map(), edges = [], vars = new Map();
  const v = (name) => { if (!vars.has(name)) vars.set(name, { id: "v:" + name, name, r: [], w: [] }); return vars.get(name); };
  const byRid = new Map();
  lore.forEach((x, i) => { const fid = folderIdOf(x); if (fid) folders.set(fid, { id: "f:" + fid, fid, i, name: NAME(x).replace(/^\[(소속|장소)\]\s*/, ""), parent: parentOf(x), x, kids: [], subs: [], kind: x.extentions?.da_folder?.kind || (x.extentions?.da_folder?.aff || /^\[소속\]/.test(x.comment ?? "") ? "aff" : "group") }); });
  lore.forEach((x, i) => {
    if (folderIdOf(x) || isBlockStore(x)) return;
    const rule = ruleOf(x), n = { id: "l" + i, t: "lore", i, aff: personAff(x), kind: x.extentions?.da_kind || (x.extentions?.da_place ? "place" : ""), name: NAME(x).replace(/^\[(장소|관계)\]\s*/, ""), x, rule, attach: x.extentions?.da_attach || null, parent: parentOf(x), state: x.enabled === false ? "off" : (rule ? !(rule.cond ?? []).length : x.alwaysActive) ? "always" : "idle", group: rule?.group?.trim() || "", keys: (x.key ?? "").split(",").map((s) => s.trim()).filter(Boolean) };
    nodes.push(n); const rid = ridOf(x); if (rid) byRid.set(rid, n);
    const io = varsIn(x.content); for (const s of rule?.set ?? []) if (s.name) io.w.push(String(s.name).trim()); for (const c of rule?.cond ?? []) if (c.t === "var" && c.name) io.r.push(String(c.name).trim());
    for (const a of uniq(io.r)) { v(a).r.push(n.id); edges.push({ kind: "read", from: "v:" + a, to: n.id }); }
    for (const a of uniq(io.w)) { v(a).w.push(n.id); edges.push({ kind: "write", from: n.id, to: "v:" + a }); }
  });
  const pc = (p) => (p != null && Number(p) !== 100 ? p + "%" : "");
  for (const n of nodes) for (const c of n.rule?.chain ?? []) { const t = byRid.get(c.rid); if (!t || t === n || c.auto) continue; const back = edges.find((e) => e.kind === "chain" && e.from === t.id && e.to === n.id); if (back) { back.both = true; back.pba = c.prob; back.label = back.pab === c.prob ? pc(c.prob) : `${back.pab ?? 100}% ⇄ ${c.prob ?? 100}%`; } else edges.push({ kind: "chain", from: n.id, to: t.id, a: n, b: t, pab: c.prob, label: [pc(c.prob), Number(c.delay) >= 1 ? `⏳${c.delay}턴` : ""].filter(Boolean).join(" ") }); }
  for (const n of nodes) for (const c of n.rule?.cond ?? []) if (!c.auto && (c.t === "with" || c.t === "without") && byRid.get(c.rid)) edges.push({ kind: c.t, from: byRid.get(c.rid).id, to: n.id });
  // 장소 → 소속·그룹 (da_place.links = 폴더 id)
  for (const n of nodes) for (const fid of n.x.extentions?.da_place?.links ?? []) if (folders.has(fid)) edges.push({ kind: "place", from: n.id, to: "f:" + fid });
  // 관계 노드 → 두 인물 (분홍 점선)
  for (const n of nodes) { const r = relOf(n.x); if (!r) continue; for (const s of [r.a, r.b]) { const t = byRid.get(s); if (t && t !== n) edges.push({ kind: "rel", from: n.id, to: t.id, label: s === r.a && r.type ? String(r.type) : "" }); } }
  // 폴더 나무: 부모가 없는(또는 없는 폴더를 가리키는) 것은 맨 위
  for (const f of folders.values()) { const p = folders.get(f.parent); if (p && p !== f) p.subs.push(f); }
  const top = [], free = [];
  for (const n of nodes) { const p = folders.get(n.parent); (p ? p.kids : free).push(n); }
  // 소속 그룹 설명: 그룹 항목 자체의 프롬프트(구성원이 켜지면 같이 들어감)를 그룹 안 노드로 보여 준다. 지울 수 없고 그룹과 함께만 사라진다
  for (const f of folders.values()) if (f.kind === "aff" || f.kind === "region") f.kids.unshift({ id: "l" + f.i, t: "lore", gdesc: true, region: f.kind === "region", i: f.i, fid: f.fid, kind: "place", name: f.name, x: f.x, rule: null, parent: f.fid, state: "idle", keys: [], desc: gdescText(f) });
  for (const f of folders.values()) if (!folders.get(f.parent) || f.parent === f.fid) top.push(f);
  const regex = (o[k.regex] ?? []).map((x, i) => { const n = { id: "r" + i, t: "regex", i, name: x.comment || "(이름 없음)", x, state: x.type === "disabled" ? "off" : "idle", tag: WHEN[x.type] ?? x.type }; const io = varsIn((x.in ?? "") + "\n" + (x.out ?? "")); for (const a of io.r) { v(a).r.push(n.id); edges.push({ kind: "read", from: "v:" + a, to: n.id }); } for (const a of io.w) { v(a).w.push(n.id); edges.push({ kind: "write", from: n.id, to: "v:" + a }); } return n; });
  const trig = o[k.trig] ?? [], act = [], code = userLua(trig) ? trig[0].effect[0].code ?? "" : "";
  if (code) { const fns = [...code.matchAll(/function\s+([\w.:]+)\s*\(/g)].map((m) => m[1]); const n = { id: "lua", t: "lua", i: 0, name: "Lua", sub: fns.slice(0, 6).join(" · ") + (fns.length > 6 ? ` 외 ${fns.length - 6}` : ""), state: "idle" }; act.push(n); const io = varsIn(code); for (const a of io.r) { v(a).r.push(n.id); edges.push({ kind: "read", from: "v:" + a, to: n.id }); } for (const a of io.w) { v(a).w.push(n.id); edges.push({ kind: "write", from: n.id, to: "v:" + a }); } }
  const rest = trig.filter((t) => !isLoreTrigger(t) && !isBlockTrigger(t)).length - (code ? 1 : 0); if (rest > 0) act.push({ id: "trig", t: "trig", i: 0, name: "트리거", sub: `${rest}개`, state: "idle" });
  for (const line of String(o.defaultVariables ?? "").split("\n")) { const m = line.match(/^\s*([^=\s]+)\s*=(.*)$/); if (m) v(m[1]).init = m[2].trim(); }
  // 블럭 흐름: 블럭 노드(b:id)·토글 노드(t:키), 부르기 선(call)·토글 선(tog)·변수 선
  const BD = blocksOf(o, k), blocks = BD.blocks.map((b) => ({ id: "b:" + b.id, t: "block", bid: b.id, b, name: blockTitle(b), state: b.on === false ? "off" : "idle" }));
  const toggles = BD.toggles.map((t) => ({ id: "t:" + t.key, t: "btoggle", key: t.key, tg: t, name: t.name || t.key, state: "idle" }));
  const hid = (a) => /^\$?da_/.test(a);   // Dusk 내부 변수(처음 값 표시 등)는 지도에 안 그림
  for (const n of blocks) { const L = blockLinks(n.b); for (const a of L.r) { if (hid(a)) continue; v(a).r.push(n.id); edges.push({ kind: "read", from: "v:" + a, to: n.id }); } for (const a of L.w) { if (hid(a)) continue; v(a).w.push(n.id); edges.push({ kind: "write", from: n.id, to: "v:" + a }); } for (const c of L.calls) if (blocks.some((x) => x.bid === c)) edges.push({ kind: "call", from: n.id, to: "b:" + c }); for (const t of L.togs) if (toggles.some((x) => x.key === t)) edges.push({ kind: "tog", from: "t:" + t, to: n.id }); }
  // 모듈의 '처음 값 넣기' 블럭(기본 변수 대신)도 처음 값으로 보여 준다
  for (const n of blocks) { const c = n.b.if?.list?.[0]; if (c?.t === "var" && /^da_init_/.test(c.name ?? "") && c.op === "없음") for (const d of n.b.do ?? []) if (d.t === "set" && d.op === "=" && !hid(d.name) && vars.has(d.name) && vars.get(d.name).init == null) vars.get(d.name).init = d.val; }
  return { nodes, folders, top, free, regex, act, blocks, toggles, bd: BD, vars: [...vars.values()].sort((a, b) => a.name.localeCompare(b.name)), edges, total: nodes.length };
}

// 위치 저장용 열쇠: 순서가 바뀌어도 같은 것을 가리키게 (로어북은 da_rid, 없으면 이름)
export const keyOfNode = (n) => n.gdesc ? "g:" + n.fid : n.t === "lore" ? "n:" + (ridOf(n.x) || "c:" + n.name) : n.t === "regex" ? "x:" + n.name : n.t === "var" || n.id?.startsWith("v:") ? n.id : n.id;
// 폴더 옮기기 (순수): fid가 null이면 맨 위로. Dusk 폴더는 da_parent로, 리스 순정 폴더는 folder 키로 넣는다
export function setParent(o, k, i, fid) {
  const lore = o[k.lore] ?? [], e = lore[i]; if (!e) return false;
  const F = fid ? lore.find((x) => folderIdOf(x) === fid) : null; if (fid && !F) return false;
  if (folderIdOf(e)) { let p = F; while (p) { if (p === e) return false; const pp = parentOf(p); p = pp ? lore.find((x) => folderIdOf(x) === pp) : null; } } // 자기 안으로는 못 넣는다 (부모 없는 폴더에서 멈춘다: folderIdOf가 일반 항목에 null을 돌려줘서 null 비교로 찾으면 끝없이 돎)
  e.extentions ??= {}; delete e.extentions.da_parent; e.folder = "";
  if (F) { if (F.extentions?.da_folder?.id || folderIdOf(e)) e.extentions.da_parent = fid; if (F.mode === "folder" && F.key && !folderIdOf(e)) e.folder = F.key; }
  return true;
}
export const GRID = 22;
// '전체 보기'에서 비워 둘 위·아래 (위: 지도 도구 줄, 아래: 범례·AI 입력창이 지도를 덮는다)
const FIT_T = 56, FIT_B = 128;
// 겹침 풀기 (순수): fixed(방금 옮기거나 키운 것)는 그대로 두고, 겹치는 것을 아래(dir "y") 또는 오른쪽(dir "x")으로 민다.
// items: [{ key, x, y, w, h }] → 바뀐 것만 { key: {x, y} }
export function resolveOverlaps(items, fixed = [], dir = "y", gap = GRID) {
  const F = new Set(fixed), placed = items.filter((a) => F.has(a.key)).map((a) => ({ ...a })), out = {};
  const hit = (a, b) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
  for (const a0 of items.filter((a) => !F.has(a.key)).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const a = { ...a0 }; for (let n = 0; n < 500; n++) { const b = placed.find((q) => hit(a, q)); if (!b) break; if (dir === "x") a.x = Math.ceil((b.x + b.w + gap) / GRID) * GRID; else a.y = Math.ceil((b.y + b.h + gap) / GRID) * GRID; }
    placed.push(a); if (a.x !== a0.x || a.y !== a0.y) out[a.key] = { x: a.x, y: a.y };
  }
  return out;
}
const snap = (v) => Math.round(v / GRID) * GRID;
// 옮긴 것만 비키기 (순수): moved(방금 끌어 놓은 것)가 다른 것과 겹치면, 다른 것은 그대로 두고 옮긴 것을 가장 가까운 빈칸(격자)으로 보낸다.
export function placeFree(items, moved, { gap = GRID, minY = GRID } = {}) {
  const M = new Set(moved), placed = items.filter((a) => !M.has(a.key)).map((a) => ({ ...a })), out = {};
  const hit = (a, b) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
  for (const a0 of items.filter((a) => M.has(a.key))) {
    let best = { ...a0 };
    if (placed.some((q) => hit(best, q))) { const cands = [];
      for (let r = 1; r <= 40; r++) for (let dx = -r; dx <= r; dx++) for (const dy of [-r, r]) cands.push([dx, dy]), cands.push([dy, dx]);
      cands.sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
      for (const [dx, dy] of cands) { const c = { ...a0, x: a0.x + dx * GRID, y: a0.y + dy * GRID }; if (c.x < 0 || c.y < minY) continue; if (!placed.some((q) => hit(c, q))) { best = c; break; } } }
    placed.push(best); if (best.x !== a0.x || best.y !== a0.y) out[a0.key] = { x: best.x, y: best.y };
  }
  return out;
}
// 처음 배치 (순수): 모든 것을 격자 칸 단위로 놓는다. 노드 9×3칸, 상자 머리 2칸, 여백 1칸.
// 폴더는 한 줄에 노드 2개, 세계 열은 4개, 오른쪽 열(꾸미기·동작·변수)은 1개씩.
export function autoLayout(M, fold = new Set()) {
  const C = GRID, NW = 11 * C, NH = 3 * C, HEAD = 2 * C, out = {};
  const pack = (key, parentKey, items, maxW, minW = NW + 2 * C) => { let x = C, y = HEAD, rowH = 0, right = 0;
    for (const it of items) { if (x > C && x + it.w > maxW - C) { x = C; y += rowH + C; rowH = 0; } out[it.key] = { ...out[it.key], x, y, w: it.w, h: it.h, p: key }; x += it.w + C; rowH = Math.max(rowH, it.h); right = Math.max(right, x); }
    return { key, w: Math.max(minW, right), h: items.length ? y + rowH + C : HEAD + NH }; };
  // 로어북 노드 높이 어림: 머리·키 + 이어진 것 줄 + 붙은 블럭 줄 (실제와 비슷해야 상자가 계단처럼 밀리지 않는다)
  const linkN = (n) => M.edges.filter((e) => (e.kind === "chain" && (e.from === n.id || e.to === n.id)) || ((e.kind === "with" || e.kind === "without") && e.to === n.id) || (e.kind === "place" && e.from === n.id)).length;
  const attN = (n) => { const r = n.rule ?? {}; const k = (r.set ?? []).filter((x) => x.name).length + (r.cond ?? []).filter((c) => c.t === "var" || c.t === "turn" || c.t === "text").length + (r.prob !== undefined && r.prob !== "" && String(r.prob) !== "100" ? 1 : 0); return k ? k + 1.4 : 0; };
  const node = (n) => ({ key: keyOfNode(n), w: NW, h: n.gdesc ? 5 * C : n.t === "lore" ? Math.ceil(C * (2.6 + Math.min(5, linkN(n)) * 0.9 + attN(n) * 1.1) / C) * C : NH });
  // 폴더 안은 개수에 맞춰 열을 늘린다(많으면 최대 5열) → 세로로만 길어지지 않게
  const folder = (f) => { const key = "f:" + f.fid; if (fold.has(f.id)) return { key, w: NW + 2 * C, h: HEAD }; const kids = [...f.subs.map(folder), ...f.kids.map(node)], cols = Math.max(2, Math.min(5, Math.ceil(Math.sqrt(f.kids.length * 1.6)))), maxW = Math.max(cols * (NW + C) + C, ...kids.map((k) => k.w + 2 * C)); return pack(key, null, kids, maxW); };
  const world = pack("L:world", "", [...M.top.map(folder), ...M.free.map(node)], 12 * NW, 4 * NW + 5 * C);
  out["L:world"] = { x: 0, y: 0, w: world.w, h: world.h, p: "" };
  let y = 0; const right = (k, items) => { const b = pack("L:" + k, "", items, NW + 2 * C); out["L:" + k] = { x: world.w + 2 * C, y, w: b.w, h: b.h, p: "" }; y += b.h + C; };
  right("regex", M.regex.map(node)); right("act", M.act.map(node)); right("vars", M.vars.map((v) => ({ key: v.id, w: NW, h: NH })));
  // pack이 넣은 p(부모)는 상자 열쇠다. 칸(L:)은 이제 상자가 아니므로 칸 기준 자리를 판 기준으로 옮긴다
  for (const [k, v] of Object.entries(out)) if (v.p?.startsWith("L:") && out[v.p]) { const b = out[v.p]; out[k] = { ...v, x: v.x + b.x, y: v.y + b.y, p: "" }; }
  return out;
}
const KIND = { person: "인물", setting: "설정", place: "장소", system: "시스템" }, GKIND = { aff: "소속", setting: "설정", system: "시스템", region: "지역" };
const STATE = { active: "이번에 활성화", always: "언제나 활성화", idle: "활성화 키 대기", off: "꺼 둠" };
// ctx: { o, k, open(t,i), sel: 노드 id, fold: Set(폴더 id, 접힌 것), view: {x,y,z}, active: Set(로어북 i), why: Map(i→이유), redraw() }
export function mapEl(ctx) {
  const M = mapModel(ctx.o, ctx.k), ppl = !!ctx.people, fold = ppl ? new Set() : ctx.fold, sel = ctx.sel; let PV = null; // ppl = 인물만 보기(접힌 폴더 안 인물도 보이게 잠깐 다 펼친다)
  if (ctx.autoFold && !ctx.fold.size && M.total > 250) for (const f of M.folders.values()) fold.add(f.id);
  for (const n of M.nodes) if (ctx.active?.has(n.i) && n.state !== "off") n.state = "active";
  const near = new Set(sel ? M.edges.filter((e) => e.from === sel || e.to === sel).flatMap((e) => [e.from, e.to]) : []);
  const mk = ctx.marks ?? {}, MK = { new: "새로", chg: "수정", del: "삭제" };
  const picked = ctx.picked ?? new Set(), L0 = ctx.layout ?? {};
  const HUES0 = [265, 200, 155, 30, 330, 95, 0, 180], topOf = (f) => { let t = f; while (M.folders.get(t.parent) && M.folders.get(t.parent) !== t) t = M.folders.get(t.parent); return t; };
  const folderColor = (f) => f.x.extentions?.da_folder?.color || L0["f:" + f.fid]?.c || (M.folders.get(f.parent) && M.folders.get(f.parent) !== f ? folderColor(M.folders.get(f.parent)) : `hsl(${HUES0[M.top.indexOf(topOf(f)) % 8] ?? 265} 55% 60%)`);
  const nodeColor = (n) => L0[keyOfNode(n)]?.c || (M.folders.get(n.parent) ? folderColor(M.folders.get(n.parent)) : null);
  // 로어북 노드: 이름 + 종류 상자, 활성화 키, 이어진 것(켜면·켜짐·조건·소속)을 이름으로, 아래에 붙은 블럭(켜지면 할 일·켜지는 조건·기믹)
  const KB = { person: "인물", setting: "설정", place: "장소", system: "시스템" };
  const ref = (id, label, cls = "l") => h("span", { class: "ref " + cls, "data-ref": id }, label);
  const linksOf = (n) => { const out = [];
    for (const e of M.edges) { if (e.kind === "chain") { if (e.from === n.id) out.push(["켜면", e.to, e.b?.name ?? "", e.label || "연쇄"]); else if (e.to === n.id) out.push(["켜짐", e.from, e.a?.name ?? "", "연쇄"]); if (e.both && e.to === n.id) out.at(-1)[0] = "서로"; }
      if ((e.kind === "with" || e.kind === "without") && e.to === n.id) { const a = M.nodes.find((x) => x.id === e.from); out.push(["조건", e.from, a?.name ?? "", e.kind === "with" ? "켜졌을 때만" : "안 켜졌을 때만"]); }
      if (e.kind === "place" && e.from === n.id) { const f = M.folders.get(e.to.slice(2)); out.push(["소속", e.to, f?.name ?? "", "그룹"]); } }
    return out; };
  const opText = { "=": "=", "+": "+", "-": "−", "*": "×", "/": "÷", expr: "= 식" };
  const VOP = { "=": "=", "!=": "≠", ">": ">", "<": "<", ">=": "≥", "<=": "≤", "포함": "포함", "미포함": "미포함", "있음": "있음", "없음": "없음" };
  const gdescNode = (n) => h("div", { "data-key": keyOfNode(n), "data-id": n.id, role: "button", tabIndex: 0, style: nodeColor(n) ? `--nc:${nodeColor(n)}` : null, class: `nd ln2 gdesc${n.id === sel ? " sel" : ""}${picked.has(keyOfNode(n)) ? " picked" : ""}`, title: n.region ? "지역 설명: 안의 장소(하위 지역 포함)가 켜지면 같이 들어가요. 그룹을 지울 때만 함께 지워져요" : "소속 그룹의 장소: 구성원 중 하나가 켜지면 같이 들어가요. 그룹을 지울 때만 함께 지워져요", onclick: (e) => { e.stopPropagation(); setPick([]); ctx.pick(n); } },
    h("div", { class: "hd" }, h("b", { class: "ell" }, n.name), h("span", { class: "kb kb-place" }, n.region ? "지역" : "장소")),
    h("div", { class: "gd-body" + (n.desc ? "" : " empty") }, n.desc ? n.desc.slice(0, 120) + (n.desc.length > 120 ? "…" : "") : n.region ? "눌러서 이 지역의 지형·기후·분위기·다스리는 세력을 적어 주세요" : "눌러서 이 장소(소속)의 설명을 적어 주세요"),
    h("div", { class: "keys2" }, h("span", { class: "kl" }, "켜짐"), h("span", { class: "kn" }, "구성원이 나오면")));
  const loreNode = (n) => { if (n.gdesc) return gdescNode(n); const kc = n.kind || (n.rule ? "" : ""), links = linksOf(n), r = n.rule ?? {}, sets = (r.set ?? []).filter((x) => x.name), conds = (r.cond ?? []).filter((c) => c.t === "var" || c.t === "turn" || c.t === "text"), gim = gimText(n);
    return h("div", { "data-key": keyOfNode(n), "data-id": n.id, "data-person": n.kind === "person" ? ridOf(n.x) : null, "data-att": relOf(n.x) ? null : n.attach || canAttach(n.x.extentions?.da_wnode) || (!n.x.extentions?.da_wnode && (n.kind === "setting" || n.kind === "place")) ? "1" : null, "data-dock": n.attach, role: "button", tabIndex: 0, style: nodeColor(n) ? `--nc:${nodeColor(n)}` : null, class: `nd ln2${n.attach ? " docked" : ""} s-${n.state}${picked.has(keyOfNode(n)) ? " picked" : ""}${mk[n.name] ? " m-" + mk[n.name] : ""}${n.id === sel ? " sel" : ""}${near.has(n.id) ? " near" : ""}`, title: [STATE[n.state], ctx.why?.get(n.i)].filter(Boolean).join("\n"), onclick: (e) => { if (e.target.closest(".ref")) return; e.stopPropagation(); if (e.shiftKey || e.metaKey || e.ctrlKey) return togglePick(keyOfNode(n)); setPick([]); ctx.pick(n); } },
      h("span", { class: "pt", title: "끌어서 다른 로어북에 놓으면 연쇄 (이게 켜지면 그것도 켜짐)", "data-tip": "끌어서 잇기", onpointerdown: (e) => startLink(e, n) }),
      h("div", { class: "hd" }, n.x.comment || n.x.key ? h("b", { class: "ell" }, n.name) : h("b", { class: "ell noname" }, "이름을 적어 주세요"), n.state === "active" ? h("i", { class: "ondot", title: "이번에 켜짐" }) : null, mk[n.name] ? h("span", { class: "pm" }, MK[mk[n.name]]) : null, kc ? h("span", { class: "kb kb-" + kc, title: relOf(n.x) ? "두 인물 사이의 관계" : wnodeName(n.x) ? `세계관 노드 (${KB[kc]})` : null }, relOf(n.x) ? "관계" : wnodeName(n.x) ?? KB[kc]) : h("span", { class: "kb kb-lore" }, "로어북"), hideOf(n.x) ? h("span", { class: "pm hidek", title: "숨은 속성: 조건이 맞을 때만 들어가요" }, "🔒") : null),
      h("div", { class: "keys2" }, h("span", { class: "kl" }, "키"), n.state === "always" ? h("span", { class: "kn" }, "언제나 활성화") : n.keys.length ? [...n.keys.slice(0, 4).map((x) => h("span", { class: "kc" }, x)), n.keys.length > 4 ? h("span", { class: "kn" }, `+${n.keys.length - 4}`) : null] : h("span", { class: "kn" }, n.state === "off" ? "꺼 둠" : "없음")),
      affChip(n),
      links.length ? h("div", { class: "lks" }, links.slice(0, 4).map(([d, id, nm, note]) => h("div", { class: "lk2" }, h("span", { class: "dir" }, d), ref(id, nm || "?", d === "소속" ? "g" : "l"), h("span", { class: "note" }, note))), links.length > 4 ? h("div", { class: "lk2 more" }, `외 ${links.length - 4}개`) : null) : null,
      sets.length || conds.length || gim.length || r.prob !== undefined && String(r.prob) !== "100" && r.prob !== "" ? h("div", { class: "att2" }, h("div", { class: "ah" }, h("span", { class: "kb kb-rule" }, "블럭"), "켜지면"),
        conds.map((c) => h("div", { class: "rl2 if" }, h("span", { class: "w" }, "조건 "), c.t === "var" ? [ref("v:" + c.name, c.name, "v"), ` ${VOP[c.op] ?? c.op} ${c.op === "있음" || c.op === "없음" ? "" : c.val ?? ""}`] : c.t === "turn" ? `${c.min ?? ""}~${c.max ?? ""}턴` : `‘${c.keys ?? ""}’이(가) 나오면`)),
        r.prob !== undefined && r.prob !== "" && String(r.prob) !== "100" ? h("div", { class: "rl2 if" }, h("span", { class: "w" }, "확률 "), isNaN(Number(r.prob)) ? String(r.prob) : r.prob + "%") : null,
        sets.map((x) => h("div", { class: "rl2" }, ref("v:" + x.name, x.name, "v"), ` ${opText[x.op] ?? x.op} ${x.val ?? ""}`, Number(x.every) > 1 ? h("span", { class: "w" }, ` · ${x.every}턴마다`) : null)),
        gim.map((t) => h("div", { class: "rl2 gm" }, t))) : null,
      h("button", { class: "addr lact", onclick: (e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); ctx.menu(r.left, r.bottom, [{ t: "변수 바꾸기 (켜지면 체력 −20 같은)…", on: () => ctx.act("loreset", { key: keyOfNode(n) }) }, { t: "다른 로어북도 같이 켜기 (연쇄)", on: () => ctx.act("chainhint", { key: keyOfNode(n) }) }, { t: "켜지는 조건 달기 (호감도 ≥ 100일 때만 같은)…", on: () => ctx.act("lorecond", { key: keyOfNode(n) }) }, "-", { t: "열어서 자세히", on: () => ctx.pick(n) }]); } }, "+ 켜지면 할 일")); };
  // 기믹 글(아이콘 없이)
  const gimText = (n) => { const r = n.rule ?? {}, x = n.x?.extentions ?? {}, t = [];
    if (r.check) t.push(`판정 ${r.check.roll} ≥ ${r.check.dc}`); if (r.fatigue) t.push(`피로도 −${r.fatigue.per}/${r.fatigue.window}턴`);
    const tw = (r.cond ?? []).find((c) => c.t === "time"); if (tw) t.push(`시간대 ${tw.from}~${tw.to}`);
    if (r.flow) t.push(`상태 흐름 ${r.flow.var}`); if (r.clock) t.push(`시계 +${r.clock.step}분/턴`);
    if (x.da_gimmick === "achieve") t.push("업적"); if (x.da_gimmick === "ending") t.push("엔딩"); if (Array.isArray(x.da_place?.adj)) t.push(`이어진 장소 ${x.da_place.adj.length}`);
    if (r.chainPick) t.push(`연쇄 중 ${r.chainPick.n}개 고름`); if (r.group) t.push(`중복 금지 ${r.group}`);
    return t; };
  const node = (n) => n.t === "lore" ? loreNode(n) : h("button", { "data-key": keyOfNode(n), style: nodeColor(n) ? `--nc:${nodeColor(n)}` : null, class: `nd${nodeColor(n) ? " hc" : ""}${picked.has(keyOfNode(n)) ? " picked" : ""} s-${n.state}${mk[n.name] ? " m-" + mk[n.name] : ""}${n.id === sel ? " sel" : ""}${near.has(n.id) ? " near" : ""}${n.rule ? " ruled" : ""}`, "data-id": n.id, title: [STATE[n.state], ctx.why?.get(n.i), n.group && `택일 그룹: ${n.group}`].filter(Boolean).join("\n"), onclick: (e) => { e.stopPropagation(); if (e.shiftKey || e.metaKey || e.ctrlKey) return togglePick(keyOfNode(n)); setPick([]); ctx.pick(n); } },
    n.t === "lore" ? h("span", { class: "pt", title: "끌어서 다른 설정에 놓으면 연쇄", onpointerdown: (e) => startLink(e, n) }) : null, h("span", { class: "dot" }), h("span", { class: "nm" }, n.kind ? h("i", { class: "kd k-" + n.kind }, KIND[n.kind]) : null, n.name), mk[n.name] ? h("span", { class: "pm" }, MK[mk[n.name]]) : n.rule?.chainPick ? h("span", { class: "grp pickb", title: "나가는 연쇄 중 이만큼만 골라요" }, `연쇄 ${n.rule.chainPick.n}개 고름`) : n.x?.extentions?.da_gauge && n.rule?.set?.[0] ? h("span", { class: "grp gaugeb", title: "매 턴 바뀌는 변수" }, gaugeText(n.rule.set[0])) : n.rule && n.rule.prob !== void 0 && n.rule.prob !== "" && String(n.rule.prob) !== "100" ? h("span", { class: "grp probb", title: "켜질 확률" + (isNaN(Number(n.rule.prob)) ? " (수식): " + n.rule.prob : "") }, isNaN(Number(n.rule.prob)) ? "확률 ƒ" : n.rule.prob + "%") : n.group ? h("span", { class: "grp" }, n.group) : null,
    affChip(n), gimLine(n),
    n.keys?.length && n.state !== "always" ? h("span", { class: "sub keys" }, n.keys.slice(0, 3).map((x) => h("i", {}, x)), n.keys.length > 3 ? `+${n.keys.length - 3}` : null) : n.state === "always" ? h("span", { class: "sub" }, "언제나 활성화") : n.sub ? h("span", { class: "sub" }, n.sub) : n.tag ? h("span", { class: "sub" }, n.tag) : null);
  // 인물 노드의 ♡ 호감도: 시험 대화의 채팅 변수 값과 직전 변화
  const affChip = (n) => { if (!n.aff) return null; const V = ctx.vars ?? {}, v = V["$" + n.aff.var], d = Number(V["$" + n.aff.var + "_d"] ?? 0), wiki = V["$" + n.aff.var + "_w"] === "1"; if (n.t === "lore" && (v === undefined || String(v) === String(n.aff.start)) && !d) return null; // 바뀐 적 없으면 숨김(노드가 덜 붐비게)
    return h("span", { class: "affv", title: `호감도 $${n.aff.var} · ${wiki ? "장기기억 위키 값" : "낱말 감지(내 말에 이름 + 따뜻한 말 +" + n.aff.step + ", 차가운 말 -" + n.aff.step + ")"}` }, "호감도 " + (v ?? n.aff.start), d ? h("b", { class: d > 0 ? "up" : "down" }, (d > 0 ? "+" : "") + d) : null); };
  // 기믹 표시: 판정·피로도·시간대·흐름·시계·업적/엔딩·이어진 장소·단계 공개
  const gimLine = (n) => { const r = n.rule ?? {}, x = n.x?.extentions ?? {}, t = [];
    if (r.check) t.push(`🎲 ${r.check.roll} ≥ ${r.check.dc}`); if (r.fatigue) t.push(`피로 −${r.fatigue.per}/${r.fatigue.window}턴`);
    const tw = (r.cond ?? []).find((c) => c.t === "time"); if (tw) t.push(`🕒 ${tw.from}~${tw.to}`);
    if (r.flow) t.push(`흐름 ${r.flow.var} (${(r.flow.trans ?? []).length}개 전이)`); if (r.clock) t.push(`시계 +${r.clock.step}분/턴`);
    if (x.da_gimmick === "achieve") t.push("🏆 업적"); if (x.da_gimmick === "ending") t.push("🎬 엔딩"); if (Array.isArray(x.da_place?.adj)) t.push(`🗺 이어진 곳 ${x.da_place.adj.length}`);
    if (/\{\{greater_equal::\{\{getvar::/.test(n.x?.content ?? "")) t.push("🔓 단계 공개");
    return t.length ? h("span", { class: "sub gim" }, t.join(" · ")) : null; };
  const gaugeText = (x) => `${x.name} ${x.op === "-" ? "−" : "+"}${x.val}${Number(x.every) > 1 ? "/" + x.every + "턴" : "/턴"}${x.min !== void 0 || x.max !== void 0 ? ` (${x.min ?? ""}~${x.max ?? ""})` : ""}`;
  const count = (f) => f.kids.length + f.subs.reduce((s, x) => s + count(x), 0), lit = (f) => f.kids.filter((n) => n.state === "active").length + f.subs.reduce((s, x) => s + lit(x), 0);
  const HUES = [265, 200, 155, 30, 330, 95, 0, 180];
  const box = (f, d = 0, hue = null) => { const shut = fold.has(f.id), on = lit(f), c = f.x.extentions?.da_folder?.color; hue ??= HUES[M.top.indexOf(f) % HUES.length] ?? 265;
    const kind = GKIND[f.kind] ?? "";
    return h("div", { class: `fb d${d}${shut ? " shut" : ""}${picked.has("f:" + f.fid) ? " picked" : ""}`, "data-id": f.id, "data-key": "f:" + f.fid, "data-box": "folder", style: `--fc:${folderColor(f)}` },
    h("div", { class: "fh", onclick: (e) => { e.stopPropagation(); if (el.classList.contains("dragging")) return; const k = "f:" + f.fid; if (e.shiftKey || e.metaKey || e.ctrlKey) togglePick(k); else setPick([k]); } }, h("button", { class: "fold", "aria-expanded": String(!shut), "aria-label": shut ? "펼치기" : "접기", onclick: (e) => { e.stopPropagation(); shut ? fold.delete(f.id) : fold.add(f.id); ctx.redraw(); } }, ic("back")), h("i", { class: "fdot" }), h("b", {}, f.name), kind ? h("span", { class: "fkind" }, kind) : null, f.x.extentions?.da_folder?.deck ? h("span", { class: "fkind deckb", title: "이벤트 덱" }, `덱 · ${f.x.extentions.da_folder.deck.every}턴마다 ${f.x.extentions.da_folder.deck.n}장`) : null, f.x.extentions?.da_folder?.aff?.pick ? h("span", { class: "fkind pickb" }, `하위 ${f.x.extentions.da_folder.aff.pick.n}개 고름`) : null, h("span", { class: "cnt" + (on ? " lit" : "") }, on ? `${on}/${count(f)}` : String(count(f)))),
    shut ? null : h("div", { class: "fk" }, f.subs.map((x) => box(x, d + 1, hue)), f.kids.map(node))); };
  const LANE_TIP = { world: "로어북 항목(인물·설정·장소·시스템)과 폴더", flow: "블럭 흐름 (Dusk 기능): 언제·만약·하기로 짠 자동 동작. 저장하면 트리거(Lua)로 봇에 들어가요", regex: "정규식 스크립트", act: "트리거 스크립트(사용자 Lua·V1/V2)", vars: "채팅 변수: 누가 읽고 쓰는지" };
  const lane = (key, title, n, icon, kids) => h("div", { class: "lane0", "data-lane": key }, kids); // 칸 구분 없음: 모두 판 위에 자유롭게
  const varNode = (v) => h("button", { "data-key": v.id, style: L0[v.id]?.c ? `--nc:${L0[v.id].c}` : null, class: `nd${L0[v.id]?.c ? " hc" : ""}${picked.has(v.id) ? " picked" : ""} var${v.id === sel ? " sel" : ""}${near.has(v.id) ? " near" : ""}`, "data-id": v.id, onclick: (e) => { e.stopPropagation(); ctx.pick({ id: v.id, t: "var" }); } }, h("span", { class: "nm" }, h("span", { class: "kb kb-var" }, "변수"), " " + v.name), h("span", { class: "sub" }, [v.init != null ? `처음 ${v.init || "빈 값"}` : "", `읽음 ${v.r.length} · 씀 ${v.w.length}`].filter(Boolean).join(" · ")));
  // 블럭 노드: 문장처럼 읽히고, 굵은 칸을 누르면 그 자리에서 고친다
  const bctx = { blocks: M.bd.blocks, toggles: M.bd.toggles }, iss = ctx.blockIssues ?? new Map();
  // 시험 대화의 마지막 판정(da_bt): 블럭마다 턴 시작·턴 끝에 했는지와 조건별 참/거짓
  const BT = (() => { try { return JSON.parse(ctx.vars?.["$da_bt"] ?? "null"); } catch { return null; } })(), lastOf = (ph, id) => { const l = (Array.isArray(BT?.[ph]) ? BT[ph] : []).filter((x) => x[0] === id); return l.length ? { done: l.some((x) => x[1] === 1), cs: l.at(-1)[2] ?? "", n: l.length } : null; };
  const flash = BT && ctx.flashTurn !== JSON.stringify(BT); if (flash) ctx.onFlash?.(JSON.stringify(BT));
  const whyText = (b) => { if (!BT) return ""; const parts = []; for (const [ph, nm] of [["s", "턴 시작"], ["e", "턴 끝"]]) { const r = lastOf(ph, b.id); if (!r) continue; const cs = [...r.cs].map((c, i) => `조건${i + 1} ${c === "1" ? "참" : "거짓"}`).join(", "); parts.push(`${nm}${r.n > 1 ? ` (${r.n}번)` : ""}: ${cs || "조건 없음"} → ${r.done ? "했어요" : "안 했어요"}`); } return parts.length ? `마지막 판정 (턴 ${BT.t})\n` + parts.join("\n") : `마지막 턴(${BT.t})에는 판정하지 않았어요 (꺼졌거나, 그 시점이 아니거나, 태그가 안 나옴)`; };
  const didRun = (b) => !!(lastOf("s", b.id)?.done || lastOf("e", b.id)?.done);
  const blockNode = (n) => { const b = n.b, bad = iss.get(b.id);
    const ran = didRun(b), why = whyText(b);
    return h("div", { "data-key": n.id, "data-id": n.id, tabIndex: 0, role: "button", class: `nd blk s-${n.state}${picked.has(n.id) ? " picked" : ""}${n.id === sel ? " sel" : ""}${near.has(n.id) ? " near" : ""}${bad ? " bad" : ""}${ran ? " ran" : ""}${ran && flash ? " flash" : ""}`, title: [bad, why].filter(Boolean).join("\n\n"), onclick: (e) => { e.stopPropagation(); if (e.shiftKey || e.metaKey || e.ctrlKey) return togglePick(n.id); setPick([]); ctx.pick(n); } },
      h("div", { class: "bh" }, h("button", { class: "bsw" + (b.on === false ? "" : " on"), role: "switch", "aria-checked": String(b.on !== false), "aria-label": "블럭 켜기·끄기", onclick: (e) => { e.stopPropagation(); ctx.act("blk:on", { id: b.id }); } }), h("b", { class: "ell" }, n.name), b.pack ? h("span", { class: "bpack", title: "꾸러미가 깐 블럭" }, PACK_NAME[b.pack] ?? b.pack) : null, BT ? h("span", { class: "bran" + (ran ? " on" : "") }, ran ? "✓ 했음" : lastOf("s", b.id) || lastOf("e", b.id) ? "✗ 안 함" : "") : null, h("button", { class: "i bmore", "aria-label": "블럭 메뉴", onclick: (e) => { e.stopPropagation(); blockMenu(e.clientX, e.clientY, n); } }, ic("more"))),
      sentence(b, bctx).map((ln) => h("div", { class: "bl k-" + ln.k }, ln.lead ? h("i", { class: "lead" }, ln.lead) : null, ln.parts.map((p) => typeof p === "string" ? h("span", {}, (/^(이\(가\)|을\(를\)|에서|에|으로|로 |%|이면|\))/.test(p) ? "" : " ") + p + " ") : h("span", { class: `fld${p.empty ? " empty" : ""} f-${p.kind}`, tabIndex: 0, onclick: (e) => { e.stopPropagation(); if (!p.f || p.kind === "group" || p.kind === "hint") return ctx.pick(n); fieldPop(n, p, e.currentTarget); }, onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.click(); } } }, p.v)))));
  };
  const toggleNode = (n) => h("div", { "data-key": n.id, "data-id": n.id, tabIndex: 0, role: "button", class: `nd tgn${picked.has(n.id) ? " picked" : ""}${n.id === sel ? " sel" : ""}${near.has(n.id) ? " near" : ""}`, onclick: (e) => { e.stopPropagation(); setPick([]); ctx.pick(n); } }, h("span", { class: "tsw" }), h("span", { class: "nm" }, n.name), n.tg.pack ? h("span", { class: "bpack" }, PACK_NAME[n.tg.pack] ?? n.tg.pack) : null, h("span", { class: "sub" }, n.tg.kind === "select" ? `고르기 · ${(n.tg.opts ?? []).join("/")}` : n.tg.kind === "text" ? "글 입력" : "켜기/끄기"));
  // 칸 고치기 창
  function fieldPop(n, p, anchor) {
    closePop(); const b = n.b, cur = getAt(b, p.f), r = el.getBoundingClientRect(), a = anchor.getBoundingClientRect();
    const done = (v) => { closePop(); ctx.act("blk:field", { id: b.id, path: p.f, value: v }); };
    const opts = (list, val) => h("select", { onchange: (e) => done(e.target.value) }, list.map(([k, t]) => h("option", { value: k, selected: String(val ?? "") === String(k) }, t)));
    let body;
    if (p.kind === "op") body = p.f.includes("if") ? opts(Object.entries(VAR_OP_TEXT), cur) : opts(Object.entries(SET_TEXT).filter(([k2]) => k2 !== "tag" || b.when.t === "tag"), cur);
    else if (p.kind === "when") body = opts([["start", "턴 시작에"], ["end", "턴 끝에"], ["tag", "출력에 태그가 나오면"]], cur);
    else if (p.kind === "toggle") body = M.bd.toggles.length ? opts([["", "토글 고르기"], ...M.bd.toggles.map((t) => [t.key, t.name])], cur) : h("p", { class: "mu small" }, "토글이 없어요. 팔레트의 '토글 만들기'로 먼저 만들어요.");
    else if (p.kind === "block") body = opts([["", "블럭 고르기"], ...M.bd.blocks.filter((x) => x.id !== b.id).map((x) => [x.id, blockTitle(x)])], cur);
    else if (p.kind === "tval") { const c = getAt(b, p.f.slice(0, -1)), t = M.bd.toggles.find((x) => x.key === c?.key); body = t?.kind === "select" ? opts(t.opts.map((o, i) => [String(i), o]), cur) : null; }
    if (!body) { const area = p.kind === "area", inp = h(area ? "textarea" : "input", { value: cur ?? "", rows: area ? 4 : null, type: p.kind === "num" ? "text" : null, list: p.kind === "var" ? "blk-vars" : null, placeholder: p.kind === "var" ? "변수 이름 (새 이름이면 새로 만들어요)" : p.kind === "num" ? "숫자 또는 수식" : "", spellcheck: false, onkeydown: (e) => { if (e.key === "Enter" && (!area || e.metaKey || e.ctrlKey)) { e.preventDefault(); done(p.f.at(-1) === "name" && p.f[0] === "when" ? e.target.value.replace(/^\[|\]$/g, "").trim() : e.target.value); } if (e.key === "Escape") closePop(); } });
      body = h("div", { class: "fp" }, inp, p.kind === "var" ? h("datalist", { id: "blk-vars" }, M.vars.map((x) => h("option", { value: x.name }))) : null, h("button", { class: "b pri", onclick: () => done(p.f.at(-1) === "name" && p.f[0] === "when" ? inp.value.replace(/^\[|\]$/g, "").trim() : inp.value) }, "확인")); setTimeout(() => { inp.focus(); inp.select?.(); }); }
    pop = h("div", { class: "epop fpop", role: "dialog", "aria-label": "칸 고치기", onclick: (e) => e.stopPropagation(), onpointerdown: (e) => e.stopPropagation() }, body);
    pop.style.left = a.left - r.left + "px"; pop.style.top = a.bottom - r.top + 4 + "px"; el.append(pop); pop.querySelector("select")?.focus();
  }
  // 블럭 메뉴 '토글 붙이기 ▸': 붙은 건 ✓(누르면 떼기), 없으면 새로 만들어 붙이기
  const togSub = (n) => { const on = new Set(attachedToggles(n.b).map((c) => c.key)), list = M.bd.toggles.filter((t) => t.kind !== "text");
    return { t: "토글 붙이기", icon: "plus", sub: () => [...list.map((t) => ({ t: (on.has(t.key) ? "✓ " : "") + t.name, on: () => ctx.act(on.has(t.key) ? "blk:tdetach" : "blk:tattach", { id: n.bid, key: t.key }) })), list.length ? "-" : null, { t: "새 토글 만들기…", icon: "plus", on: () => ctx.act("blk:tnew", { kind: "check", onto: n.bid }) }] }; };
  function blockMenu(cx, cy, n) { ctx.menu(cx, cy, [{ t: "열기", icon: "edit", on: () => ctx.pick(n) }, ...(n.b.pack ? [{ t: `꾸러미 '${PACK_NAME[n.b.pack] ?? n.b.pack}' 고치기…`, on: () => ctx.act("blk:packedit", { pack: n.b.pack }) }, { t: "꾸러미 통째로 지우기", icon: "trash", bad: true, on: () => ctx.act("blk:packremove", { pack: n.b.pack }) }, "-"] : []), { t: n.b.on === false ? "켜기" : "끄기", on: () => ctx.act("blk:on", { id: n.bid }) }, togSub(n), { t: "복제", icon: "copy", on: () => ctx.act("blk:dup", { id: n.bid }) }, { t: "Lua 보기", on: () => ctx.act("blk:lua", {}) }, "-", { t: "지우기", icon: "trash", bad: true, on: () => ctx.act("blk:remove", { ids: [n.bid] }) }]); }
  // 꾸러미 상자: 꾸러미가 깐 블럭·토글을 이름 붙은 상자 하나로. 접으면(기본) 블럭 이름만, 펼치면 블럭 노드. 머리에 무엇을 하는지·켜고 끄기·설정
  // 블럭에 붙은 토글: 줄 머리에 칩으로(누르면 그 토글, ×는 떼기). 블럭은 그 토글이 켜졌을 때만 한다
  const tchips = (n) => attachedToggles(n.b).map((c) => { const t = M.bd.toggles.find((x) => x.key === c.key), nm = t?.name ?? c.key, st = c.op === "off" ? " 꺼짐" : c.op === "is" ? ": " + (t?.kind === "select" ? t.opts?.[Number(c.val)] ?? c.val : c.val) : "";
    return h("span", { class: "tchip" + (t ? "" : " bad"), title: t ? `토글 ‘${nm}’${c.op === "off" ? "이 꺼졌을" : c.op === "is" ? "에서 그 항목을 골랐을" : "이 켜졌을"} 때만 해요` : "없는 토글이에요", onclick: (e) => { e.stopPropagation(); if (t) ctx.pick(M.toggles.find((x) => x.key === t.key)); } }, h("i", { class: "tsw" }), nm + st, h("button", { class: "tx", "aria-label": `토글 ‘${nm}’ 떼기`, onclick: (e) => { e.stopPropagation(); ctx.act("blk:tdetach", { id: n.bid, key: c.key }); } }, "×")); });
  // 블럭 색 = 주로 무엇을 하나(하기). 지도를 줄이면 글 대신 이 색 칸으로 보인다
  const BK = { prompt: "프롬프트 넣기", set: "변수 바꾸기", hide: "태그 숨기기", call: "블럭 부르기", empty: "하기 없음" };
  const bkOf = (b) => { const ts = new Set((b.do ?? []).map((d) => d.t)); return ts.has("prompt") ? "prompt" : ts.has("set") ? "set" : ts.has("hide") ? "hide" : ts.has("call") ? "call" : "empty"; };
  const noTog = (b) => (attachedToggles(b).length ? { ...b, if: { ...b.if, list: b.if.list.filter((c) => c?.t !== "toggle") } } : b);   // 칩으로 보인 토글은 문장에서 뺀다
  const rowOf = (n) => { const ran = didRun(n.b), bad = iss.get(n.bid), tc = tchips(n); const bk = bkOf(n.b); return h("div", { class: "rowb bk-" + bk + (n.b.on === false ? " off" : "") + (bad ? " bad" : "") + (ran ? " ran" : "") + (n.id === sel ? " sel" : "") + (tc.length ? " gated" : ""), "data-id": n.id, title: [`${BK[bk]} 블럭`, bad, whyText(n.b)].filter(Boolean).join("\n\n"), onclick: (e) => { e.stopPropagation(); ctx.pick(n); } }, tc.length ? h("div", { class: "rt" }, h("b", {}, n.name), tc) : h("b", {}, n.name), h("span", {}, blockText(noTog(n.b), bctx).split("\n").slice(1).join(" · ") || "하기를 붙이세요")); };
  // 토글 줄을 끌어 블럭 줄에 놓으면 붙는다
  const tUses = (key) => M.blocks.filter((n) => attachedToggles(n.b).some((c) => c.key === key)).length;
  const tDrag = (n) => (e) => { if (e.button !== 0) return; const row = e.currentTarget, sx = e.clientX, sy = e.clientY; let ghost = null;
    const move = (ev) => { if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return; if (!ghost) { ghost = h("div", { class: "pghost g-toggle" }, "토글 · " + n.name); document.body.append(ghost); row.dataset.dragged = "1"; } ghost.style.left = ev.clientX + 12 + "px"; ghost.style.top = ev.clientY + 8 + "px"; el.hiliteDrop(ev.clientX, ev.clientY, true); };
    const up = (ev) => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); if (!ghost) return; ghost.remove(); el.hiliteDrop(-1, -1); const t = el.dropTarget(ev.clientX, ev.clientY); if (t?.id) ctx.act("blk:tattach", { id: t.id, key: n.tg.key }); else ctx.toast?.("블럭 줄 위에 놓으면 붙어요"); setTimeout(() => delete row.dataset.dragged, 0); };
    e.stopPropagation(); addEventListener("pointermove", move); addEventListener("pointerup", up); };
  const tRow = (n, label) => { const u = tUses(n.tg.key); return h("div", { class: "rowb tgr", "data-id": n.id, title: "끌어서 블럭 줄에 놓으면 그 블럭에 붙어요 (토글이 켜졌을 때만 해요)", onpointerdown: tDrag(n), onclick: (e) => { e.stopPropagation(); if (e.currentTarget.dataset.dragged) return; ctx.pick(n); } }, h("div", { class: "rt" }, h("i", { class: "tsw" }), h("b", {}, label ?? n.name), u ? h("small", { class: "tuse" }, `블럭 ${u}개`) : null), h("span", {}, n.tg.kind === "select" ? (n.tg.opts ?? []).join(" / ") : n.tg.kind === "text" ? "글 입력" : "켜기 / 끄기")); };
  const SYS = [["start", "보낼 때", "사용자가 보낼 때마다 (다시 생성 때도)"], ["end", "대답 뒤", "AI 대답이 저장된 뒤"], ["tag", "태그가 나오면", "대답의 [이름+5] 같은 태그마다"]];
  const addMenu = (w) => (e) => { e.stopPropagation(); ctx.act("blk:new", { part: { when: w === "tag" ? { t: "tag", name: "" } : { t: w } } }); };
  const sysNodes = () => [h("div", { class: "nd sysn auto" + ("S:auto" === sel ? " sel" : ""), "data-key": "S:auto", "data-id": "S:auto" },
      h("div", { class: "hd" }, h("b", {}, "자동 규칙"), h("span", { class: "kb kb-rule" }, "블럭")), h("div", { class: "keys" }, "로어북과 상관없이 매 턴 도는 일 · 누르면 오른쪽에서 고쳐요"),
      SYS.map(([w, title, sub]) => { const bs = M.blocks.filter((n) => !n.b.pack && n.b.when.t === w); return h("div", { class: "att2 sec", "data-when": w }, h("div", { class: "ah" }, h("span", {}, title), h("small", { class: "mu", title: sub }, sub), h("button", { class: "addr", title: title + " 할 일 추가", onclick: addMenu(w) }, "+ 추가")), bs.map(rowOf)); })),
    ...(M.toggles.some((n) => !n.tg.pack) ? [h("div", { class: "nd sysn", "data-key": "S:toggles", "data-id": "S:toggles" }, h("div", { class: "hd" }, h("b", {}, "토글"), h("span", { class: "kb kb-toggle" }, "토글")), h("div", { class: "keys" }, "사이드바에서 사용자가 켜고 끄는 칸"), h("div", { class: "att2" }, M.toggles.filter((n) => !n.tg.pack).map((n) => tRow(n)), h("small", { class: "mu thint" }, "끌어서 블럭에 붙여요")))] : [])];
  const packBoxes = () => { const ids = [...new Set([...M.blocks.map((n) => n.b.pack), ...M.toggles.map((n) => n.tg.pack)].filter(Boolean))], open = ctx.packOpen ?? new Set();
    return ids.map((id) => { const bs = M.blocks.filter((n) => n.b.pack === id), ts = M.toggles.filter((n) => n.tg.pack === id), on = bs.some((n) => n.b.on !== false), wide = open.has(id), meta = PACKS.find((p) => p.id === id) ?? { name: id, desc: "" };
      return h("div", { class: "fb pkb" + (wide ? "" : " shutpk") + (on ? "" : " off"), "data-id": "P:" + id, "data-key": "P:" + id, "data-box": "pack" },
        h("div", { class: "fh pkh" }, h("span", { class: "pkchip" }, "꾸러미"), h("b", {}, meta.name), h("button", { class: "bsw" + (on ? " on" : ""), role: "switch", "aria-checked": String(on), "aria-label": "꾸러미 켜기·끄기", onclick: (e) => { e.stopPropagation(); ctx.act("blk:packon", { pack: id, on: !on }); } })),
        h("div", { class: "pkd" }, meta.desc),
        h("div", { class: "pka" }, h("button", { class: "b pri small", onclick: (e) => { e.stopPropagation(); ctx.act("blk:packedit", { pack: id }); } }, "설정"), h("button", { class: "b flat small", onclick: (e) => { e.stopPropagation(); wide ? open.delete(id) : open.add(id); ctx.redraw(); } }, wide ? "접기 ▴" : `펼쳐서 블럭 보기 ▾ (${bs.length})`), h("button", { class: "b flat small bad", onclick: (e) => { e.stopPropagation(); ctx.act("blk:packremove", { pack: id }); } }, "지우기")),
        wide ? h("div", { class: "pkrows" }, bs.map(rowOf), ts.map((n) => tRow(n, "토글 · " + n.name))) : h("div", { class: "pkm" }, bs.map((n) => h("span", { class: "mini bk-" + bkOf(n.b) + (n.b.on === false ? " off" : "") + (iss.get(n.bid) ? " bad" : "") + (didRun(n.b) ? " ran" : ""), "data-id": n.id, title: [`${BK[bkOf(n.b)]} 블럭`, whyText(n.b)].filter(Boolean).join("\n") }, n.name)), ts.map((n) => h("span", { class: "mini tg", "data-id": n.id }, "토글 · " + n.name)))); }); };
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.classList.add("wires");
  const inner = h("div", { class: "mapin" }, svg,
    lane("world", "로어북", M.total, "book", [...M.top.map((f) => box(f)), ...M.free.map(node), ...sysNodes(), ...packBoxes(), ...Object.entries(mk).filter(([nm, m]) => m === "new" && !M.nodes.some((x) => x.name === nm) && !M.regex.some((x) => x.name === nm)).map(([nm]) => h("div", { class: "nd ghost m-new", "data-key": "g:" + nm }, h("span", { class: "dot" }), h("span", { class: "nm" }, nm), h("span", { class: "pm" }, "새로"), h("span", { class: "sub" }, "수정안을 적용하면 생겨요")))], "wide"),
    h("div", { class: "lanes" },  M.regex.length ? lane("regex", "정규식", M.regex.length, "brush", M.regex.map(node)) : null, M.act.length ? lane("act", "트리거", null, "bolt", M.act.map(node)) : null, lane("vars", "변수", M.vars.length, "var", M.vars.length ? M.vars.map(varNode) : h("p", { class: "mu" }, "쓰는 변수가 없어요"))));
  const vp = ctx.view, el = h("div", { class: "map" + (ppl ? " ppl" : sel ? " focus" : ""), tabIndex: 0, "aria-label": "지도", onclick: (e) => { const fb = e.target.closest?.(".fb[data-key]"), ln = !fb && e.target.closest?.(".lane>h3")?.parentElement; for (const x of inner.querySelectorAll(".gsel")) x.classList.remove("gsel"); if (fb && !e.target.closest(".nd,.rowb,button")) { e.stopPropagation(); fb.classList.add("gsel"); if (fb.dataset.key.startsWith("f:")) setPick([fb.dataset.key]); return; } if (ln) { e.stopPropagation(); ln.classList.add("gsel"); return; } if (picked.size) setPick([]); if (PV?.on()) { PV.shut(); if (!ctx.opened) return; } ctx.pick(null); } }, inner,
    h("div", { class: "legend" }, ...["active", "always", "idle", "off"].map((s) => h("span", { class: "s-" + s }, h("i", { class: "dot" }), STATE[s])), h("span", { title: "Dusk 기능: 앞 로어북이 켜지면 뒤 로어북도 (확률로) 켜요" }, h("i", { class: "ln chain" }), "연쇄"), h("span", { title: "Dusk 기능: 다른 로어북이 켜졌을 때만 / 안 켜졌을 때만" }, h("i", { class: "ln cond" }), "조건"),
      ...(M.blocks.length || M.toggles.length ? [h("span", { class: "lgsep" }), ...["prompt", "set", "hide", "call"].filter((k2) => M.blocks.some((n) => bkOf(n.b) === k2)).map((k2) => h("span", { class: "bk-" + k2, title: "블럭 색: " + BK[k2] }, h("i", { class: "bkdot" }), BK[k2])), M.toggles.length ? h("span", { class: "bk-tog", title: "토글" }, h("i", { class: "bkdot" }), "토글") : null] : [])),
    h("div", { class: "mtools", onclick: (e) => e.stopPropagation(), onpointerdown: (e) => e.stopPropagation() },
      h("button", { class: "mt pri", onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(), at = centerAt(); ctx.menu(r.left, r.bottom, [...NK.map(([k2, t]) => ({ t: `${t} 로어북`, icon: "plus", on: () => ctx.act("node", { kind: k2, at }) })), { t: "복장 — 인물에게 입힐 옷 (AI에게는 안 들어가요)", icon: "plus", on: () => ctx.act("outfit", { at }) }, ...worldItems(r.left, r.bottom, at)]); } }, "+ 로어북"),
      h("button", { class: "mt", onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(), at = centerAt(); ctx.menu(r.left, r.bottom, GK.map(([g, t]) => ({ t, icon: "folder", on: () => ctx.act("newgroup", { kind: g, at }) }))); } }, "+ 그룹"),
      h("button", { class: "mt", onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(); ctx.menu(r.left, r.bottom, SYS.map(([w, t, sub]) => ({ t: `${t} — ${sub}`, icon: "plus", on: () => ctx.act("blk:new", { part: { when: w === "tag" ? { t: "tag", name: "" } : { t: w } } }) }))); } }, "+ 자동 규칙"),
      h("button", { class: "mt", onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(); ctx.menu(r.left, r.bottom, PACKS.filter((p) => p.ready).map((p) => ({ t: p.name, on: () => ctx.act("blk:packedit", { pack: p.id }) }))); } }, "+ 꾸러미"),
      h("span", { class: "mthint" }, "노드 위 점을 끌면 연쇄 · 노드를 누르면 오른쪽에서 고쳐요")),
    h("div", { class: "zoom" }, h("button", { "aria-label": "축소", onclick: (e) => { e.stopPropagation(); glide(); zoomBy(1 / 1.2); } }, "−"), h("button", { "aria-label": "원래 크기", onclick: (e) => { e.stopPropagation(); glide(); vp.x = vp.y = 0; vp.z = 1; apply(); } }, Math.round(vp.z * 100) + "%"), h("button", { "aria-label": "확대", onclick: (e) => { e.stopPropagation(); glide(); zoomBy(1.2); } }, "+"), h("button", { class: "fit", onclick: (e) => { e.stopPropagation(); if (PV) return PV.view(); glide(); fit(); } }, "전체 보기")));
  // 화면에 다 들어오게: 판 크기를 재서 배율을 맞춘다(키우지는 않는다)
  const fit = () => { const r = el.getBoundingClientRect(); let w = 0, hh = 0; for (const x of inner.querySelectorAll("[data-key]")) { if (x.parentElement.closest("[data-box]")) continue; w = Math.max(w, x.offsetLeft + x.offsetWidth); hh = Math.max(hh, x.offsetTop + x.offsetHeight); } w = w || inner.scrollWidth; hh = hh || inner.scrollHeight; vp.z = Math.max(0.2, Math.min(1, (r.width - 20) / w, (r.height - 20 - FIT_T - FIT_B) / hh)); vp.x = Math.max(10, (r.width - w * vp.z) / 2); vp.y = 10 + FIT_T; apply(); requestAnimationFrame(wire); };
  // 많이 줄이면(60% 미만) 노드는 이름만 크게 보인다 — 화면에서 글자가 늘 11px쯤 되게
  const apply = () => { inner.style.transform = `translate(${vp.x}px,${vp.y}px) scale(${vp.z})`; el.classList.toggle("far", vp.z < 0.6); el.style.setProperty("--farfs", Math.min(56, 11 / vp.z) + "px"); el.style.backgroundSize = `${GRID * vp.z}px ${GRID * vp.z}px`; el.style.backgroundPosition = `${vp.x}px ${vp.y}px`; const z = el.querySelector(".zoom button:nth-child(2)"); if (z) z.textContent = Math.round(vp.z * 100) + "%"; };
  const glide = () => { inner.classList.add("glide"); clearTimeout(inner.gt); inner.gt = setTimeout(() => inner.classList.remove("glide"), 520); };   // 단추로 움직일 때만 미끄러지듯
  const zoomBy = (f, cx, cy) => { const r = el.getBoundingClientRect(); cx ??= r.width / 2; cy ??= r.height / 2; const z = Math.min(2.5, Math.max(0.2, vp.z * f)); vp.x = cx - ((cx - vp.x) * z) / vp.z; vp.y = cy - ((cy - vp.y) * z) / vp.z; vp.z = z; apply(); };
  // 마우스 휠은 한 칸이 120 단위(wheelDelta)이고 가로 움직임이 없다 → 확대·축소. 트랙패드는 잘게 오고 가로도 온다 → 이동.
  // 트랙패드 핀치는 브라우저가 ctrlKey를 붙여 보낸다 → 확대·축소.
  const isMouseWheel = (e) => e.deltaMode === 1 || (e.deltaX === 0 && e.wheelDeltaY && Math.abs(e.wheelDeltaY) % 120 === 0);
  el.onwheel = (e) => { e.preventDefault(); inner.classList.remove("glide"); const r = el.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) zoomBy(Math.exp(-e.deltaY / 120), e.clientX - r.left, e.clientY - r.top);
    else if (isMouseWheel(e) && !e.shiftKey) zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top);
    else { vp.x -= e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX; vp.y -= e.shiftKey && !e.deltaX ? 0 : e.deltaY; apply(); } };
  // 화면 옮기기: 휠·트랙패드, 가운데 단추 끌기, 스페이스를 누른 채 끌기. 빈 곳을 왼쪽으로 끌면 고르기 상자.
  let drag = null, space = false, band = null;
  const onKey = (e) => { if (e.code === "Space" && !e.target.closest?.("input,textarea")) { space = e.type === "keydown"; el.classList.toggle("grab", space); if (space) e.preventDefault(); } };
  addEventListener("keydown", onKey); addEventListener("keyup", onKey);
  el.onpointerdown = (e) => {
    if (e.button === 1 || (e.button === 0 && space)) { e.preventDefault(); drag = { x: e.clientX - vp.x, y: e.clientY - vp.y, moved: false }; el.setPointerCapture(e.pointerId); return; }
    if (e.button !== 0 || e.target.closest("button,.rz,.fh,.lane>h3,.epop,.zoom,.legend,.pbar,.hit")) return;
    e.preventDefault(); const r = el.getBoundingClientRect(); band = { x0: e.clientX, y0: e.clientY, add: e.shiftKey || e.metaKey || e.ctrlKey, base: new Set(picked), el: h("div", { class: "band" }) }; el.append(band.el); el.setPointerCapture(e.pointerId); band.r = r; };
  el.onpointermove = (e) => {
    if (drag) { drag.moved = true; vp.x = e.clientX - drag.x; vp.y = e.clientY - drag.y; apply(); el.classList.add("panning"); return; }
    if (!band) return; const x1 = Math.min(band.x0, e.clientX), y1 = Math.min(band.y0, e.clientY), x2 = Math.max(band.x0, e.clientX), y2 = Math.max(band.y0, e.clientY);
    if (x2 - x1 + y2 - y1 > 6) band.moved = true; Object.assign(band.el.style, { left: x1 - band.r.left + "px", top: y1 - band.r.top + "px", width: x2 - x1 + "px", height: y2 - y1 + "px" });
    // 노드는 조금이라도 걸치면, 그룹 상자는 통째로 들어와야 고른다 (그룹 안 노드만 고를 수 있게)
    const got = new Set(band.add ? band.base : []); for (const x of inner.querySelectorAll("[data-key]")) { const k = x.dataset.key; if (k.startsWith("L:") || x.classList.contains("ghost")) continue; const q = x.getBoundingClientRect(), box = !!x.dataset.box;
      if (box ? q.left >= x1 && q.right <= x2 && q.top >= y1 && q.bottom <= y2 : q.right > x1 && q.left < x2 && q.bottom > y1 && q.top < y2) got.add(k); }
    for (const x of inner.querySelectorAll("[data-key]")) x.classList.toggle("picked", got.has(x.dataset.key)); band.got = got; };
  el.onpointerup = (e) => { if (drag?.moved) e.stopPropagation(); drag = null; el.classList.remove("panning");
    if (band) { const b = band; band = null; b.el.remove(); if (b.moved) { e.stopPropagation(); el.classList.remove("focus"); ctx.unfocus?.(); el.classList.add("dragging"); setTimeout(() => el.classList.remove("dragging")); setPick([...(b.got ?? [])]); } } };
  function setPick(keys) { picked.clear(); for (const k of keys) picked.add(k); ctx.setPicked?.(picked); for (const x of inner.querySelectorAll("[data-key]")) x.classList.toggle("picked", picked.has(x.dataset.key)); bar(); }
  function togglePick(k) { picked.has(k) ? picked.delete(k) : picked.add(k); setPick([...picked]); }
  // 고른 것이 있으면 위에 작은 막대 (몇 개 · 묶기 · 지우기)
  const pbar = h("div", { class: "pbar", hidden: true }); el.append(pbar);
  function bar() { const n = [...picked].filter((k) => k.startsWith("n:") || k.startsWith("f:")).length; pbar.hidden = !n; if (!n) return pbar.replaceChildren();
    pbar.replaceChildren(h("b", {}, `${n}개 고름`), h("button", { class: "b", onclick: (e) => { e.stopPropagation(); groupMenu(e.clientX, e.clientY); } }, "그룹으로 묶기 ⌘G"), h("button", { class: "b", onclick: (e) => { e.stopPropagation(); ctx.act("remove", { keys: [...picked] }); } }, "지우기"), h("button", { class: "i", "aria-label": "고르기 풀기", onclick: (e) => { e.stopPropagation(); setPick([]); } }, ic("x"))); }
  el.addEventListener("click", (e) => { if (el.classList.contains("panning")) e.stopPropagation(); }, true);
  apply();
  // 선 긋기: 노드가 접힌 폴더 안이면 그 폴더 상자에 붙인다
  const wire = () => {
    if (PV?.on()) return PV.lines();
    const pos = new Map(), base = inner.getBoundingClientRect(), z = base.width / inner.offsetWidth || vp.z; // 확대가 미끄러지는 중이어도 맞게
    for (const d of inner.querySelectorAll("[data-id]")) { const r = d.getBoundingClientRect(); pos.set(d.dataset.id, { x: (r.left - base.left) / z, y: (r.top - base.top) / z, w: r.width / z, h: r.height / z }); }
    const where = (id) => { if (pos.has(id)) return pos.get(id); const n = M.nodes.find((x) => x.id === id); let f = n && M.folders.get(n.parent); while (f) { if (pos.has(f.id) && fold.has(f.id)) return pos.get(f.id); f = M.folders.get(f.parent); } return null; };
    svg.setAttribute("width", inner.scrollWidth); svg.setAttribute("height", inner.scrollHeight);
    const NS = svg.namespaceURI, mk = (t, a) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
    const defs = mk("defs", {}); for (const [id, c] of [["ah", "var(--ac)"], ["ahm", "var(--mu)"]]) { const m = mk("marker", { id, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 9, markerHeight: 9, markerUnits: "userSpaceOnUse", orient: "auto-start-reverse" }); m.append(mk("path", { d: "M0 0L10 5L0 10z", fill: c })); defs.append(m); }
    svg.replaceChildren(defs); mids.clear();
    for (const e of M.edges) {
      const isVar = e.kind === "read" || e.kind === "write";
      const a = where(e.from), b = where(e.to); if (!a || !b || a === b) continue;
      // 연쇄·조건: 위쪽 점에서 나가 위쪽 점으로 들어간다. 같은 열(위아래로 붙은 노드)이면 옆으로 둥글게 돌아간다.
      // 변수 선: 서로 마주 보는 옆면끼리 잇는다.
      const acx = a.x + a.w / 2, bcx = b.x + b.w / 2; let d, lx, ly;
      if (isVar || Math.abs(acx - bcx) < Math.min(a.w, b.w) * 0.6) {
        const right = isVar ? bcx >= acx : true, ax = right ? a.x + a.w : a.x, bx = isVar ? (right ? b.x : b.x + b.w) : b.x + b.w, ay = a.y + a.h / 2, by = b.y + b.h / 2, bend = isVar ? (right ? 60 : -60) : 26 + Math.abs(by - ay) * 0.12;
        d = isVar ? `M${ax} ${ay}C${ax + bend} ${ay},${bx - bend} ${by},${bx} ${by}` : `M${ax} ${ay}C${ax + bend} ${ay},${bx + bend} ${by},${bx} ${by}`; lx = Math.max(ax, bx) + bend * 0.8; ly = (ay + by) / 2;
      } else {
        const ax = acx, ay = a.y, bx = bcx, by = b.y, lift = Math.max(36, Math.abs(bx - ax) * 0.2 + Math.abs(by - ay) * 0.1);
        d = `M${ax} ${ay}C${ax} ${ay - lift},${bx} ${by - lift},${bx} ${by}`; lx = (ax + bx) / 2; ly = Math.min(ay, by) - lift * 0.75;
      }
      const hot = sel && (e.from === sel || e.to === sel);
      svg.append(mk("path", { d, "data-a": e.from, "data-b": e.to, class: `w ${e.kind}${hot ? " hot" : sel ? " off" : " faint"}`, "marker-end": e.kind === "chain" || e.kind === "call" ? "url(#ah)" : e.kind === "place" || e.kind === "rel" ? "" : "url(#ahm)", ...(e.both ? { "marker-start": "url(#ah)" } : {}) }));
      if (DROPPABLE.has(e.kind)) { const w = svg.lastChild, mid = w.getPointAtLength(w.getTotalLength() / 2), mx = mid.x, my = mid.y; if (e.kind === "chain") { lx = mx; ly = my; mids.set(e.from + ">" + e.to, [lx, ly]); }
        // 보이지 않는 넓은 선: 올리면 굵게 + 가운데 × 단추, 누르면 고르기(연쇄는 옵션 창도), 오른쪽 클릭은 메뉴, 고른 뒤 Delete로 지우기
        const hit = mk("path", { d, class: "hit", "data-kind": e.kind }); hit.ew = w;
        hit.addEventListener("pointerenter", () => { w.classList.add("ehov"); showX(e, w, mx, my); }); hit.addEventListener("pointerleave", () => { w.classList.remove("ehov"); hideX(); });
        hit.addEventListener("click", (ev) => { ev.stopPropagation(); pickEdge(e, w); if (e.kind === "chain") popEdge(e, mx, my); });
        hit.addEventListener("contextmenu", (ev) => { ev.preventDefault(); ev.stopPropagation(); closePop(); pickEdge(e, w); ctx.menu(ev.clientX, ev.clientY, [...(e.kind === "chain" ? [{ t: "연쇄 옵션…", on: () => popEdge(e, mx, my) }] : []), { t: "연결 지우기", icon: "trash", bad: true, on: () => dropEdge(e) }]); });
        svg.append(hit); }
      if (e.label) { const t = mk("text", { x: lx, y: ly - 8, class: "wl" }); t.textContent = e.label; svg.append(t); }
    }
  };
  // ---- 끌어서 잇기: 위쪽 점을 눌러 끌고 다른 설정 노드에 놓는다 ----
  const mids = new Map(); let pop = null;
  const centerAt = () => { const r = el.getBoundingClientRect(), [x, y] = toMap(r.left + r.width / 2 - 120, r.top + r.height / 2 - 40); return { p: "", x: snap(x), y: snap(y) }; };
  const toMap = (cx, cy) => { const r = inner.getBoundingClientRect(); return [(cx - r.left) / vp.z, (cy - r.top) / vp.z]; };
  function startLink(e, n) {
    e.stopPropagation(); e.preventDefault(); closePop(); const src = inner.querySelector(`[data-id="${n.id}"]`).getBoundingClientRect(), [sx, sy] = toMap(src.left + src.width / 2, src.top);
    const tmp = document.createElementNS(svg.namespaceURI, "path"); tmp.setAttribute("class", "w chain temp"); tmp.setAttribute("marker-end", "url(#ah)"); svg.append(tmp); el.classList.add("linking");
    const target = (ev) => document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.nd[data-id^="l"]');
    const move = (ev) => { const [x, y] = toMap(ev.clientX, ev.clientY), lift = Math.max(30, Math.abs(y - sy) * 0.3); tmp.setAttribute("d", `M${sx} ${sy}C${sx} ${sy - lift},${x} ${y - lift},${x} ${y}`); for (const d of inner.querySelectorAll(".nd.drop")) d.classList.remove("drop"); const t = target(ev); if (t && t.dataset.id !== n.id) t.classList.add("drop"); };
    const up = (ev) => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); tmp.remove(); el.classList.remove("linking"); const t = target(ev); for (const d of inner.querySelectorAll(".nd.drop")) d.classList.remove("drop"); if (!t || t.dataset.id === n.id) return;
      const b = M.nodes.find((x) => x.id === t.dataset.id); if (!b) return; const had = chainOf(n.x, b.x); if (!had) ctx.link(n.i, b.i, { ab: 100, ba: chainOf(b.x, n.x)?.prob ?? null }); ctx.afterLink = { from: n.id, to: b.id }; ctx.redraw(); };
    addEventListener("pointermove", move); addEventListener("pointerup", up); move(e);
  }
  // 선 가운데 옵션: 방향(→ ← ⇄), 확률, 끊기
  // 연쇄 고르기: 이 노드에서 나가는 연쇄 대상 중 n개만, 확률은 비율로 (Dusk 엔진 2.4.0)
  function pickRow(src) { const r = src.rule, outs = (r?.chain ?? []).map((c) => ({ c, t: M.nodes.find((x) => ridOf(x.x) === c.rid) })).filter((x) => x.t); if (outs.length < 2) return h("p", { class: "mu small pk" }, `${src.name}에서 나가는 연쇄가 둘 이상이면 ‘그중 몇 개만 고르기’를 쓸 수 있어요.`);
    const n = r.chainPick?.n ?? 0, sh = shares(outs.map((x) => x.c.prob ?? 100));
    return h("div", { class: "pk" }, h("label", { class: "ck" }, h("input", { type: "checkbox", checked: n > 0, onchange: (e) => { ctx.act("chainpick", { key: keyOfNode(src), n: e.target.checked ? 1 : 0 }); } }), `${src.name}에서 나가는 연쇄 ${outs.length}개 중`), n > 0 ? h("label", { class: "pp" }, h("input", { type: "number", min: 1, max: outs.length, value: n, onchange: (e) => ctx.act("chainpick", { key: keyOfNode(src), n: Math.max(1, Math.min(outs.length, +e.target.value || 1)) }) }), "개만 고르기") : h("span", { class: "mu small" }, "몇 개만 고르기"),
      n > 0 ? h("div", { class: "shares" }, outs.map((x, j) => h("span", {}, x.t.name, h("b", {}, sh[j].toFixed(sh[j] % 1 ? 1 : 0) + "%")))) : null); }
  function closePop(keep) { pop?.remove(); pop = null; if (!keep) ctx.afterLink = null; }
  // ---- 연결 지우기: × 단추·고르고 Delete·오른쪽 클릭 메뉴 ----
  let selEdge = null, xTimer = 0;
  const ex = h("button", { class: "ex", type: "button", title: "연결 지우기", "aria-label": "연결 지우기", hidden: true }, "×");
  ex.addEventListener("pointerenter", () => { clearTimeout(xTimer); ex.w?.classList.add("ehov"); }); ex.addEventListener("pointerleave", () => { ex.w?.classList.remove("ehov"); hideX(); });
  ex.addEventListener("pointerdown", (ev) => ev.stopPropagation()); ex.addEventListener("click", (ev) => { ev.stopPropagation(); if (ex.e) dropEdge(ex.e); }); ex.addEventListener("contextmenu", (ev) => { ev.preventDefault(); ev.stopPropagation(); const e = ex.e; if (e) ctx.menu(ev.clientX, ev.clientY, [{ t: "연결 지우기", icon: "trash", bad: true, on: () => dropEdge(e) }]); });
  inner.append(ex);
  function showX(e, w, x, y) { clearTimeout(xTimer); ex.e = e; ex.w = w; ex.style.left = x + "px"; ex.style.top = y + "px"; ex.hidden = false; }
  function hideX() { clearTimeout(xTimer); xTimer = setTimeout(() => { ex.hidden = true; ex.e = ex.w = null; }, 220); }
  function pickEdge(e, w) { for (const p of svg.querySelectorAll(".w.esel")) p.classList.remove("esel"); selEdge = e; w?.classList.add("esel"); el.focus({ preventScroll: true }); }
  function dropEdge(e) { closePop(); ex.hidden = true; selEdge = null; if (ctx.unlink) ctx.unlink(e); else if (e.kind === "chain") { ctx.link(e.a.i, e.b.i, { ab: null, ba: null }); ctx.redraw(); } }
  function popEdge(e, x, y) {
    closePop(true); ctx.afterLink = { from: e.from, to: e.to }; const A = e.a, B = e.b, pab = chainOf(A.x, B.x)?.prob ?? null, pba = chainOf(B.x, A.x)?.prob ?? null, dir = pab != null && pba != null ? "both" : pab != null ? "ab" : "ba";
    const num = (v, set) => h("label", { class: "pp", title: "숫자 또는 수식 (예: aff_히나 / 3)" }, h("input", { type: "text", value: v ?? 100, onchange: (ev) => set(ev.target.value) }), isNaN(Number(v ?? 100)) ? "" : "%");
    const save = (ab, ba) => { ctx.link(A.i, B.i, { ab, ba }); ctx.afterLink = { from: e.from, to: e.to }; ctx.redraw(); };
    const opt = (d, label, t) => h("button", { class: dir === d ? "on" : "", title: t, onclick: () => save(d === "ba" ? null : pab ?? pba ?? 100, d === "ab" ? null : pba ?? pab ?? 100) }, label);
    pop = h("div", { class: "epop" + (ctx.afterLink ? " still" : ""), role: "dialog", "aria-label": "연쇄 옵션", onclick: (ev) => ev.stopPropagation(), onpointerdown: (ev) => ev.stopPropagation() },
      h("div", { class: "seg" }, opt("ab", `${A.name} → ${B.name}`, "앞이 켜지면 뒤도 켠다"), opt("ba", "←", `${B.name}이(가) 켜지면 ${A.name}도`), opt("both", "⇄ 쌍방", "어느 쪽이 켜져도 다른 쪽을 켠다")),
      h("div", { class: "row2" }, dir !== "ba" ? h("span", { class: "mu" }, "→ 확률", num(pab, (v) => save(v, pba))) : null, dir !== "ab" ? h("span", { class: "mu" }, "← 확률", num(pba, (v) => save(pab, v))) : null, h("button", { class: "b flat bad", onclick: () => { ctx.link(A.i, B.i, { ab: null, ba: null }); ctx.redraw(); } }, "끊기")),
      dir !== "ba" ? h("label", { class: "pk dly", title: "앞 노드가 켜지고 몇 턴 뒤에 켤까요 (0이면 바로)" }, "⏳ 몇 턴 뒤", h("input", { type: "number", min: 0, value: chainOf(A.x, B.x)?.delay ?? 0, onchange: (ev) => ctx.act("delay", { a: keyOfNode(A), b: keyOfNode(B), n: +ev.target.value || 0 }) }), h("span", { class: "mu small" }, "0이면 바로")) : null,
      pickRow(dir === "ba" ? B : A));
    pop.style.left = x * vp.z + vp.x + "px"; pop.style.top = y * vp.z + vp.y + "px"; el.append(pop);
  }
  el.addEventListener("pointerdown", (ev) => { closePop(); if (!ev.target.closest?.(".hit")) { selEdge = null; for (const p of svg.querySelectorAll(".w.esel")) p.classList.remove("esel"); } });
  // ---- 자유 배치 ----
  // 처음엔 흐름 배치로 그린 뒤 위치를 재서 저장하고, 그 뒤로는 저장한 자리(부모 상자 기준)에 그린다.
  const L = ppl ? structuredClone(ctx.layout ?? {}) : ctx.layout ?? {}, kids = (box) => [...box.querySelectorAll("[data-key]")].filter((x) => x.parentElement.closest("[data-box]") === (box === inner ? null : box) && x !== box);
  const parentKey = (x) => x.parentElement.closest("[data-box]")?.dataset.key ?? "";
  function freeLayout() {
    const all = [...inner.querySelectorAll("[data-key]")], auto = autoLayout(M, fold); let changed = false;
    inner.classList.add("free");
    for (const [k, v] of Object.entries(L)) if (v?.p?.startsWith("L:")) { const b = L[v.p]; if (b) { v.x += b.x; v.y += b.y; } v.p = ""; changed = true; }
    for (const x of all) { const k = x.dataset.key, p = parentKey(x); let v = L[k];
      if (!v || v.p !== p) { // 처음이거나 다른 상자로 옮겨졌으면: 처음 배치 자리, 없으면 그 상자 맨 아래 빈칸
        const a = auto[k]; if (a && a.p === p && !v) v = { ...a };
        else { const sib = kids(x.parentElement.closest("[data-box]") ?? inner).filter((y) => y !== x).map((y) => L[y.dataset.key]).filter((q) => q && q.p === p); v = { x: GRID, y: snap(Math.max(GRID * 2, ...sib.map((q) => q.y + q.h + GRID))), w: v?.w ?? a?.w ?? 9 * GRID, h: v?.h ?? a?.h ?? 3 * GRID }; }
        v.p = p; L[k] = v; changed = true; }
      x.style.left = v.x + "px"; x.style.top = v.y + "px"; x.style.width = (x.classList.contains("pkb") ? Math.max(v.w, 260) : v.w) + "px"; if (x.classList.contains("ln2") || x.classList.contains("sysn") || x.classList.contains("pkb")) { x.style.height = "auto"; x.style.minHeight = v.h + "px"; } else x.style.height = x.classList.contains("shut") ? 2 * GRID + "px" : v.h + "px"; }
    // 2) 상자 안에서 겹친 것은 밀어내고(방금 옮긴 것은 그대로), 상자는 안에 든 것이 다 들어가게 늘린다 (안쪽 상자부터)
    const fixed = ctx.fixed ?? [], sizeOf = (c) => { const q = L[c.dataset.key]; return { key: c.dataset.key, x: q.x, y: q.y, w: c.offsetWidth || q.w, h: c.offsetHeight || q.h }; };
    const moved = ctx.moved ?? [];
    // 인물에 붙은 노드: 같은 상자 안 인물의 오른쪽에 위에서부터 붙인다. 겹침 풀기에서는 인물+붙은 것을 한 덩어리로 본다
    const docksOf = (box, pe) => kids(box).filter((c) => c.dataset.dock && c.dataset.dock === pe.dataset.person);
    const isDocked = (box, c) => !!c.dataset.dock && kids(box).some((p) => p.dataset.person === c.dataset.dock);
    const dockIn = (box) => { for (const pe of kids(box).filter((c) => c.dataset.person)) { const pv = L[pe.dataset.key]; if (!pv) continue; let y = pv.y;
      for (const d of docksOf(box, pe)) { const dv = (L[d.dataset.key] ??= { w: 8 * GRID, h: 3 * GRID }), nx = pv.x + (pe.offsetWidth || pv.w); if (dv.x !== nx || dv.y !== y || dv.p !== pv.p) { dv.x = nx; dv.y = y; dv.p = pv.p; changed = true; } d.style.left = dv.x + "px"; d.style.top = dv.y + "px"; y += (d.offsetHeight || dv.h) + 4; } } };
    const sizeOf0 = sizeOf;
    const sizeOfB = (box) => (c) => { const z = sizeOf0(c); if (!c.dataset.person) return z; const ds = docksOf(box, c); if (!ds.length) return z; return { ...z, w: z.w + Math.max(...ds.map((d) => d.offsetWidth || L[d.dataset.key]?.w || 0)), h: Math.max(z.h, ds.reduce((t, d) => t + (d.offsetHeight || L[d.dataset.key]?.h || 0) + 4, 0)) }; };
    const settle = (box, dir) => { dockIn(box); settle0(box, dir); dockIn(box); };
    const settle0 = (box, dir) => { const sizeOf = sizeOfB(box); const cs = kids(box).filter((c) => L[c.dataset.key] && !c.classList.contains("ghost") && !isDocked(box, c)), mine = cs.filter((c) => moved.includes(c.dataset.key)).map((c) => c.dataset.key), mv = mine.length ? placeFree(cs.map(sizeOf), mine, { minY: box === inner ? 0 : GRID * 2 }) : resolveOverlaps(cs.map(sizeOf), fixed, dir);
      for (const c of cs) { const m = mv[c.dataset.key]; if (!m) continue; Object.assign(L[c.dataset.key], m); c.style.left = m.x + "px"; c.style.top = m.y + "px"; changed = true; } };
    for (const b of [...inner.querySelectorAll("[data-box]")].reverse()) { if (!b.classList.contains("shut")) settle(b, "y"); if (b.classList.contains("shut")) continue; const v = L[b.dataset.key]; let mw = 0, mh = 0; for (const c of kids(b)) { const q = L[c.dataset.key]; if (!q) continue; mw = Math.max(mw, q.x + (c.offsetWidth || q.w) + GRID / 2); mh = Math.max(mh, q.y + (c.offsetHeight || q.h) + GRID / 2); } if (mw > v.w || mh > v.h) { v.w = Math.max(v.w, snap(mw + GRID / 2)); v.h = Math.max(v.h, snap(mh + GRID / 2)); b.style.width = v.w + "px"; b.style.height = v.h + "px"; changed = true; } }
    settle(inner, "x"); ctx.fixed = null; ctx.moved = null;
    if (ctx.pack) { ctx.pack = false; packAll(); return freeLayout(); } // 한 화면 배치 뒤 자리만 다시 입힌다
    if (changed) ctx.saveLayout?.();
    // ---- 한 화면 배치 (예제를 열 때) ----
    // 그려진 실제 크기를 재서, 상자 안은 순서대로 빈틈없이 쌓고(스카이라인) 상자마다 가로세로 비율을 고르며,
    // 판 전체는 지도 창 비율에 맞춰 '전체 보기' 한 번에 다 들어오게 한다. 인물+붙은 노드는 한 덩어리.
    function packAll() {
      const gap = GRID + 4, HEAD = 2 * GRID, PAD = GRID + 2, NW = 11 * GRID, r = el.getBoundingClientRect(), VW = Math.max(300, r.width - 20), VH = Math.max(200, r.height - 20 - FIT_T - FIT_B);
      const itemOf = (box, c) => { if (c.dataset.box !== undefined && !c.classList.contains("shut")) return { key: c.dataset.key, box: true, kids: kids(c).filter((x) => L[x.dataset.key] && !x.classList.contains("ghost") && !isDocked(c, x)).map((x) => itemOf(c, x)) };
        const ds = c.dataset.person ? docksOf(box, c) : []; return { key: c.dataset.key, w: c.offsetWidth + (ds.length ? Math.max(...ds.map((d) => d.offsetWidth)) : 0), h: Math.max(c.offsetHeight, ds.reduce((t, d) => t + d.offsetHeight + 4, 0)) }; };
      const sky = (items, W) => { let segs = [{ x: 0, w: 1e9, y: 0 }], R = 0, H = 0; const pos = [];
        for (const it of items) { let best = null;
          for (const s of segs) { const x = s.x; if (x > 0 && x + it.w > W) continue; let y = 0; for (const t of segs) if (t.x < x + it.w && t.x + t.w > x) y = Math.max(y, t.y); if (!best || y < best.y || (y === best.y && x < best.x)) best = { x, y }; }
          pos.push(best); const x0 = best.x, x1 = x0 + it.w + gap, nx = [];
          for (const t of segs) { if (t.x + t.w <= x0 || t.x >= x1) { nx.push(t); continue; } if (t.x < x0) nx.push({ x: t.x, w: x0 - t.x, y: t.y }); if (t.x + t.w > x1) nx.push({ x: x1, w: t.x + t.w - x1, y: t.y }); }
          nx.push({ x: x0, w: x1 - x0, y: best.y + it.h + gap }); segs = nx.sort((a, b) => a.x - b.x); R = Math.max(R, x0 + it.w); H = Math.max(H, best.y + it.h); }
        return { pos, w: R, h: H }; };
      const shape = (it, A) => { if (!it.box) return it; const ks = it.kids.map((k) => shape(k, A)), mw = Math.max(NW, ...ks.map((k) => k.w)); let best = null;
        for (let n = 1; n <= 10; n++) { const s = sky(ks, Math.max(mw, n * (NW + gap) - gap)), w = s.w + 2 * PAD, hh = s.h + HEAD + PAD, sc = Math.max(w, hh * A); if (!best || sc < best.sc) best = { sc, s, w, hh }; }
        return { ...it, ks, s: best.s, w: Math.max(NW + 2 * PAD, best.w), h: best.hh }; };
      const top = kids(inner).filter((x) => L[x.dataset.key] && !x.classList.contains("ghost") && !isDocked(inner, x)).map((x) => itemOf(inner, x));
      let best = null;
      for (const A of [0.8, 1.2, 1.7, 2.4, 3.4]) { const ks0 = top.map((t) => shape(t, A)), area = ks0.reduce((t, k) => t + (k.w + gap) * (k.h + gap), 0), mw = Math.max(...ks0.map((k) => k.w));
        for (const ks of [ks0, [...ks0].sort((a, b) => b.h - a.h)]) for (let f = 0.6; f <= 1.8; f += 0.05) { const W = Math.max(mw, Math.sqrt(area * VW / VH) * f), s = sky(ks, W), z = Math.min(VW / (s.w + GRID), VH / (s.h + GRID)); if (!best || z > best.z) best = { z, ks, s }; } }
      if (!best) return;
      const put = (ks, s, ox, oy) => ks.forEach((k, i) => { const v = L[k.key]; if (!v) return; v.x = ox + s.pos[i].x; v.y = oy + s.pos[i].y; if (k.box) { v.w = k.w; v.h = k.h; put(k.ks, k.s, PAD, HEAD); } });
      put(best.ks, best.s, GRID, GRID);
      for (const x of inner.querySelectorAll("[data-key]")) { const v = L[x.dataset.key]; if (!v) continue; x.style.left = v.x + "px"; x.style.top = v.y + "px"; if (x.dataset.box !== undefined) { x.style.width = (x.classList.contains("pkb") ? Math.max(v.w, 260) : v.w) + "px"; x.style.height = x.classList.contains("pkb") ? "auto" : v.h + "px"; if (x.classList.contains("pkb")) x.style.minHeight = v.h + "px"; } }
      ctx.saveLayout?.(); ctx.packed = true;
    }
  }
  // 끌기·크기: 노드는 몸통, 상자는 머리(폴더 머리·열 제목), 크기는 오른쪽 아래 모서리
  inner.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest(".pt")) return; const rz = e.target.closest(".rz");
    if (e.target.closest(".fold")) return; if (ppl) { if (e.target.closest(".nd[data-key]")) e.stopPropagation(); return; } const it = rz ? rz.parentElement : e.target.closest(".nd[data-key]") ?? e.target.closest(".fh,.lane>h3")?.closest("[data-key]"); if (!it || it.classList.contains("ghost")) return;
    e.stopPropagation(); closePop(); const k = it.dataset.key, v = L[k]; if (!v) return; const sx = e.clientX, sy = e.clientY, o = { ...v }; let moved = false;
    // 고른 것 중 하나를 끌면 고른 것 전부를 같이 옮긴다 (각자 자기 상자 안에서, 상자는 안 바꾼다)
    const group = !rz && picked.has(k) && picked.size > 1 ? [...picked].filter((q) => q !== k && L[q]).map((q) => ({ q, el: inner.querySelector(`[data-key="${CSS.escape(q)}"]`), o: { ...L[q] } })).filter((g) => g.el) : [];
    // 인물을 끌면 붙은 노드도 같이 / 붙일 수 있는 노드를 인물 옆에 놓으면 착 붙는다
    const pbox = it.parentElement.closest("[data-box]") ?? inner, docks = !rz && it.dataset.person ? kids(pbox).filter((c) => c.dataset.dock === it.dataset.person && L[c.dataset.key]).map((c) => ({ q: c.dataset.key, el: c, o: { ...L[c.dataset.key] } })) : [];
    const canDock = !rz && !group.length && it.dataset.att === "1";
    const move = (ev) => { const dx = (ev.clientX - sx) / vp.z, dy = (ev.clientY - sy) / vp.z; if (!moved && Math.hypot(dx, dy) < 4) return; moved = true; el.classList.add("dragging"); it.classList.add("moving");
      if (rz) { const minW = it.dataset.box ? 180 : 120, minH = it.dataset.box ? 88 : 40; v.w = Math.max(minW, snap(o.w + dx)); v.h = Math.max(minH, snap(o.h + dy)); it.style.width = v.w + "px"; it.style.height = v.h + "px"; }
      else { v.x = snap(o.x + dx); v.y = snap(o.y + dy); it.style.left = v.x + "px"; it.style.top = v.y + "px"; if (canDock) dockHint(personNear(ev.clientX, ev.clientY, it)); if (!group.length) dropAt(ev, it); for (const g of docks) { const w = L[g.q]; w.x = snap(g.o.x + dx); w.y = snap(g.o.y + dy); g.el.style.left = w.x + "px"; g.el.style.top = w.y + "px"; } for (const g of group) { const w = L[g.q]; w.x = snap(g.o.x + dx); w.y = snap(g.o.y + dy); g.el.style.left = w.x + "px"; g.el.style.top = w.y + "px"; } }
      wire(); };
    const up = (ev) => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); it.classList.remove("moving"); for (const d of inner.querySelectorAll(".dropin")) d.classList.remove("dropin"); setTimeout(() => el.classList.remove("dragging"));
      dockHint(null); if (!moved) return;
      if (canDock) { const pe = personNear(ev.clientX, ev.clientY, it); if (pe && pe.dataset.person !== it.dataset.dock) { ctx.moved = [k]; return ctx.act("attach", { key: k, person: pe.dataset.key }); } if (!pe && it.dataset.dock) { ctx.moved = [k]; ctx.saveLayout?.(); return ctx.act("detach", { key: k }); } if (pe) { freeLayout(); wire(); return; } }
      const tgt = rz || group.length ? null : dropAt(ev, it), cur = it.parentElement.closest("[data-box]");
      const lore = k.startsWith("n:") || k.startsWith("f:"), out = lore && !rz && !group.length && !tgt && cur?.dataset.box === "folder";
      if ((tgt && tgt !== cur) || out) { // 다른 상자로(또는 폴더 밖 판으로): 놓은 자리를 새 기준으로 바꾸고, 로어북이면 실제 폴더도 옮긴다
        const r = it.getBoundingClientRect(), pb = (tgt ?? inner).getBoundingClientRect(); v.x = Math.max(0, snap((r.left - pb.left) / vp.z)); v.y = Math.max(tgt ? GRID : 0, snap((r.top - pb.top) / vp.z)); v.p = tgt ? tgt.dataset.key : "";
        if (!tgt) { const fid = null, n = M.nodes.find((x) => keyOfNode(x) === k), f = [...M.folders.values()].find((x) => "f:" + x.fid === k); ctx.moved = [k]; ctx.saveLayout?.(); if (n || f) return ctx.reparent?.(n ? n.i : f.i, fid); }
        const fid = tgt.dataset.key.startsWith("f:") ? tgt.dataset.key.slice(2) : null, n = M.nodes.find((x) => keyOfNode(x) === k), f = [...M.folders.values()].find((x) => "f:" + x.fid === k);
        ctx.moved = [k]; ctx.saveLayout?.(); if (n || f) return ctx.reparent?.(n ? n.i : f.i, fid);
      }
      if (rz) ctx.fixed = [k]; else ctx.moved = [k, ...group.map((g) => g.q)]; ctx.saveLayout?.(); const was = shot(inner); freeLayout(); wire(); settle(inner, was, wire); }; // 크기를 키웠으면 주변이 비키고, 옮겼으면 옮긴 것이 빈칸으로
    addEventListener("pointermove", move); addEventListener("pointerup", up);
  });
  // 인물 노드 찾기: 포인터가 인물 노드 위이거나 그 오른쪽 옆(붙은 노드 자리)이면 그 인물
  function personNear(cx, cy, self = null) { const pad = 72 * vp.z; for (const pe of inner.querySelectorAll(".nd[data-person]")) { if (pe === self) continue; const r = pe.getBoundingClientRect(); if (cx >= r.left && cx <= r.right + pad && cy >= r.top - 8 && cy <= r.bottom + 8 + (pe.dataset.person ? inner.querySelectorAll(`[data-dock="${CSS.escape(pe.dataset.person)}"]`).length * 60 * vp.z : 0)) return pe; } return null; }
  function dockHint(pe) { for (const d of inner.querySelectorAll(".dockin")) d.classList.remove("dockin"); pe?.classList.add("dockin"); }
  // 놓을 수 있는 상자: 로어북·폴더 → 세계 열이나 폴더(자기 안 빼고), 나머지 → 원래 열
  function dropAt(ev, it) {
    for (const d of inner.querySelectorAll(".dropin")) d.classList.remove("dropin");
    const k = it.dataset.key, lore = k.startsWith("n:") || k.startsWith("f:"); if (!lore) return null;
    it.style.pointerEvents = "none"; const under = document.elementFromPoint(ev.clientX, ev.clientY); it.style.pointerEvents = "";
    let b = under?.closest('[data-box="folder"]'); while (b && (b === it || it.contains(b))) b = b.parentElement?.closest('[data-box="folder"]');
    if (b?.classList.contains("shut")) b = null; if (b) b.classList.add("dropin"); return b ?? null;
  }
  // ---- 색 고르기 ----
  const SW = ["#8b5cf6", "#6d8cff", "#4fb3e8", "#3fbf9b", "#8ccf5a", "#f2c14e", "#f08a5d", "#ef6f8a", "#d36bd6", "#9aa0b4"];
  function colorPop(cx, cy, keys) {
    closePop(); const r = el.getBoundingClientRect(), set = (c) => { closePop(); ctx.act("color", { keys, color: c }); };
    const nodes = keys.some((q) => !q.startsWith("f:"));
    pop = h("div", { class: "epop cpop", role: "dialog", "aria-label": "색", onclick: (e) => e.stopPropagation(), onpointerdown: (e) => e.stopPropagation() },
      h("div", { class: "sws" }, SW.map((c) => h("button", { class: "sw", style: `--c:${c}`, "aria-label": c, onclick: () => set(c) })), h("label", { class: "sw custom", title: "직접 고르기" }, h("input", { type: "color", value: "#8b5cf6", onchange: (e) => set(e.target.value) }))),
      h("button", { class: "b flat", onclick: () => set(null) }, nodes ? "그룹 색 따르기" : "기본 색"));
    pop.style.left = cx - r.left + "px"; pop.style.top = cy - r.top + "px"; pop.style.transform = "translate(-10%, 8px)"; el.append(pop);
  }
  // ---- 우클릭 메뉴 ----
  const at = (cx, cy) => { const box = (document.elementFromPoint(cx, cy)?.closest("[data-box]")) ?? null, r = (box ?? inner).getBoundingClientRect(); return { p: box?.dataset.key ?? "", x: snap((cx - r.left) / vp.z - GRID), y: snap((cy - r.top) / vp.z - GRID / 2) }; };
  const NK = [["person", "인물"], ["setting", "설정"], ["place", "장소"], ["system", "시스템"]], GK = [["group", "그룹"], ["aff", "소속 그룹"], ["setting", "설정 그룹"], ["system", "시스템 그룹"], ["region", "지역 그룹"]];
  // 세계관 노드: 고른 세계관의 노드는 바로, 다른 세계관 노드는 '다른 세계관에서 가져오기'로
  const wItem = (w, t, here) => ({ t: `${t.name}${t.base.startsWith("g:") ? " (그룹)" : ""}`, icon: t.base.startsWith("g:") ? "folder" : "plus", on: () => ctx.act("wnode", { ref: w.id + "." + t.id, at: here }) });
  const wList = (w, here) => w.nodes.map((t) => wItem(w, t, here));
  function worldItems(cx, cy, here, lite = false) {
    const mine = new Set(ctx.worlds ?? []), my = WORLDS.filter((w) => mine.has(w.id)), rest = WORLDS.filter((w) => !mine.has(w.id));
    return ["-", ...my.map((w) => ({ t: `${w.name} 노드…`, icon: "plus", sub: () => wList(w, here) })),
      { t: my.length ? "다른 세계관에서 가져오기…" : "세계관 노드…", icon: "plus", sub: () => (my.length ? rest : WORLDS).map((w) => ({ t: `${w.name} — ${w.desc}`, sub: () => wList(w, here) })) },
      ...(lite ? ["-"] : [{ t: `세계관 고르기 (${my.map((w) => w.name).join("·") || "안 고름"})`, sub: () => WORLDS.map((w) => ({ t: `${mine.has(w.id) ? "✓ " : ""}${w.name} (${w.axis === "era" ? "시대" : "장르"})`, on: () => ctx.act("worldpick", { id: w.id }) })) },
      { t: "세계관 세트 깔기…", icon: "folder", on: () => ctx.act("worldset", { at: here }) }])];
  }
  const groupList = () => GK.map(([g, t]) => ({ t: t + "으로 묶기", icon: "folder", on: () => ctx.act("group", { keys: [...picked], kind: g }) }));
  el.addEventListener("contextmenu", (e) => {
    e.preventDefault(); e.stopPropagation(); closePop(); const cx = e.clientX, cy = e.clientY;
    const nd = e.target.closest(".nd[data-key]:not(.ghost)"), bx = !nd && e.target.closest("[data-box]"), k = nd?.dataset.key ?? (bx?.dataset.box === "folder" ? bx.dataset.key : null);
    if (k && !picked.has(k)) setPick([k]);
    const lore = [...picked].filter((q) => q.startsWith("n:") || q.startsWith("f:"));
    const allPicked = [...picked].filter((q) => !q.startsWith("L:"));
    if (allPicked.length > 1 && lore.length <= 1) return ctx.menu(cx, cy, [{ t: "색 바꾸기…", icon: "brush", on: () => colorPop(cx, cy, allPicked) }]);
    const pp = lore.map((q) => M.nodes.find((x) => keyOfNode(x) === q)).filter((x) => x?.kind === "person"), relItem = lore.length === 2 && pp.length === 2 ? [{ t: `${pp[0].name} ↔ ${pp[1].name} 관계 만들기`, icon: "plus", on: () => ctx.act("relation", { a: lore[0], b: lore[1] }) }, "-"] : [];
    if (lore.length > 1) return ctx.menu(cx, cy, [...relItem, { t: `${lore.length}개를 그룹으로 묶기…`, icon: "folder", sub: groupList }, { t: "색 바꾸기…", icon: "brush", on: () => colorPop(cx, cy, allPicked) }, "-", ...NK.map(([n, t]) => ({ t: `종류를 ${t}(으)로`, on: () => ctx.act("kind", { keys: lore, kind: n }) })), "-", { t: "켜기", on: () => ctx.act("enable", { keys: lore, on: true }) }, { t: "끄기", on: () => ctx.act("enable", { keys: lore, on: false }) }, "-", { t: `${lore.length}개 지우기`, icon: "trash", bad: true, on: () => ctx.act("remove", { keys: lore }) }]);
    const here = at(cx, cy), inGroup = here.p.startsWith("f:") ? M.folders.get(here.p) ?? [...M.folders.values()].find((f) => "f:" + f.fid === here.p) : null;
    const make = [...NK.map(([n, t]) => ({ t: `${t} 노드 만들기`, icon: "plus", on: () => ctx.act("node", { kind: n, at: here }) })), ...worldItems(cx, cy, here), "-", ...GK.map(([g, t]) => ({ t: `${t} 만들기`, icon: "folder", on: () => ctx.act("newgroup", { kind: g, at: here }) }))];
    if (nd && k?.startsWith("g:")) { const f = M.folders.get(k.slice(2)), n = f?.kids.find((x) => x.gdesc); if (n) return ctx.menu(cx, cy, [{ t: n.region ? "지역 설명 고치기" : "장소 설명 고치기", icon: "edit", on: () => ctx.pick(n) }, { t: "색 바꾸기…", icon: "brush", on: () => colorPop(cx, cy, [k]) }]); }
    if (nd && k?.startsWith("n:")) { const n = M.nodes.find((x) => keyOfNode(x) === k); const plinks = new Set(n.x.extentions?.da_place?.links ?? []), placeItem = n.kind === "place" && M.folders.size ? [{ t: "그룹에 연결 (소속)…", icon: "folder", sub: () => [...M.folders.values()].map((f) => ({ t: (plinks.has(f.fid) ? "✓ " : "") + f.name, on: () => ctx.act("placelink", { key: k, fid: f.fid }) })) }] : [];
      const others = n.kind === "person" ? M.nodes.filter((x) => x.kind === "person" && x !== n) : [], relMenu = others.length ? [{ t: "관계 만들기…", icon: "plus", sub: () => others.map((x) => ({ t: x.name || "이름 없음", on: () => ctx.act("relation", { a: k, b: keyOfNode(x) }) })) }] : [];
      return ctx.menu(cx, cy, [{ t: "열기", icon: "edit", on: () => ctx.pick(n) }, ...relMenu, ...placeItem, { t: "이름 바꾸기", on: () => ctx.act("rename", { key: k }) }, { t: "색 바꾸기…", icon: "brush", on: () => colorPop(cx, cy, [k]) }, { t: "복제", icon: "copy", on: () => ctx.act("dup", { key: k }) }, { t: "기믹 (판정·피로도·시간대·단계 공개…)", icon: "bolt", sub: () => [{ t: "판정 (주사위)…", on: () => ctx.act("check", { key: k }) }, { t: "반복 피로도…", on: () => ctx.act("fatigue", { key: k }) }, { t: "시간대에만 켜기…", on: () => ctx.act("timewin", { key: k }) }, { t: "단계적 공개…", on: () => ctx.act("reveal", { key: k }) }, n.kind === "place" ? { t: "이어진 장소…", on: () => ctx.act("links", { key: k }) } : null] }, { t: `확률… (${n.rule?.prob ?? 100}${isNaN(Number(n.rule?.prob ?? 100)) ? "" : "%"})`, on: () => ctx.act("prob", { key: k }) }, n.kind === "person" || n.x.extentions?.da_aff ? { t: n.aff ? `호감도: $${n.aff.var}…` : "호감도: 꺼짐…", sub: () => [{ t: "이 인물 이름으로 ($aff_이름)", on: () => ctx.act("affmode", { key: k, mode: "name" }) }, { t: "봇 본인 (HUD와 같은 $aff)", on: () => ctx.act("affmode", { key: k, mode: "self" }) }, { t: "끄기", on: () => ctx.act("affmode", { key: k, mode: "off" }) }] } : null, "-", ...NK.filter(([q]) => q !== n.kind).map(([q, t]) => ({ t: `종류를 ${t}(으)로`, on: () => ctx.act("kind", { keys: [k], kind: q }) })), "-", { t: n.state === "off" ? "켜기" : "끄기", on: () => ctx.act("enable", { keys: [k], on: n.state === "off" }) }, n.parent && M.folders.has(n.parent) ? { t: "그룹에서 빼기", on: () => ctx.act("out", { key: k }) } : null, "-", { t: "지우기", icon: "trash", bad: true, on: () => ctx.act("remove", { keys: [k] }) }]); }
    if (nd && k?.startsWith("b:")) { const n = M.blocks.find((x) => x.id === k); const ids = [...picked].filter((q) => q.startsWith("b:")).map((q) => q.slice(2)); if (ids.length > 1) return ctx.menu(cx, cy, [{ t: `블럭 ${ids.length}개 지우기`, icon: "trash", bad: true, on: () => ctx.act("blk:remove", { ids }) }]); return blockMenu(cx, cy, n); }
    if (nd && k?.startsWith("t:")) { const n = M.toggles.find((x) => x.id === k); return ctx.menu(cx, cy, [{ t: "열기", icon: "edit", on: () => ctx.pick(n) }, ...(n.tg.pack ? [{ t: `꾸러미 '${PACK_NAME[n.tg.pack] ?? n.tg.pack}' 고치기…`, on: () => ctx.act("blk:packedit", { pack: n.tg.pack }) }, { t: "꾸러미 통째로 지우기", icon: "trash", bad: true, on: () => ctx.act("blk:packremove", { pack: n.tg.pack }) }] : [{ t: "토글 지우기", icon: "trash", bad: true, on: () => ctx.act("blk:tremove", { key: n.key }) }])]); }
    const sy = e.target.closest(".sysn .sec[data-when]"); if (sy) { const w = sy.dataset.when; return ctx.menu(cx, cy, [{ t: "여기에 블럭 만들기", icon: "plus", on: () => ctx.act("blk:new", { part: { when: w === "tag" ? { t: "tag", name: "" } : { t: w } } }) }, "-", { t: "토글 만들기…", on: () => ctx.act("blk:tnew", { kind: "check" }) }]); }
    const rw = e.target.closest(".rowb[data-id^='b:']"); if (rw) { const n = M.blocks.find((x) => x.id === rw.dataset.id); if (n) return blockMenu(cx, cy, n); }
    if (nd) return ctx.menu(cx, cy, [{ t: "색 바꾸기…", icon: "brush", on: () => colorPop(cx, cy, [k]) }]); // 꾸미기·동작·변수 노드
    if (k) { const f = [...M.folders.values()].find((x) => "f:" + x.fid === k); return ctx.menu(cx, cy, [...NK.map(([n, t]) => ({ t: `여기에 ${t} 노드`, icon: "plus", on: () => ctx.act("node", { kind: n, at: here }) })), ...worldItems(cx, cy, here, true), { t: "여기에 하위 그룹…", icon: "folder", sub: () => GK.map(([g, t]) => ({ t: t + " 만들기", icon: "folder", on: () => ctx.act("newgroup", { kind: g, at: here }) })) }, "-", { t: "이름 바꾸기", on: () => ctx.act("rename", { key: k }) }, { t: "색 바꾸기…", icon: "brush", on: () => colorPop(cx, cy, [k]) }, f.kind === "aff" ? { t: "하위 소속 고르기…", icon: "folder", on: () => ctx.act("affpick", { key: k }) } : null, f.kind !== "aff" && f.x.extentions?.da_folder ? { t: f.x.extentions.da_folder.deck ? "이벤트 덱 설정…" : "이벤트 덱으로…", icon: "book", on: () => ctx.act("deck", { key: k }) } : null, ...GK.filter(([g]) => g !== f.kind).map(([g, t]) => ({ t: `${t}(으)로 바꾸기`, on: () => ctx.act("gkind", { key: k, kind: g }) })), { t: fold.has(f.id) ? "펼치기" : "접기", on: () => { fold.has(f.id) ? fold.delete(f.id) : fold.add(f.id); ctx.redraw(); } }, "-", { t: "그룹 풀기 (안의 것은 남김)", on: () => ctx.act("ungroup", { key: k }) }, { t: "그룹과 안의 것 모두 지우기", icon: "trash", bad: true, on: () => ctx.act("remove", { keys: [k], withKids: true }) }]); }
    ctx.menu(cx, cy, [...make, "-", { t: "게이지 만들기 (턴마다 바뀌는 변수)…", icon: "var", on: () => ctx.act("gauge", { at: here }) }, { t: "상태 흐름 만들기 (단계·날씨·분위기)…", icon: "flow", on: () => ctx.act("flow", { at: here }) }, { t: "시계 만들기…", on: () => ctx.act("clock", { at: here }) }, { t: "업적 만들기…", on: () => ctx.act("achieve", { at: here }) }, { t: "엔딩 만들기…", on: () => ctx.act("ending", { at: here }) }, "-", { t: "전체 보기", on: fit }]);
  });
  el.addEventListener("keydown", (e) => { if (e.target.closest("input,textarea,select")) return;
    if ((e.key === "Delete" || e.key === "Backspace") && selEdge) { e.preventDefault(); return dropEdge(selEdge); }
    if (e.key === "Escape" && selEdge) { selEdge = null; for (const p of svg.querySelectorAll(".w.esel")) p.classList.remove("esel"); }
    const lore = [...picked].filter((q) => q.startsWith("n:") || q.startsWith("f:")), blks = [...picked, ...(sel?.startsWith("b:") && !picked.size ? [sel] : [])].filter((q) => q.startsWith("b:")).map((q) => q.slice(2));
    if ((e.key === "Delete" || e.key === "Backspace") && blks.length && !lore.length) { e.preventDefault(); return ctx.act("blk:remove", { ids: blks }); }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "c" && blks.length && !lore.length) { e.preventDefault(); return ctx.act("blk:copy", { ids: blks }); }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "v") { e.preventDefault(); return ctx.act("blk:paste", {}); }
    if ((e.key === "Delete" || e.key === "Backspace") && lore.length) { e.preventDefault(); ctx.act("remove", { keys: lore }); }
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "g" && lore.length) { e.preventDefault(); const r = pbar.getBoundingClientRect(); groupMenu(r.left + 40, r.bottom + 4); }
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a") { e.preventDefault(); setPick([...inner.querySelectorAll('[data-key^="n:"],[data-key^="f:"]')].map((x) => x.dataset.key)); }
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d" && lore.length) { e.preventDefault(); ctx.act("dupmany", { keys: lore }); }
    else if (e.key === "Escape" && PV?.on()) { e.preventDefault(); PV.shut(); }
    else if (e.key === "Escape" && picked.size) { e.preventDefault(); setPick([]); }
    else if (e.key.startsWith("Arrow") && !ppl && lore.length && !e.metaKey && !e.ctrlKey) { e.preventDefault(); const st = GRID * (e.shiftKey ? 4 : 1), dx = e.key === "ArrowLeft" ? -st : e.key === "ArrowRight" ? st : 0, dy = e.key === "ArrowUp" ? -st : e.key === "ArrowDown" ? st : 0;
      for (const q of lore) { const v = L[q], x = inner.querySelector(`[data-key="${CSS.escape(q)}"]`); if (!v || !x) continue; v.x = Math.max(0, v.x + dx); v.y = Math.max(GRID, v.y + dy); x.style.left = v.x + "px"; x.style.top = v.y + "px"; }
      ctx.moved = lore; ctx.saveLayout?.(); freeLayout(); wire(); } });
  el.addEventListener("pointerdown", () => el.focus({ preventScroll: true }));
  el.cleanup = () => { removeEventListener("keydown", onKey); removeEventListener("keyup", onKey); };
  setTimeout(bar);
  // 크기 손잡이
  for (const x of inner.querySelectorAll("[data-key]")) if (!x.classList.contains("ghost") && !x.classList.contains("shut")) x.append(h("span", { class: "rz", "aria-hidden": "true" }));
  el.addEventListener("click", (e) => { if (el.classList.contains("dragging")) { e.stopPropagation(); e.preventDefault(); } }, true);
  // 방금 만들거나 고른 블럭이 화면 밖이면 그쪽으로 옮겨 보여 준다
  const reveal = (key) => { const x = key && inner.querySelector(`[data-key="${CSS.escape(key)}"]`); if (!x) return; const r = el.getBoundingClientRect(), q = x.getBoundingClientRect(), pad = 30; if (q.left >= r.left + pad && q.right <= r.right - pad && q.top >= r.top + pad && q.bottom <= r.bottom - pad) return; vp.x += r.left + r.width / 2 - (q.left + q.width / 2); vp.y += r.top + Math.min(r.height / 2, q.height / 2 + 80) - (q.top + q.height / 2) + (q.height > r.height - 2 * pad ? 0 : 0); apply(); };
  // 안내(튜토리얼)에서 한 곳을 보여 줄 때: 그것이 지도 창에 다 들어오게 확대(최대 100%)한 뒤 가운데로
  const zoomTo = (key) => { const x = inner.querySelector(`[data-key="${CSS.escape(key)}"]`); if (!x) return; const r = el.getBoundingClientRect(), w = x.offsetWidth + 60, hh = x.offsetHeight + 60; vp.z = Math.max(0.25, Math.min(1, (r.width - 40) / w, (r.height - 40 - FIT_T - FIT_B) / hh)); apply(); const q = x.getBoundingClientRect(); vp.x += r.left + r.width / 2 - (q.left + q.width / 2); vp.y += r.top + FIT_T + (r.height - FIT_T - FIT_B) / 2 - (q.top + q.height / 2); apply(); };
  // 인물만 보기: 처음 켤 때와 패널이 열려 지도 폭이 바뀔 때 다시 맞춘다
  if (ppl) PV = peopleView({ el, inner, svg, vp, M, keyOf: (id) => keyOfNode(M.nodes.find((n) => n.id === id)), apply, wire: () => wire(), set: (k2) => ctx.setFan?.(k2), hint: (t) => { const x = el.querySelector(".mthint"); if (x) x.textContent = t; }, fitT: FIT_T + 34, fitB: FIT_B });
  const startPeople = () => { const n = ctx.fan && M.nodes.find((x) => keyOfNode(x) === ctx.fan), w = Math.round(el.getBoundingClientRect().width), keep = ctx.fanW === w ? { ...vp } : null; if (n) PV.open(n.id, false); else PV.people(false); PV.hint(); if (keep) { Object.assign(vp, keep); apply(); } ctx.setFanW?.(w); };
  requestAnimationFrame(() => { freeLayout(); requestAnimationFrame(() => { if (ctx.packed) { ctx.packed = false; fit(); } if (ctx.focus) { if (ctx.focusFit) zoomTo(ctx.focus); reveal(ctx.focus); const fx = inner.querySelector(`[data-key="${CSS.escape(ctx.focus)}"]`); if (fx) { fx.classList.add("flash"); setTimeout(() => fx.classList.remove("flash"), 1600); } ctx.clearFocus?.(); } if (ppl) startPeople(); wire(); if (!ppl) settle(inner, ctx.was, wire); const al = ctx.afterLink; if (al) { const e = M.edges.find((x) => x.kind === "chain" && ((x.from === al.from && x.to === al.to) || (x.from === al.to && x.to === al.from))), m = e && mids.get(e.from + ">" + e.to); if (m) popEdge(e, m[0], m[1]); else ctx.afterLink = null; } }); });
  el.rewire = wire;
  el.addEventListener("mouseover", (e) => { const r = e.target.closest?.(".ref"); for (const x of inner.querySelectorAll(".glowref")) x.classList.remove("glowref"); if (r) inner.querySelector(`[data-id="${CSS.escape(r.dataset.ref)}"]`)?.classList.add("glowref"); });
  inner.addEventListener("click", (e) => { const r = e.target.closest(".ref"); if (!r) return; e.stopPropagation(); const id = r.dataset.ref, n = M.nodes.find((x) => x.id === id); if (n) return ctx.pick(n); if (id.startsWith("v:")) return ctx.pick({ id, t: "var" }); });
  // 팔레트에서 끌어 놓기: 블럭 위면 { id }, 지도 위면 흐름 열 기준 자리 { at }
  // 팔레트에서 끌어 놓기: 블럭 줄 위면 그 블럭에 붙이기 { id }, 시스템 노드 위면 그 때의 새 블럭 { when }, 그 밖의 판이면 새 블럭 {}
  el.dropTarget = (cx, cy) => { const t = document.elementFromPoint(cx, cy); if (!t || !el.contains(t)) return null; const r = t.closest(".rowb[data-id^='b:']"); if (r) return { id: r.dataset.id.slice(2) }; const sec = t.closest(".sysn .sec[data-when]"); if (sec) return { when: sec.dataset.when }; return { at: null }; };
  el.hiliteDrop = (cx, cy, rowsOnly) => { for (const d of inner.querySelectorAll(".drop")) d.classList.remove("drop"); const t = document.elementFromPoint(cx, cy); const x = t?.closest(".rowb[data-id^='b:']") ?? (rowsOnly ? null : t?.closest(".sysn .sec")); if (x && el.contains(x)) x.classList.add("drop"); };
  el.center = () => null; el.centerAt = () => centerAt();
  // 팔레트(세계관 노드)에서 끌어 놓기: 놓은 자리(상자·좌표)와, 인물 옆이면 그 인물
  el.placeAt = (cx, cy) => { const t = document.elementFromPoint(cx, cy); if (!t || !el.contains(t)) return null; const pe = personNear(cx, cy); return { at: at(cx, cy), person: pe?.dataset.key ?? null }; };
  el.dockHintAt = (cx, cy, on) => dockHint(on && cx >= 0 ? personNear(cx, cy) : null);
  el.addEventListener("pointerover", (e) => { const id = e.target.closest?.("[data-id]")?.dataset.id; if (id === el.hov) return; el.hov = id; for (const p of svg.querySelectorAll(".w")) p.classList.toggle("hov", !!id && (p.dataset.a === id || p.dataset.b === id)); });
  return el;
}
