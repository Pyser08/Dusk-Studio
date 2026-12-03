// 지도에서 직접 만들고 고치기 (순수 함수: 로어북 배열을 바로 바꾼다. 화면은 app.js의 change()로 감싼다)
// 데이터 규약은 Dusk Atelier와 같다: 폴더 da_folder{id,color,aff?}, 소속 이름 앞 [소속], 장소 이름 앞 [장소] + da_place{links}.
// 새로 정한 것: 노드 종류 extentions.da_kind, 그룹 종류 da_folder.kind
import { defaultRule, defaultAff, nativeContent, ruleOf, ridOf, folderIdOf, parentOf, AFF_PREFIX, PLACE_PREFIX } from "../../vendor/atelier/src/engine/lorerules.js";
import { newId } from "../../vendor/atelier/src/engine/util.js";
import { setParent, syncRules } from "./map.js";

export const NODE_KINDS = { person: ["인물", "이름이 나오면 켜져요 (이름 경계: '마리'가 '히마리'에 안 걸림)"], setting: ["설정", "키워드가 나오면 켜져요"], place: ["장소", "장소 항목 (그 장소가 켜지면 연결된 소속도)"], system: ["시스템", "항상 켜져요 (규칙·지시문)"] };
export const GROUP_KINDS = { group: ["그룹", "묶어 두기만 해요"], aff: ["소속 그룹", "구성원 중 하나가 나오면 소속 정보도 켜져요"], setting: ["설정 그룹", "세계관·설정 모음"], system: ["시스템 그룹", "규칙·지시문 모음"] };
const SWATCH = ["#8ea2ff", "#c4b1ff", "#f2b8d6", "#f5c26b", "#9be3c8", "#8fd3ff", "#f58ea3", "#a4a7c9"]; // 아틀리에 FOLDER_SWATCHES와 같다
const base = () => ({ key: "", secondkey: "", insertorder: 100, content: "", mode: "normal", alwaysActive: false, selective: false, useRegex: false });
const plainName = (e) => String(e?.comment ?? "").replace(/^\[(소속|장소)\]\s*/, "");
export const kindOf = (e) => e?.extentions?.da_kind || (e?.extentions?.da_place ? "place" : "");
export const groupKindOf = (e) => e?.extentions?.da_folder?.kind || (e?.extentions?.da_folder?.aff ? "aff" : "group");
// 그룹 안에서 만들 때 기본 노드 종류
export const defaultNodeKind = (gk) => ({ aff: "person", setting: "setting", system: "system" })[gk] ?? "setting";

function ruleFor(kind, e) {
  const r = { ...defaultRule(), scan: Math.max(1, Number(e?.scanDepth) || 4) };
  if (kind === "person") r.whole = true;
  if (kind === "system") r.cond = [];
  return r;
}
// 노드 종류 바꾸기: 규칙·이름 앞말·장소 표시를 맞춘다
export function applyKind(e, kind) {
  const x = (e.extentions ??= {}); if (!x.da_rid) x.da_rid = newId();
  const old = ruleOf(e), body = old ? null : e.content ?? "", name = plainName(e);
  let r = old ? { ...x.da_rule } : ruleFor(kind, e);
  if (old) { const rest = (r.cond ?? []).filter((c) => c.t !== "keys"); r.cond = kind === "system" ? rest : (r.cond ?? []).some((c) => c.t === "keys") ? r.cond : [{ t: "keys" }, ...rest]; if (kind === "person") r.whole = true; }
  x.da_rule = r; x.da_kind = kind; e.alwaysActive = kind === "system"; if (kind === "person" && !String(e.key ?? "").trim()) e.key = name;
  if (kind === "place") { x.da_place ??= { links: [] }; e.comment = PLACE_PREFIX + name; } else { delete x.da_place; e.comment = name; }
  e.content = nativeContent(old ? e.content : body, r, x.da_rid);
  return e;
}
// 새 노드 → 넣은 자리(번호)
export function newNode(o, k, kind = "setting", { parent = null, name } = {}) {
  const lore = (o[k.lore] ??= []), e = { ...base(), comment: name || "새 " + NODE_KINDS[kind][0], extentions: {} };
  applyKind(e, kind); lore.push(e); if (parent) setParent(o, k, lore.length - 1, parent); syncRules(o, k);
  return lore.length - 1;
}
// 새 그룹 → 폴더 id
export function newGroup(o, k, kind = "group", { parent = null, name } = {}) {
  const lore = (o[k.lore] ??= []), id = newId(), n = lore.filter((x) => x.extentions?.da_folder?.id).length, aff = kind === "aff";
  const e = { ...base(), comment: (aff ? AFF_PREFIX : "") + (name || "새 " + GROUP_KINDS[kind][0]), extentions: { da_folder: { id, color: SWATCH[n % SWATCH.length], kind, ...(aff ? { aff: defaultAff() } : {}) } } };
  if (aff) { const rid = newId(), rule = { ...defaultRule(), on: true }; e.extentions.da_rid = rid; e.extentions.da_rule = rule; e.content = nativeContent("", rule, rid); }
  lore.push(e); if (parent) setParent(o, k, lore.length - 1, parent); syncRules(o, k);
  return id;
}
export function setGroupKind(o, k, i, kind) {
  const e = o[k.lore]?.[i], f = e?.extentions?.da_folder; if (!f) return false; const name = plainName(e); f.kind = kind;
  if (kind === "aff") { f.aff ??= defaultAff(); e.comment = AFF_PREFIX + name; if (!ruleOf(e)) { const rid = e.extentions.da_rid ||= newId(), rule = { ...defaultRule(), on: true }; e.extentions.da_rule = rule; e.content = nativeContent("", rule, rid); } }
  else { delete f.aff; e.comment = name; if (ruleOf(e) && !e.content?.replace(/@@\w+.*|\{\{[^}]*\}\}|\s/g, "")) { delete e.extentions.da_rule; e.content = ""; } }
  syncRules(o, k); return true;
}
// 고른 것들을 새 그룹으로 묶는다. 그룹은 첫 항목이 있던 곳에 생긴다 → 새 폴더 id
export function groupItems(o, k, indices, kind = "group", name) {
  const lore = o[k.lore] ?? [], items = indices.map((i) => lore[i]).filter(Boolean); if (!items.length) return null;
  const parent = parentOf(items[0]) || null, fid = newGroup(o, k, kind, { parent, name });
  for (const e of items) setParent(o, k, lore.indexOf(e), fid);
  syncRules(o, k); return fid;
}
// 그룹 풀기: 안의 것들을 그룹이 있던 곳으로 꺼내고 그룹만 지운다
export function ungroup(o, k, i) {
  const lore = o[k.lore] ?? [], g = lore[i], fid = folderIdOf(g); if (!fid) return false; const up = parentOf(g) || null;
  for (const e of [...lore]) if (e !== g && parentOf(e) === fid) setParent(o, k, lore.indexOf(e), up);
  lore.splice(lore.indexOf(g), 1); syncRules(o, k); return true;
}
// 지우기: 그룹은 안의 것까지(withKids) 또는 그룹만. 지운 항목을 가리키던 연쇄·조건도 정리한다
export function removeItems(o, k, indices, { withKids = false } = {}) {
  const lore = o[k.lore] ?? [], gone = new Set(indices.map((i) => lore[i]).filter(Boolean));
  for (const g of [...gone]) { const fid = folderIdOf(g); if (!fid) continue; const kids = lore.filter((e) => parentOf(e) === fid); if (withKids) { const walk = (f) => { for (const e of lore) if (parentOf(e) === f && !gone.has(e)) { gone.add(e); if (folderIdOf(e)) walk(folderIdOf(e)); } }; walk(fid); } else for (const e of kids) if (!gone.has(e)) setParent(o, k, lore.indexOf(e), parentOf(g) || null); }
  const rids = new Set([...gone].map(ridOf).filter(Boolean));
  o[k.lore] = lore.filter((e) => !gone.has(e));
  for (const e of o[k.lore]) { const r = e.extentions?.da_rule; if (!r) continue; r.chain = (r.chain ?? []).filter((c) => !rids.has(c.rid)); r.cond = (r.cond ?? []).filter((c) => !(c.rid && rids.has(c.rid))); }
  syncRules(o, k); return gone.size;
}
export function duplicate(o, k, i) {
  const lore = o[k.lore] ?? [], e = lore[i]; if (!e || folderIdOf(e)) return -1; const c = JSON.parse(JSON.stringify(e)), r = ruleOf(c);
  c.comment = (c.comment ?? "") + " 사본"; if (c.extentions?.da_rid) { c.extentions.da_rid = newId(); if (r) c.content = nativeContent(c.content, c.extentions.da_rule, c.extentions.da_rid); }
  lore.splice(i + 1, 0, c); syncRules(o, k); return i + 1;
}
export function rename(o, k, i, name) { const e = o[k.lore]?.[i]; if (!e) return; const old = plainName(e), m = String(e.comment ?? "").match(/^\[(소속|장소)\]\s*/); e.comment = (m ? m[0] : "") + name; nameChanged(e, old); }
// 인물 노드는 이름이 곧 키워드: 키워드가 비었거나 옛 이름 그대로였으면 새 이름으로 맞춘다 (직접 고친 키워드는 그대로)
export function nameChanged(e, oldName) { if (kindOf(e) !== "person") return; const k = String(e.key ?? "").trim(); if (!k || k === oldName) e.key = plainName(e); }
export function setEnabled(o, k, indices, on) { for (const i of indices) { const e = o[k.lore]?.[i]; if (e) e.enabled = on; } }

// ---- 고르기 (Dusk 엔진 2.4.0): 여러 후보 중 n개만, 확률은 비율로 ----
// 연쇄: 이 항목에서 나가는 연쇄 대상 중 n개만 (n이 없으면 예전처럼 대상마다 따로 굴림)
export function setChainPick(o, k, i, n) { const e = o[k.lore]?.[i], r = e?.extentions?.da_rule; if (!r) return false; if (n >= 1) r.chainPick = { n: Math.floor(n) }; else delete r.chainPick; syncRules(o, k); return true; }
// 소속: 켜지면 바로 아래 하위 소속 중 n개만. weights = { 하위 소속 rid: 확률 }
export function setAffPick(o, k, i, n, weights = {}) { const a = o[k.lore]?.[i]?.extentions?.da_folder?.aff; if (!a) return false; if (n >= 1) a.pick = { n: Math.floor(n) }; else delete a.pick; a.prob = { ...(a.prob ?? {}) }; for (const [rid, w] of Object.entries(weights)) a.prob[rid] = w === "" || w == null ? "" : Number(w); syncRules(o, k); return true; }
// 바로 아래 하위 소속 (가장 가까운 소속이 이 소속인 소속 폴더)
export function directSubAffs(o, k, i) { const lore = o[k.lore] ?? [], fid = folderIdOf(lore[i]); return lore.filter((e) => e !== lore[i] && e.extentions?.da_folder?.aff && nearestAff(lore, e) === fid); }
function nearestAff(lore, e) { let p = parentOf(e), n = 0; while (p && n++ < 50) { const f = lore.find((x) => folderIdOf(x) === p); if (!f) return null; if (f.extentions?.da_folder?.aff) return p; p = parentOf(f); } return null; }
// 비율 환산 (보기용): [30, 50] → [37.5, 62.5]
export const shares = (ws) => { const t = ws.reduce((s, w) => s + Math.max(0, Number(w) || 0), 0); return ws.map((w) => (t ? (Math.max(0, Number(w) || 0) / t) * 100 : 0)); };

// ---- 인물별 호감도 (Dusk 엔진 2.4.0): 인물 노드는 기본으로 $aff_이름. mode: "name"(기본) | "self"(봇 본인, HUD와 같은 $aff) | "off"
export function setAffMode(o, k, i, mode) {
  const e = o[k.lore]?.[i]; if (!e) return false; const x = (e.extentions ??= {}), a = { ...(x.da_aff ?? {}) };
  if (mode === "off") a.off = true; else Reflect.deleteProperty(a, "off");
  if (mode === "self") a.var = "aff"; else if (mode === "name") Reflect.deleteProperty(a, "var");
  if (Object.keys(a).length) x.da_aff = a; else Reflect.deleteProperty(x, "da_aff");
  syncRules(o, k); return true;
}

// ---- 기믹 (Dusk 엔진 2.4.0) ----
// 확률: 숫자 또는 수식("aff_히나 / 3"). 빈 값이면 100
export function setProb(o, k, i, p) { const r = o[k.lore]?.[i]?.extentions?.da_rule; if (!r) return false; const t = String(p ?? "").trim(); r.prob = t === "" ? 100 : isNaN(Number(t)) ? t : Number(t); syncRules(o, k); return true; }
// 게이지: 늘 켜지는 빈 시스템 노드 + 변수 규칙(매 N턴마다 ±값, 최소·최대). 시작값은 처음 변수에
export function newGauge(o, k, { name, step = 1, every = 1, min = "", max = "", start = "" } = {}, parent = null) {
  const v = String(name ?? "").trim(); if (!v) throw new Error("변수 이름이 필요해요");
  const i = newNode(o, k, "system", { parent, name: "게이지: " + v }), e = o[k.lore][i], r = e.extentions.da_rule, n = Number(step) || 0;
  r.set = [{ name: v, op: n < 0 ? "-" : "+", val: String(Math.abs(n)), ...(Number(every) > 1 ? { every: String(Math.floor(every)) } : {}), ...(min !== "" ? { min: String(min) } : {}), ...(max !== "" ? { max: String(max) } : {}) }];
  e.extentions.da_gauge = 1;
  if (start !== "" && k.lore === "globalLore" && !new RegExp("^\\s*" + v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*=", "m").test(o.defaultVariables ?? "")) o.defaultVariables = (o.defaultVariables ? o.defaultVariables.replace(/\n?$/, "\n") : "") + `${v}=${start}`;
  syncRules(o, k); return i;
}
// 이벤트 덱: Dusk 폴더에 deck { every, n, prob }. null이면 끔
export function setDeck(o, k, i, deck) { const f = o[k.lore]?.[i]?.extentions?.da_folder; if (!f) return false; if (deck) f.deck = { every: Math.max(1, Math.floor(deck.every) || 1), n: Math.max(1, Math.floor(deck.n) || 1), prob: { ...(deck.prob ?? {}) } }; else Reflect.deleteProperty(f, "deck"); syncRules(o, k); return true; }
// 폴더 바로 안의 항목(하위 폴더 제외)
export function directMembers(o, k, i) { const lore = o[k.lore] ?? [], fid = folderIdOf(lore[i]); return lore.filter((e) => !folderIdOf(e) && parentOf(e) === fid); }
