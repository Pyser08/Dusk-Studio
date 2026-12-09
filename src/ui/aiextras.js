// AI 제작(Dusk 방식)이 지도 노드 기능을 알아듣게 한다: 노드 종류(설정·시스템)·붙이기·관계·숨은 속성·현재 위치·업적/엔딩·세계관 노드.
// AI가 설계 JSON 필드(attach·rel…)로 쓰든, extentions(da_attach…)에 직접 쓰든, 이름으로 쓰든 받아서 앱 데이터로 옮긴다.
// 이름(인물·지역)은 그대로 두면 저장할 때 map.js syncRules(syncMarkers·syncAttach)가 id로 바꾼다. 못 알아들은 값은 그 필드만 빠진다.
import { setDuskExtras } from "../../vendor/atelier/src/dev/aibuild/duskdesign.js";
import { worldRef } from "./map.js";
import { HIDE_OPS, parseHide } from "./relations.js";

const str = (v) => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");
const KIND = { person: "person", setting: "setting", place: "place", system: "system", info: "setting", entry: "setting", lore: "setting", character: "person", npc: "person", location: "place", 인물: "person", 설정: "setting", 장소: "place", 시스템: "system" };
const GIMMICK = { achieve: "achieve", achievement: "achieve", 업적: "achieve", ending: "ending", 엔딩: "ending" };
const OPS = HIDE_OPS.map(([op]) => op);
const nameOf = (v) => str(v) || str(v?.name) || str(v?.person) || str(v?.target);

function relValue(v) {
  if (typeof v === "string") { const [a, b, type] = v.split(/\s*(?:↔|<->|,|，)\s*/).map(str); return a && b ? { a, b, ...(type ? { type } : {}) } : null; }
  if (Array.isArray(v)) return relValue(v.map(str).join(","));
  if (!v || typeof v !== "object") return null;
  const a = nameOf(v.a ?? v.from ?? v.person1 ?? v.with?.[0]), b = nameOf(v.b ?? v.to ?? v.person2 ?? v.with?.[1]);
  if (!a || !b) return null;
  const out = { ...v, a, b };
  for (const k of ["from", "to", "person1", "person2", "with"]) delete out[k];
  if (out.type !== undefined) out.type = str(out.type);
  return out;
}
function hideValue(v) {
  if (typeof v === "string") return parseHide(v);
  if (!v || typeof v !== "object") return null;
  const name = str(v.v ?? v.var ?? v.variable ?? v.name), op = str(v.op ?? v.operator) || ">=", val = str(v.val ?? v.value);
  if (!name || !val || !OPS.includes(op)) return parseHide(`${name}${op}${val}`);
  return { v: /^(호감|호감도|aff)$/.test(name) ? "aff" : name.replace(/^\$/, ""), op, val };
}

export const studioExtras = {
  guide: "[Dusk Studio 지도 노드 — 설계 entries에 필드로 쓴다]\nkind는 person(인물 노드)·setting(설정 노드)·place(장소 노드)·system(시스템 노드 = 언제나 활성화, keys 없어도 됨)·info. attach:\"인물 이름\", rel:{a:\"인물\",b:\"인물\",type:\"관계 종류\"}, hide:\"호감>=50\", at:\"지역 이름\", world:\"판타지.종족\", gimmick:\"achieve\"(업적)|\"ending\"(엔딩). 기존 노드의 kind를 바꿀 때도 ref와 kind만 쓰면 된다. 앱 용어의 '데이터' 열(da_kind·da_attach 같은 extentions)은 참고용이다 — 수정안에 extentions를 직접 쓰지 말고 위 필드나 표시 줄로 써라.",
  kinds: ["setting", "system"],
  extKeys: ["da_kind", "da_attach", "da_rel", "da_hide", "da_at", "da_gimmick", "da_wnode", "da_wfields"],
  fields: { attach: "da_attach", rel: "da_rel", relation: "da_rel", hide: "da_hide", at: "da_at", location: "da_at", world: "da_wnode", gimmick: "da_gimmick", fields: "da_wfields" },
  ext(k, v, { old }) {
    switch (k) {
      case "da_kind": {
        const x = KIND[str(v).toLowerCase()] ?? KIND[str(v)];
        if (!x) return null;
        if (x === "place" && !old?.extentions?.da_place) return null; // 장소는 설계 kind:place로 만들어야 연결 정보가 생긴다
        return { value: x };
      }
      case "da_attach": { const n = nameOf(v); return n ? { value: n } : null; }
      case "da_rel": { const r = relValue(v); return r ? { value: r } : null; }
      case "da_hide": { if (v === null || v === "") return { value: null, note: "숨은 속성을 풀었어요" }; const c = hideValue(v); return c ? { value: c } : null; }
      case "da_at": { const n = nameOf(v); return n ? { marker: `{{// dusk:at=${n}}}\n` } : null; }
      case "da_gimmick": { const g = GIMMICK[str(v).toLowerCase()] ?? GIMMICK[str(v)]; return g ? { value: g } : null; }
      case "da_wnode": { const ref = worldRef(v); return ref ? { marker: `{{// dusk:world=${ref}}}\n` } : null; }
      case "da_wfields": {
        if (!v || typeof v !== "object" || Array.isArray(v)) return null;
        const o = {}; for (const [a, b] of Object.entries(v)) if (str(a) && str(b)) o[str(a)] = str(b);
        return Object.keys(o).length ? { value: o } : null;
      }
    }
    return null;
  },
  // AI에게 보이는 기존 로어북 요약에 노드 정보를 덧붙인다 (그대로 돌려써도 같은 값이 된다)
  describe(e, nameOfRid) {
    const x = e?.extentions ?? {}, o = {};
    if (x.da_kind === "setting" || x.da_kind === "system") o.kind = x.da_kind;
    if (x.da_attach) o.attach = nameOfRid(x.da_attach) ?? x.da_attach;
    if (x.da_rel && typeof x.da_rel === "object") o.rel = { a: nameOfRid(x.da_rel.a) ?? x.da_rel.a, b: nameOfRid(x.da_rel.b) ?? x.da_rel.b, ...(x.da_rel.type ? { type: x.da_rel.type } : {}) };
    if (x.da_hide && typeof x.da_hide === "object") o.hide = `${x.da_hide.v === "aff" ? "호감" : x.da_hide.v}${x.da_hide.op}${x.da_hide.val}`;
    if (x.da_gimmick) o.gimmick = x.da_gimmick;
    if (x.da_wnode) o.world = x.da_wnode;
    return o;
  }
};

export const useStudioExtras = () => setDuskExtras(studioExtras);
