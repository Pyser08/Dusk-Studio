// 지도 시험용 큰 봇: 로어북 100개(폴더 6개·인물·설정·장소·시스템), 연쇄·조건·켜질 때 변수·장소↔소속 연결, 블럭 몇 개
import { nativeContent, defaultRule } from "../../vendor/atelier/src/engine/lorerules.js";

const GROUPS = [
  ["geh", "게헨나", true, "person", ["히나", "아코", "이오리", "치나츠", "마코토", "이로하", "이부키", "사츠키", "하루나", "아카리", "준코", "이즈미", "카스미", "메구", "후우카", "주리"]],
  ["tri", "트리니티", true, "person", ["나기사", "미카", "세이아", "하스미", "츠루기", "마시로", "하나코", "코하루", "아즈사", "히후미", "사쿠라코", "미네", "세리나", "하나에", "마리", "히나타"]],
  ["mil", "밀레니엄", true, "person", ["유우카", "노아", "코유키", "리오", "히마리", "네루", "아스나", "카린", "아카네", "토키", "유즈", "모모이", "미도리", "아리스", "하레", "코타마"]],
  ["aby", "아비도스", true, "person", ["호시노", "시로코", "노노미", "세리카", "아야네", "유메", "대책위", "폐교"]],
  ["plc", "장소", false, "place", ["샬레", "카페", "병원", "역", "공원", "옥상", "도서관", "체육관", "기숙사", "상점가", "항구", "전망대", "지하수로", "해변", "신사", "광장", "시계탑", "온천", "교실", "식당"]],
  ["sys", "시스템", false, "setting", ["세계관", "시대 배경", "말투 규칙", "호감도 규칙", "날씨", "시간", "전투 규칙", "이벤트 덱", "엔딩", "돈 규칙", "시험 기간", "축제", "정전", "비상사태"]]
];
const rid = (g, i) => `${g}${i}`;
export function buildBigBot(c) {
  const lore = [];
  for (const [gid, name, aff] of GROUPS) lore.push({ key: "", comment: (aff ? "[소속] " : "") + name, content: "", mode: "folder", insertorder: 100, alwaysActive: false, secondkey: "", selective: false, extentions: { da_folder: { id: gid, ...(aff ? { aff: { def: 100, max: "", prob: {} } } : {}) } } });
  const byName = {};
  GROUPS.forEach(([gid, , , kind, names]) => names.forEach((n, i) => { byName[n] = rid(gid, i); }));
  const extra = {
    히나: { set: [{ name: "호감도_히나", op: "+", val: "5" }], chain: [["치나츠", 70], ["카페", 100]] }, 아코: { cond: [{ t: "var", name: "호감도_히나", op: ">=", val: "100" }] },
    치나츠: { chain: [["병원", 100]] }, 나기사: { chain: [["미카", 60]] }, 미카: { chain: [["세이아", 50]], set: [{ name: "긴장", op: "+", val: "10" }] }, 유우카: { set: [{ name: "돈", op: "-", val: "5" }], chain: [["노아", 80]] },
    노아: { chain: [["코유키", 40]] }, 호시노: { chain: [["대책위", 100], ["시로코", 70]] }, 시로코: { chain: [["노노미", 50]] }, 아리스: { chain: [["모모이", 100], ["미도리", 100]] },
    병원: { set: [{ name: "체력", op: "+", val: "10" }] }, 정전: { set: [{ name: "긴장", op: "+", val: "30" }] }, 비상사태: { cond: [{ t: "var", name: "긴장", op: ">=", val: "70" }] },
    축제: { set: [{ name: "돈", op: "-", val: "20" }] }, "시험 기간": { chain: [["도서관", 100]] }, 엔딩: { cond: [{ t: "var", name: "호감도_히나", op: ">=", val: "200" }] }, 날씨: { chain: [["시간", 100]], prob: 50 }
  };
  const PLACE_OF = { 카페: ["geh", "tri"], 병원: ["mil"], 도서관: ["tri"], 체육관: ["geh"], 기숙사: ["aby"], 지하수로: ["aby"], 교실: ["mil", "geh"] };
  for (const [gid, , , kind, names] of GROUPS) names.forEach((n, i) => {
    const r = rid(gid, i), x = extra[n] ?? {}, rule = { ...defaultRule(), cond: [{ t: "keys" }, ...(x.cond ?? [])], set: x.set ?? [], chain: (x.chain ?? []).map(([t, p]) => ({ rid: byName[t], prob: p })), prob: x.prob ?? 100 };
    const e = { key: n + (i % 3 ? "" : `, ${n.slice(0, 1)}선배`), comment: (kind === "place" ? "[장소] " : "") + n, content: "", mode: "normal", insertorder: 100, alwaysActive: false, secondkey: "", selective: false, extentions: { da_rid: r, da_parent: gid, da_kind: kind, da_rule: rule, ...(kind === "place" ? { da_place: { links: PLACE_OF[n] ?? [] } } : {}) } };
    e.content = nativeContent(`${n}에 대한 설정이에요.`, rule, r);
    lore.push(e);
  });
  c.name = "로어북 100개 시험 봇"; c.globalLore = lore; c.defaultVariables = "체력=100\n호감도_히나=0\n돈=50\n긴장=20";
  c.desc = "지도 시험용 봇이에요."; c.firstMessage = "시험용 첫 메시지";
  return c;
}
export const BIG_BLOCKS = [
  { id: "bb1", name: "매 턴 일차 세기", on: true, when: { t: "end" }, if: { mode: "all", list: [] }, do: [{ t: "set", name: "일차", op: "+", val: "1" }] },
  { id: "bb2", name: "체력 낮으면 숨이 가쁨", on: true, when: { t: "start" }, if: { mode: "all", list: [{ t: "var", name: "체력", op: "<", val: "30" }] }, do: [{ t: "prompt", text: "숨이 가쁘고 다리를 전다" }] },
  { id: "bb3", name: "[체력] 태그 읽기", on: true, when: { t: "tag", name: "체력" }, if: { mode: "all", list: [] }, do: [{ t: "set", name: "체력", op: "tag", min: 0, max: 100 }, { t: "hide" }] }
];
