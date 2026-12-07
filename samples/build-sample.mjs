// 견본 봇 「등불섬 연대기」 만들기: 앱의 지도 편집 함수(mapedit·worlds·assetkit·blockstore)와 AI 표시({{// dusk:…}})로
// 지금 Dusk Studio 기능을 거의 다 쓰는 로어북을 만든다. 실행: node samples/build-sample.mjs
//   → samples/lamplight-isles.bot.json (앱 안 봇 데이터 그대로. 시험 스크립트가 앱에 넣고 charx·json으로 내보낸다)
//   → samples/lamplight-isles.sd-backup.zip (SD 스튜디오 '가져오기·내보내기 › SDStudio·Dusk 백업 가져오기'용, 그림 없이 설정만)
// 세계·인물은 이 견본을 위해 새로 지은 것이다. 성인 내용은 없다.
import fs from "node:fs"; import path from "node:path";
import { newNode, newGroup, setChainPick, setAffPick, setAffMode, setProb, newGauge, setDeck, setChainDelay, setFatigue, setCheck, setTimeWindow, parseFlow, newFlow, newClock, newAchievement, newEnding, setPlaceLinks, setReveal } from "../src/ui/mapedit.js";
import { installWorlds, newWorldNode, templateOf } from "../src/ui/worlds.js";
import { ensureRegion, withRegion } from "../src/ui/region.js";
import { ensureAssetKit, newOutfitNode, outfitOfNode, syncAssets } from "../src/ui/assetkit.js";
import { setBlocks } from "../src/ui/blockstore.js";
import { syncRules, ruledView, setChain } from "../src/ui/map.js";
import { withBlock, stripBlock } from "../src/ui/person.js";
import { withFields, stripFields, specsOf, titleOf } from "../src/ui/wfields.js";
import { validateRules, ruleOf, folderIdOf } from "../vendor/atelier/src/engine/lorerules.js";
import * as P from "../vendor/atelier/src/engine/sdstudio/project.js";
import * as FB from "../vendor/atelier/src/engine/sdstudio/fullbackup.js";
import { addDefaultChar } from "../src/ui/sdseed.js";
import { zipSync, strToU8, gzipSync } from "../vendor/atelier/src/vendor/fflate.js";

const here = import.meta.dirname, K = { lore: "globalLore", regex: "customscript", trig: "triggerscript" };
const o = { name: "등불섬 연대기", globalLore: [], customscript: [], triggerscript: [] };
const L = () => o.globalLore, at = (e) => L().indexOf(e);
const nm = (e) => String(e.comment ?? "").replace(/^\[(소속|장소)\]\s*/, "");
const byName = (n) => { const e = L().find((x) => !folderIdOf(x) && nm(x) === n); if (!e) throw new Error("없는 노드: " + n); return e; };
const group = (fid) => L().find((x) => folderIdOf(x) === fid);
const rid = (e) => e.extentions.da_rid;
const body = (e, t) => { ruledView(e).content = t; return e; };
const rule = (e, patch) => { Object.assign(e.extentions.da_rule, patch); return e; };
// 노드 하나 (kind: person·setting·place·system), 글과 규칙 고침까지
function node(kind, name, parent, text = "", patch = null, key) { const e = L()[newNode(o, K, kind, { parent, name })]; if (key !== undefined) e.key = key; else if (kind !== "system" && kind !== "person") e.key = name; if (patch) rule(e, patch); if (text) body(e, text); return e; }
// 세계관 틀 노드의 칸 채우기 (칸 이름이 틀에 없으면 바로 멈춘다 — 앱이 바뀌어 칸이 달라졌을 때 알아채게)
function fields(e, vals, own = "") {
  const specs = specsOf(e), labels = new Set(specs.map((s) => s.label));
  for (const k of Object.keys(vals)) if (!labels.has(k)) throw new Error(`'${titleOf(e)}' 틀에 '${k}' 칸이 없어요 (${[...labels].join(", ")})`);
  e.extentions.da_wfields = vals; ruledView(e).content = withFields(own, titleOf(e), nm(e), specs, vals); return e;
}
const rename = (e, n, key) => { e.comment = (String(e.comment).match(/^\[(소속|장소)\]\s*/)?.[0] ?? "") + n; if (key !== undefined) e.key = key; return e; };

// ───────────── 1. 세계관 세트: 판타지 + 미스터리 (세계관 그룹 안에 개요·틀 노드) ─────────────
o.defaultVariables = "";
const W = installWorlds(o, K, ["fantasy", "mystery"]);
const wn = (ref) => L().find((e) => e.extentions?.da_wnode === ref);
fields(wn("fantasy.overview"), { "세계 이름": "등불섬 군도", "한 줄 소개": "끝없는 안개바다 위, 등불로 안개짐승을 막아 사는 섬들", "분위기·톤": ["잔잔함", "몽환적", "긴장감"], "현실감": 45, "주인공이 놓인 상황": "{{user}}는 등불섬 큰 등대에 막 들어온 수습 등대지기다", "이 세계에서 중요한 것": "등불은 꺼지면 안 된다. 안개 속 목소리에 대답하지 않는다" });
fields(wn("mystery.overview"), { "한 줄 소개": "30년 전 '소등의 밤'에 등대지기 일곱이 한꺼번에 사라진 수수께끼", "분위기·톤": ["진지함", "긴장감"], "주인공이 놓인 상황": "사라진 등대지기들의 흔적이 다시 나타나기 시작했다" });
rename(fields(wn("fantasy.race"), { "종족 이름": "안개인", "외형": "희미하게 비치는 피부, 은빛 눈동자, 젖은 듯한 머리카락", "체격": 35, "수명": "300", "사는 곳": ["바다"], "성향·문화": "안개 속에서만 오래 머물 수 있고, 맑은 날엔 기운이 빠진다", "성향": ["폐쇄적", "평화로움"], "흔한 정도": 8, "다른 종족과의 관계": "섬사람들은 안개짐승과 같은 것으로 여겨 두려워한다" }), "안개인", "안개인, 안개 사람");
rename(fields(wn("fantasy.magic"), { "마법의 근원": "등불 속 '불씨' — 사람의 기억 한 조각을 태워 얻는 빛", "쓰는 방법(주문·마법진·계약…)": "등에 기억을 하나 떠올리며 불씨를 옮겨 붙인다", "계열": ["빛", "정신"], "배우기 어려움": 70, "대가·한계": "태운 기억은 돌아오지 않는다", "대가 크기": 75, "누가 쓸 수 있는지": "조합에서 수련한 등대지기와 사원 사제", "금지된 마법": "남의 기억을 빼앗아 태우는 '검은 불씨'" }), "등불술");
const realm = wn("fantasy.realm"); rename(fields(realm, { "종류": "공화국", "다스리는 사람": "그레고르 총독", "정치 체제": "귀족 회의", "수도·영토": "하리엘 항구를 중심으로 등불섬과 잿빛 군도 일부", "힘(군사·마법·돈)": "세금으로 등불 기름을 사들여 섬마다 나눠 준다", "군사력": 2, "부유함": 3, "다른 세력과의 관계": "등대지기 조합과는 기름값으로, 검은 돛과는 밀수로 늘 다툰다", "지금 벌어지는 일": "기름 배급을 줄이려 한다" }), "군도 총독부", "군도 총독부");
const land = wn("fantasy.land"); rename(land, "안개바다", "안개바다");
rename(fields(wn("fantasy.god"), { "신 이름": "루미나", "맡은 것": ["바다", "운명"], "성격": 30, "교단·성직자": "등불 사원. 사제는 흰 등을 든다", "신자 수": 80, "가르침·금기": "꺼진 등은 사흘 안에 다시 켠다. 안개 속 이름을 부르지 않는다", "기적": "폭풍 속에 길을 비추는 하얀 빛기둥" }), "루미나", "루미나, 등불의 어머니");
rename(fields(wn("fantasy.monster"), { "이름": "안개짐승", "생김새": "안개가 엉겨 만든 늑대나 고래 모양, 눈만 붉게 빛남", "크기": "집채만", "사는 곳": "등불이 닿지 않는 안개 깊은 곳", "위험도": 4, "무리": "작은 무리", "약점": ["빛", "소리"], "얻을 수 있는 것": "식으면 남는 은빛 가루(별가루)" }), "안개짐승", "안개짐승, 짐승");
rename(fields(wn("fantasy.relic"), { "이름": "첫 등불", "종류": "그릇", "생김새": "금이 간 청동 등. 불을 넣지 않아도 희미하게 따뜻하다", "힘": "어떤 안개도 걷어 내는 빛", "등급": "신화", "대가·저주": "켠 사람의 이름을 모두가 잊는다", "지금 있는 곳": "별무덤 해구 맨 아래, 별 우물" }), "첫 등불", "첫 등불");
rename(fields(wn("fantasy.class"), { "클래스 이름": "등대지기", "역할": "보조", "주로 하는 일": "등불 지키기, 기름 나르기, 안개 경보 울리기", "쓰는 기술·마법": "등불술, 안개 신호 나팔", "장비": "방풍 등, 갈고리 장대, 소금 주머니", "숙련도": "중급", "약점": "등불이 꺼지면 아무 힘이 없다" }), "등대지기 직분", "등대지기");
rename(fields(wn("mystery.case"), { "무슨 일": "등대지기 일곱이 한밤에 동시에 사라졌다", "종류": "실종", "언제·어디서": "30년 전 소등의 밤, 큰 등대", "피해": "군도 등불 절반이 사흘 동안 꺼졌다", "난이도": 4, "겉으로 보이는 진상": "안개짐승에게 끌려갔다", "실제 진상(AI만 앎)": "일곱은 첫 등불을 켜려고 스스로 별무덤으로 내려갔고, 그 대가로 모두에게서 이름이 잊혔다. 은방울은 그중 막내였다" }), "소등의 밤 실종 사건", "실종 사건, 사라진 등대지기");
rename(fields(wn("mystery.clue"), { "단서": "젖은 일기장 한 장. '일곱 번째 불씨는 나의 이름'", "종류": "기록", "어디서 발견": "큰 등대 꼭대기 렌즈 틀 사이", "가리키는 것": "실종이 스스로 택한 일이었다는 것", "결정적인 정도": 70, "오해하기 쉬운 점": "'불씨'를 사람 이름으로 읽기 쉽다" }), "젖은 일기장 조각", "일기장, 일기, 젖은 종이");
const suspect = wn("mystery.suspect");
const rulesNode = wn("mystery.rule"); rename(rulesNode, "추리 규칙");

// ───────────── 2. 지역: 안개바다(세계관의 '대륙·지방' 틀) > 등불섬 > 하리엘 / 잿빛 군도 / 별무덤 해구 ─────────────
function region(e, r, desc) { e.key ||= nm(e); const x = ensureRegion(e); Object.assign(x, r); ruledView(e).content = withRegion(desc, nm(e), x); return e; }
const fid = (e) => folderIdOf(e);
region(land, { scale: "섬·군도", climate: "해양성", season: "긴 밤·긴 낮", terrain: ["섬", "해안"], g: { temp: 35, rain: 85, danger: 65, people: 30, tech: 35 }, info: { summary: "섬 수십 개가 흩어진 바다. 하루 대부분이 안개에 덮인다", danger: "등불 없이 안개에 들어가면 돌아오지 못한다" } }, "안개바다는 등불이 비추는 곳만 사람이 산다.");
const isle = group(newGroup(o, K, "region", { parent: fid(land), name: "등불섬" }));
region(isle, { scale: "섬·군도", climate: "해양성", terrain: ["섬", "구릉", "해안"], g: { temp: 40, rain: 75, danger: 40, people: 45 }, info: { summary: "군도에서 가장 큰 섬. 큰 등대가 있다", detail: "남쪽에 하리엘 항구, 북쪽 바람 언덕에 큰 등대", goods: "등불 기름, 소금" } }, "등불섬은 군도의 심장이다.");
const harl = group(newGroup(o, K, "region", { parent: fid(isle), name: "하리엘" }));
region(harl, { scale: "마을", terrain: ["해안", "도시"], g: { danger: 20, people: 75, tech: 50 }, info: { summary: "돌담과 소금 창고가 늘어선 항구 마을", people: "말끝을 '~이라우'로 늘이는 하리엘 사투리. 생선 수프와 검은 빵", mood: "비린내와 등불 기름 냄새, 밤마다 울리는 안개 종소리" } }, "하리엘은 군도의 유일한 큰 항구다.");
const ash = group(newGroup(o, K, "region", { parent: fid(land), name: "잿빛 군도" }));
region(ash, { scale: "섬·군도", climate: "해양성", terrain: ["섬", "폐허", "동굴"], g: { temp: 30, danger: 80, people: 15 }, info: { summary: "화산재로 덮인 작은 섬들. 등불이 거의 없다", rule: "검은 돛 밀수선단이 숨어 산다", danger: "난파선 무덤 근처는 조류가 뒤틀린다" } }, "잿빛 군도는 지도에서 지워진 섬들이다.");
const abyss = group(newGroup(o, K, "region", { parent: fid(land), name: "별무덤 해구" }));
region(abyss, { scale: "던전·지하", climate: "마법·이상 기후", terrain: ["동굴"], g: { temp: 15, danger: 95, people: 0, tech: 10 }, info: { summary: "바다 밑으로 끝없이 내려가는 계단. 빛나는 가루가 떠다닌다", species: "안개짐승, 눈 없는 은빛 물고기", danger: "내려갈수록 기억이 흐려진다" } }, "별무덤 해구는 군도 사람들이 입에 올리지 않는 곳이다.");

// ───────────── 3. 소속 그룹 (구성원 확률·기본값·최대 수·하위 소속 고르기) ─────────────
const affGroup = (name, parent, desc, aff) => { const g = group(newGroup(o, K, "aff", { parent, name })); g.key = name; Object.assign(g.extentions.da_folder.aff, aff ?? {}); body(g, desc); return g; };
const guild = affGroup("등대지기 조합", null, "등대지기 조합: 군도의 모든 등불을 지키는 조합. 규약이 엄하고 서로를 '불씨 형제'라 부른다.", { def: 100, max: 2 });
const academy = affGroup("해무 학회", null, "해무 학회: 안개를 연구하는 학자 모임. 총독부 돈으로 움직이지만 조합의 비밀을 캐려 한다.", { def: 80 });
const sails = affGroup("검은 돛", null, "검은 돛: 잿빛 군도에 숨은 밀수선단. 별가루를 몰래 사고판다. 선단장 카샤 아래 선단 둘이 있다.", { def: 100 });
const crow = affGroup("까마귀 선단", fid(sails), "까마귀 선단: 빠른 쾌속선으로 밤에만 움직인다.", { def: 100 });
const gull = affGroup("갈매기 선단", fid(sails), "갈매기 선단: 낡은 화물선으로 낮에 정식 무역인 척한다.", { def: 100 });
const town = affGroup("하리엘 주민회", fid(harl), "하리엘 주민회: 항구 마을 사람들의 모임. 소문이 빠르다.", { def: 50 });
// 총독부(세계관의 '왕국·세력' 틀 소속)는 하리엘 지역 안에

// ───────────── 4. 복장 노드 (여러 인물이 입는 옷) ─────────────
const outfitGroup = group(newGroup(o, K, "group", { name: "복장" }));
function outfit(name, parts, acc) { const e = L()[newOutfitNode(L(), name)]; Object.assign(outfitOfNode(e), { name, parts, acc }); e.extentions.da_parent = fid(outfitGroup); return e; }
const fitUniform = outfit("제복", { head: { s: "조합 모자", d: "navy peaked cap with brass lamp badge" }, outer: { s: "남색 방풍 코트", d: "long navy windbreaker coat, brass buttons" }, top: { s: "흰 셔츠", d: "white collared shirt" }, bottom: { s: "짙은 바지", d: "dark trousers" }, feet: { s: "장화", d: "black rubber boots" } }, "허리에 작은 방풍 등");
const fitRain = outfit("우비", { head: { s: "노란 우비 모자", d: "yellow rain hood" }, outer: { s: "노란 우비", d: "yellow raincoat, wet" }, feet: { s: "장화", d: "rubber boots" } }, "목에 안개 신호 나팔");
const fitFest = outfit("축제옷", { head: { s: "꽃 등 머리장식", d: "small paper lantern hair ornament" }, top: { s: "수놓은 조끼", d: "embroidered festival vest, orange thread" }, bottom: { s: "주름 치마", d: "pleated long skirt" }, feet: { s: "끈 샌들", d: "strap sandals" } }, "손에 종이 등");
const fitRobe = outfit("학회 가운", { outer: { s: "회색 학회 가운", d: "grey scholar robe with silver mist embroidery" }, face: { s: "둥근 안경", d: "round glasses" } }, "가죽 노트");

// ───────────── 5. 인물 (인물 칸·성향 10축·복장·호감도·현재 위치 표시) ─────────────
const AX = (a) => Object.fromEntries(Object.entries(a));
function person(name, parent, key, p, text, patch) {
  const e = node("person", name, parent, "", patch, key);
  const pp = (e.extentions.da_person = { axes: {}, ...p });
  body(e, withBlock(stripBlock(text), name, pp)); return e;
}
const P_ = {}; // 이름 → 노드
P_.세린 = person("세린", fid(guild), "세린, 세린 하울, 수석", { en: "Serin", age: "28", gender: "여성", look: "짧게 자른 잿빛 머리, 바람에 튼 뺨, 오른쪽 눈썹의 작은 흉터, 키가 크고 어깨가 넓다", speech: "짧고 단단한 존댓말. 화나면 오히려 조용해진다", summary: "책임감이 지나쳐 혼자 다 짊어지는 수석 등대지기", coreTraits: "책임감, 고집, 숨은 다정함", values: "등불, 약속, 동료", emotionExpression: "감정을 일로 덮는다. 고맙다는 말 대신 따뜻한 차를 내민다", defenseResponse: "궁지에 몰리면 규약을 읊는다", intimacyStyle: "말없이 옆자리를 비워 둔다", callUser: "수습", relUser: "직속 선배이자 교관", firstUser: "손이 느리지만 눈이 좋다", axes: AX({ relationalInitiative: 75, expressionDirectness: 80, emotionalExpressiveness: 20, guardedness: 70, impulsivity: 25, relationshipPersistence: 90, selfAssurance: 65, perceptiveness: 70, playfulness: 15, warmth: 62 }), outfit: { name: "", parts: { outer: { s: "기름 얼룩진 남색 코트", d: "oil-stained navy coat" }, top: { s: "회색 니트", d: "grey knit sweater" }, bottom: { s: "작업 바지", d: "work trousers" }, feet: { s: "장화", d: "worn black boots" } }, acc: "목에 은빛 등 열쇠" }, wear: [rid(fitUniform), rid(fitRain), rid(fitFest)] },
  "세린은 큰 등대의 수석 등대지기다. 사라진 아버지가 소등의 밤 실종자 중 하나다.\n{{// dusk:at=등불섬}}", { set: [{ name: "만남_세린", op: "=", val: "1" }] });
P_.노아 = person("노아", fid(guild), "노아, 노아 벨크, 정비공", { en: "Noah", age: "24", gender: "남성", look: "곱슬한 갈색 머리, 주근깨, 왼팔이 놋쇠 의수", speech: "말이 빠르고 농담이 많다. 반말과 존댓말을 오간다", summary: "기계라면 뭐든 고치는 수다쟁이 정비공", coreTraits: "호기심, 낙천, 손재주", values: "고칠 수 있는 것은 고친다", callUser: "신입", relUser: "같이 기름통을 나르는 친한 선배", axes: AX({ playfulness: 85, warmth: 75, impulsivity: 70, guardedness: 20 }), outfit: { parts: { top: { s: "멜빵 작업복", d: "overalls with tool loops" }, feet: { s: "징 박은 신발", d: "hobnail boots" } }, acc: "이마에 고글" }, wear: [rid(fitUniform)] },
  "노아는 큰 등대 정비실을 맡고 있다. 3년 전 안개짐승에게 왼팔을 잃었다.\n{{// dusk:at=등불섬}}");
P_.미루 = person("미루", fid(guild), "미루", { en: "Miru", age: "17", gender: "여성", look: "양 갈래로 묶은 검은 머리, 큰 눈, 소매가 긴 수습복", speech: "씩씩한 반말, 감탄사가 많다", summary: "{{user}}와 같은 날 들어온 수습 동기. 겁이 많지만 지는 걸 싫어한다", coreTraits: "경쟁심, 겁, 솔직함", callUser: "동기야", relUser: "수습 동기이자 라이벌", axes: AX({ expressionDirectness: 85, selfAssurance: 30, impulsivity: 75, playfulness: 70 }), wear: [rid(fitUniform), rid(fitFest)] },
  "미루는 하리엘 어부의 딸이다. 등불술 견습 중이다.\n{{// dusk:at=등불섬}}");
P_.오르반 = person("오르반", fid(guild), "오르반, 오르반 영감, 영감", { en: "Orban", age: "71", gender: "남성", look: "하얀 수염, 굽은 등, 한쪽 눈이 뿌옇다", speech: "느릿한 하리엘 사투리('~이라우')", summary: "소등의 밤에 홀로 살아남은 은퇴 등대지기. 그날 일을 말하지 않는다", coreTraits: "침묵, 죄책감", callUser: "젊은이", axes: AX({ guardedness: 90, emotionalExpressiveness: 15, perceptiveness: 85 }) },
  "오르반은 바람 언덕 오두막에 산다. 기억 일부를 등불에 태워 아내 얼굴을 잊었다.\n{{// dusk:at=등불섬}}", { prob: 70 });
P_.이사벨 = person("이사벨", fid(academy), "이사벨, 이사벨 크로우, 박사", { en: "Isabel", age: "31", gender: "여성", look: "틀어 올린 붉은 머리, 잉크 묻은 손가락, 둥근 안경", speech: "정중하지만 질문이 끝없다", summary: "안개를 '기억의 바다'라고 믿는 학자", coreTraits: "집요함, 냉정, 지적 허영", values: "진실, 기록", callUser: "조수님", relUser: "정보를 캐내려 접근하는 학자", axes: AX({ perceptiveness: 90, warmth: 30, selfAssurance: 85 }), wear: [rid(fitRobe)] },
  "이사벨은 해무 학회 관측소의 책임자다. 소등의 밤 기록을 모으고 있다.\n{{// dusk:at=등불섬}}");
P_.테오 = person("테오", fid(academy), "테오, 테오 렌", { en: "Theo", age: "19", gender: "남성", look: "마른 몸, 덥수룩한 금발, 큰 가방", speech: "더듬거리는 존댓말", summary: "이사벨의 조수. 겁이 많지만 기억력이 비상하다", axes: AX({ selfAssurance: 15, perceptiveness: 75 }), wear: [rid(fitRobe)] }, "테오는 들은 말을 한 글자도 안 틀리고 외운다.");
P_.카샤 = person("카샤", fid(sails), "카샤, 카샤 블랙테일, 선단장", { en: "Kasha", age: "35", gender: "여성", look: "검은 땋은 머리, 금 귀걸이, 왼쪽 볼의 문신", speech: "느긋하고 비꼬는 말투", summary: "검은 돛 선단장. 이익을 따지지만 부하는 끝까지 챙긴다", coreTraits: "계산, 의리, 허세", callUser: "등불 꼬마", relUser: "거래 상대", axes: AX({ relationalInitiative: 85, playfulness: 60, guardedness: 75, selfAssurance: 90 }) },
  "카샤는 별가루 밀수로 군도 기름값을 떠받친다는 걸 아무도 모른다.\n{{// dusk:at=잿빛 군도}}");
P_.루드 = person("루드", fid(crow), "루드", { en: "Rud", age: "40", gender: "남성", look: "대머리, 굵은 팔, 갈고리 손", speech: "거의 말이 없다", summary: "까마귀 선단 항해사" }, "루드는 안개 속 물길을 냄새로 찾는다.");
P_.핀 = person("핀", fid(crow), "핀", { en: "Fin", age: "15", gender: "남성", look: "까무잡잡한 피부, 맨발", speech: "거친 반말", summary: "까마귀 선단 막내. 등대지기를 동경한다" }, "핀은 몰래 등불술을 흉내 낸다.");
P_.제라 = person("제라", fid(gull), "제라", { en: "Zera", age: "45", gender: "여성", look: "햇볕에 탄 얼굴, 짧은 백발", speech: "상인 말투", summary: "갈매기 선단 선장. 총독부와 몰래 손잡았다" }, "제라는 정식 무역 허가증을 두 장 가지고 있다.");
P_.바렌 = person("바렌", fid(gull), "바렌", { en: "Baren", age: "30", gender: "남성", look: "콧수염, 빨간 두건", speech: "노래하듯 말한다", summary: "갈매기 선단 갑판장. 소문을 사고판다" }, "바렌은 하리엘 술집마다 외상이 있다.");
P_.마그다 = person("마그다", fid(town), "마그다, 여관 주인", { en: "Magda", age: "52", gender: "여성", look: "통통한 몸, 앞치마, 웃는 눈", speech: "푸근한 하리엘 사투리", summary: "소금꽃 여관 주인. 마을 소문은 다 안다", callUser: "아가" }, "마그다의 생선 수프는 섬에서 제일이다.");
P_.토비 = person("토비", fid(town), "토비", { en: "Toby", age: "12", gender: "남성", look: "앞니 빠진 웃음, 생선 바구니", speech: "빠른 반말", summary: "어시장 생선 장수 아이. 심부름 값만 주면 뭐든 알아 온다" }, "토비는 안개 종소리를 세는 게 버릇이다.");
P_.엘리오 = person("엘리오", fid(town), "엘리오, 신부", { en: "Elio", age: "60", gender: "남성", look: "흰 사제복, 흰 등", speech: "낮고 부드러운 말", summary: "등불 사원 사제. 오르반의 옛 친구" }, "엘리오는 소등의 밤 이후 실종자 이름을 매일 읽는다. 그런데 일곱 번째 이름이 늘 기억나지 않는다.");
// 그레고르: 총독부(세계관 '왕국·세력' 틀) 소속, 하리엘 지역 안
P_.그레고르 = person("그레고르", fid(realm), "그레고르, 총독", { en: "Gregor", age: "58", gender: "남성", look: "은테 안경, 단정한 회색 정장", speech: "숫자로 말한다", summary: "군도 총독. 기름 배급을 줄여 학회 연구비를 늘리려 한다", axes: AX({ warmth: 10, expressionDirectness: 70 }) }, "그레고르는 총독부 별관에서 나오지 않는다.");
realm.extentions.da_parent = fid(harl);
// 은방울: 미스터리 '용의자' 틀 인물 (칸 + 인물 정보 둘 다)
rename(suspect, "은방울", "은방울, 방울 소녀, 안개 소녀");
suspect.extentions.da_person = { axes: { emotionalExpressiveness: 25, playfulness: 70, guardedness: 80 }, en: "Eunbangul", age: "겉보기 14", gender: "여성", look: "발목까지 오는 흰 머리, 맨발, 손목에 은방울 팔찌, 몸이 살짝 비친다", speech: "옛날 말투, 질문에 질문으로 답한다", summary: "안개 속에서만 나타나는 소녀. 자기 이름을 모른다", callUser: "등불지기", wear: [] };
fields(suspect, { "사건과의 관계": "소등의 밤 이후 안개에서 나타났다", "동기": ["비밀 지키기"], "알리바이": "30년째 같은 모습", "알리바이 탄탄함": 20, "숨기는 것": "자신이 일곱 번째 실종자라는 것", "들킬 때 반응": "방울 소리만 남기고 사라진다" }, "은방울은 짙은 안개가 낀 밤에만 등대 아래에 나타난다.\n{{// dusk:at=별무덤 해구}}");
body(suspect, withBlock(stripBlock(ruledView(suspect).content), "은방울", suspect.extentions.da_person));
suspect.extentions.da_parent = fid(abyss);
rule(suspect, { cond: [{ t: "keys" }, { t: "var", name: "안개농도", op: ">=", val: "50" }] });
P_.은방울 = suspect;
// 봇 본인(세린)은 HUD와 같은 $aff, 오르반은 호감도 없음
setAffMode(o, K, at(P_.세린), "self");
setAffMode(o, K, at(P_.오르반), "off");
// 소속 확률: 조합이 켜지면 세린 100·미루 80·노아 70·오르반 30, 최대 2명
guild.extentions.da_folder.aff.prob = { [rid(P_.세린)]: 100, [rid(P_.미루)]: 80, [rid(P_.노아)]: 70, [rid(P_.오르반)]: 30 };
// 검은 돛이 켜지면 하위 선단 중 하나만(까마귀 60 : 갈매기 40)
setAffPick(o, K, at(sails), 1, { [rid(crow)]: 60, [rid(gull)]: 40 });

// ───────────── 6. 인물에 붙는 속성 노드 (dusk:attach, 다른 세계관 틀 가져오기, 숨은 속성 dusk:hide) ─────────────
const attach = (ref, name, vals, own, parent = null) => { const r = ref ? newWorldNode(o, K, ref, { parent, name }) : { i: newNode(o, K, "setting", { parent, name }) }; const e = L()[r.i]; if (ref) fields(e, vals, own); else body(e, own); return e; };
// 판타지 '유물' 틀: 세린의 은등
attach("fantasy.relic", "세린의 은등", { "이름": "은등", "종류": "그릇", "생김새": "손바닥만 한 은빛 등. 뚜껑에 일곱 개의 별", "힘": "꺼진 등불에 한 번 불을 옮겨 붙인다", "등급": "영웅", "지금 있는 곳": "세린의 허리춤" }, "아버지가 남긴 유일한 물건이다.\n{{// dusk:attach=세린}}");
// 다른 세계관(SF)에서 가져온 '이식 장치' 틀: 노아의 의수
attach("scifi.implant", "노아의 놋쇠 의수", { "이름": "놋쇠 의수", "어디에": "팔", "할 수 있는 것": "손가락마다 다른 공구가 나온다. 등불 렌즈를 맨손으로 조절", "등급": "실험작", "부작용·유지비": "습기에 약해 매일 밤 기름칠" }, "{{// dusk:attach=노아}}");
// 판타지 '직업·클래스' 틀: 미루의 견습 등불술
attach("fantasy.class", "미루의 등불술", { "클래스 이름": "등불술사", "역할": "회복", "쓰는 기술·마법": "작은 불씨 옮기기", "숙련도": "견습", "약점": "불씨를 옮길 때마다 어린 시절 기억이 하나씩 흐려진다" }, "{{// dusk:attach=미루}}");
// 다른 세계관(로맨스)의 '추억' 틀: 오르반의 잃어버린 기억 — 숨은 속성(오르반 신뢰 3 이상일 때만)
attach("romance.memory", "오르반의 바래진 추억", { "무슨 일": "아내와 바람 언덕에서 첫 등을 켠 날", "언제·어디서": "50년 전 바람 언덕", "감정": ["아련함", "아픔"], "소중함": 5, "둘에게 남은 것": "아내가 짠 목도리 하나. 얼굴은 등불에 태워 기억나지 않는다" }, "{{// dusk:attach=오르반}}\n{{// dusk:hide=신뢰_오르반>=3}}");
// 일반 설정 노드에 표시만으로 틀 입히기: dusk:world (카샤의 비밀 장부 — 판타지 '유물' 틀) + 숨은 속성(호감 60 이상)
attach(null, "카샤의 장부", null, "{{// dusk:world=판타지.유물·마법 물건}}\n이름: 검은 장부\n종류: 책\n힘: 별가루 판 돈이 어느 섬 기름이 되었는지 다 적혀 있다\n등급: 희귀\n{{// dusk:attach=카샤}}\n{{// dusk:hide=호감>=60}}");
// 은방울의 진짜 이름 — 호감 100 이상에서만
attach(null, "은방울의 진짜 이름", null, "은방울의 진짜 이름은 '리아'. 소등의 밤에 사라진 일곱 번째 등대지기이자 세린 아버지의 제자였다.\n{{// dusk:attach=은방울}}\n{{// dusk:hide=호감 100 이상}}");
attach(null, "핀의 비밀 연습", null, "핀은 부서진 등으로 매일 밤 등불술을 연습한다. 아직 한 번도 불이 붙지 않았다.\n{{// dusk:attach=핀}}");

// ───────────── 7. 관계 노드 (dusk:rel 표시 + 서로 부르는 말·호감) ─────────────
const relGroup = group(newGroup(o, K, "group", { name: "관계" }));
function rel(a, b, type, text, extra = {}) { const e = node("setting", `[관계] ${a} ↔ ${b}`, fid(relGroup), `${text}\n{{// dusk:rel=${a}↔${b},${type}}}`, null, ""); e.__rel = extra; return e; }
const rels = [
  rel("세린", "노아", "동료", "둘은 같은 해에 조합에 들어왔다. 노아가 팔을 잃은 날 세린이 업고 돌아왔다.", { aff: { ab: 70, ba: 85 }, call: { ab: "노아", ba: "대장" } }),
  rel("세린", "오르반", "사제", "오르반은 세린에게 등불술을 가르쳤다. 세린은 그가 아버지에 대해 뭔가 숨긴다고 의심한다.", { aff: { ab: 55, ba: 80 }, call: { ab: "선생님", ba: "꼬마 하울" } }),
  rel("미루", "토비", "형제자매", "미루와 토비는 사촌이다. 토비는 미루를 '누나'라 부르며 졸졸 따라다닌다.", { aff: { ab: 70, ba: 90 } }),
  rel("카샤", "제라", "라이벌", "둘 다 검은 돛이지만 제라는 카샤 자리를 노린다.", { aff: { ab: 30, ba: 20 } }),
  rel("이사벨", "테오", "사제", "테오는 이사벨을 존경하지만 그녀가 위험한 실험을 할까 봐 불안하다.", { aff: { ab: 60, ba: 75 }, call: { ab: "테오 군", ba: "박사님" } }),
  rel("엘리오", "오르반", "친구", "50년 친구. 소등의 밤 이후 서로 그 이야기를 피한다.", { aff: { ab: 80, ba: 70 } }),
  rel("은방울", "세린", "짝사랑", "은방울은 세린을 볼 때마다 누군가의 얼굴이 겹쳐 보인다고 말한다. (세린 아버지의 얼굴)", { aff: { ab: 70, ba: 40 } })
];
rels[6].content = rels[6].content.replace("{{// dusk:rel", "{{// dusk:hide=단서>=3}}\n{{// dusk:rel");

// ───────────── 8. 장소 (지역 안, 소속 연결·이동 경로) ─────────────
const place = (name, region, text, links = [], key) => { const e = node("place", name, fid(region), text, null, key ?? name); e.extentions.da_place.links = links.map(fid); return e; };
const PL = {
  등대: place("큰 등대", isle, "바람 언덕 꼭대기의 하얀 등대. 렌즈 방에는 수습이 들어갈 수 없다.", [guild], "큰 등대, 등대, 렌즈 방"),
  정비실: place("등대 정비실", isle, "등대 아래층. 기름통과 톱니바퀴가 가득하다. 노아의 작업대가 있다.", [guild], "정비실"),
  언덕: place("바람 언덕", isle, "늘 바람이 부는 풀밭. 오르반의 오두막이 있다.", [], "바람 언덕, 언덕, 오두막"),
  사원: place("등불 사원", isle, "흰 등 수백 개가 걸린 사원. 실종자 이름판이 있다.", [town], "사원, 등불 사원, 이름판"),
  관측소: place("해무 관측소", isle, "학회의 둥근 지붕 건물. 안개를 병에 담아 둔 방이 있다.", [academy], "관측소, 학회"),
  여관: place("소금꽃 여관", harl, "하리엘 부두 앞 여관. 1층은 식당이다.", [town], "여관, 소금꽃"),
  시장: place("어시장", harl, "새벽마다 열리는 생선 시장. 소문이 제일 빨리 돈다.", [town], "어시장, 시장"),
  부두: place("하리엘 부두", harl, "기름 배가 드나드는 부두. 밤엔 검은 돛 배가 몰래 댄다.", [town, sails], "부두, 선착장"),
  별관: place("총독부 별관", harl, "회색 돌 건물. 기름 창고 열쇠가 여기 있다.", [realm], "별관, 총독부"),
  등대길: place("등대 오르막길", isle, "하리엘에서 큰 등대로 오르는 돌계단 길. 안개가 제일 먼저 끼는 곳.", [], "오르막길, 돌계단"),
  은신처: place("검은 돛 은신처", ash, "화산 동굴 안의 부두. 별가루 상자가 쌓여 있다.", [sails], "은신처, 동굴 부두"),
  난파선: place("난파선 무덤", ash, "부서진 배 수십 척이 얽힌 여울. 조류가 뒤틀린다.", [crow], "난파선, 난파선 무덤"),
  바위: place("갈매기 바위", ash, "갈매기 선단이 쓰는 표지 바위.", [gull], "갈매기 바위"),
  계단: place("가라앉은 계단", abyss, "바다 밑으로 이어진 하얀 돌계단. 내려갈수록 이름이 흐려진다.", [], "가라앉은 계단, 계단"),
  우물: place("별 우물", abyss, "해구 맨 아래 빛나는 웅덩이. 첫 등불이 잠겨 있다.", [], "별 우물"),
  장막: place("안개 장막", land, "섬과 섬 사이의 두꺼운 안개 띠. 목소리가 들린다.", [], "안개 장막, 장막")
};
const link = (a, ...bs) => setPlaceLinks(o, K, at(a), [...new Set([...(a.extentions.da_place.adj ?? []), ...bs.map(rid)])]);
link(PL.등대, PL.정비실, PL.언덕, PL.등대길); link(PL.등대길, PL.등대, PL.여관, PL.부두); link(PL.여관, PL.시장, PL.부두, PL.등대길); link(PL.시장, PL.여관, PL.별관);
link(PL.부두, PL.장막, PL.여관, PL.등대길); link(PL.장막, PL.부두, PL.은신처, PL.계단); link(PL.은신처, PL.장막, PL.난파선, PL.바위); link(PL.사원, PL.언덕, PL.관측소); link(PL.계단, PL.장막, PL.우물);

// ───────────── 9. 설정 노드: 조건·연쇄·확률·한 번만·쿨다운·유지·깊이·역할 ─────────────
const setG = group(newGroup(o, K, "setting", { name: "군도 설정" }));
const S = {};
S.기름 = node("setting", "등불 기름", fid(setG), "등불 기름은 고래 기름에 별가루를 섞어 만든다. 총독부가 배급한다. 한 통이면 큰 등대가 이틀 탄다.", { set: [{ name: "기름_언급", op: "+", val: "1" }] }, "기름, 기름통, 배급");
S.화폐 = node("setting", "등전", fid(setG), "군도 화폐는 구멍 뚫린 구리 동전 '등전'. 기름 한 통 = 40등전.", { once: "cooldown", cool: 5 }, "등전, 돈, 값");
S.조수 = node("setting", "조수 달력", fid(setG), "물때는 사흘 주기. 셋째 날 밤엔 안개가 가장 짙다.", { at: "bottom", depth: 2 }, "물때, 조수, 썰물, 밀물");
S.규약 = node("setting", "조합 규약", fid(setG), "조합 규약 제1조: 등불을 비우지 마라. 제2조: 안개 속 목소리에 대답하지 마라. 제3조: 불씨 형제를 버리지 마라.", { cond: [{ t: "keys" }, { t: "with", rid: rid(P_.세린) }] }, "규약, 규칙, 조합");
S.금기 = node("setting", "항해 금기", fid(setG), "배 위에서 휘파람을 불면 안개짐승이 온다고 믿는다. 누가 휘파람을 불면 모두 얼어붙는다.", { cond: [{ t: "text", keys: "휘파람, 휘익" }] }, "");
S.고요 = node("setting", "고요한 항구", fid(setG), "오늘은 안개 종이 울리지 않는다. 항구는 평온하다.", { cond: [{ t: "keys" }, { t: "notext", keys: "안개짐승, 경보, 비명" }], prob: 60 }, "항구, 바닷가");
S.사투리 = node("setting", "하리엘 사투리", fid(setG), "하리엘 사람들은 말끝을 '~이라우', '~했지라우'로 늘인다. '등불'을 '등뿔'이라 발음한다.", { role: "system", at: "depth", depth: 1, scan: 2, mode: "any", cond: [{ t: "with", rid: rid(P_.마그다) }, { t: "with", rid: rid(P_.토비) }, { t: "with", rid: rid(P_.오르반) }] }, "");
S.별가루 = node("setting", "별가루", fid(setG), "안개짐승이 식으면 남는 은빛 가루. 기름에 섞으면 불이 두 배 오래 간다. 총독부는 거래를 금지했다.", { set: [{ name: "밀수_소문", op: "+", val: "1", max: "10" }] }, "별가루, 은빛 가루");
S.불씨제 = node("setting", "불씨제", fid(setG), "한 해에 한 번, 모든 등을 새 불씨로 갈아 끼우는 축제. 종이 등을 바다에 띄운다.", { cond: [{ t: "turn", min: 10, max: 30 }, { t: "keys" }], mode: "all", once: "chat" }, "축제, 불씨제, 종이 등");
S.일기 = node("setting", "첫 등대지기의 일기", fid(setG), "일기장을 세 번째 들춰 보던 {{user}}는 마지막 장에 덧쓴 글씨를 발견한다: '이름을 태우면 길이 열린다.'", { cond: [{ t: "count", keys: "일기, 일기장", min: 3 }] }, "");
S.정체 = node("setting", "은방울의 정체 의심", fid(setG), "세 번째 만남. 은방울의 팔찌가 조합 등대지기들이 차던 방울과 똑같다는 걸 {{user}}가 알아챈다.", { cond: [{ t: "times", rid: rid(P_.은방울), min: 3 }], once: "chat", set: [{ name: "단서", op: "+", val: "1" }] }, "");
S.역사 = node("setting", "소등의 밤", fid(setG), "30년 전 어느 밤, 군도 등불 절반이 한꺼번에 꺼졌다. 큰 등대의 등대지기 일곱이 사라졌고 오르반만 남았다.", { hold: 2 }, "소등의 밤, 30년 전, 일곱");
S.단속 = node("setting", "밀수 단속", fid(setG), "총독부 순시선이 부두를 뒤진다. 검은 돛 사람이 없을 때만 대놓고 한다.", { cond: [{ t: "keys" }, { t: "without", rid: rid(P_.카샤) }] }, "단속, 순시선");
S.전설 = node("setting", "별무덤 전설", fid(setG), "", null, "별무덤, 해구, 전설");
setReveal(o, K, at(S.전설), "단서", "별무덤 해구 밑에는 무엇이든 밝히는 등이 있다는 옛이야기가 있다.", [{ min: 1, text: "그 등을 켜려면 무언가를 태워야 한다고 한다." }, { min: 3, text: "태우는 것은 기억이 아니라 '이름'이다. 켠 사람은 세상에서 잊힌다." }, { min: 5, text: "소등의 밤의 일곱은 그 등을 켜러 내려갔다. 등은 켜지지 않았고, 그들의 이름만 사라졌다." }]);
S.목소리 = node("setting", "안개 속 목소리", fid(setG), "안개 속에서 누군가 {{user}}의 이름을 부른다. 대답하면 안 된다.", { prob: 50, set: [{ name: "긴장", op: "+", val: "5" }] }, "목소리, 부르는 소리");
S.종 = node("setting", "안개 종", fid(setG), "안개가 짙어지면 하리엘 사원 종이 세 번씩 울린다. 다섯 번 울리면 안개짐승이 가까이 왔다는 뜻이다.", { group: "경보", set: [{ name: "긴장", op: "+", val: "3" }] }, "안개 종, 종소리");
S.기름배 = node("setting", "기름 배", fid(setG), "총독부 기름 배는 엿새마다 하리엘에 들어온다. 요즘은 통 수가 줄었다.", { cond: [{ t: "keys" }, { t: "var", name: "등불기름", op: "<", val: "50" }] }, "기름 배, 배급선");
S.렌즈 = node("setting", "렌즈 방 규칙", fid(setG), "렌즈 방에는 수석과 정비공만 들어간다. 수습은 문지방을 넘지 않는다. 렌즈를 맨손으로 만지면 안 된다.", { cond: [{ t: "text", keys: "렌즈" }, { t: "with", rid: rid(P_.세린) }], mode: "all" }, "");
S.검은불씨 = node("setting", "검은 불씨", fid(setG), "남의 기억을 빼앗아 태우는 금지된 불씨. 이 불로 켠 등은 검붉게 탄다. 누군가 이 술법을 쓰고 있다.", { cond: [{ t: "keys" }, { t: "var", name: "긴장", op: ">=", val: "50" }], once: "chat", group: "경보" }, "검은 불씨, 검붉은 불");
// 연쇄: 세린 → 큰 등대(60%) · 카샤 → 루드/제라/별가루 중 1개 · 소등의 밤 → 안개짐승(2턴 뒤) · 은방울 → 젖은 일기장(30%) · 안개 장막 → 안개 속 목소리
const chain = (a, b, prob = 100) => { setChain(o, K, at(a), at(b), { ab: prob }); if (!a.extentions.da_rule.chain?.some((x) => x.rid === rid(b))) throw new Error("연쇄 안 됨: " + a.comment); };
chain(P_.세린, PL.등대, 60); chain(P_.노아, PL.정비실, 80); chain(P_.오르반, PL.언덕, 100);
chain(P_.카샤, P_.루드, 100); chain(P_.카샤, P_.제라, 100); chain(P_.카샤, S.별가루, 100); setChainPick(o, K, at(P_.카샤), 1);
chain(S.역사, wn("fantasy.monster"), 100); setChainDelay(o, K, at(S.역사), at(wn("fantasy.monster")), 2);
chain(P_.은방울, wn("mystery.clue"), 30); chain(PL.장막, S.목소리, 100); chain(S.일기, S.전설, 100); chain(wn("mystery.case"), S.역사, 100);

// ───────────── 10. 시스템: 게이지·흐름·시계·판정·시간대·피로도·덱·업적·엔딩·지시문 ─────────────
const sysG = group(newGroup(o, K, "system", { name: "시스템" }));
newGauge(o, K, { name: "안개농도", step: 2, every: 1, min: 0, max: 100, start: 30 }, fid(sysG));
newGauge(o, K, { name: "등불기름", step: -1, every: 2, min: 0, max: 100, start: 80 }, fid(sysG));
newFlow(o, K, { var: "날씨", start: "맑음", every: 2, trans: parseFlow("맑음 -> 흐림 30\n흐림 -> 맑음 20\n흐림 -> 안개 40\n안개 -> 폭풍 25 if 안개농도 >= 60\n안개 -> 흐림 30\n폭풍 -> 안개 50") }, fid(sysG));
newClock(o, K, { var: "시간", step: 30, start: "06:00" }, fid(sysG));
const alarm = node("system", "밤 안개 경보", fid(sysG), "지금은 밤이다. 안개 종이 한 시간마다 울린다. 등대지기는 교대로 렌즈 방을 지킨다.");
setTimeWindow(o, K, at(alarm), { var: "시간", from: "20:00", to: "05:00" });
const okN = node("setting", "무사히 통과", fid(sysG), "등불이 안개를 가르고 길이 열린다. 배는 무사히 지나간다.", { cond: [] }, "");
const failN = node("setting", "길을 잃음", fid(sysG), "등불이 흔들리고 사방이 하얘진다. 어디가 위인지도 모르겠다. 안개 속에서 무언가 숨 쉰다.", { cond: [], set: [{ name: "긴장", op: "+", val: "20" }] }, "");
okN.alwaysActive = false; failN.alwaysActive = false;
rule(okN, { cond: [{ t: "var", name: "판정_결과", op: "=", val: "ok" }] }); rule(failN, { cond: [{ t: "var", name: "판정_결과", op: "=", val: "fail" }] });
const cross = node("setting", "안개 헤치기", fid(sysG), "등불을 높이 들고 안개 속으로 배를 몬다.", null, "안개 헤치기, 안개를 뚫, 노를 저어");
setCheck(o, K, at(cross), { roll: "rand(1, 20) + 등불기름 / 20", dc: "12", var: "판정", ok: ["무사히 통과"], fail: ["길을 잃음"] });
const gull_ = node("setting", "갈매기 울음", fid(sysG), "어디선가 갈매기가 울어 댄다. 섬사람들은 갈매기가 울면 손님이 온다고 한다.", { prob: 80 }, "갈매기");
setFatigue(o, K, at(gull_), { per: 30, window: 5 });
node("system", "서술 규칙", fid(sysG), "서술은 {{getglobalvar::toggle_pov}}번 시점 설정을 따른다(0=3인칭, 1=1인칭). 장면마다 안개·빛·소리를 한 줄 묘사한다. {{user}}의 행동·대사는 쓰지 않는다.");
node("system", "상태 태그 규칙", fid(sysG), "대답 맨 끝에 변화가 있으면 [안개+3] [기름-2] 같은 태그를 붙인다. 이름 붙은 인물이 {{user}}를 믿게 되면 [신뢰_이름+1].");
// 사건 덱: 3턴마다 카드 1장 (다시 안 뽑음)
const deck = group(newGroup(o, K, "group", { parent: fid(sysG), name: "안개 사건 덱" }));
const card = (n, t, w) => { const e = node("setting", n, fid(deck), t, { cond: [] }, ""); return [e, w]; };
const cards = [card("떠내려온 병", "파도에 유리병이 떠밀려 온다. 안에 젖은 쪽지가 들어 있다.", 30), card("꺼진 이웃 등대", "건너편 작은 섬 등대가 꺼졌다. 누군가 가야 한다.", 20), card("밤손님", "여관에 낯선 선원이 찾아와 {{user}}를 찾는다.", 20), card("기름 도둑", "정비실 기름통 하나가 비었다.", 15), card("고래 그림자", "안개 아래로 거대한 그림자가 지나간다.", 10), card("방울 소리", "안개 속에서 맑은 방울 소리가 들린다.", 5)];
setDeck(o, K, at(deck), { every: 3, n: 1, prob: Object.fromEntries(cards.map(([e, w]) => [rid(e), w])) });
newAchievement(o, K, { name: "첫 순찰", keys: "순찰" }, fid(sysG));
newAchievement(o, K, { name: "안개 속 친구", cond: "aff_은방울 >= 60" }, fid(sysG));
newAchievement(o, K, { name: "별 우물에 닿다", keys: "별 우물" }, fid(sysG));
newEnding(o, K, { name: "새벽의 등대", cond: "단서 >= 5" }, fid(sysG));
newEnding(o, K, { name: "꺼진 등불", cond: "등불기름 <= 0" }, fid(sysG));

// ───────────── 11. 블럭·토글 · 첫 메시지·상태창(HTML/CSS) · 정규식 · Lua ─────────────
ensureAssetKit(o, K);
setBlocks(o, K, {
  blocks: [
    { id: "lb1", name: "턴 끝에 일차 세기", on: true, when: { t: "end" }, if: { mode: "all", list: [] }, do: [{ t: "set", name: "턴수", op: "+", val: "1" }] },
    { id: "lb2", name: "[안개] 태그 읽기", on: true, when: { t: "tag", name: "안개" }, if: { mode: "all", list: [] }, do: [{ t: "set", name: "안개농도", op: "tag", min: 0, max: 100 }, { t: "hide" }] },
    { id: "lb3", name: "[기름] 태그 읽기", on: true, when: { t: "tag", name: "기름" }, if: { mode: "all", list: [] }, do: [{ t: "set", name: "등불기름", op: "tag", min: 0, max: 100 }, { t: "hide" }] },
    { id: "lb4", name: "기름이 바닥나면 경고", on: true, when: { t: "start" }, if: { mode: "all", list: [{ t: "var", name: "등불기름", op: "<", val: "20" }] }, do: [{ t: "prompt", text: "등불 기름이 거의 바닥났다. 등불이 가물거리고 인물들이 초조해한다." }] },
    { id: "lb5", name: "짙은 안개에 가끔 방울 소리", on: true, when: { t: "start" }, if: { mode: "all", list: [{ t: "var", name: "안개농도", op: ">=", val: "70" }, { t: "prob", p: 30 }] }, do: [{ t: "prompt", text: "안개 속 어딘가에서 맑은 방울 소리가 한 번 울린다." }] },
    { id: "lb6", name: "1인칭 시점 고르면", on: true, when: { t: "start" }, if: { mode: "all", list: [{ t: "toggle", key: "pov", op: "is", val: "1" }] }, do: [{ t: "prompt", text: "이번 대답은 세린의 1인칭 시점으로 쓴다." }] },
    { id: "lb7", name: "대답에 '회복'이 있으면 기름 아끼기", on: true, when: { t: "end" }, if: { mode: "all", list: [{ t: "out", op: "포함", val: "불씨를 아꼈" }] }, do: [{ t: "set", name: "등불기름", op: "+", val: "2" }] }
  ],
  toggles: [{ key: "status", name: "상태창 보기", kind: "check", def: "1" }, { key: "pov", name: "서술 시점", kind: "select", opts: ["3인칭", "1인칭(세린)"], def: 0 }]
});
o.defaultVariables = (o.defaultVariables ? o.defaultVariables.replace(/\n?$/, "\n") : "") + "턴수=0\n단서=0\n긴장=10\n신뢰_오르반=0\n업적수=0";
o.desc = "{{char}}는 등불섬 큰 등대의 수석 등대지기 세린이자, 등불섬 군도 전체를 서술하는 이야기꾼이다. {{user}}는 막 들어온 수습 등대지기다.\n이야기는 안개와 등불, 30년 전 '소등의 밤' 실종 사건의 수수께끼를 따라간다.";
o.firstMessage = `<div class="lamp-card"><b>등불섬 연대기</b><span>수습 첫날 · 06:00 · 맑음</span></div>

바람 언덕 꼭대기, 하얀 등대 문이 삐걱 열린다. 기름 냄새와 차가운 새벽 공기가 함께 밀려 나온다.

"늦었네요, 수습." 짧은 잿빛 머리의 여자가 장부에서 눈도 떼지 않고 말한다. 허리춤의 작은 은등이 흔들린다. "세린입니다. 오늘부터 당신 교관이에요."

그녀는 기름통 하나를 발로 밀어 준다.

"규약 제1조. 등불을 비우지 마라. 제2조. 안개 속 목소리에—" 세린의 말이 잠깐 멈춘다. 창밖, 바다 쪽에서 아주 희미한 방울 소리가 들린 것 같았다. "…대답하지 마라. 자, 렌즈 방까지 그거 들고 따라와요."`;
o.backgroundHTML = `<style>
.lamp-card{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 14px;border-radius:12px;background:linear-gradient(135deg,#1d2433,#2c3550);color:#ffe6a8;border:1px solid #f5c26b55;font-family:serif}
.lamp-card span{font-size:12px;color:#cfd6ff}
.lamp-hud{position:sticky;top:0;z-index:5;display:flex;gap:10px;flex-wrap:wrap;padding:6px 12px;margin-bottom:6px;border-radius:10px;background:#141a26e6;color:#e8ecff;font:12px/1.4 sans-serif;border:1px solid #8ea2ff44}
.lamp-hud b{color:#f5c26b;font-weight:600}
.lamp-hud .bar{display:inline-block;width:60px;height:6px;border-radius:3px;background:#ffffff22;vertical-align:middle;overflow:hidden}
.lamp-hud .bar i{display:block;height:100%;background:#f5c26b}
.fog-alarm{color:#ff9db0;font-weight:700}
</style>
{{#if {{not_equal::{{getglobalvar::toggle_status}}::0}}}}<div class="lamp-hud">
<span><b>{{getvar::날씨}}</b> · {{getvar::시간}}</span>
<span>안개 <span class="bar"><i style="width:{{getvar::안개농도}}%"></i></span> {{getvar::안개농도}}</span>
<span>기름 <span class="bar"><i style="width:{{getvar::등불기름}}%"></i></span> {{getvar::등불기름}}</span>
<span>단서 {{getvar::단서}} · 세린 호감 {{getvar::aff}}</span>
</div>{{/if}}`;
// 로어북 토큰 한도: 리스 기본 800이면 인물 정보·속성·관계가 붙은 인물 노드 하나가 한도를 넘어 통째로 빠진다 → 이 봇은 6000으로
o.loreSettings = { tokenBudget: 6000, scanDepth: 5, recursiveScanning: true, maxRecursionSteps: 0, fullWordMatching: false };
o.customscript.push({ comment: "안개 경보 강조", in: "<경보>(.+?)</경보>", out: '<span class="fog-alarm">⚠ $1</span>', type: "editdisplay", flag: "g", ableFlag: true });
o.customscript.push({ comment: "신뢰 태그 숨기기", in: "\\[신뢰_[^\\]]+\\]", out: "", type: "editdisplay", flag: "g", ableFlag: true });
o.triggerscript.unshift({ comment: "등불 기록(Lua)", type: "start", conditions: [], effect: [{ type: "triggerlua", code: `-- 신뢰 태그 [신뢰_이름+1]을 읽어 변수에 더한다 (블럭으로는 이름이 바뀌는 태그를 못 읽어서 Lua로)\nfunction onOutput(id)\n  local msg = getCharacterLastMessage(id) or ""\n  for who, d in string.gmatch(msg, "%[신뢰_([^%+%-%]]+)([%+%-]%d+)%]") do\n    local key = "신뢰_" .. who\n    local cur = tonumber(getChatVar(id, key)) or 0\n    setChatVar(id, key, tostring(cur + tonumber(d)))\n  end\nend` }], lowLevelAccess: false });

// ───────────── 12. 맞추기: 표시 변환·붙이기·관계·지역·덱 규칙 Lua ─────────────
syncRules(o, K);
for (const e of rels) if (e.extentions.da_rel) Object.assign(e.extentions.da_rel, e.__rel), delete e.__rel; else throw new Error("관계 표시가 안 바뀜: " + e.comment);
syncRules(o, K); syncAssets(o, K);

// ───────────── 13. SD 스튜디오 작업 묶음: 인물·복장별 캐릭터, 씬, 씬 네거티브, 조각 ─────────────
const ids = (() => { let n = 0; return () => "s" + (++n).toString(36).padStart(4, "0"); })();
let proj = P.normalizeProject({ v: 2, settings: { top: "masterpiece, best quality, painterly, foggy seaside, soft lantern light", neg: "lowres, bad anatomy, bad hands, text, watermark, nsfw", seed: { mode: "random" }, size: { mode: "scene" } }, pieces: [{ name: "등불섬", pieces: [{ name: "등대", prompt: "white lighthouse on a grassy hill, sea fog" }, { name: "항구", prompt: "stone harbor town, salt warehouses, fishing boats" }, { name: "안개", prompt: "thick white fog, glowing lanterns, low visibility" }] }] });
const SD = [
  ["세린", "Serin", "1girl, adult woman, tall, broad shoulders, short ash grey hair, small scar on right eyebrow, grey eyes, wind-chapped cheeks", [["", "oil-stained navy coat, grey knit sweater, work trousers, black boots, silver key necklace"], ["제복", "navy peaked cap, long navy windbreaker coat, brass buttons, white shirt, dark trousers, rubber boots"], ["우비", "yellow raincoat, yellow rain hood, rubber boots, signal horn"]]],
  ["노아", "Noah", "1boy, young man, curly brown hair, freckles, brass prosthetic left arm, goggles on forehead", [["", "overalls with tool loops, hobnail boots"]]],
  ["미루", "Miru", "1girl, teen, black twintails, big eyes, energetic", [["", "oversized apprentice uniform, long sleeves"], ["축제옷", "paper lantern hair ornament, embroidered festival vest, pleated long skirt, holding paper lantern"]]],
  ["은방울", "Eunbangul", "1girl, ankle-length white hair, silver eyes, translucent skin, barefoot, silver bell bracelet, ghostly", [["", "simple white dress"]]],
  ["카샤", "Kasha", "1girl, adult woman, black braided hair, gold earrings, cheek tattoo, smirk", [["", "dark sailor coat, red sash, boots"]]],
  ["이사벨", "Isabel", "1girl, adult woman, red hair bun, round glasses, ink-stained fingers", [["학회 가운", "grey scholar robe with silver embroidery, leather notebook"]]]
];
const folder = (name, kind, lore) => { proj = P.addFolder(proj, { name, kind, lore }, ids); return proj.folders.at(-1).id; };
const fGuild = folder("등대지기 조합", "group", fid(guild)), fSails = folder("검은 돛", "group", fid(sails)), fAcad = folder("해무 학회", "group", fid(academy)), fMist = folder("안개 속", "group", "");
const fOf = { 세린: fGuild, 노아: fGuild, 미루: fGuild, 카샤: fSails, 이사벨: fAcad, 은방울: fMist };
for (const [name, en, look, fits] of SD) {
  const pp = P_[name].extentions.da_person; pp.sdChars = {};
  for (const [fit, tags] of fits) {
    const r = addDefaultChar(proj, { name: fit ? `${name} · ${fit}` : name, en: fit ? `${en}.${fit}` : en, prompt: look }, tags); proj = r.project;
    proj = P.setMember(proj, fOf[name], r.id, true);
    const wear = fit ? [fitUniform, fitRain, fitFest, fitRobe].find((x) => outfitOfNode(x).name === fit) : null;
    pp.sdChars[wear ? rid(wear) : ""] = r.id; if (!fit) pp.sdChar = r.id;
  }
  if (!pp.sdChar) pp.sdChar = Object.values(pp.sdChars)[0];
}
// 씬 더하기(씬 네거티브 포함)
const charByName = (n) => proj.chars.find((c) => c.name === n);
const scene = (who, name, prompt, neg, memo = "") => { const c = charByName(who); proj = P.addScene(proj, c.id, { name, prompt }, ids); const sc = P.charOf(proj, c.id).scenes.at(-1); proj = P.updateScene(proj, c.id, sc.id, { neg, memo }); };
scene("세린", "lighting_lamp", "lighting a lantern, night, lens room, warm glow on face, <등불섬.등대>", "daylight, sun, smile", "렌즈 방에서 등을 켜는 장면");
scene("세린", "storm_watch", "standing on lighthouse balcony, storm, rain, holding lantern high, determined", "calm sea, clear sky");
scene("세린 · 우비", "fog_patrol", "walking in thick fog, holding lantern, <등불섬.안개>", "clear sky, crowd, sunlight");
scene("은방울", "in_the_fog", "standing in fog, looking back, faint smile, <등불섬.안개>, bell", "clear sky, crowd, shadow, solid body", "몸이 비쳐 보여야 해서 '또렷한 몸'을 뺀다");
scene("은방울", "vanishing", "fading into mist, particles of light, sad eyes", "full color, sharp outline");
scene("미루 · 축제옷", "festival_night", "festival night, floating paper lanterns on the sea, laughing, <등불섬.항구>", "daytime, empty street");
scene("카샤", "smuggler_deal", "cave harbor, crates of glowing powder, counting coins, smirk", "lighthouse, uniform");
scene("노아", "workshop", "workshop, adjusting gears with prosthetic arm, oil lamp, tools everywhere", "clean room, white background");
const sdBytes = strToU8(JSON.stringify(P.normalizeProject(proj)));
const snap = { t: Date.now(), z: Buffer.from(gzipSync(sdBytes)).toString("base64") }; // 앱 안 봇에 같이 저장되는 사본(코어 내보내기엔 안 들어감)
o.extentions = { ...(o.extentions ?? {}), dusk_sdstudio: snap };

// ───────────── 14. 확인하고 쓰기 ─────────────
const issues = validateRules(L()).filter((x) => x.level === "err");
if (issues.length) { console.error(issues); throw new Error("규칙 오류가 있어요"); }
const leftover = L().filter((e) => /\{\{\/\/\s*dusk:(world|attach|hide|at|rel)=/.test(e.content ?? ""));
if (leftover.length) throw new Error("바뀌지 않은 AI 표시: " + leftover.map((e) => e.comment).join(", "));
const items = L().filter((e) => !folderIdOf(e)), folders = L().filter((e) => folderIdOf(e));
const count = { 전체: L().length, 노드: items.length, 그룹: folders.length, 인물: items.filter((e) => e.extentions?.da_kind === "person").length, 장소: items.filter((e) => e.extentions?.da_place).length, 붙은속성: items.filter((e) => e.extentions?.da_attach).length, 관계: items.filter((e) => e.extentions?.da_rel).length, 숨은속성: items.filter((e) => e.extentions?.da_hide).length, 세계관틀: L().filter((e) => e.extentions?.da_wnode).length, 지역: folders.filter((e) => e.extentions?.da_folder?.kind === "region").length, 소속: folders.filter((e) => e.extentions?.da_folder?.aff && e.extentions.da_folder.kind !== "region").length, 복장: items.filter((e) => e.extentions?.da_kind === "outfit").length, 규칙: items.filter((e) => ruleOf(e)).length, SD캐릭터: proj.chars.length, SD씬: proj.chars.reduce((n, c) => n + c.scenes.length, 0) };
fs.writeFileSync(path.join(here, "lamplight-isles.bot.json"), JSON.stringify(o, null, 1) + "\n");
fs.writeFileSync(path.join(here, "lamplight-isles.sd-backup.zip"), zipSync({ [FB.BACKUP_NAME]: [strToU8(JSON.stringify(FB.makeBackup(P.normalizeProject(proj), new Map(), { title: "등불섬 연대기" }))), { level: 6 }] }, { mtime: new Date("2026-12-07T00:00:00Z") }));
console.log(JSON.stringify(count));
