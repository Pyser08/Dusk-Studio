// 조각 프롬프트: CBS (사람이 쓴 안내 + 리스 소스 설명으로 만든 사전 dict.gen.js)
import { CBS } from "./dict.gen.js";

// 사전 묶음: 이름 → 조각. 어느 묶음에도 없는 이름이 생기면 coverage 검사가 실패한다.
export const CBS_GROUPS = {
  "cbs.vars": "getvar setvar addvar setdefaultvar getglobalvar tempvar settempvar declare return",
  "cbs.logic": "#if #if_pure #when :else #each #pure #puredisplay #escape // comment equal notequal greater greaterequal less lessequal and or not all any contains startswith endswith iserror",
  "cbs.math": "? calc abs ceil floor round pow remaind min max sum average fixnum tonumber randint random dice roll rollp pick hash range tohex fromhex",
  "cbs.text": "replace split join length lower upper capitalize trim reverse element arrayelement arraylength arraypush arraypop arrayshift arraysplice arrayassert makearray makedict dictelement objectassert filter spread unicodeencode unicodedecode u ue crypt xor xordecrypt br cbr blank bkspc erase",
  "cbs.chat": "history userhistory charhistory lastmessage lastmessageid previouscharchat previoususerchat previouschatlog chatindex firstmsgindex isfirstmsg role messagedate messagetime messageunixtimearray messageidleduration idleduration date time isodate isotime unixtime",
  "cbs.who": "char user persona personality description scenario exampledialogue mainprompt jb jbtoggled globalnote authornote lorebook model axmodel maxcontext prefillsupported",
  "cbs.display": "asset assetlist moduleassetlist chardisplayasset image img inlay inlayed inlayeddata emotion emotionlist bg bgm audio video video-img button risu hiddenkey source path file codeblock tex ruby bo bc decbo decbc displayescapedanglebracketclose displayescapedanglebracketopen displayescapedbracketclose displayescapedbracketopen displayescapedcolon displayescapedsemicolon",
  "cbs.misc": "moduleenabled metadata screenwidth screenheight position slot trigger_id __"
};
const GUIDE = {
  "cbs.vars": "[CBS 사전 — 변수] 값·저장 규칙은 core.vars. {{setvar}}·{{addvar}}는 메시지(첫 메시지·응답) 속에 있을 때 그 메시지가 처리될 때 실행된다. 로어북·설명 본문 안의 setvar는 실행되지 않으니 상태 변경에 쓰지 마라(트리거·Lua를 쓴다).",
  "cbs.logic": "[CBS 사전 — 조건·반복] {{#if 조건}}…{{/if}}: 조건이 '1'/'true'면 보인다. 갈래가 필요하면 {{#when}}…{{:else}}…{{/when}}(:else는 #when 안에서만). 비교는 {{equal::A::B}}처럼 결과가 '1'/'0'인 함수를 #if에 넣는다. 거짓 블럭 안의 CBS도 먼저 평가될 수 있으니 블럭 안에 setvar를 두지 마라.",
  "cbs.math": "[CBS 사전 — 계산·난수] {{? 식}}이 가장 간단한 계산(+ - * / % ^ 비교). 난수 함수는 화면을 다시 그릴 때마다 값이 바뀔 수 있다 — 결과를 고정하려면 출력 시점에 Lua/트리거로 변수에 저장한다.",
  "cbs.text": "[CBS 사전 — 글·배열·사전] 배열·사전은 JSON 글로 다룬다(예: [\"a\",\"b\"]). 인자 구분자 ::가 값에 들어가면 깨지니 그런 값은 변수에 담아 넘긴다.",
  "cbs.chat": "[CBS 사전 — 채팅·시간] 메시지 번호는 0부터. 그룹 채팅을 가정하지 마라.",
  "cbs.who": "[CBS 사전 — 인물·프롬프트] {{char}}=봇 이름, {{user}}=사용자 페르소나 이름. 설명·첫 메시지에서 이름을 직접 쓰지 말고 {{char}}/{{user}}를 쓰면 사용자가 이름을 바꿔도 맞다.",
  "cbs.display": "[CBS 사전 — 화면·에셋] 대부분 화면 표시용 HTML을 돌려준다. 모델에게 가는 글에 넣으면 토큰만 쓴다. 에셋은 이름으로 가리키고({{asset::이름}}) 목록 순서·길이에 기대지 마라(포켓은 큰 목록을 늦게 불러온다).",
  "cbs.misc": "[CBS 사전 — 기타] {{metadata}}로 실행 환경을 가려 분기하지 마라(포켓·바드는 늘 같은 값을 준다). __는 내부용이라 쓰지 않는다."
};
const line = (x) => `- {{${x.name}}}${x.alias.length ? ` (=${x.alias.join(",")})` : ""}${x.only ? ` [${x.only.join("·")} 전용 — 쓰지 마라]` : ""}${x.deprecated ? " [옛 함수]" : ""}: ${x.desc}${x.usage ? ` 예: ${x.usage}` : ""}`;
export const CBS_FRAGMENTS = [
  {
    id: "cbs.basics",
    title: "CBS 문법",
    tasks: ["regex", "greeting", "choiceGreeting", "lorebook"],
    hit: /\{\{/,
    text: `[CBS — 글 안에 쓰는 {{함수}} 문법]
CBS는 리스가 글을 보내거나 보여 주기 직전에 {{이름::인자1::인자2}}를 결과 글로 바꾸는 문법이다. 설명·첫 메시지·로어북 본문·정규식 OUT·백그라운드 임베딩 어디서나 쓴다.
- 인자는 ::로 나눈다. 블럭은 {{#if …}}…{{/if}}처럼 연다/닫는다.
- 안쪽부터 평가한다: {{#if {{equal::{{getvar::x}}::1}}}}에서 getvar → equal → #if 순.
- 없는 이름·오타는 바뀌지 않고 글자 그대로 남아 모델이나 화면에 보인다. 이름은 사전에 있는 것만 쓴다.
- {{setvar}} 같은 쓰기 함수는 메시지 속에서 그 메시지가 처리될 때만 실행된다(core.vars).
- 참은 '1'·'true'뿐이다.
- {{를 글자로 보이려면 {{bo}}·{{bc}}나 {{#escape}}…{{/escape}}.
함수 사전은 분야별 조각(cbs.vars·cbs.logic·cbs.math·cbs.text·cbs.chat·cbs.who·cbs.display·cbs.misc)에 있다.`
  },
  ...Object.entries(CBS_GROUPS).map(([id, names]) => {
    const set = new Set(names.split(" "));
    const hitNames = [...set].filter((n) => /^[a-z]/.test(n)).map((n) => n.replace(/[-]/g, "\\-"));
    return {
      id, title: GUIDE[id].slice(1, GUIDE[id].indexOf("]")),
      hit: new RegExp(`\\{\\{\\s*(${hitNames.join("|")})\\b`, "i"),
      text: () => GUIDE[id] + "\n" + CBS.filter((x) => set.has(x.name)).map(line).join("\n")
    };
  })
];
