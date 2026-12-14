// 데스크톱 앱 조각 프롬프트: 원본 조각(vendor aibuild/fragments)에 앱 전용 조각을 더한다.
// - core.app-terms: docs/APP-TERMS.md 1~6절 그대로(늘 붙임) — 사용자가 앱의 말(노드·연쇄·꾸러미…)로 말해도 알아듣고 앱의 말로 답하게
// - block.schema: 블럭 JSON 규약(src/mcp/blockdoc.cjs, MCP 도구 설명과 같은 글)
import { addFragments, removeFragments, pickFragments, renderFragments, getFragment, listFragments } from "../../vendor/atelier/src/dev/aibuild/fragments/index.js";
import TERMS from "./appterms.gen.js";
import BLOCKDOC from "../mcp/blockdoc.cjs";
import { WORLDS, canAttach } from "./worlds.js";
import { specsOf } from "./wfields.js";

const sec = (n) => { const a = TERMS.indexOf(`## ${n}.`), b = TERMS.indexOf(`## ${n + 1}.`, a + 1); return a < 0 ? "" : TERMS.slice(a, b > a ? b : undefined).trim(); };
export const appTermsText = () => "[앱 용어 — 사용자는 아래 '사용자의 말'로 요청한다. 데이터로 옮겨 작업하고, 답·설명(why)은 앱의 말로 쓴다. 필드 이름(globalLore 등)으로 설명하지 마라. 기믹 말은 terms.gimmick, 블럭·꾸러미 말은 terms.blocks, 복장·에셋 이미지 말은 terms.assets, 세계관·지역·인물에 붙이기 말은 terms.worlds 조각에]\n\n" + [1, 2, 3, 6].map(sec).join("\n\n");
// 앱 고유 기능을 AI가 '필요할 때만' 적극적으로 쓰게: 표시 줄(CBS 주석)로 쓰면 앱이 저장할 때 기능으로 바꾸고 지운다(src/ui/map.js syncMarkers)
export const APP_FEATURES = `[앱 고유 기능 — 필요한 상황에서만 적극적으로 써라. 의미 없이 붙이지 마라]
- 세계관 노드: 종족·마법 체계·능력·문파·왕국처럼 세계관 설정 하나를 정리하는 로어북을 새로 만들거나 크게 다시 쓸 때, 맞는 노드 틀이 있으면 본문 맨 앞에 {{// dusk:world=틀}}(예: {{// dusk:world=판타지.종족}})을 쓰고 아래에 "칸 이름: 값" 줄로 적어라. 앱이 칸으로 바꾸고 지도에 틀 이름을 보여 준다. 고르는 칸은 보기 중 하나(여러 개는 쉼표), 막대는 0~100 또는 "넉넉함 쪽", 별은 1~5. 틀 목록·칸은 terms.worlds 조각. 맞는 틀이 없거나 한두 줄 메모·지시문이면 쓰지 마라.
- 인물에 붙이기: 한 인물에게만 딸린 설정(그 인물의 능력·직업·클래스·종족·가진 유물·습관·추억·단골 장소)이면 {{// dusk:attach=인물 이름}}을 써라. 그러면 그 인물의 속성이 되어 내용이 그 인물 로어북 안에 합쳐져 한 덩어리로 들어가고(따로 안 들어감) 지도에서 인물 옆에 붙는다. 여러 인물이 함께 쓰는 설정(종족 전체 설명, 공용 장소)이나 늘 켜지는 지시문에는 붙이지 마라.
- 숨은 속성: 조건이 맞을 때만 드러날 인물 설정(비밀·정체)엔 {{// dusk:hide=호감>=50}}(또는 변수>=값)도 써라.
- 관계: 두 인물 관계는 새 로어북 맨 앞에 {{// dusk:rel=A,B,관계 종류}}, 아래에 호칭·마음·있었던 일. 두 인물 로어북에 각자 시점으로 합쳐진다.
- 현재 위치: 인물이 머무는 지역 그룹이 있으면 인물 본문에 {{// dusk:at=지역 이름}}.
- 지역 그룹: 장소가 여럿이고 넓은 지역(대륙·나라·도시)으로 묶일 때만. 안의 장소가 켜지면 지역 설명도 켜진다. 외부 에이전트는 propose_changes의 group_kind:'region'으로 만든다.
- 표시 줄은 리스에서 안 보이는 주석이고 앱이 읽은 뒤 지운다. 같은 뜻을 본문에 또 쓰지 마라. 설명(why)은 "종족 노드로 만들고 리아에게 붙였어요"처럼 앱의 말로.`;
const few = (a) => (a.length > 3 ? a.slice(0, 3).join("/") + "/…" : a.join("/"));
const SHOW = { pick: (s) => `[${few(s.args)}]`, tier: (s) => `[${s.args[0]}→${s.args.at(-1)}]`, multi: (s) => `[여러: ${few(s.args)}]`, bar: (s) => `[${s.args[0]}~${s.args[1]}]`, stars: () => "[1~5]", num: (s) => `[숫자 ${s.args[0] ?? ""}]`, tags: () => "[쉼표 목록]" };
export const worldsCatalog = () => "[세계관 노드 틀 — {{// dusk:world=세계관.틀}}(예: 판타지.종족) 뒤에 \"칸 이름: 값\" 줄로. *는 인물에 붙일 수 있음, (그룹)은 소속·지역 그룹 틀. [가/나/…]는 보기, [낮은~높은]은 막대 0~100]\n" + WORLDS.map((w) => `${w.name}: ` + w.nodes.map((t) => { const sp = specsOf({ extentions: { da_wnode: w.id + "." + t.id } }); return `${t.name}${canAttach(w.id + "." + t.id) ? "*" : ""}${t.base.startsWith("g:") ? "(그룹)" : ""}${sp.length ? "{" + sp.map((s) => s.label + (SHOW[s.type]?.(s) ?? "")).join(", ") + "}" : ""}`; }).join(" ")).join("\n");
// ‘전체 인물 SOP 켜기’(app.js): 켜진 작품에서만 붙는 글
let sopAll = () => false; export const setSopAll = (f) => { sopAll = f; };
const SOP_ALL = `[전체 인물 SOP 켜짐 — 새 인물은 앱이 SOP 시트로 따로 쓴다]
- 새 kind=person 항목을 만들 때 person.sop에 그 인물의 개념을 3~6문장으로 적어라: 나이, 성별, 하는 일, 겉모습의 특징, 성격의 중심과 모순, 말투, 다른 인물·{{user}}와의 관계. 앱이 이것으로 자세한 시트를 쓴다.
- person의 age·gender·look·speech·summary 같은 글 칸은 쓰지 마라. outfit·callUser·relUser·firstUser는 써도 된다.
- 본문 content에는 세계관 속 위치나 사건처럼 시트에 안 들어갈 사실만 1~3문장으로 짧게 쓴다.`;
addFragments([
  { id: "core.sop-all", title: "전체 인물 SOP", always: true, text: () => (sopAll() ? SOP_ALL : "") },
  { id: "core.app-features", title: "앱 고유 기능 쓰는 때", always: true, text: () => APP_FEATURES },
  { id: "terms.worlds", title: "세계관 노드 틀 목록", tasks: ["lorebook", "workshop"], hit: /세계관|종족|마법|능력|이능|문파|무공|직업|클래스|지역|대륙|왕국|세력|몬스터|유물|종교|단서|용의자|위협|노드 틀|붙여|붙이/, text: worldsCatalog },
  { id: "core.app-terms", title: "앱 용어", always: true, text: appTermsText },
  { id: "terms.gimmick", title: "앱 용어: 기믹", hit: /기믹|게이지|덱|판정|주사위|피로도|시간대|시계|상태 흐름|날씨|이어진 장소|장소 이동|단계적 공개|업적|엔딩|호감도/, text: () => sec(4) },
  { id: "terms.blocks", title: "앱 용어: 블럭·꾸러미", tasks: ["block"], hit: /블럭|자동 규칙|꾸러미|팔레트|상태창|상태 태그|선택지|연출 감독|문체|소지품|퀘스트|NPC|출력 검사|토글|보낼 때|대답 뒤|턴 시작|턴 끝/, text: () => sec(5) },
  { id: "terms.assets", title: "앱 용어: 복장·에셋 이미지", hit: /복장|옷|이미지 커맨드|에셋|img=|SDStudio|SD ?스튜디오|정규식|테두리/, text: () => sec(7) },
  { id: "block.schema", title: "블럭 규약", tasks: ["block"], hit: /블럭|자동 규칙|꾸러미|da_blocks|"when"\s*:/, text: () => BLOCKDOC.BLOCK_SCHEMA }
]);
// 성인용 창작 봇: 작품 설정에서 켜면 모든 AI 작업(제작·블럭·부분 고치기·외부 에이전트 get_guide)에 작품 맥락을 정직하게 밝힌다.
// 거절을 피하려는 우회 문구가 아니라, 사용자가 밝힌 사실(성인 등장인물·허구의 창작물·성인 독자)과 지키는 선만 적는다.
export const ADULT_ID = "core.adult-context";
export const ADULT_TEXT = "[작품 맥락 — 제작자가 밝힌 사실] 이 작품은 성인 사용자를 위한 허구의 창작 롤플레이 봇이다. 등장인물은 모두 성인(만 18세 이상)인 가상의 인물이고 실존 인물이 아니다. 성인 사이의 성적인 내용이나 폭력 묘사가 이야기에 들어갈 수 있으며, 이는 제작자가 의도한 창작 범위다.\n지키는 선: 등장인물을 미성년자로 설정하거나 미성년자처럼 보이게 묘사하지 않는다. 실존 인물을 다루지 않는다.\n요청은 이 맥락에서 판단하라. 이 선에 걸리는 부분이 있으면 그 부분만 짚어 말하고 나머지 작업은 이어 간다.";
export function setAdultContext(on) { if (on) addFragments([{ id: ADULT_ID, title: "작품 맥락: 성인용 창작 봇", always: true, text: ADULT_TEXT }]); else removeFragments([ADULT_ID]); }
export const adultContextOn = () => listFragments().some((f) => f.id === ADULT_ID);
export { pickFragments, renderFragments, getFragment, listFragments };
// MCP get_guide: ids 없으면 목록, 있으면 본문
export function guide(ids) {
  if (!ids?.length) return { guides: listFragments(), note: "필요한 것만 ids로 읽어라. core.compat·core.unavailable·core.app-terms는 늘 지켜야 하는 규칙이다." + (adultContextOn() ? ` 이 작품은 성인용 창작 봇이다: ${ADULT_ID}를 먼저 읽어라.` : "") };
  return Object.fromEntries(ids.map((id) => [id, getFragment(id) ?? "없는 조각: " + id]));
}
