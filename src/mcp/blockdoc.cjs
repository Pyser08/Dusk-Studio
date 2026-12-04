// 블럭 규약 설명 — 앱 안 AI 프롬프트(src/ui/blockai.js)와 MCP 도구 설명(tools.cjs)이 같이 쓴다. 리스를 모르는 AI도 판단할 수 있게.
const BLOCK_SCHEMA = `블럭(롤플레잉 기믹을 '언제 · 만약 · 하기'로 적은 것). 저장하면 앱이 봇에 Lua로 넣어 리스·포켓리스·리스바드에서 플러그인 없이 돈다.
블럭 JSON: { "name": "사람이 읽을 이름", "on": true, "when": {...}, "if": { "mode": "all"|"any", "list": [조건...] }, "do": [하기...] }
when(언제):
- {"t":"start"} 턴 시작: 사용자가 보낼 때마다, 다시 생성(리롤)할 때도 돈다. 리스는 로어북을 이보다 먼저 조립하므로 여기서 바꾼 변수는 이번 턴 로어북 CBS({{getvar::}})에는 안 보인다.
- {"t":"end"} 턴 끝: AI 대답이 저장된 뒤.
- {"t":"tag","name":"HP"} 출력에 태그: 턴 끝에 방금 대답에서 [HP+5] [HP-3] [HP=값] [HP:값]을 찾을 때마다 한 번씩. name "*"는 아무 태그. 태그 이름에는 공백·[]·:=+- 를 못 쓴다.
if.list(만약, 비어 있으면 늘 참):
- {"t":"var","name":"체력","op":"<","val":"30"} 채팅 변수 비교. op: = != > < >= <= 포함 미포함 있음 없음. 숫자끼리면 숫자로 비교.
- {"t":"prob","p":40} 확률 %. 수식도 됨(예: "호감도 / 3"). 100 이상은 늘 참.
- {"t":"toggle","key":"dusk_hud","op":"on"|"off"|"is","val":"1"} 사용자 토글. 고르기 토글은 val이 항목 번호("0","1"…). 아직 안 건드렸으면 토글 기본값.
- {"t":"group","mode":"any","list":[...]} 그리고/또는 묶음.
do(하기, 차례로):
- {"t":"set","name":"턴수","op":"+","val":"1","min":0,"max":100} 변수 바꾸기. op: = + - * / expr(수식: 숫자·변수 이름·+ - * / % ^ ( )·min max abs floor ceil round clamp rand(a,b)·turn) tag(태그대로 — 출력 태그 블럭에서만: + 더하기, - 빼기, =/: 그 값). min·max는 숫자 범위(없어도 됨).
- {"t":"prompt","text":"부상으로 숨이 가쁨"} 프롬프트에 넣기: 턴 시작 블럭이면 이번 요청에, 턴 끝·태그 블럭이면 다음 요청에 system 한 줄로 들어간다. CBS는 처리되지 않는다(글 그대로).
- {"t":"hide","tag":"HP"} 태그 숨기기: 화면에서만 지운다(저장된 대답에는 남김). 출력 태그 블럭에서는 tag를 비우면 그 태그.
- {"t":"call","id":"블럭 id"} 다른 블럭 부르기(그 블럭의 만약을 보고 하기를 한다).
토글: { "key":"dusk_hud", "name":"상태창 보기", "kind":"check"|"select"|"text", "opts":["쉬움","보통"], "def":"0" } — 사이드바에 생긴다. 블럭은 토글을 읽기만 한다(값을 바꾸는 동작은 없다: 리스·포켓리스에는 Lua로 토글을 바꾸는 함수가 없다).
지켜야 할 것:
- 리롤하면 턴 시작·턴 끝이 다시 돈다. 앱이 턴마다 바뀌기 전 값을 저장해 되돌리므로 '턴 끝 +1'을 일부러 막을 필요 없다.
- 태그를 쓰는 블럭을 만들면, AI가 그 태그를 쓰도록 하는 지시(prompt 하기나 설명/로어북)도 같이 넣어라. 안 그러면 태그가 안 나온다.
- 변수 이름은 사람이 읽는 말(예: 체력, 호감도)로. da_로 시작하는 이름은 앱 내부용이라 쓰지 마라.`;

const BLOCK_CHANGE_DOC = `- {type:'block', op:'upsert', id?(기존 블럭 id, 없으면 name으로 찾고 그래도 없으면 새로), name, block:{when, if, do, on}, why}
- {type:'block', op:'remove', id 또는 name, why}
- {type:'toggle', op:'upsert', key?(없으면 앱이 dusk_…로 만듦), name, kind, opts?, def?, why} / {type:'toggle', op:'remove', key 또는 name, why}`;
module.exports = { BLOCK_SCHEMA, BLOCK_CHANGE_DOC };
