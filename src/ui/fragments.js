// 데스크톱 앱 조각 프롬프트: 원본 조각(vendor aibuild/fragments)에 앱 전용 조각을 더한다.
// - core.app-terms: docs/APP-TERMS.md 1~6절 그대로(늘 붙임) — 사용자가 앱의 말(노드·연쇄·꾸러미…)로 말해도 알아듣고 앱의 말로 답하게
// - block.schema: 블럭 JSON 규약(src/mcp/blockdoc.cjs, MCP 도구 설명과 같은 글)
import { addFragments, removeFragments, pickFragments, renderFragments, getFragment, listFragments } from "../../vendor/atelier/src/dev/aibuild/fragments/index.js";
import TERMS from "./appterms.gen.js";
import BLOCKDOC from "../mcp/blockdoc.cjs";

const sec = (n) => { const a = TERMS.indexOf(`## ${n}.`), b = TERMS.indexOf(`## ${n + 1}.`, a + 1); return a < 0 ? "" : TERMS.slice(a, b > a ? b : undefined).trim(); };
export const appTermsText = () => "[앱 용어 — 사용자는 아래 '사용자의 말'로 요청한다. 데이터로 옮겨 작업하고, 답·설명(why)은 앱의 말로 쓴다. 필드 이름(globalLore 등)으로 설명하지 마라. 기믹 말은 terms.gimmick, 블럭·꾸러미 말은 terms.blocks, 복장·에셋 이미지 말은 terms.assets 조각에]\n\n" + [1, 2, 3, 6].map(sec).join("\n\n");
addFragments([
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
