// 조각 프롬프트: 화면·상호작용·토글·봇·모듈·페르소나·플러그인 (근거: RisuAI Chat.svelte·parser·database·modules·plugins/apiV3/risuai.d.ts)
import { PLUGIN } from "./dict.gen.js";

export const PLUGIN_GROUPS = {
  "plugin.api.data": "getCharacter setCharacter getChar setChar getCharacterFromIndex setCharacterToIndex getChatFromIndex setChatToIndex getCurrentCharacterIndex getCurrentChatIndex getCurrentLorebookEntries parseRisuChat getDatabase setDatabaseLite setDatabase checkCharOrder pluginStorage safeLocalStorage getLocalPluginStorage getArgument setArgument getArg setArg sendChat searchTranslationCache getTranslationCache",
  "plugin.api.hooks": "addRisuScriptHandler removeRisuScriptHandler addRisuReplacer removeRisuReplacer addRisuChatListener removeRisuChatListener registerBodyIntercepter unregisterBodyIntercepter addTTSPreprocessor addTTSPostprocessor onUnload",
  "plugin.api.ui": "showContainer hideContainer getRootDocument createMutationObserver registerSetting registerButton unregisterUIPart changeColorScheme setColorScheme getColorScheme changeTextTheme setCustomTextTheme getTextTheme readImage readInlay saveAsset createInlay",
  "plugin.api.net": "nativeFetch saveSecretHeader addProvider registerMCP unregisterMCP runLLMModel addPluginChannelListener postPluginChannelMessage",
  "plugin.api.app": "apiVersion apiVersionCompatibleWith log loadPlugins getFetchLogs getRuntimeInfo requestPluginPermission"
};
const PG = {
  "plugin.api.data": "[플러그인 API — 데이터] 캐릭터·채팅을 읽고 고친다. 고친 뒤에는 set…으로 다시 저장해야 반영된다. getDatabase는 허용된 키만 보인다(쓰기는 dbWrite 권한).",
  "plugin.api.hooks": "[플러그인 API — 가로채기] 글이 지나가는 길목에 함수를 건다. 반드시 onUnload에서 떼어 낸다(remove…/unregister…).",
  "plugin.api.ui": "[플러그인 API — 화면] 플러그인 화면은 자기 iframe(showContainer)에 일반 document API로 그리는 것을 권한다. 메인 화면(getRootDocument)은 SafeElement라는 제한된 감싸개로만 만질 수 있고 모든 메서드가 async다. 아래 SafeElement… 줄은 그 감싸개의 메서드다.",
  "plugin.api.net": "[플러그인 API — 네트워크·모델·다른 플러그인] fetch 대신 nativeFetch(앱의 CORS 우회). 인증 헤더는 saveSecretHeader로 저장해 쓴다.",
  "plugin.api.app": "[플러그인 API — 앱 정보·권한]"
};
const UI_OWNERS = ["SafeElement", "SafeDocument", "SafeClassArray", "SafeMutationRecord", "SafeMutationObserver"];
const STORE_OWNERS = ["PluginStorage", "SafeLocalPluginStorage", "SafeLocalStorage"];
const NET_OWNERS = ["ProviderArguments", "ProviderResponse", "ProviderOptions", "MCPToolDef"];
const pl = (p) => `- ${p.owner === "RisuaiPluginAPI" ? "risuai." : p.owner + "."}${p.name}${p.sig}${p.only ? ` [${p.only.join("·")}만 — 쓰려면 있는지 먼저 확인]` : ""}${p.desc ? " — " + p.desc : ""}`;
const pluginText = (id) => () => {
  const set = new Set(PLUGIN_GROUPS[id].split(" "));
  let rows = PLUGIN.filter((p) => p.owner === "RisuaiPluginAPI" && set.has(p.name));
  if (id === "plugin.api.ui") rows = rows.concat(PLUGIN.filter((p) => UI_OWNERS.includes(p.owner)));
  if (id === "plugin.api.data") rows = rows.concat(PLUGIN.filter((p) => STORE_OWNERS.includes(p.owner)));
  if (id === "plugin.api.net") rows = rows.concat(PLUGIN.filter((p) => NET_OWNERS.includes(p.owner)));
  return PG[id] + "\n" + rows.map(pl).join("\n");
};

export const WORKS = [
  {
    id: "ui.background",
    title: "백그라운드 임베딩",
    hit: /backgroundHTML|backgroundEmbedding|백그라운드|배경/,
    text: `[백그라운드 임베딩 — 채팅 화면 전체에 늘 깔리는 HTML/CSS]
봇 backgroundHTML(모듈은 backgroundEmbedding)에 넣은 HTML은 채팅 화면에 한 번 들어가 모든 메시지에 걸린다. 공통 <style>을 여기 한 번 둔다(메시지마다 넣지 않게).
- CBS가 처리되므로 {{getvar::x}}로 값을 보여 줄 수 있지만, 메시지처럼 자주 다시 그려지지는 않는다. 자주 바뀌는 상태는 메시지(editdisplay)에 보여 준다.
- 메시지 글은 .chattext 안에 있다. class 이름은 x-risu- 접두어가 붙는다(regex.html).
- script·이벤트 속성은 지워진다.`
  },
  {
    id: "ui.interact",
    title: "버튼·폼",
    tasks: ["choiceGreeting"],
    hit: /risu-btn|risu-trigger|risu-form|risu-id|\{\{button|onButtonClick|onFormSubmit|버튼|선택지/,
    text: `[화면 버튼·폼 — HTML 속성으로 스크립트 부르기]
화면 HTML(첫 메시지, editdisplay OUT, 백그라운드 임베딩)에 아래 속성을 단 요소를 사용자가 누르면 스크립트가 돈다. 그룹 채팅에서는 안 돈다.
- risu-btn="값": Lua onButtonClick(id, "값")이 불린다. 선택지·시작 상황 고르기의 표준. 예: <button risu-btn="go_a">A로 간다</button>
- risu-trigger="이름": manual 트리거 중 그 이름(comment)의 것을 실행(Lua 트리거면 그 이름의 Lua 함수). risu-id="값"을 같이 달면 {{trigger_id}}로 그 값을 읽는다.
- {{button::라벨::이름}}: risu-trigger 버튼을 만들어 주는 CBS.
- <form risu-form="이름">…<input name="칸">…<button type="submit">: Lua onFormSubmit(id, "이름", 데이터JSON).
- risu-ctrl: 앱 내부용(배경음 등). risu-mark: 인용 강조 표시용. 쓰지 마라.
- risu-change-var-name/risu-change-var-value: 온보딩용, 리스 전용 — 쓰지 마라.
- risu-style·risu-error·risu-inlay-image·risu-inlay-missing·risu-inlay-missing-title·risu-inlay-missing-subtitle: 앱이 스스로 붙이는 표시용 속성이다. 직접 쓰지 마라.
버튼을 눌러 바로 AI 답을 받는 공통 방법은 없다: onButtonClick에서 addChat(id, "user", "고른 행동")으로 사용자 메시지를 넣고, 사용자가 빈 입력으로 보내기를 누르면 그 메시지로 생성된다. 버튼 처리 중에 다른 채팅으로 바뀌는 상황을 가정하지 마라(앱마다 대상 채팅이 다르다).`
  },
  {
    id: "ui.assets",
    title: "에셋",
    hit: /asset|emotion|inlay|에셋|이미지|표정/i,
    text: `[에셋 — 봇에 들어 있는 그림·소리]
- additionalAssets(추가 에셋): [이름, 주소, 확장자] 목록. 글에서 {{asset::이름}}(그림이면 그림, 소리·영상도), {{path::이름}}(주소만).
- emotionImages(감정 이미지): [감정이름, 주소]. 정규식 OUT "@@emo 감정이름"이나 {{emotion::이름}}으로 띄운다.
- 인레이: 사용자가 채팅에 붙인 그림. {{inlay::id}}.
- 이름으로만 가리키고 목록 순서·개수에 기대지 마라(포켓은 큰 목록을 나중에 불러온다). AI는 에셋 파일을 만들 수 없다 — 이름만 제안하고 그림은 사용자가 넣는다.`
  },
  {
    id: "toggle.syntax",
    title: "커스텀 토글",
    hit: /customModuleToggle|toggle_|#when::toggle|토글/,
    text: `[커스텀 토글 — 사용자가 사이드바에서 켜고 끄는 설정]
봇·모듈의 customModuleToggle 칸에 한 줄에 하나씩, =로 나눠 쓴다. 값은 전역 변수 toggle_키에 들어간다.
| 줄 | 화면 | 값 |
| 키=이름 | 체크 | '1' 켬 / '0' 끔 |
| 키=이름=select=가,나,다 | 고르기 | 고른 번호 '0'·'1'·'2' (글자가 아니다) |
| 키=이름=text / 키=이름=textarea | 글 입력 | 입력한 글 |
| 아무키=제목=group … 아무키=끝=groupEnd | 접히는 묶음 | — |
| 아무키=제목=divider | 구분선 | — |
| 아무키=설명=caption | 작은 설명 | — |
읽기: CBS {{getglobalvar::toggle_키}}, {{#when::toggle::키}}…{{/when}}(켜졌을 때), {{#when::키::tis::1}}(값 비교). Lua getGlobalVar(id, "toggle_키").
- 아직 안 건드린 토글은 'null'이다. 늘 기본값을 정한다(예: 'null'이면 켜진 것으로).
- 봇이 토글 값을 바꿀 수 없다(읽기 전용).
- 같은 키는 전역 설정·모듈·봇 어디서 정의해도 같은 값을 공유한다. 키에 봇 고유 접두어를 붙인다(mybot_hud).`
  },
  {
    id: "bot.fields",
    title: "봇 칸",
    tasks: ["description", "greeting", "workshop"],
    hit: /firstMessage|alternateGreetings|personality|scenario|systemPrompt|postHistoryInstructions|exampleMessage|creatorNotes|desc\b/,
    text: `[봇(캐릭터 카드) 칸 — 화면 이름(리스 한국어)과 데이터]
- desc(설명): 모델에게 늘 가는 캐릭터·세계 설명. 가장 중요. {{char}}/{{user}}를 쓴다.
- personality(성격) · scenario(시나리오): 설명에 합쳐 써도 된다(사용자 프리셋에 따라 따로 들어감).
- firstMessage(첫 메시지): 채팅을 열면 보이는 봇의 첫 응답. HTML·CBS·버튼 가능. alternateGreetings(추가 첫 메시지): 사용자가 고르는 다른 시작들(배열).
- exampleMessage(예시 대화): 말투 예. <START>로 구분.
- systemPrompt(시스템 프롬프트) · postHistoryInstructions(기록 뒤 지시) · replaceGlobalNote(글로벌 노트 덮어쓰기): 비우면 사용자 설정을 쓴다. 채우면 사용자 프리셋을 덮으니 꼭 필요할 때만.
- defaultVariables(기본 변수): "이름=값" 줄들(core.vars).
- backgroundHTML(백그라운드 임베딩) · customModuleToggle(커스텀 토글) · globalLore(로어북) · customscript(정규식) · triggerscript(트리거) · additionalAssets(추가 에셋) · emotionImages(감정 이미지).
- lowLevelAccess(저수준 접근): LLA. AI는 켜라고 "제안"만 한다.
- creatorNotes(제작자 코멘트): 사용자에게 보이는 안내, 모델에게 안 감. tags.
- 그룹 채팅용 칸(group_only_greetings 등)·바드/포켓 전용 칸은 쓰지 않는다.`
  },
  {
    id: "module.basics",
    title: "모듈",
    hit: /RisuModule|\bmodule\b|모듈|namespace/i,
    text: `[모듈 — 봇에 묶이지 않는 기능 묶음]
칸: name · description · lorebook(로어북) · regex(정규식) · trigger(트리거) · assets · backgroundEmbedding · customModuleToggle · lowLevelAccess · namespace · hideIcon · icon · mcp · cjs.
- 사용자가 전역·채팅·봇 단위로 켠다. 켜진 모듈의 로어북·정규식·트리거는 봇 것과 합쳐져 같이 돈다(같은 이름 변수를 쓰면 서로 영향).
- 모듈 트리거의 LLA는 모듈의 lowLevelAccess를 따른다.
- "Apply module"은 봇에 복사하는 것이지 켜는 것이 아니다.
- 여러 봇에 쓸 엔진(상태창·기믹)은 모듈로 만들면 봇마다 넣지 않아도 된다. 변수 이름에 접두어를 붙여 봇 변수와 겹치지 않게 한다.
- assetManifest·folderId[포켓], realmId·updateBase·updateBackupOf·updateLineage[바드]는 앱 전용 칸 — 쓰지 마라.
- 바드는 페르소나별로도 켤 수 있고 포켓은 폴더가 있다 — 기대지 마라.`
  },
  {
    id: "persona.basics",
    title: "페르소나",
    hit: /persona|페르소나|personaPrompt/i,
    text: `[페르소나 — 사용자 쪽 인물]
칸: name(= {{user}}) · personaPrompt(= {{persona}}, 프롬프트에 들어가는 사용자 설명) · icon · note · largePortrait · id · embeddedModule.
- personaPrompt는 3인칭 설명으로 쓴다(외모·성격·상황). 봇이 사용자를 대신 말하게 만드는 지시는 넣지 않는다.
- embeddedModule: 그 페르소나를 쓰는 동안 같이 켜지는 모듈(세 앱 공통). 페르소나에 기능(로어북·정규식·트리거)을 붙이려면 여기에.
- folderId[포켓]·portraitPrompt[바드]는 앱 전용 칸 — 쓰지 마라.
- 봇 Lua는 getPersonaName/getPersonaDescription으로 읽기만 한다.`
  },
  {
    id: "plugin.basics",
    title: "플러그인",
    hit: /\/\/@api|risuai\.|Risuai\.|플러그인|plugin/i,
    text: `[플러그인 — 앱 전체에 걸리는 JavaScript]
봇·모듈과 달리 사용자 앱에 설치되어 모든 채팅에 영향을 준다. 샌드박스 iframe에서 돌고, 전역 risuai 객체로만 앱에 접근한다. 모든 메서드는 Promise를 돌려주니 늘 await.
머리말(파일 맨 위): //@name 이름(내부 이름, 배포 뒤 바꾸지 마라) · //@api 3.0(필수) · //@display-name 보이는 이름 · //@version · //@arg 이름 string|int 설명 · //@link 주소 설명 · //@update-url 주소.
권한: db(dbWrite) · mainDom · replacer · fetchLogs · provider · sendChat · inlay 는 처음 쓸 때 사용자 동의 창이 뜬다. 거절되면 조용히 실패한다 — 결과를 확인하라.
저장: risuai.pluginStorage(세이브와 같이 동기화, 권장) · safeLocalStorage(기기별, 플러그인끼리 공유) · getLocalPluginStorage() · getArgument/setArgument(사용자 설정 값).
정리: 건 훅·버튼·관찰자는 risuai.onUnload(함수)에서 모두 떼어 낸다(안 그러면 다시 불러올 때 두 번 돈다).
앱별: createInlay·getRemovedNodes는 리스·포켓만, bardWiki·getContext·setContextMode·getDocuments·saveDocument·trashDocument·setGrade는 바드만 — if (risuai.createInlay) 처럼 확인 후 쓴다. 2.x API는 쓰지 않는다.`
  },
  ...Object.keys(PLUGIN_GROUPS).map((id) => ({ id, title: PG[id].slice(1, PG[id].indexOf("]")), hit: new RegExp(`\\b(${PLUGIN_GROUPS[id].split(" ").join("|")})\\b`), text: pluginText(id) }))
];
