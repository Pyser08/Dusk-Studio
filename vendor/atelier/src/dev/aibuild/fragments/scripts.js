// 조각 프롬프트: 정규식·트리거·Lua (근거: RisuAI src/ts/process/scripts.ts·triggers.ts·scriptings.ts)
import { TRIGGER_V2, TRIGGER_SAFE } from "./dict.gen.js";

const V2_GROUPS = {
  "trigger.v2.flow": "v2Header v2If v2IfAdvanced v2Else v2EndIndent v2Loop v2LoopNTimes v2BreakLoop v2RunTrigger v2StopTrigger v2Wait v2Comment v2ConsoleLog",
  "trigger.v2.vars": "v2SetVar v2DeclareLocalVar v2Calculate v2Random v2MakeArrayVar v2GetArrayVar v2SetArrayVar v2GetArrayVarLength v2PushArrayVar v2PopArrayVar v2ShiftArrayVar v2UnshiftArrayVar v2SpliceArrayVar v2SliceArrayVar v2GetIndexOfValueInArrayVar v2RemoveIndexFromArrayVar v2JoinArrayVar v2MakeDictVar v2GetDictVar v2SetDictVar v2DeleteDictKey v2HasDictKey v2ClearDict v2GetDictSize v2GetDictKeys v2GetDictValues",
  "trigger.v2.text": "v2ConcatString v2SplitString v2ReplaceString v2GetCharAt v2SetCharAt v2GetCharCount v2ToLowerCase v2ToUpperCase v2RegexTest v2ExtractRegex v2Tokenize",
  "trigger.v2.chat": "v2GetLastMessage v2GetLastUserMessage v2GetLastCharMessage v2GetMessageAtIndex v2GetMessageCount v2ModifyChat v2UpdateChatAt v2CutChat v2QuickSearchChat v2GetDisplayState v2SetDisplayState v2GetRequestState v2SetRequestState v2GetRequestStateRole v2SetRequestStateRole v2GetRequestStateLength v2UpdateGUI v2StopPromptSending v2SystemPrompt",
  "trigger.v2.lore": "v2GetLorebook v2GetLorebookCount v2GetLorebookCountNew v2GetLorebookEntry v2GetLorebookIndexViaName v2GetAllLorebooks v2GetLorebookByName v2GetLorebookByIndex v2CreateLorebook v2ModifyLorebook v2ModifyLorebookByIndex v2DeleteLorebookByIndex v2SetLorebookActivation v2SetLorebookAlwaysActive",
  "trigger.v2.char": "v2GetCharacterDesc v2SetCharacterDesc v2GetFirstMessage v2GetPersonaDesc v2SetPersonaDesc v2GetAuthorNote v2SetAuthorNote v2GetReplaceGlobalNote v2SetReplaceGlobalNote",
  "trigger.v2.ai": "v2RunLLM v2SendAIprompt v2ImgGen v2CheckSimilarity v2Impersonate v2Command v2ShowAlert v2GetAlertInput v2GetAlertSelect"
};
export { V2_GROUPS };
const V2_GUIDE = {
  "trigger.v2.flow": "[트리거 V2 — 흐름] effect 배열을 위에서부터 실행한다. v2If/v2Loop… 뒤의 블록은 indent를 1 늘려 쓰고 v2EndIndent로 닫는다(v2Else는 같은 indent).",
  "trigger.v2.vars": "[트리거 V2 — 변수·배열·사전] valueType/targetType이 'var'면 그 칸의 값을 변수 이름으로 보고 읽고, 'value'면 글자 그대로 쓴다. 배열·사전은 JSON 글로 변수에 저장된다. v2DeclareLocalVar는 이 트리거 실행 동안만 있는 변수.",
  "trigger.v2.text": "[트리거 V2 — 글] 결과는 outputVar 변수에 담긴다.",
  "trigger.v2.chat": "[트리거 V2 — 채팅·요청·화면 상태] DisplayState는 display 트리거에서만, RequestState는 request 트리거에서만 쓴다. 메시지 번호는 0부터, 음수는 끝에서.",
  "trigger.v2.lore": "[트리거 V2 — 로어북] 채팅 로어북(localLore)을 읽고 고친다. 봇 로어북 자체를 바꾸지 않는다.",
  "trigger.v2.char": "[트리거 V2 — 캐릭터·페르소나 글] 설명·노트를 바꾸면 봇/페르소나 데이터가 바뀐다. 꼭 필요할 때만.",
  "trigger.v2.ai": "[트리거 V2 — AI·알림] RunLLM·SendAIprompt·ImgGen·CheckSimilarity는 트리거의 lowLevelAccess(LLA)가 켜져야 돈다. SendAIprompt는 output 트리거에서만 처리된다."
};
const v2line = (k) => { const t = TRIGGER_V2[k] ?? {}; return `- ${k}: ${t.desc ?? t.label ?? ""}${t.fields ? ` | 칸: ${t.fields}` : ""}`; };

export const SCRIPTS = [
  {
    id: "regex.basics",
    title: "정규식 스크립트",
    tasks: ["regex", "choiceGreeting"],
    hit: /customscript|editdisplay|editoutput|editinput|editprocess|정규식|regex/i,
    text: `[정규식 스크립트 — 글을 찾아 바꾸는 규칙]
한 항목: { comment(이름), in(찾을 패턴, JavaScript 정규식), out(바꿀 글), type(언제), flag(정규식 플래그), ableFlag(true면 flag 칸을 씀) }.
type(시점) — 어느 글을 바꿀지가 다르다:
- editinput(입력문 수정): 사용자가 보낸 메시지를 저장 전에 바꾼다.
- editoutput(출력문 수정): 모델 응답을 저장 전에 바꾼다. 저장된 글 자체가 바뀐다.
- editprocess(리퀘스트 데이터 수정): 모델에게 보내는 요청에서만 바꾼다. 채팅 기록은 그대로.
- editdisplay(디스플레이 수정): 화면에 보일 때만 바꾼다. 원본·모델이 읽는 글은 그대로. HTML 꾸미기는 거의 여기.
- disabled: 끔.
- edittrans(번역문 수정): 번역 기능용. 보통 쓰지 않는다.
OUT 쓰는 법: $1·$2…는 캡처 그룹, $&는 찾은 글 전체, $n은 줄바꿈. OUT의 CBS는 바꾼 뒤 처리된다. in이 비면 그 규칙은 건너뛴다.
ableFlag가 false면 플래그는 늘 'g'(전부 바꿈). 대소문자 무시 등이 필요하면 ableFlag:true, flag:'gi'.
순서: 사용자 프리셋 정규식 → 봇 정규식 → 모듈 정규식 순으로, 같은 시점끼리 위에서부터. 앞 규칙이 바꾼 결과를 뒤 규칙이 받는다.
흔한 실수: 태그를 지우는 규칙을 editdisplay에 두면 모델은 여전히 태그를 읽고 쓴다(의도면 OK). 응답 글을 실제로 지우려면 editoutput. 탐욕 매칭(.*)은 여러 태그를 한 번에 먹으니 .*? 또는 [^<]*.`
  },
  {
    id: "regex.flags",
    title: "정규식 특수 플래그",
    hit: /ableFlag|<cbs>|<inject>|<move_|<repeat_back>|<no_end_nl>|<order|@@emo|@@move|@@inject|@@repeat_back/,
    text: `[정규식 특수 플래그 — ableFlag:true일 때 flag 칸에 <이름>으로]
flag 예: "g<cbs,order 10>"처럼 정규식 플래그 글자 뒤에 <…>를 붙이고, 안에 쉼표로 여러 개.
- <cbs>: IN 패턴 안의 CBS를 먼저 처리한다(예: 패턴에 {{char}}를 넣기).
- <order N>: 실행 순서. 큰 N이 먼저 돈다(기본 0).
- <move_top> / <move_bottom>: 찾은 부분을 지우고 OUT을 글 맨 위 / 맨 아래로 옮긴다(상태창을 응답 끝으로 모을 때).
- <inject>: 찾은 부분을 화면 글에서 지우되 원본 메시지에는 남긴다(editdisplay에서 숨기기).
- <repeat_back>: 이번 메시지에 패턴이 없으면 같은 역할의 이전 메시지에서 찾은 글을 붙인다(상태창이 빠진 응답 보완). OUT 맨 앞을 "@@repeat_back start|end|start_nl|end_nl"로 쓰면 붙일 자리를 고른다.
- <no_end_nl>: OUT이 >로 끝날 때 리스가 붙이는 줄바꿈을 막는다(HTML 사이 빈 줄 방지).
OUT 맨 앞에 쓰는 특수 동작: "@@emo 감정이름"(패턴이 맞으면 그 감정 이미지를 띄움), "@@move_top 글"/"@@move_bottom 글", "@@inject", "@@repeat_back …" — 위 플래그와 같은 동작.`
  },
  {
    id: "regex.html",
    title: "화면 HTML·CSS",
    hit: /<div|<span|<style|class=|css|HTML|상태창|꾸미/i,
    text: `[화면용 HTML·CSS — editdisplay 정규식 OUT, 첫 메시지, 백그라운드 임베딩]
- 화면에 넣은 HTML은 위험한 것(script 태그, on… 이벤트 속성, javascript: 링크)이 지워진다. 동작은 risu-btn 같은 risu- 속성 + Lua로 만든다(ui.interact).
- class 이름은 리스가 x-risu-이름으로 바꾸고 <style> 안 선택자도 같이 바꾼다. 작성자는 .hud처럼 그냥 쓰면 된다. 다른 봇과 겹치지 않게 봇 고유 접두어를 붙인다(.mybot-hud).
- <style>은 메시지마다 들어가면 반복되니, 공통 CSS는 백그라운드 임베딩(backgroundHTML)에 한 번 둔다.
- 줄바꿈이 <br>로 바뀌고 마크다운이 처리되므로, HTML 덩어리 안에 빈 줄을 두지 않는다(<no_end_nl>, 한 줄로 쓰기).
- 바드: 응답 맨 앞에 <!-- OOC_turn --> 주석이 붙을 수 있다. 태그 패턴을 ^로 고정하지 마라.
- 모델에게 상태 태그를 쓰게 하고(예: [HP:80]) editdisplay에서 그 태그를 HTML로 바꾸는 방식이 가장 흔하다. 값을 저장하려면 출력 시점(Lua editOutput/onOutput)에서 변수로 읽는다.`
  },
  {
    id: "trigger.basics",
    title: "트리거",
    tasks: ["lua"],
    hit: /triggerscript|"type"\s*:\s*"(start|input|output|display|request|manual)"|트리거|v2[A-Z]/,
    text: `[트리거 — 시점에 맞춰 효과를 실행하는 스크립트]
한 항목: { comment, type(시점), conditions(조건 배열, 모두 참일 때), effect(효과 배열), lowLevelAccess }.
type: start(전송할 때마다, 모델 요청 전) · input(사용자 메시지가 들어갈 때) · output(응답이 저장된 뒤) · display(화면 그릴 때) · request(요청 데이터를 만들 때) · manual(버튼 risu-trigger·다른 트리거가 부를 때만).
conditions 종류:
- {type:'var', var:'이름', operator:'='|'!='|'>'|'<'|'>='|'<='|'null'|'true', value:'값'}: 채팅 변수 비교.
- {type:'exists', value:'글', type2:'strict'|'loose'|'regex', depth:N}: 최근 N개 메시지에 글이 있는지.
- {type:'chatindex', operator, value}: 메시지 번호 비교.
effect는 세 가지 중 하나로 쓴다: V1 효과(옛 방식, trigger.v1), V2 블록(v2…, trigger.v2.*), 또는 {type:'triggerlua', code:'Lua 코드'} 하나(Lua 방식, lua.basics). 새로 만들 때는 Lua 방식을 권한다 — 표현력이 크고 세 앱 공통이다. 단 사용자가 V2 블록 편집기로 고치고 싶어 하면 V2로.
display·request 시점에서는 안전한 효과만 돈다: ${TRIGGER_SAFE.join(" ")} + display는 v2GetDisplayState/v2SetDisplayState, request는 v2…RequestState… 블록. 그 밖은 조용히 건너뛴다.
LLA(lowLevelAccess)가 꺼져 있으면 runLLM·sendAIprompt·runImgGen·checkSimilarity·extractRegex·showAlert(V1)와 그 V2판이 돌지 않는다. 트리거의 LLA는 봇의 lowLevelAccess를 따른다(모듈 트리거는 모듈 것).`
  },
  {
    id: "trigger.v1",
    title: "트리거 V1 효과",
    hit: /"type"\s*:\s*"(setvar|systemprompt|impersonate|command|stop|runtrigger|cutchat|modifychat|extractRegex|showAlert|sendAIprompt|runLLM|runAxLLM|runImgGen|checkSimilarity|triggercode)"/,
    text: `[트리거 V1 효과 — 옛 방식, 읽고 고칠 때만]
- setvar {operator:'='|'+='|'-='|'*='|'/=', var, value}: 채팅 변수 바꾸기. value 안 CBS 처리.
- systemprompt {location:'start'|'historyend'|'promptend', value}: 이번 요청에 시스템 글 끼우기(start 트리거에서).
- impersonate {role:'user'|'char', value}: 그 역할로 메시지 추가.
- command {value}: 리스 명령(/…) 실행.
- stop {}: 이번 전송 멈춤(start 트리거).
- runtrigger {value: 트리거 이름}: 다른 트리거 실행(재귀 10번 제한, LLA면 무제한).
- cutchat {start, end}: 이번 요청에 보낼 메시지 범위 자르기. modifychat {index, value}: 메시지 고치기.
- extractRegex {value, regex, flags, result, inputVar} [LLA]: 정규식으로 뽑아 변수에.
- showAlert {alertType, value, inputVar} [LLA]: 알림/입력창.
- sendAIprompt {} [LLA, output 트리거에서만]: 이어서 AI 응답 생성.
- runLLM/runAxLLM {value, inputVar} [LLA]: 모델에 묻고 답을 변수에. runImgGen {value, negValue, inputVar} [LLA]. checkSimilarity {source, value, inputVar} [LLA].
- triggercode {code}: 옛 코드 효과 — 새로 쓰지 말고 triggerlua.`
  },
  ...Object.entries(V2_GROUPS).map(([id, names]) => ({
    id, title: V2_GUIDE[id].slice(1, V2_GUIDE[id].indexOf("]")),
    hit: new RegExp(`\\b(${names.split(" ").join("|")})\\b`),
    text: () => V2_GUIDE[id] + "\n" + names.split(" ").map(v2line).join("\n")
  })),
  {
    id: "lua.basics",
    title: "Lua 기본",
    tasks: ["lua", "choiceGreeting"],
    hit: /function\s+on(Input|Output|Start|ButtonClick|FormSubmit)|triggerlua|getChatVar|setChatVar|\bLua\b/,
    text: `[Lua 트리거 — 봇에 넣는 스크립트]
봇의 트리거 하나에 {type:'triggerlua', code:'…'} 효과로 Lua 5.4 코드를 넣는다(시점 type은 보통 start; 코드 안 콜백 이름이 실제 시점을 정한다).
- 봇이 아래 이름의 전역 함수를 정의하면 그 시점에 불린다. 첫 인자 id는 모든 API의 첫 인자로 그대로 넘겨야 하는 권한 표시다(바꾸지 말고 저장하지 마라).
  onInput(id): 사용자 메시지가 들어갈 때 / onOutput(id): 응답 저장 뒤 / onStart(id): 매 전송 전(리롤 포함) / onButtonClick(id, 버튼값): risu-btn="값" 버튼 / onFormSubmit(id, 폼이름, 데이터JSON): <form risu-form="폼이름"> 제출. 세 번째 인자는 '{"data":{"칸이름":"값"}}' 모양의 JSON 글 — json.decode로 읽는다.
  {{button::라벨::함수이름}}이나 risu-trigger="함수이름"을 누르면 그 이름의 전역 함수가 (id)로 불린다.
- 시점마다 Lua 엔진이 따로라 전역 Lua 변수는 다음 시점에 남지 않는다. 남길 값은 setChatVar/setState.
- 오래 걸리는 API(LLM·getTokens·hash·similarity·request·generateImage·loadLoreBooks…)는 Promise를 돌려준다. 콜백을 async(function(id) … end)로 감싸고 결과에 :await()를 붙인다. 예: onOutput = async(function(id) local n = getTokens(id, "글"):await() end)
- 이름이 …Main으로 끝나는 함수(LLMMain·axLLMMain·getChatMain·getFullChatMain·setFullChatMain·getRecentChatsMain·getLoreBooksMain·loadLoreBooksMain·getCharacterImageMain·getPersonaImageMain·logMain)와 callListenMain·checkresult는 앱 내부용이다. 직접 부르지 말고 …Main을 뗀 이름(LLM·getChat…)을 쓴다.
- 오류는 콘솔에만 찍히고 사용자에게 안 보인다. nil 검사와 tonumber(...) or 0 기본값을 꼼꼼히.
- 값은 문자열로 저장된다(core.vars). 숫자는 tostring으로 넣어도 되고 그대로 넣어도 문자열이 된다.
예(턴 수 세기, 리롤 중복 방지):
function onOutput(id)
  local n = getChatLength(id)
  if getChatVar(id, "last_turn") ~= tostring(n) then
    setChatVar(id, "turn", tostring((tonumber(getChatVar(id, "turn")) or 0) + 1))
    setChatVar(id, "last_turn", tostring(n))
  end
end`
  },
  {
    id: "lua.listenEdit",
    title: "Lua 글 가로채기(listenEdit)",
    hit: /listenEdit|edit(Input|Output|Request|Display)/,
    text: `[Lua listenEdit — 글이 지나갈 때 바꾸기]
listenEdit("종류", function(id, value, meta) … return 바꾼값 end) 를 코드 맨 위(전역)에서 부른다. 여러 번 부르면 차례로 이어진다.
- editInput: 사용자 메시지(글). 저장 전. 글을 돌려준다.
- editOutput: 모델 응답(글). 저장 전. 저장될 글을 돌려준다 — 상태 태그를 읽어 변수에 넣고 태그를 지울 때.
- editRequest: 모델에게 보낼 메시지 목록(표: {role, content}의 배열). 표를 돌려준다. 저장된 채팅은 그대로.
- editDisplay: 화면에 그릴 글. 글을 돌려준다. 여기서 바꾼 변수는 저장되지 않는다.
listenEdit 안에서는 LLA가 강제로 꺼진다(LLM·request 등 못 씀). 값을 안 바꾸려면 받은 value를 그대로 돌려준다(nil을 돌려주지 마라).`
  },
  {
    id: "lua.chat",
    title: "Lua 채팅 함수",
    hit: /\b(getChat|getFullChat|setFullChat|getRecentChats|addChat|insertChat|removeChat|setChat|cutChat|getChatLength|getChatRole|setChatRole|reloadChat|reloadDisplay|getChatData|getCharacterLastMessage|getUserLastMessage)\b/,
    text: `[Lua 채팅 함수 — 번호는 0부터]
- getChat(id, i) → {role, data, time…} 표 / getFullChat(id) → 전체 배열 / getRecentChats(id, n) → 최근 n개 / getChatLength(id) → 개수
- getChatRole(id, i) / setChatRole(id, i, "user"|"char") · getChatData(id, i) → 글
- setChat(id, i, 글): i번 메시지 글 바꾸기 · addChat(id, "user"|"char", 글): 끝에 추가 · insertChat(id, i, 역할, 글) · removeChat(id, i) · cutChat(id, 시작, 끝): 범위만 남기기
- setFullChat(id, 표): 전체 덮어쓰기 — 세 앱이 메시지 짝을 다르게 맞추니 메시지 수를 바꾸는 편집은 add/remove/setChat을 써라.
- getCharacterLastMessage(id) / getUserLastMessage(id): 마지막 봇/사용자 글
- reloadDisplay(id): 화면 다시 그리기 · reloadChat(id, i): i번 다시 그리기
- 결과의 chatId는 바드에 없다. 메시지를 chatId로 찾지 마라.`
  },
  {
    id: "lua.vars",
    title: "Lua 변수 함수",
    hit: /\b(getChatVar|setChatVar|setChatVarChanged|getState|setState|setStateChanged|getGlobalVar|setGlobalVar)\b/,
    text: `[Lua 변수 함수]
- getChatVar(id, "이름") → 글('null'일 수 있음) · setChatVar(id, "이름", 값)
- setChatVarChanged(id, "이름", 값): 값이 실제로 바뀌었을 때만 저장하고 true를 돌려준다(화면 갱신 줄이기).
- getState(id, "이름") / setState(id, "이름", 표) / setStateChanged: 표를 JSON으로 저장(채팅 변수 $__이름).
- getGlobalVar(id, "이름"): 전역 변수 읽기(토글은 "toggle_키").
- setGlobalVar: [바드 전용] 쓰지 마라.`
  },
  {
    id: "lua.char",
    title: "Lua 캐릭터·페르소나 함수",
    hit: /\b(getName|setName|getDescription|setDescription|getCharacterFirstMessage|setCharacterFirstMessage|getPersonaName|getPersonaDescription|getCharacterImage|getPersonaImage|getAuthorsNote|getBackgroundEmbedding|setBackgroundEmbedding)\b/,
    text: `[Lua 캐릭터·페르소나 함수]
- getName(id)/setName(id, 이름) · getDescription(id)/setDescription(id, 글) · getCharacterFirstMessage(id)/setCharacterFirstMessage(id, 글): 봇 데이터 자체를 바꾼다(모든 채팅에 영향). 채팅별 상태는 변수로 하라.
- getPersonaName(id) · getPersonaDescription(id): 사용자 페르소나(읽기만).
- getCharacterImage(id) / getPersonaImage(id): 그림(:await 필요 없음 — 래퍼가 기다린다).
- getAuthorsNote(id): 작가 노트 읽기.
- getBackgroundEmbedding(id) / setBackgroundEmbedding(id, html): 백그라운드 임베딩 HTML 읽기/쓰기.`
  },
  {
    id: "lua.lore",
    title: "Lua 로어북 함수",
    hit: /\b(getLoreBooks|loadLoreBooks|upsertLocalLoreBook)\b/,
    text: `[Lua 로어북 함수]
- getLoreBooks(id, "이름") → 그 comment를 가진 항목들의 표 배열.
- loadLoreBooks(id) [LLA] → 지금 켜질 로어북 판정 결과 배열(무거움).
- upsertLocalLoreBook(id, 이름, 본문, {alwaysActive, insertOrder, key, secondKey, regex}): 채팅 로어북에 같은 이름 항목을 만들거나 고친다(봇 로어북은 안 바뀜). 대화 중 생긴 사실을 기억시킬 때.`
  },
  {
    id: "lua.ai",
    title: "Lua AI·네트워크 함수",
    hit: /\b(LLM|axLLM|simpleLLM|generateImage|similarity|request|getTokens)\s*\(/,
    text: `[Lua AI·네트워크 함수 — 모두 LLA 필요(getTokens 빼고), async 안에서 :await()]
- LLM(id, {{role="user", content="…"}, …}) → {success=true/false, result="답"}: 주 모델에 묻기. axLLM은 보조 모델(싸고 빠름, 요약·분류용).
- simpleLLM(id, "질문") → 결과 표.
- generateImage(id, "프롬프트", "네거티브") → 인레이 글. 앱마다 실패 처리가 달라(예외/오류 글) pcall로 감싸라. name 옵션은 바드에 없다.
- similarity(id, "기준", {"후보1","후보2"}) → 후보별 유사도 결과.
- request(id, "https://…") → 응답 결과(GET만, 주소·빈도 제한 있음).
- getTokens(id, 글) → 토큰 수(LLA 불필요).
모델을 부르면 사용자 비용·시간이 든다. 매 턴 부르는 설계는 피하고, 꼭 필요하면 설명에 적어라.`
  },
  {
    id: "lua.ui",
    title: "Lua 알림·도구 함수",
    hit: /\b(alertNormal|alertError|alertInput|alertSelect|alertConfirm|stopChat|cbs|log|hash|sleep)\s*\(/,
    text: `[Lua 알림·도구 함수]
- alertNormal(id, 글) / alertError(id, 글): 알림 창.
- alertInput(id, 질문) → 입력 글 (3번째 기본값 인자는 바드에 없다 — 쓰지 마라). alertSelect(id, {"가","나"}) → 고른 값. alertConfirm(id, 질문) → 참/거짓. (async 안에서 :await())
- stopChat(id): 진행 중인 생성 멈춤.
- cbs("글"): 글의 CBS 처리 결과.
- log(값): 콘솔 기록(디버그). hash(id, 글) → 해시. sleep(id, 밀리초).`
  }
];
