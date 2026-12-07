// 세계관 노드셋: 세계관(시대·장르)마다 전용 노드 틀을 둔다. 봇에 고른 세계관의 노드가 만들기 메뉴 맨 위에 뜨고,
// 다른 세계관의 노드도 '다른 세계관에서 가져오기'로 언제든 쓸 수 있다.
// 노드 틀은 기본 종류(인물·설정·장소·시스템) 또는 그룹(소속·지역)에 빈칸 본문을 채운 것이다. 만든 항목에는 extentions.da_wnode = "세트.노드"를 남겨 지도에 틀 이름(예: 종족)을 보여 준다.
// 세계관 세트: 고른 세계관마다 '세계관' 설정 그룹 안에 개요(시스템) + 대표 노드를 깔고, 어울리는 꾸러미를 추천한다.
import { newNode, newGroup } from "./mapedit.js";
import { ruledView, syncRules } from "./map.js";

const lines = (...a) => a.map((x) => x + ":").join("\n") + "\n"; // 칸 줄: "라벨|종류:인자~예시:" 꼴도 그대로 줄 하나
// [id, 이름, 기본 종류(person·setting·place·system) 또는 그룹(g:aff·g:region), 설명, 본문]
const T = (id, name, base, desc, body, attach = false) => ({ id, name, base, desc, body, attach });
// 인물에 붙는 노드(attach): 지도에서 인물 노드 옆으로 끌면 착 붙고, 그 인물이 켜지면 같이 켜진다 (extentions.da_attach = 인물 rid)
export const ATTACH_IDS = new Set(["modern.job", "fantasy.relic", "fantasy.class", "historic.office", "wuxia.art", "power.ability", "slice.habit", "romance.memory", "scifi.implant"]);

// 칸 적는 법: "라벨" 또는 "라벨|종류:인자" 뒤에 "~예시1/예시2"(눌러서 넣는 예시). 종류는 wfields.js 참고
//   pick:가,나,다(하나) · multi:가,나(여러 개) · bar:낮은 끝,높은 끝 · stars(1~5) · tier:F,E,…,S(등급) · num:단위 · tags(쉼표 태그)
export const WORLDS = [
  { id: "modern", name: "현대", axis: "era", desc: "지금 현실과 비슷한 세상", packs: [], nodes: [
    T("org", "기관·회사", "g:aff", "학교·회사·경찰서 같은 조직. 구성원이 나오면 조직 정보도 켜져요", lines("하는 일~교육/금융/치안/연예 기획", "종류|pick:학교,회사,공공기관,병원,연구소,언론,종교 단체,범죄 조직,기타", "규모|bar:작은 가게,대기업", "분위기|multi:엄격함,자유로움,경쟁적,가족 같음,수상함,활기참", "규모·위치", "주요 인물", "바깥 평판|bar:나쁨,좋음")),
    T("spot", "동네 장소", "place", "카페·편의점·공원처럼 자주 가는 곳", lines("어떤 곳~골목 끝 작은 카페/24시 편의점/강변 공원", "여는 시간|pick:24시간,아침~저녁,저녁~새벽,주말만,들쭉날쭉", "붐비는 정도|bar:한적함,북적임", "자주 오는 사람", "분위기·소리·냄새~원두 볶는 냄새/낡은 라디오 소리")),
    T("job", "직업", "setting", "인물의 직업과 일상", lines("직업 이름~바리스타/형사/웹툰 작가/간호사", "하루 일과", "근무 시간|pick:주간,야간,교대,자유,불규칙", "벌이|bar:빠듯함,넉넉함", "위험도|stars", "이 직업 사람들의 말투·버릇")),
    T("sns", "온라인·SNS", "setting", "인터넷·SNS·유행", lines("플랫폼~익명 커뮤니티/숏폼 앱/개인 방송", "누가 쓰는지", "유행·밈", "이야기에 끼치는 영향|bar:거의 없음,큼")),
    T("life", "현대 생활 규칙", "system", "기술 수준·돈·지역 같은 바탕", lines("기술 수준|pick:지금 현실과 같음,조금 앞섬,근미래,조금 뒤처짐", "돈 단위~원/엔/달러", "나라·도시~서울/도쿄/가상의 항구 도시", "치안|bar:위험,안전", "현실과 다른 점")) ] },
  { id: "fantasy", name: "판타지", axis: "era", desc: "마법·종족·왕국이 있는 세상", packs: ["inventory", "quest"], nodes: [
    T("race", "종족", "setting", "엘프·드워프 같은 종족", lines("종족 이름~엘프/드워프/수인/용인", "외형", "체격|bar:아주 작음,아주 큼", "수명|num:년", "사는 곳|multi:숲,산,평원,사막,바다,지하,도시,하늘", "성향·문화", "성향|multi:평화로움,호전적,폐쇄적,개방적,장인 기질,유목", "흔한 정도|bar:아주 드묾,아주 흔함", "다른 종족과의 관계")),
    T("magic", "마법 체계", "system", "마법이 어떻게 돌아가는지 (늘 켜짐)", lines("마법의 근원~마나/정령/신의 은총/별의 힘", "쓰는 방법(주문·마법진·계약…)", "계열|multi:불,물,바람,땅,빛,어둠,번개,얼음,치유,정신,소환,시간", "배우기 어려움|bar:누구나,천재만", "대가·한계", "대가 크기|bar:가벼움,목숨", "누가 쓸 수 있는지", "금지된 마법")),
    T("realm", "왕국·세력", "g:aff", "나라·기사단·길드. 구성원이 나오면 세력 정보도 켜져요", lines("종류|pick:왕국,제국,공화국,도시 국가,기사단,길드,교단,부족 연합", "다스리는 사람", "정치 체제|pick:절대 군주,입헌 군주,귀족 회의,선거,신정,무정부", "수도·영토", "힘(군사·마법·돈)", "군사력|stars", "부유함|stars", "다른 세력과의 관계", "지금 벌어지는 일~후계 다툼/북쪽 국경 전쟁/흉년")),
    T("land", "대륙·지방", "g:region", "넓은 지역. 안의 장소가 켜지면 지역 설명도 (기후·지형·서식종은 지역 칸에서)", ""),
    T("god", "신·종교", "setting", "신과 교단", lines("신 이름", "맡은 것|multi:태양,달,전쟁,사랑,죽음,지혜,풍요,바다,여행,복수,운명", "성격|bar:자비로움,무자비함", "교단·성직자", "신자 수|bar:거의 없음,국교", "가르침·금기", "기적")),
    T("monster", "몬스터", "setting", "마물·괴수", lines("이름", "생김새", "크기|pick:손바닥만,사람만,집채만,산만", "사는 곳", "위험도|stars", "무리|pick:혼자,짝,작은 무리,큰 무리", "약점|multi:불,물,빛,은,소리,마법,급소", "얻을 수 있는 것~가죽/마석/독샘")),
    T("relic", "유물·마법 물건", "setting", "전설의 무기·마법 도구", lines("이름", "종류|pick:무기,방어구,장신구,책,지팡이,그릇,기타", "생김새", "힘", "등급|tier:일반,희귀,영웅,전설,신화", "대가·저주", "지금 있는 곳")),
    T("class", "직업·클래스", "setting", "전사·마법사 같은 인물의 직업", lines("클래스 이름~전사/마법사/도적/성직자/궁수", "역할|pick:공격,방어,회복,보조,정찰,만능", "주로 하는 일", "쓰는 기술·마법", "장비", "숙련도|tier:견습,초급,중급,상급,달인", "약점")) ] },
  { id: "historic", name: "과거·사극", axis: "era", desc: "실제 역사나 옛날풍 세상", packs: [], nodes: [
    T("era", "시대 배경", "system", "언제·어떤 정세인지 (늘 켜짐)", lines("시대(실제 역사·가상)~조선 후기/헤이안 시대/중세 유럽/가상 왕조", "임금·정세", "정세|bar:태평성대,난세", "기술·생활 수준", "말투(하오체·하게체…)|pick:하오체,하게체,해라체,궁중 말씨,섞어 씀")),
    T("rank", "신분 제도", "system", "신분 계급과 그 무게", lines("신분 계급(위→아래)~왕족/양반/중인/상민/천민", "신분마다 할 수 있는 일·못 하는 일", "신분의 무게|bar:느슨함,철저함", "신분이 드러나는 것(옷·말씨)", "신분을 바꾸는 길")),
    T("clan", "가문", "g:aff", "명문가·집안. 구성원이 나오면 가문 정보도", lines("가주", "위세|stars", "재산|bar:몰락,거부", "대대로 내려오는 것", "가풍|multi:학문,무예,상술,충절,야심,풍류", "원수·동맹 가문")),
    T("office", "관직·직책", "setting", "벼슬·직책", lines("직책 이름", "품계·지위|tier:9품,8품,7품,6품,5품,4품,3품,2품,1품", "하는 일", "권한|bar:허울뿐,막강함", "지금 맡은 사람")),
    T("custom", "풍습·예법", "setting", "인사·금기·명절", lines("인사·호칭", "금기", "명절·행사", "남녀·나이 예법", "엄격함|bar:너그러움,엄격함")) ] },
  { id: "wuxia", name: "무협", axis: "era", desc: "강호·문파·무공의 세상", packs: ["quest"], nodes: [
    T("martial", "무공 체계", "system", "내공·경지 (늘 켜짐)", lines("내공·외공", "경지(아래→위)~삼류/이류/일류/절정/초절정/화경/현경", "수련 방법", "주화입마 같은 위험")),
    T("sect", "문파", "g:aff", "문파·세가. 구성원이 나오면 문파 정보도", lines("정·사·마|pick:정파,사파,마교,중립,세외", "장문인", "대표 무공", "무공 계열|multi:검,도,창,권,장,암기,독,의술,경공,진법", "세력|stars", "본산 위치", "다른 문파와의 관계")),
    T("art", "무공", "setting", "검법·장법·신법 하나", lines("무공 이름", "종류(검법·장법·신법…)|pick:검법,도법,창법,권법,장법,지법,신법,심법,암기술", "위력·특징", "위력|stars", "익히기 어려움|bar:쉬움,기연 필요", "익히는 조건", "쓰는 사람")),
    T("jianghu", "강호 규칙", "system", "강호의 불문율", lines("지켜지는 의리", "관과 무림의 관계|pick:불간섭,협력,적대,관이 무림을 다스림", "복수·은원", "금기")) ] },
  { id: "scifi", name: "SF", axis: "era", desc: "우주·미래 기술의 세상", packs: ["inventory"], nodes: [
    T("tech", "기술 수준", "system", "미래 기술의 한계 (늘 켜짐)", lines("이동(초광속 여부)|pick:행성 안만,태양계 안,워프·초광속,순간 이동", "통신", "의료·수명", "인공지능의 지위|pick:도구,동료,시민,지배자,금지됨", "기술 수준|bar:가까운 미래,먼 미래", "금지된 기술")),
    T("planet", "행성·정거장", "g:region", "행성·정거장·구역. 안의 장소가 켜지면 지역 설명도 (기후·지형·서식종은 지역 칸에서)", lines("중력·대기", "중력|bar:낮음,높음", "숨 쉴 수 있는지|pick:그대로 가능,마스크 필요,우주복 필요", "주요 시설")),
    T("ship", "함선", "setting", "우주선", lines("이름·등급", "종류|pick:전투함,수송선,탐사선,해적선,여객선,개인 소형선", "크기·승무원", "속도|stars", "무장|stars", "무장·장비", "특징·버릇")),
    T("corp", "기업·연합", "g:aff", "거대 기업·국가 연합. 구성원이 나오면 정보도", lines("하는 일", "본거지", "힘", "영향력|stars", "평판|bar:악명,신뢰", "숨은 목적")),
    T("android", "안드로이드·AI", "person", "기계 인물", lines("모델", "외형", "사람다움|bar:기계 같음,사람과 구분 불가", "성격·말투", "제약(명령 규칙)", "숨은 비밀")),
    T("implant", "사이버웨어·개조", "setting", "인물 몸에 심은 기계·개조", lines("이름", "어디에|pick:눈,팔,다리,뇌,피부,심장,온몸", "할 수 있는 것", "등급|tier:민수용,군용,실험작,전설", "부작용·유지비")) ] },
  { id: "slice", name: "일상물", axis: "genre", desc: "잔잔한 하루하루", packs: ["style"], nodes: [
    T("day", "하루 흐름", "system", "아침부터 밤까지의 흐름 (늘 켜짐)", lines("아침", "낮", "저녁", "밤", "주말·휴일", "하루 속도|bar:느긋함,바쁨")),
    T("haunt", "단골 장소", "place", "자주 들르는 곳", lines("어떤 곳", "주인·직원", "늘 시키는 것", "가는 때|multi:아침,점심,저녁,밤,주말,비 오는 날", "얽힌 추억")),
    T("season", "계절 행사", "setting", "축제·명절·기념일", lines("행사 이름~불꽃 축제/크리스마스/학교 축제", "언제|pick:봄,여름,가을,겨울,매달,특별한 날", "하는 일", "들뜸|bar:조용함,떠들썩함", "이야깃거리")),
    T("habit", "습관·취미", "setting", "인물의 소소한 습관", lines("누구의", "무엇을~손톱 깨물기/식물 키우기/일기 쓰기", "언제", "얼마나 자주|pick:가끔,자주,매일,습관처럼 늘", "드러나는 성격")) ] },
  { id: "power", name: "이능력물", axis: "genre", desc: "초능력·각성자가 있는 세상", packs: ["status", "hud"], nodes: [
    T("ability", "능력", "setting", "능력 하나 (이름이 나오면 켜짐)", lines("능력 이름", "누구의 능력", "계열|pick:강화,방출,조작,변화,감지,소환,정신,특수", "할 수 있는 것", "발동 조건", "대가·부작용", "위력|bar:약함,재앙급", "대가 크기|bar:가벼움,치명적", "등급|tier:F,E,D,C,B,A,S,SS")),
    T("tier", "능력 등급·체계", "system", "능력이 생기는 이유와 등급 (늘 켜짐)", lines("능력이 생기는 이유", "등급(아래→위)~F/E/D/C/B/A/S", "능력자 비율|bar:극소수,흔함", "세상이 능력자를 대하는 방식|pick:영웅 대접,두려워함,차별,관리·등록,숨겨진 존재", "법·규제")),
    T("guild", "능력자 조직", "g:aff", "협회·길드·비밀 결사. 구성원이 나오면 정보도", lines("목적", "성격|pick:공공 기관,민간 길드,비밀 결사,범죄 조직,연구소", "규모|bar:소수,거대", "들어가는 조건", "적대 조직")),
    T("awaken", "각성 사건", "setting", "능력이 깨어난 사건", lines("언제·어디서", "무슨 일", "피해·흔적", "규모|stars", "세상에 알려진 정도|bar:아무도 모름,모두 앎")) ] },
  { id: "school", name: "학원물", axis: "genre", desc: "학교가 무대", packs: [], nodes: [
    T("school", "학교", "g:aff", "학교. 구성원이 나오면 학교 정보도", lines("이름·종류", "종류|pick:초등,중학교,고등학교,대학교,기숙 학교,특수 학교", "분위기", "학업 강도|bar:느슨함,입시 지옥", "교복", "유명한 것", "소문")),
    T("club", "동아리·반", "g:aff", "동아리·반·학생회", lines("하는 일", "부원 수|num:명", "모이는 곳", "분위기|multi:열정적,느슨함,화목함,살벌함,수상함")),
    T("calendar", "학사 일정", "setting", "시험·축제·수학여행", lines("행사", "언제|pick:1학기 초,1학기 말,여름 방학,2학기 초,2학기 말,겨울 방학", "준비할 것", "이야깃거리")),
    T("rules", "교칙", "system", "학교 규칙 (늘 켜짐)", lines("지켜야 할 것", "엄격함|bar:있으나 마나,철저함", "어기면", "몰래 하는 것")) ] },
  { id: "romance", name: "로맨스", axis: "genre", desc: "관계가 깊어지는 이야기", packs: [], nodes: [
    T("stage", "관계 단계", "system", "관계가 깊어지는 단계 (늘 켜짐)", lines("단계(낯섦→친구→썸→연인…)~낯섦/아는 사이/친구/썸/연인", "단계마다 거리감", "단계가 오르는 계기", "진도|bar:아주 천천히,빠르게", "되돌아가는 계기")),
    T("memory", "추억·약속", "setting", "둘만 아는 추억", lines("무슨 일", "언제·어디서", "감정|multi:설렘,아련함,부끄러움,아픔,웃김,따뜻함", "소중함|stars", "둘에게 남은 것")),
    T("event", "연애 이벤트", "setting", "고백·데이트·질투 같은 사건", lines("이벤트|pick:첫 만남,데이트,고백,질투,오해,화해,위기,재회", "일어나는 조건", "흐름", "분위기|bar:달달함,아픔", "결과")) ] },
  { id: "mystery", name: "미스터리", axis: "genre", desc: "사건과 추리", packs: [], nodes: [
    T("case", "사건", "setting", "풀어야 할 사건", lines("무슨 일", "종류|pick:살인,실종,도난,협박,괴이,음모", "언제·어디서", "피해", "난이도|stars", "겉으로 보이는 진상", "실제 진상(AI만 앎)")),
    T("clue", "단서", "setting", "단서 하나 (나오면 켜짐)", lines("단서", "종류|pick:물건,증언,기록,흔적,현장 상태", "어디서 발견", "가리키는 것", "결정적인 정도|bar:곁가지,결정적", "오해하기 쉬운 점")),
    T("suspect", "용의자", "person", "용의자 인물", lines("사건과의 관계", "동기|multi:돈,원한,사랑,질투,복수,비밀 지키기,없음", "알리바이", "알리바이 탄탄함|bar:허술함,완벽함", "숨기는 것", "들킬 때 반응")),
    T("rule", "추리 규칙", "system", "공정한 추리를 위한 지시 (늘 켜짐)", "진상은 단서로만 밝혀진다.\n범인을 먼저 말하지 않는다.\n단서는 대화와 조사로 하나씩 드러낸다.\n") ] },
  { id: "horror", name: "공포·생존", axis: "genre", desc: "위협에서 살아남기", packs: ["status", "inventory"], nodes: [
    T("threat", "위협", "setting", "괴물·재난·살인마", lines("정체", "종류|pick:괴물,귀신,좀비,살인마,재난,저주,미지", "나타나는 때·곳", "위험도|stars", "지능|bar:본능뿐,교활함", "피하는 법", "다가오는 징조~불이 깜빡임/비린내/라디오 잡음")),
    T("safe", "안전 지대", "place", "잠시 숨을 돌리는 곳", lines("어떤 곳", "얼마나 안전한지|bar:곧 무너짐,철벽", "남은 물자|bar:바닥남,넉넉함", "무너지는 조건")),
    T("survive", "생존 규칙", "system", "자원·부상·죽음의 무게 (늘 켜짐)", lines("자원(식량·물·탄약)", "부상·감염", "죽음의 무게|bar:가벼움,영구적", "공포 연출|multi:점프 스케어,서서히 조여 옴,심리 공포,고어,불길한 분위기", "공포 연출 지시")) ] }
];
const byId = new Map(WORLDS.map((w) => [w.id, w]));
export const worldOf = (id) => byId.get(id) ?? null;
// 설정·장소 종류의 세계관 노드는 모두 인물에 붙일 수 있다(종족·신앙·단골 장소…). ATTACH_IDS는 '인물에 붙음'을 특히 권하는 것(능력·직업…)
export const canAttach = (ref) => { const b = templateOf(ref)?.base; return b === "setting" || b === "place"; };
export const attachHint = (ref) => ATTACH_IDS.has(String(ref ?? ""));
export const templateOf = (ref) => { const [w, n] = String(ref ?? "").split("."); return byId.get(w)?.nodes.find((x) => x.id === n) ?? null; };
// 지도 표시용: 이 항목이 어느 세계관 노드인지 (없으면 null)
export const wnodeName = (e) => { const r = e?.extentions?.da_wnode; return r && String(r).endsWith(".overview") ? "세계관 개요" : templateOf(r)?.name ?? null; };

// 칸이 있는 틀("이름:" 줄)은 본문을 비우고 칸(da_wfields)으로 적게 한다. 칸이 없는 틀(지시문 글)은 본문 그대로
const hasFieldLines = (body) => String(body ?? "").split("\n").some((l) => /:$/.test(l.trim()));
function setBody(e, t) { if (hasFieldLines(t.body)) { e.extentions.da_wfields = {}; ruledView(e).content = ""; } else ruledView(e).content = t.body; }
// 노드 틀로 만들기 → { i, fid } (그룹 틀이면 fid도)
export function newWorldNode(o, k, ref, { parent = null, name } = {}) {
  const t = templateOf(ref); if (!t) throw new Error("없는 세계관 노드예요: " + ref);
  const lore = (o[k.lore] ??= []);
  if (t.base.startsWith("g:")) {
    const fid = newGroup(o, k, t.base.slice(2), { parent, name: name ?? t.name }), i = lore.findIndex((e) => e.extentions?.da_folder?.id === fid), e = lore[i];
    e.extentions.da_wnode = ref; setBody(e, t); syncRules(o, k); return { i, fid };
  }
  const i = newNode(o, k, t.base, { parent, name: name ?? (t.base === "person" ? "" : t.name) }), e = lore[i];
  e.extentions.da_wnode = ref; setBody(e, t); syncRules(o, k); return { i, fid: null };
}

// 세계관 세트: '세계관' 설정 그룹(없으면 만든다) 안에 세계관마다 개요 + 대표 노드 → { fid, made: [{ i, fid }], packs: [꾸러미 id] }
export function installWorlds(o, k, ids, { parent = null } = {}) {
  const ws = ids.map(worldOf).filter(Boolean); if (!ws.length) throw new Error("세계관을 하나 이상 골라 주세요");
  const lore = (o[k.lore] ??= []);
  let top = lore.find((e) => e.extentions?.da_folder?.kind === "setting" && e.extentions?.da_world_root)?.extentions.da_folder.id;
  if (!top) { top = newGroup(o, k, "setting", { parent, name: "세계관" }); lore.find((e) => e.extentions?.da_folder?.id === top).extentions.da_world_root = true; }
  const made = [];
  for (const w of ws) {
    const i = newNode(o, k, "system", { parent: top, name: `세계관 개요: ${w.name}` }), e = lore[i];
    e.extentions.da_wnode = w.id + ".overview";
    e.extentions.da_wfields = {}; ruledView(e).content = `[세계관: ${w.name}] ${w.desc}.`;
    made.push({ i, fid: null });
    for (const t of w.nodes) made.push(newWorldNode(o, k, `${w.id}.${t.id}`, { parent: top }));
  }
  syncRules(o, k);
  return { fid: top, made, packs: [...new Set(ws.flatMap((w) => w.packs))] };
}
