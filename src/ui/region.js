// 지역 그룹의 '지역 정보': 바로 고르는 칸(규모·기후·계절·지형·기온·강수·위험도·인구)과 나눠 적는 정보 칸(세부 정보·서식종·주민…).
// 값은 그룹 항목의 extentions.da_region에 두고, 지역 설명(그룹 항목 프롬프트) 끝에 {{// dusk-region}} … {{// /dusk-region}} 글로 자동으로 넣는다.
// 막대(기온·강수…)는 가운데(50)가 보통 — 뚜렷한 값(40 이하·61 이상)만 글로 넣어 토큰을 아낀다. 빈 칸은 넣지 않는다.

export const SCALES = ["마을", "도시", "지방", "나라", "대륙", "섬·군도", "행성·세계", "던전·지하"];
export const CLIMATES = ["열대", "건조(사막)", "온대", "지중해성", "몬순", "냉대", "한대(극지)", "고산", "해양성", "마법·이상 기후"];
export const SEASONS = ["사계절 뚜렷", "우기·건기", "늘 여름", "늘 겨울", "계절 없음", "긴 밤·긴 낮"];
export const TERRAINS = ["평원", "초원", "숲", "밀림", "구릉", "산맥", "협곡", "사막", "늪", "강", "호수", "해안", "섬", "설원", "빙하", "화산", "동굴", "도시", "폐허"];
// [키, 이름, 낮은 끝, 높은 끝, 단계 말(0~20·21~40·61~80·81~100)]
export const GAUGES = [
  ["temp", "기온", "추움", "더움", ["혹한", "쌀쌀함", "따뜻함", "혹서"]],
  ["rain", "강수", "메마름", "습함", ["바짝 메마름", "건조한 편", "비가 잦음", "늘 비·안개"]],
  ["danger", "위험도", "안전", "위험", ["아주 안전", "대체로 안전", "위험한 편", "목숨이 걸린 곳"]],
  ["people", "인구", "한적", "북적", ["거의 사람이 없음", "한적함", "붐빔", "인파로 가득"]],
  ["tech", "문명 수준", "원시", "발전", ["원시적", "소박함", "발전함", "아주 앞섬"]]
];
// [키, 칸 이름, 안내]
export const INFO = [
  ["summary", "개요", "한두 줄로 이 지역을 소개"],
  ["detail", "세부 정보", "지리·명소·주요 장소·길"],
  ["species", "서식종", "사는 동식물·몬스터·종족"],
  ["people", "주민·문화", "사는 사람들, 말씨, 풍습, 먹는 것"],
  ["rule", "다스리는 세력", "누가 다스리는지, 법·질서, 다른 세력과의 관계"],
  ["goods", "자원·특산물", "나는 것, 산업, 교역"],
  ["danger", "위험·금기", "조심할 것, 들어가면 안 되는 곳"],
  ["lore", "역사·전설", "옛 사건, 소문, 전설"],
  ["mood", "분위기", "소리·냄새·빛·풍경 묘사 거리"]
];

export const regionOf = (x) => x?.extentions?.da_region ?? null;
export const ensureRegion = (x) => ((x.extentions ??= {}).da_region ??= { terrain: [], g: {}, info: {} });
const OPEN = "{{// dusk-region}}", CLOSE = "{{// /dusk-region}}";
const RE = /\n*\{\{\/\/ dusk-region\}\}[\s\S]*?\{\{\/\/ \/dusk-region\}\}\n*/g;
export const stripRegion = (t) => String(t ?? "").replace(RE, "\n").replace(/^\n+|\n+$/g, "");
const v = (s) => String(s ?? "").trim();
export function gaugeWord(key, n) {
  const g = GAUGES.find((x) => x[0] === key); if (!g || !Number.isFinite(n)) return "";
  return n <= 20 ? g[4][0] : n <= 40 ? g[4][1] : n <= 60 ? "보통" : n <= 80 ? g[4][2] : g[4][3];
}
export function regionBlock(name, r) {
  if (!r) return "";
  const pick = [v(r.scale) && `규모: ${v(r.scale)}`, v(r.climate) && `기후: ${v(r.climate)}${v(r.season) ? ` (${v(r.season)})` : ""}`, !v(r.climate) && v(r.season) && `계절: ${v(r.season)}`].filter(Boolean).join(" / ");
  const terr = (r.terrain ?? []).filter(Boolean);
  const gs = GAUGES.map(([k, l]) => { const n = r.g?.[k]; return Number.isFinite(n) && (n <= 40 || n > 60) ? `${l} ${gaugeWord(k, n)}` : ""; }).filter(Boolean);
  const lines = [pick, terr.length ? "지형: " + terr.join(", ") : "", gs.join(" / "), ...INFO.map(([k, l]) => (v(r.info?.[k]) ? `${l}: ${v(r.info[k])}` : ""))].filter(Boolean);
  if (!lines.length) return "";
  return `${OPEN}\n[지역: ${name || "이 지역"} — 이 지역 안의 장면이면 아래를 묘사·판단에 반영하라]\n${lines.join("\n")}\n${CLOSE}`;
}
// 지역 설명 = 사람이 쓴 글 + 자동 글
export const withRegion = (text, name, r) => { const b = regionBlock(name, r), t = stripRegion(text); return b ? (t ? t + "\n\n" + b : b) : t; };
