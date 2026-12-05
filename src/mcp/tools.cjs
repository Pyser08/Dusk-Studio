// 외부 에이전트에게 보여 줄 도구 목록 (설명은 에이전트가 읽는 글이라 구체적으로)
const { BLOCK_SCHEMA, BLOCK_CHANGE_DOC } = require("./blockdoc.cjs");
const work = { type: "string", description: "작품 id (list_works의 id). 비우면 앱에서 지금 열린 작품" };
const S = (props, required = []) => ({ type: "object", properties: props, required, additionalProperties: false });
module.exports = [
  { name: "list_works", description: "앱에 있는 봇(캐릭터)과 모듈 목록. id·종류·이름·설정 수를 돌려준다.", inputSchema: S({}) },
  { name: "open_work", description: "작품을 앱 화면에 연다 (사용자가 지도에서 같이 보게). 다른 도구도 id를 비우면 이 작품을 쓴다.", inputSchema: S({ id: work }, ["id"]) },
  { name: "get_work", description: "작품 구조 요약: 기본 정보 칸 길이, 로어북 항목(이름·종류·활성화 키·그룹 경로·켜짐·연쇄·글자 수), 정규식 스크립트, 트리거의 Lua 함수, 변수, 블럭 흐름(blocks: id·이름·문장·JSON, toggles). 본문은 read_items로.", inputSchema: S({ id: work }) },
  { name: "read_items", description: "본문 읽기. names는 로어북·정규식 항목 이름, fields는 desc·personality·scenario·firstMessage·alternateGreetings·backgroundHTML·defaultVariables·systemPrompt·description(모듈)·lua 중에서.", inputSchema: S({ id: work, names: { type: "array", items: { type: "string" } }, fields: { type: "array", items: { type: "string" } } }) },
  { name: "propose_changes", description: "수정안 내기. 앱의 검토 화면에 전후 차이와 너의 설명이 뜨고, 사용자가 적용/버리기를 고른다 (네가 직접 적용할 수는 없다). 각 변경의 why에 무엇을 왜 바꿨는지 한두 문장으로 적어라.\nchanges 항목:\n- {type:'lore', op:'upsert', name, new_name?, keys?, content?, kind?('person'|'setting'|'place'|'system'), group?(그룹 이름, ''면 맨 위), enabled?, why}\n- {type:'lore', op:'remove', name, why}\n- {type:'regex', op:'upsert', name, in?, out?, when?('editdisplay'|'editoutput'|'editinput'|'editprocess'|'disabled'), why} / {type:'regex', op:'remove', name, why}\n- {type:'field', field, value, why}  (desc·personality·scenario·firstMessage·backgroundHTML·defaultVariables·systemPrompt·description)\n- {type:'lua', code, why}  (사용자 Lua 전체를 바꾼다)\n" + BLOCK_CHANGE_DOC + "\n\n" + BLOCK_SCHEMA, inputSchema: S({ id: work, summary: { type: "string", description: "전체 변경을 한 문장으로" }, changes: { type: "array", items: { type: "object" } } }, ["summary", "changes"]) },
  { name: "get_guide", description: "리스(RisuAI·포켓리스·리스바드) 작성 안내 조각과 앱 용어 사전. ids를 비우면 조각 목록(id·제목·글자 수), ids를 주면 본문. 로어북 데코레이터·CBS·정규식·트리거·Lua·토글·플러그인을 쓰기 전에 해당 조각을 읽어라. core.compat(세 앱 호환)·core.unavailable(못 쓰는 것)·core.app-terms(사용자가 쓰는 앱 말)는 처음에 꼭 읽어라.", inputSchema: S({ ids: { type: "array", items: { type: "string" } } }) },
  { name: "proposal_status", description: "낸 수정안의 상태: pending(검토 중)·applied(적용됨)·discarded(버림)·stale(그 뒤로 내용이 바뀜).", inputSchema: S({ proposal_id: { type: "string" } }, ["proposal_id"]) },
  { name: "probe_keywords", description: "이 문장을 사용자가 보내면 어떤 로어북 항목이 켜지는지 (모델을 부르지 않는다, 봇만).", inputSchema: S({ id: work, text: { type: "string" } }, ["text"]) },
  { name: "preview", description: "예문이 정규식 단계(입력→요청 / 출력→화면)를 거치며 어떻게 바뀌는지와 최종 화면 HTML (봇만).", inputSchema: S({ id: work, text: { type: "string" } }, ["text"]) },
];
