// 인물 덩어리에 더 들어가는 것 세 가지 (모두 인물 로어북 한 항목의 dusk-attrs 블록 안으로 합쳐진다. 코드는 map.js의 syncAttach)
//  ① 관계 노드: extentions.da_rel = { a: 인물 rid, b: 인물 rid, type, aff: { ab, ba }(0~100), call: { ab, ba }, events, note }
//     두 인물 사이에 놓는 노드. 따로는 안 들어가고, 양쪽 인물 덩어리에 각자 시점으로 들어간다.
//  ② 숨은 속성: 붙은 노드·관계의 extentions.da_hide = { v: "aff" | 변수 이름, op, val }
//     조건이 맞을 때만 보이게 리스 CBS {{#if {{greater_equal::{{getvar::…}}::…}}}}로 감싼다(플러그인 없이 동작). v가 "aff"면 그 인물의 호감도 변수.
//  ③ 현재 위치: 인물의 extentions.da_at = 지역 그룹 id (없으면 인물이 들어 있는 가장 가까운 지역 그룹)
//     그 지역의 기후·지형·분위기를 한두 줄로 붙인다.
import { folderIdOf, parentOf, personAff } from "../../vendor/atelier/src/engine/lorerules.js";
import { gaugeWord, GAUGES } from "./region.js";

export const REL_TYPES = ["가족", "형제자매", "소꿉친구", "친구", "연인", "부부", "짝사랑", "썸", "전 연인", "라이벌", "원수", "사제", "주종", "동료", "상사·부하", "선후배", "은인", "계약 관계", "모르는 사이"];
export const nm = (e) => String(e?.comment ?? "").replace(/^\[(소속|장소|관계)\]\s*/, "").trim();
const v = (s) => String(s ?? "").trim();

// ---- ① 관계 ----
export const relOf = (e) => { const r = e?.extentions?.da_rel; return r && typeof r === "object" && !folderIdOf(e) ? r : null; };
// 이 관계가 이어 주는 두 인물 (둘 다 있어야 한다)
export function relEnds(e, byRid) { const r = relOf(e); if (!r) return null; const a = byRid.get(r.a), b = byRid.get(r.b);
  return a && b && a !== b && a.extentions?.da_kind === "person" && b.extentions?.da_kind === "person" ? [a, b] : null; }
export const REL_BAR = ["싫어함", "좋아함"];
export function affWord(n) { n = Number(n); if (!Number.isFinite(n)) return ""; return n <= 15 ? "몹시 싫어함" : n <= 35 ? "싫어하는 편" : n < 50 ? "조금 꺼림" : n === 50 ? "덤덤함" : n < 65 ? "호감" : n < 85 ? "많이 좋아함" : "깊이 아낌"; }
// me(인물 항목) 시점의 관계 글. me가 a면 ab가 '내가 상대에게', ba가 '상대가 나에게'
export function relText(e, me, other, body = "") {
  const r = relOf(e); if (!r || !me || !other) return "";
  const mine = r.a === me.extentions?.da_rid, I = nm(me) || "인물", U = nm(other) || "상대";
  const fwd = mine ? "ab" : "ba", back = mine ? "ba" : "ab";
  const lines = [];
  if (v(r.type)) lines.push(`관계: ${v(r.type)}`);
  if (v(r.call?.[fwd])) lines.push(`${I}이(가) ${U}을(를) 부르는 호칭: ${v(r.call[fwd])}`);
  if (v(r.call?.[back])) lines.push(`${U}이(가) ${I}을(를) 부르는 호칭: ${v(r.call[back])}`);
  const fa = r.aff?.[fwd], ba = r.aff?.[back];
  if (Number.isFinite(Number(fa)) && fa !== "" && fa != null) lines.push(`${I}이(가) ${U}에게 품은 마음: ${affWord(fa)} (0~100 중 ${Math.round(Number(fa))})`);
  if (Number.isFinite(Number(ba)) && ba !== "" && ba != null) lines.push(`${U}이(가) ${I}에게 품은 마음: ${affWord(ba)} (0~100 중 ${Math.round(Number(ba))})`);
  if (v(r.events)) lines.push(`둘 사이에 있었던 일: ${v(r.events).replace(/\n+/g, " / ")}`);
  if (v(r.note)) lines.push(v(r.note).replace(/\n+/g, " / "));
  if (v(body)) lines.push(v(body));
  if (!lines.length) return "";
  return `[관계 — ${U}]\n${lines.join("\n")}`;
}
export const relTitle = (a, b) => `[관계] ${nm(a) || "인물"} ↔ ${nm(b) || "인물"}`;

// ---- ② 숨은 속성 ----
export const HIDE_OPS = [[">=", "이상"], ["<=", "이하"], [">", "초과"], ["<", "미만"], ["=", "같음"], ["!=", "다름"]];
const CBS_OP = { ">=": "greater_equal", "<=": "less_equal", ">": "greater", "<": "less", "=": "equal", "!=": "not_equal" };
export const hideOf = (e) => { const c = e?.extentions?.da_hide; return c && typeof c === "object" && v(c.v) && CBS_OP[c.op] ? c : null; };
export function hideVar(c, person) { if (!c) return ""; if (c.v === "aff") return personAff(person)?.var ?? ""; return v(c.v).replace(/^\$/, ""); }
export function hideLabel(c, person) { if (!c) return ""; const op = HIDE_OPS.find((x) => x[0] === c.op)?.[1] ?? c.op; return `${c.v === "aff" ? `${nm(person) || "인물"} 호감도` : v(c.v)} ${v(c.val)} ${op}`; }
// 조건이 맞을 때만 보이게 감싼다. 변수가 없으면(호감도 꺼진 인물) 그대로 둔다
export function hideWrap(text, c, person) { const t = v(text), n = hideVar(c, person); if (!t || !c || !n) return t;
  const val = String(c.val ?? "").replace(/[{}:]/g, ""); return `{{#if {{${CBS_OP[c.op]}::{{getvar::${n}}}::${val}}}}}\n${t}\n{{/if}}`; }
// "호감>=50" · "호감 50 이상" · "신뢰도>=3" (AI 표시 {{// dusk:hide=…}}) → 조건
export function parseHide(s) { s = v(s); if (!s) return null;
  let m = /^(.+?)\s*(>=|<=|!=|=|>|<)\s*(-?[\w.가-힣]+)$/.exec(s); let op, name, val;
  if (m) { [, name, op, val] = m; } else { m = /^(.+?)\s+(-?[\w.]+)\s*(이상|이하|초과|미만|같음|다름)$/.exec(s); if (!m) return null; name = m[1]; val = m[2]; op = HIDE_OPS.find((x) => x[1] === m[3])[0]; }
  name = v(name); return { v: /^(호감|호감도|aff)$/.test(name) ? "aff" : name.replace(/^\$/, ""), op, val: v(val) }; }

// ---- ③ 현재 위치 ----
const isRegion = (e) => e?.extentions?.da_folder?.kind === "region";
export function regionsOf(lore) { return (lore ?? []).filter(isRegion); }
// 인물이 지금 있는 지역 그룹 항목 (da_at이 가리키는 것, 없으면 들어 있는 가장 가까운 지역)
export function whereOf(p, lore) {
  const fm = new Map(); for (const e of lore ?? []) { const id = folderIdOf(e); if (id) fm.set(id, e); }
  const at = p?.extentions?.da_at; if (at) { const f = fm.get(at); return isRegion(f) ? f : null; }
  let f = fm.get(parentOf(p)), g = 0; while (f && g++ < 50) { if (isRegion(f)) return f; f = fm.get(parentOf(f)); } return null;
}
// 위로 올라가며 지역 이름 (작은 곳 → 큰 곳)
function regionPath(f, lore) { const fm = new Map(); for (const e of lore ?? []) { const id = folderIdOf(e); if (id) fm.set(id, e); }
  const out = []; let x = fm.get(parentOf(f)), g = 0; while (x && g++ < 20) { if (isRegion(x)) out.push(nm(x)); x = fm.get(parentOf(x)); } return out; }
// 짧은 위치 글: 지역 이름(상위 지역) + 기후·지형·뚜렷한 환경 + 분위기 한 줄
export function whereText(p, lore) {
  const f = whereOf(p, lore); if (!f) return "";
  const r = f.extentions?.da_region ?? {}, up = regionPath(f, lore);
  const bits = [v(r.climate), (r.terrain ?? []).filter(Boolean).slice(0, 3).join("·"), ...GAUGES.map(([k]) => { const n = r.g?.[k]; return Number.isFinite(n) && (n <= 40 || n > 60) ? gaugeWord(k, n) : ""; })].filter(Boolean);
  const mood = v(r.info?.mood || r.info?.summary).split("\n")[0].slice(0, 80);
  const head = `[현재 위치 — ${nm(f) || "지역"}${up.length ? ` (${up.join(" · ")})` : ""}]`;
  return [head, `${nm(p) || "인물"}은(는) 지금 이 지역에 있다.${bits.length ? " " + bits.join(", ") + "." : ""}`, mood ? `분위기: ${mood}` : ""].filter(Boolean).join("\n");
}
