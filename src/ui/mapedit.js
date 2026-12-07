// 지도에서 직접 만들고 고치기 (순수 함수: 로어북 배열을 바로 바꾼다. 화면은 app.js의 change()로 감싼다)
// 데이터 규약은 Dusk Atelier와 같다: 폴더 da_folder{id,color,aff?}, 소속 이름 앞 [소속], 장소 이름 앞 [장소] + da_place{links}.
// 새로 정한 것: 노드 종류 extentions.da_kind, 그룹 종류 da_folder.kind
import { defaultRule, defaultAff, nativeContent, ruleOf, ridOf, folderIdOf, parentOf, AFF_PREFIX, PLACE_PREFIX } from "../../vendor/atelier/src/engine/lorerules.js";
import { newId } from "../../vendor/atelier/src/engine/util.js";
import { setParent, syncRules, ruledView, syncOff } from "./map.js";

export const NODE_KINDS = { person: ["인물", "이름이 나오면 켜져요 (이름 경계: '마리'가 '히마리'에 안 걸림)"], setting: ["설정", "활성화 키가 나오면 켜져요"], place: ["장소", "장소 항목 (그 장소가 켜지면 연결된 소속도)"], system: ["시스템", "항상 켜져요 (규칙·지시문)"] };
export const GROUP_KINDS = { group: ["그룹", "묶어 두기만 해요"], aff: ["소속 그룹", "구성원 중 하나가 나오면 소속 정보도 켜져요"], setting: ["설정 그룹", "세계관·설정 모음"], system: ["시스템 그룹", "규칙·지시문 모음"], region: ["지역 그룹", "안의 장소가 켜지면 지역 설명(지형·기후·분위기)도 같이 켜져요. 지역 안에 지역을 넣어 대륙 > 나라 > 도시처럼 쌓아요"] };
const SWATCH = ["#8ea2ff", "#c4b1ff", "#f2b8d6", "#f5c26b", "#9be3c8", "#8fd3ff", "#f58ea3", "#a4a7c9"]; // 아틀리에 FOLDER_SWATCHES와 같다
const base = () => ({ key: "", secondkey: "", insertorder: 100, content: "", mode: "normal", alwaysActive: false, selective: false, useRegex: false });
const plainName = (e) => String(e?.comment ?? "").replace(/^\[(소속|장소)\]\s*/, "");
export const kindOf = (e) => e?.extentions?.da_kind || (e?.extentions?.da_place ? "place" : "");
export const groupKindOf = (e) => e?.extentions?.da_folder?.kind || (e?.extentions?.da_folder?.aff ? "aff" : "group");
// 그룹 안에서 만들 때 기본 노드 종류
export const defaultNodeKind = (gk) => ({ aff: "person", setting: "setting", system: "system", region: "place" })[gk] ?? "setting";
// 지역 그룹: 엔진에서는 구성원을 데려오지 않는 소속(def 0)이다. 안의 장소(또는 구성원)가 켜지면 지역 설명이 들어가고,
// 하위 지역이 켜지면 상위 지역도 켜지도록 자동 연쇄(auto: "region")를 단다. 폴더끼리의 연쇄라 지도에 선으로는 안 그려진다.
export const regionAff = () => ({ def: 0, max: "", prob: {} });
export function syncRegions(lore) {
  let n = 0; const fm = new Map(); for (const e of lore ?? []) { const id = e?.extentions?.da_folder?.id; if (id) fm.set(id, e); }
  const isRegion = (e) => e?.extentions?.da_folder?.kind === "region";
  for (const e of fm.values()) {
    const r = e.extentions?.da_rule; if (!r && !isRegion(e)) continue;
    let up = null, p = fm.get(parentOf(e)), guard = 0; while (p && guard++ < 50) { if (isRegion(p)) { up = p; break; } p = fm.get(parentOf(p)); }
    const want = isRegion(e) && up && ruleOf(up) ? ridOf(up) : null;
    const chain = (r?.chain ?? []), cur = chain.find((c) => c.auto === "region");
    if ((cur?.rid ?? null) === want) continue;
    if (!r) continue;
    r.chain = chain.filter((c) => c.auto !== "region"); if (want) r.chain.push({ rid: want, prob: 100, auto: "region" }); if (!r.chain.length) delete r.chain; n++;
  }
  return n;
}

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
  const lore = (o[k.lore] ??= []), e = { ...base(), comment: name ?? (kind === "person" ? "" : "새 " + NODE_KINDS[kind][0]), extentions: {} }; // 인물은 이름 없이 시작(옆 패널 이름 칸에 바로 적으면 활성화 키도 그 이름으로)
  applyKind(e, kind); lore.push(e); if (parent) setParent(o, k, lore.length - 1, parent); syncRules(o, k);
  return lore.length - 1;
}
// 새 그룹 → 폴더 id
export function newGroup(o, k, kind = "group", { parent = null, name } = {}) {
  const lore = (o[k.lore] ??= []), id = newId(), n = lore.filter((x) => x.extentions?.da_folder?.id).length, aff = kind === "aff", reg = kind === "region";
  const e = { ...base(), comment: (aff ? AFF_PREFIX : "") + (name || "새 " + GROUP_KINDS[kind][0]), extentions: { da_folder: { id, color: SWATCH[n % SWATCH.length], kind, ...(aff ? { aff: defaultAff() } : reg ? { aff: regionAff() } : {}) } } };
  if (aff || reg) { const rid = newId(), rule = { ...defaultRule(), on: true }; e.extentions.da_rid = rid; e.extentions.da_rule = rule; e.content = nativeContent("", rule, rid); }
  lore.push(e); if (parent) setParent(o, k, lore.length - 1, parent); syncRules(o, k);
  return id;
}
export function setGroupKind(o, k, i, kind) {
  const e = o[k.lore]?.[i], f = e?.extentions?.da_folder; if (!f) return false; const name = plainName(e); f.kind = kind;
  if (kind === "region") { f.aff = regionAff(); e.comment = name; if (!ruleOf(e)) { const rid = e.extentions.da_rid ||= newId(), rule = { ...defaultRule(), on: true }; e.extentions.da_rule = rule; e.content = nativeContent("", rule, rid); } }
  else if (kind === "aff") { f.aff = f.aff && Number(f.aff.def) !== 0 ? f.aff : defaultAff(); e.comment = AFF_PREFIX + name; if (!ruleOf(e)) { const rid = e.extentions.da_rid ||= newId(), rule = { ...defaultRule(), on: true }; e.extentions.da_rule = rule; e.content = nativeContent("", rule, rid); } }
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
export function setEnabled(o, k, indices, on) { for (const i of indices) { const e = o[k.lore]?.[i]; if (e) e.enabled = on; } syncOff(o[k.lore]); }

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

// ---- 기믹 2 (Dusk 엔진 2.4.0) ----
// "aff_히나 >= 50" → { name, op, val }
export function parseCond(t) { const m = /^\s*(\S+?)\s*(>=|<=|!=|=|>|<)\s*(.+?)\s*$/.exec(String(t ?? "")); return m ? { name: m[1], op: m[2], val: m[3] } : null; }
export const condText = (c) => (c?.name ? `${c.name} ${c.op || "="} ${c.val ?? ""}` : "");
const ruleOfIdx = (o, k, i) => o[k.lore]?.[i]?.extentions?.da_rule;
// 예약 연쇄: a → b 연쇄에 delay(턴). 0이면 바로
export function setChainDelay(o, k, ai, bi, delay) { const a = o[k.lore]?.[ai], b = o[k.lore]?.[bi], r = a?.extentions?.da_rule, rid = b?.extentions?.da_rid; const c = r?.chain?.find((x) => x.rid === rid); if (!c) return false; const n = Math.floor(Number(delay)); if (n >= 1) c.delay = n; else Reflect.deleteProperty(c, "delay"); syncRules(o, k); return true; }
// 반복 피로도: { per, window } 또는 null
export function setFatigue(o, k, i, fg) { const r = ruleOfIdx(o, k, i); if (!r) return false; if (fg && Number(fg.per) > 0 && Number(fg.window) >= 1) r.fatigue = { per: Number(fg.per), window: Math.floor(Number(fg.window)) }; else Reflect.deleteProperty(r, "fatigue"); syncRules(o, k); return true; }
// 판정: { roll, dc, var, ok:[이름], fail:[이름] } — 이름을 rid로 바꿔 넣는다. 이름이 없으면 null(없는 이름은 오류)
export function setCheck(o, k, i, ck) {
  const r = ruleOfIdx(o, k, i); if (!r) return false; if (!ck) { Reflect.deleteProperty(r, "check"); syncRules(o, k); return true; }
  const lore = o[k.lore], byName = (n) => { const e = lore.find((x) => !folderIdOf(x) && plainName(x) === n.trim()); if (!e) throw new Error(`없는 노드: ${n}`); return e.extentions?.da_rid; };
  const ids = (list) => (list ?? []).map(String).map((x) => x.trim()).filter(Boolean).map(byName).filter(Boolean);
  r.check = { roll: String(ck.roll || "rand(1, 20)"), dc: String(ck.dc ?? "10"), var: String(ck.var || "판정"), ok: ids(ck.ok), fail: ids(ck.fail) }; syncRules(o, k); return true;
}
// 시간대: 이 시간대에만 (다른 조건과 함께). null이면 뺌
export function setTimeWindow(o, k, i, tw) { const r = ruleOfIdx(o, k, i); if (!r) return false; r.cond = (r.cond ?? []).filter((c) => c.t !== "time"); if (tw?.from && tw?.to) r.cond.push({ t: "time", var: tw.var || "시간", from: tw.from, to: tw.to }); syncRules(o, k); return true; }
// 상태 흐름: 줄마다 "맑음 -> 흐림 30" · "낯섦 -> 친구 if aff_히나 >= 50" · "A -> B"(100)
export function parseFlow(text) {
  const out = []; for (const line of String(text ?? "").split("\n")) { const t = line.trim(); if (!t || t.startsWith("#")) continue;
    const m = /^(.+?)\s*(?:->|→)\s*(.+?)(?:\s+(\d+(?:\.\d+)?)\s*%?)?(?:\s+(?:if|조건)\s+(.+))?$/.exec(t); if (!m) throw new Error(`읽을 수 없는 줄: ${t}`);
    const tr = { from: m[1].trim(), to: m[2].trim() }; if (m[3] !== void 0) tr.prob = Number(m[3]); if (m[4]) { const c = parseCond(m[4]); if (!c) throw new Error(`조건을 읽을 수 없어요: ${m[4]}`); tr.when = c; } out.push(tr); }
  return out;
}
export const flowText = (trans) => (trans ?? []).map((t) => `${t.from} -> ${t.to}${t.prob !== void 0 ? " " + t.prob : ""}${t.when ? " if " + condText(t.when) : ""}`).join("\n");
const sysNode = (o, k, name, parent, extra) => { const i = newNode(o, k, "system", { parent, name }), e = o[k.lore][i]; Object.assign(e.extentions.da_rule, extra); e.extentions.da_gimmick = Object.keys(extra)[0]; syncRules(o, k); return i; };
export function newFlow(o, k, { var: v, start, every = 1, trans = [] }, parent = null) { const n = String(v ?? "").trim(); if (!n) throw new Error("변수 이름이 필요해요"); return sysNode(o, k, "흐름: " + n, parent, { flow: { var: n, start: String(start ?? ""), every: Math.max(1, Math.floor(Number(every) || 1)), trans } }); }
export function newClock(o, k, { var: v = "시간", step = 30, start = "08:00" }, parent = null) { return sysNode(o, k, "시계: " + (String(v).trim() || "시간"), parent, { clock: { var: String(v).trim() || "시간", step: Number(step) || 0, start: String(start || "08:00") } }); }
// 업적: 조건(키워드 또는 변수 조건)이 처음 맞으면 ach_이름 = 1, 업적수 +1 (한 번만). 엔딩: 엔딩 = 이름
function goalNode(o, k, { name, keys = "", cond = "" }, parent, sets, label) {
  const n = String(name ?? "").trim(); if (!n) throw new Error("이름이 필요해요");
  const i = newNode(o, k, "system", { parent, name: label + n }), e = o[k.lore][i], r = e.extentions.da_rule;
  e.key = String(keys ?? "").trim(); const c = cond ? parseCond(cond) : null; if (cond && !c) throw new Error(`조건을 읽을 수 없어요: ${cond}`);
  r.cond = [...(e.key ? [{ t: "keys" }] : []), ...(c ? [{ t: "var", name: c.name, op: c.op, val: c.val }] : [])]; e.alwaysActive = !e.key; r.once = "chat"; r.set = sets(n);
  e.extentions.da_gimmick = label.startsWith("업적") ? "achieve" : "ending"; ruledView(e).content = label.startsWith("업적") ? `[업적 달성: ${n}]` : `[엔딩: ${n}] 이 장면으로 이야기를 마무리한다.`;
  syncRules(o, k); return i;
}
export const newAchievement = (o, k, opt, parent = null) => goalNode(o, k, opt, parent, (n) => [{ name: "ach_" + n.replace(/\s+/g, "_"), op: "=", val: "1" }, { name: "업적수", op: "+", val: "1" }], "업적: ");
export const newEnding = (o, k, opt, parent = null) => goalNode(o, k, opt, parent, (n) => [{ name: "엔딩", op: "=", val: n }], "엔딩: ");
// 장소 이동: 이어진 장소(양쪽 모두에 적는다)
export function setPlaceLinks(o, k, i, rids) {
  const lore = o[k.lore], e = lore[i]; if (!e) return false; const me = (e.extentions ??= {}).da_rid ||= newId(); const want = new Set(rids.filter((r) => r && r !== me));
  e.extentions.da_place = { links: [], ...(e.extentions.da_place ?? {}), adj: [...want] };
  for (const x of lore) { const p = x.extentions?.da_place, rid = x.extentions?.da_rid; if (!p || !rid || x === e) continue; const adj = new Set(p.adj ?? []); if (want.has(rid)) adj.add(me); else adj.delete(me); if (adj.size || p.adj) p.adj = [...adj]; }
  syncRules(o, k); return true;
}
export const placeNodes = (o, k) => (o[k.lore] ?? []).map((e, i) => ({ e, i })).filter(({ e }) => e.extentions?.da_place && !folderIdOf(e));
// 단계적 공개: 기본 글 + 변수가 기준 이상일 때만 보이는 단계 글 (리스 CBS라 플러그인 없이도 동작)
export function buildReveal(base, v, tiers) { const vv = String(v ?? "").trim(); return [String(base ?? "").trim(), ...tiers.filter((t) => String(t.text ?? "").trim()).map((t) => `{{#if {{greater_equal::{{getvar::${vv}}}::${Number(t.min) || 0}}}}}\n${String(t.text).trim()}\n{{/if}}`)].filter(Boolean).join("\n"); }
export function readReveal(body) { const re = /\{\{#if \{\{greater_equal::\{\{getvar::([^}]+)\}\}::(-?\d+(?:\.\d+)?)\}\}\}\}\n([\s\S]*?)\n\{\{\/if\}\}/g, tiers = []; let v = "", m; while ((m = re.exec(body))) { v = m[1]; tiers.push({ min: Number(m[2]), text: m[3] }); } return { base: String(body ?? "").replace(re, "").trim(), var: v, tiers }; }
export function setReveal(o, k, i, v, base, tiers) { const e = o[k.lore]?.[i]; if (!e) return false; ruledView(e).content = buildReveal(base, v, tiers); syncRules(o, k); return true; }
