// 인물 로어북의 '인물 정보' (장기기억 플러그인 인물 위키의 칸을 봇 만들기용으로): 신상·기본 성격·성향 10축·표현 방식·{{user}}와의 관계.
// 값은 항목의 extentions.da_person에 두고, 프롬프트 끝에 {{// dusk-person}} … {{// /dusk-person}} 사이 글로 자동으로 넣는다(시험 대화에도 그대로 들어감).
// 성향은 가운데(50)가 보통 — 뚜렷한 축(40 이하·61 이상)만 글로 넣어 토큰을 아낀다.
import { PERSONALITY_AXES, PERSONALITY_AXIS_LABELS, peopleAxisBandDescription } from "./axesdef.js";

export const AXES = PERSONALITY_AXES, AXIS_LABEL = PERSONALITY_AXIS_LABELS;
export const AXIS_ENDS = { relationalInitiative: ["따라감", "이끎"], expressionDirectness: ["돌려 말함", "직설"], emotionalExpressiveness: ["감춤", "드러냄"], guardedness: ["쉽게 믿음", "경계"], impulsivity: ["숙고", "즉흥"], relationshipPersistence: ["가볍게", "끝까지"], selfAssurance: ["자기를 낮춤", "자신만만"], perceptiveness: ["둔함", "눈치 빠름"], playfulness: ["진지", "장난"], warmth: ["무심", "다정"] };
export const FIELDS = {
  id: [["age", "나이"], ["gender", "성별"], ["look", "외모", 1], ["speech", "말투", 1]],
  core: [["summary", "성격 요약", 1], ["coreTraits", "핵심 기질", 0, "쉼표로 나눠요"], ["values", "중요 가치", 0, "쉼표로 나눠요"]],
  show: [["emotionExpression", "감정 표현 방식", 1], ["defenseResponse", "방어 반응", 1], ["intimacyStyle", "친밀 표현 방식", 1]],
  rel: [["callUser", "{{user}}를 부르는 호칭"], ["relUser", "{{user}}와의 관계", 1], ["firstUser", "{{user}}에 대한 첫인상", 1]]
};
// 옷차림: 장기기억 플러그인과 같은 부위. s=간단히(AI에게 들어감), d=삽화용 상세(그림 만들 때만)
export const OUTFIT_PARTS = [["head", "머리"], ["face", "얼굴"], ["outer", "겉옷"], ["top", "상의"], ["bra", "속옷(위)"], ["bottom", "하의"], ["panties", "속옷(아래)"], ["legs", "다리"], ["feet", "신발"]];
export function outfitLine(p) {
  const o = p?.outfit; if (!o) return "";
  const parts = OUTFIT_PARTS.filter(([k]) => String(o.parts?.[k]?.s ?? "").trim()).map(([k, l]) => `${l} ${o.parts[k].s.trim()}`);
  if (String(o.acc ?? "").trim()) parts.push(`액세서리 ${o.acc.trim()}`);
  return parts.length ? "복장: " + parts.join(", ") : "";
}
const OPEN = "{{// dusk-person}}", CLOSE = "{{// /dusk-person}}";
const RE = /\n*\{\{\/\/ dusk-person\}\}[\s\S]*?\{\{\/\/ \/dusk-person\}\}\n*/g;
export const personOf = (x) => x?.extentions?.da_person ?? null;
export const ensurePerson = (x) => ((x.extentions ??= {}).da_person ??= { axes: {} });
export const stripBlock = (t) => String(t ?? "").replace(RE, "\n").replace(/^\n+|\n+$/g, "");
const v = (s) => String(s ?? "").trim();

export function axisLine(p) {
  const out = [];
  for (const a of AXES) { const n = p?.axes?.[a]; if (!Number.isFinite(n) || (n > 40 && n <= 60)) continue; out.push(`${AXIS_LABEL[a]}: ${peopleAxisBandDescription(a, n)}`); }
  return out;
}
// SOP 시트(personsop.js): 켜져 있고 글이 있으면 예전 칸 대신 들어간다. 성향 줄은 늘 막대에서 새로 만든다
export const sheetOn = (p) => p?.sop?.on !== false && !!v(p?.sop?.text);
const sheetText = (p) => v(p.sop.text).replace(/^- Tendencies:.*\n?/m, "").trim();
const sopVal = (p, l) => new RegExp(`^- ${l.replace(/[/&]/g, "\\$&")}: (.*)$`, "m").exec(p.sop.text)?.[1].trim() ?? "";
// 그림 태그용: 시트가 있으면 나이·외모를 시트에서
export const drawInfo = (p) => !sheetOn(p) ? p : { ...p, age: "", gender: sopVal(p, "Age / Gender"), look: ["Physique", "Face & Hair", "Skin", "Attire"].map((l) => sopVal(p, l)).filter(Boolean).join(" | ") };
const pairOf = (p) => (l, k) => (v(p?.[k]) ? `${l}: ${v(p[k])}` : "");
const userLines = (p) => { const pair = pairOf(p); return [pair("{{user}} 호칭", "callUser"), pair("{{user}}와의 관계", "relUser"), pair("{{user}} 첫인상", "firstUser")]; };
// 시트 초안의 자료로 쓰는 예전 칸
export const oldLines = (p) => { const pair = pairOf(p); return [pair("나이", "age"), pair("성별", "gender"), pair("외모", "look"), pair("말투", "speech"), pair("성격", "summary"), pair("핵심 기질", "coreTraits"), pair("중요 가치", "values"), outfitLine(p), pair("감정 표현", "emotionExpression"), pair("방어 반응", "defenseResponse"), pair("친밀 표현", "intimacyStyle"), ...userLines(p)].filter(Boolean); };
export function personBlock(name, p) {
  if (!p) return "";
  const pair = pairOf(p);
  const lines = sheetOn(p) ? [sheetText(p) + "\n", ...axisLine(p).map((x) => "성향 — " + x), outfitLine(p), ...userLines(p)].filter(Boolean) : [
    [pair("나이", "age"), pair("성별", "gender")].filter(Boolean).join(" / "),
    pair("외모", "look"), pair("말투", "speech"), pair("성격", "summary"),
    [pair("핵심 기질", "coreTraits"), pair("중요 가치", "values")].filter(Boolean).join(" / "),
    ...axisLine(p).map((x) => "성향 — " + x), outfitLine(p),
    pair("감정 표현", "emotionExpression"), pair("방어 반응", "defenseResponse"), pair("친밀 표현", "intimacyStyle"),
    ...userLines(p)
  ].filter(Boolean);
  if (!lines.length) return "";
  return `${OPEN}\n[${name || "{{char}}"} — 인물 정보. 성격은 말로 설명하지 말고 행동·말투로 보여 줘라]\n${lines.join("\n")}\n${CLOSE}`;
}
// 프롬프트 = 사람이 쓴 글 + 자동 글
export const withBlock = (text, name, p) => { const b = personBlock(name, p), t = stripBlock(text); return b ? (t ? t + "\n\n" + b : b) : t; };
