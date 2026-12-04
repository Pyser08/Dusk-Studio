# 리스에서 각 부분이 어떻게 도는가 + 리스·포켓리스·리스바드 차이 (2026-12-04 조사)

봇·모듈·페르소나·플러그인과 Dusk 엔진(규칙 항목·기믹·블럭)을 **세 앱 어디서나 문제없이** 돌리기 위한 기준 문서.
이름 전체 목록은 [RISU-API-LIST.md](RISU-API-LIST.md)(`node tools/risu-api-list.mjs`로 재생성).
AI가 무엇을 어떻게 고치는지는 [AI-EDIT-GUIDE.md](AI-EDIT-GUIDE.md), AI에게 붙일 조각 프롬프트 목록은 [PROMPT-FRAGMENTS.md](PROMPT-FRAGMENTS.md).

조사 기준(옆 폴더의 소스, 직접 비교):
리스 `RisuAI@edcd687 (2026-11-28)` · 포켓 `PocketRisu@b724545` · 바드 `RisuBard@57afc97`.
**이 문서와 조각 프롬프트는 리스를 전혀 모르는 AI가 읽고 판단할 수 있게 쓴다**(용어 풀이, 언제 쓰고 언제 안 쓰는지, 못 쓰는 것의 이유까지). 세 앱 모두 RisuAI 포크라서 뼈대는 같다. 아래 "차이"는 소스 diff로 확인한 것만 적었다. 실기기 확인이 필요한 것은 5절에 따로 적었다.

---

## 1. 리스에서 각 부분이 하는 일

### 1-1. 변수
- **채팅 변수**: 채팅마다 하나의 저장소(`chat.scriptstate['$이름']`). CBS `{{getvar::x}}`·`{{setvar::x::v}}`, Lua `getChatVar(id,'x')`·`setChatVar(id,'x',v)`, 트리거 setvar가 모두 같은 곳을 읽고 쓴다.
  - 값은 늘 **문자열**. 없으면 `'null'`(빈 문자열 아님). 기본값 순서: 봇 `defaultVariables` → 전역 템플릿 기본 변수 → `'null'`.
  - CBS의 참은 `'1'`·`'true'`뿐.
  - Lua 표는 `setState`/`getState`(JSON으로 `$__이름`에 저장).
- **전역 변수**(`globalChatVariables`): CBS `{{getglobalvar::x}}`, Lua `getGlobalVar`. 봇·모듈은 **읽기만** 한다(쓰기는 바드에만 있음, 3절).
- **화면(표시) 단계에서 쓴 변수는 영구 저장되지 않는다.** 상태 변경은 입력·출력·시작·버튼 시점에서만.

### 1-2. 한 턴의 순서 (스크립트가 끼어드는 곳)
```
입력:  input 트리거(onInput, 새 유저 메시지가 들어가기 "전") → editInput(Lua) → 플러그인 input 훅 → CBS → 정규식 editinput
전송:  메시지 속 {{setvar}} 실행(runVar) → 로어북 판정 → 프롬프트 CBS
       → start 트리거(onStart, 매 전송마다, 전송 취소 가능한 유일한 곳)
       → 정규식 editprocess → editRequest(Lua) → request 트리거 → 플러그인 beforeRequest·body 가로채기 → [모델 요청]
응답:  플러그인 afterRequest → editOutput(Lua) + 플러그인 output 훅 + 정규식 editoutput → 채팅에 저장
       → 응답 속 {{setvar}} 실행(runVar) → output 트리거(onOutput) → 플러그인 chatListener('output')
표시:  (메시지마다, 다시 그릴 때마다) editDisplay(Lua) → display 트리거 → 플러그인 display 훅 → CBS → 정규식 editdisplay → 마크다운 → 새니타이즈
```
- 다시 생성(리롤)은 "전송"부터 다시 돈다. start·output 트리거의 부작용이 리롤마다 반복된다(블럭 설계 때 주의: "턴 끝 +1"이 리롤마다 또 더해짐).
- 표시 단계는 저장된 원본을 바꾸지 않는다. 원본을 바꾸려면 출력 단계에서.

### 1-3. 로어북
- 봇 `globalLore` + 채팅 `localLore` + 켜진 모듈 `lorebook`이 합쳐져 판정된다.
- 키워드(`key`, `secondkey`+`selective`), `alwaysActive`, `insertorder`, 폴더(`mode:'folder'`, 키 `folder:id`), 본문 맨 앞 데코레이터 `@@이름`(37종, 목록 참고).
- 키워드가 비고 alwaysActive도 아닌 항목은 **아예 살펴보지 않는다** → Dusk `@@activate`가 안 먹는다. 데스크톱 `syncRules`가 alwaysActive를 붙여 막고 있다.
- Dusk 규칙 항목(`extentions.da_rule` 등)은 리스가 모르는 필드다. 리스는 무시하고, 우리가 넣은 **Lua 트리거(Dusk 로어북 엔진)**가 읽어서 처리한다.

### 1-4. 정규식(꾸미기)
- 시점 4개: `editinput`(입력) · `editoutput`(응답 저장 전) · `editprocess`(요청에만) · `editdisplay`(화면에만). `disabled`는 끔.
- 필드: `comment` `in` `out` `type` `flag` `ableFlag`. 플래그(`<cbs>` `<inject>` `<move_top>` `<move_bottom>` `<repeat_back>` `<no_end_nl>`, `<order N>` 등)는 `ableFlag`가 켜져야 쓴다.
- 정규식 하나가 틀려도 세 앱 모두 그 하나만 건너뛴다(try/catch). 그래도 저장 전에 검사한다.

### 1-5. 트리거와 Lua
- 트리거 시점 6개: `start` `input` `output` `display` `request` `manual`. 효과는 V1(옛 블록)·V2(`v2…` 블록 100여 개)·Lua(`triggerlua`).
- Lua(wasmoon 5.4):
  - **시점마다 엔진이 따로**다. onInput의 Lua 전역 변수는 onOutput에서 안 보인다. 공유는 채팅 변수로만.
  - 모든 API의 첫 인자는 콜백이 받은 `id`(권한 확인용).
  - 봇이 정의하면 불리는 콜백: `onInput` `onOutput` `onStart` `onButtonClick` `onFormSubmit`, 그리고 `{{button::라벨::이름}}`을 누르면 **이름과 같은 전역 함수**가 불린다.
  - `listenEdit(종류, 함수)`: `editInput` `editOutput` `editRequest` `editDisplay`. editDisplay는 문자열을 받아 문자열을 돌려준다.
  - LLM 호출·네트워크·이미지 생성·유사도·로어북 불러오기는 봇의 **low level access(LLA)**가 켜져야 한다. listenEdit 계열에서는 LLA가 강제로 꺼진다.
  - 오류는 콘솔에만 찍히고 흐름은 계속된다(조용히 안 되면 콘솔부터 본다).

### 1-6. 화면
- `backgroundHTML`(배경 임베딩), 첫 메시지·응답 속 HTML+CBS. 새니타이즈 후 남는 속성: `risu-btn`(→ `onButtonClick(id, 값)`), `risu-trigger`(→ manual 트리거·같은 이름 Lua 함수), `risu-form`(→ `onFormSubmit`), `risu-id`, `risu-ctrl`, `risu-mark` 등(목록 참고).

### 1-7. 토글
사용자가 사이드바에서 켜고 끄는 설정. 값은 **전역 변수 `toggle_<키>`**에 들어가고, 봇·모듈은 CBS `{{getglobalvar::toggle_키}}`·`{{#when::toggle::키}}`나 Lua `getGlobalVar(id,'toggle_키')`로 읽는다.

정의 위치: 전역 설정 `customPromptTemplateToggle` + 켜진 모듈 `customModuleToggle` + 봇 `customModuleToggle`, 이 순서로 이어 붙여 한 목록이 된다. 한 줄에 하나, `=`로 나눈다.

| 줄 | 화면 | 값 |
|---|---|---|
| `키=이름` | 체크 | `'1'` / `'0'` |
| `키=이름=select=가,나,다` | 고르기 | 고른 **번호** `'0'`·`'1'`·`'2'` (글자가 아님) |
| `키=이름=text` / `키=이름=textarea` | 글 입력 | 입력한 글 |
| `아무키=제목=group` … `=끝=groupEnd` | 접히는 묶음 | — |
| `아무키=제목=divider` | 구분선 | — |
| `아무키=설명글=caption` | 작은 설명 | — |

- 아직 안 건드린 토글은 `'null'`일 수 있다. 블럭은 "null이면 기본값"을 늘 처리한다.
- 같은 키를 여러 곳에서 정의하면 같은 값을 공유한다. 키 이름에 봇 접두어를 붙여 충돌을 막는다(예: `dusk_hud`).

### 1-8. 모듈
- 봇에 묶이지 않는 묶음: `lorebook` `regex` `trigger` `assets` `backgroundEmbedding` `customModuleToggle` `lowLevelAccess` `namespace` `mcp` `cjs` 등.
- 켜는 범위: 전역 / 채팅 / 봇(+바드는 페르소나, 3절). 켜진 모듈의 로어북·정규식·트리거는 봇 것과 **합쳐서** 돈다.
- 모듈 트리거는 자기 `lowLevelAccess`를 따로 가진다. "Apply module"은 봇에 복사하는 것이지 켜는 것이 아니다.

### 1-9. 페르소나
- `name`(= `{{user}}`) · `personaPrompt`(= `{{persona}}`, 프롬프트에 들어감) · `icon` · `note` · `largePortrait` · `id` · **`embeddedModule`**(세 앱 모두 있음: 그 페르소나를 쓰면 같이 켜지는 모듈).
- 페르소나에 엔진을 넣으려면 `embeddedModule`에 모듈을 담는다(로어북·정규식·트리거가 페르소나를 따라다님).

### 1-10. 플러그인(API v3)
- 앱 전체에 걸리는 JS. 샌드박스 iframe에서 전역 `Risuai`로 접근하고, **모든 메서드가 async**다.
- 머리말: `//@name`(바꾸지 말 것) `//@api 3.0` `//@version` `//@display-name` `//@arg 이름 string|int 설명` `//@link` `//@update-url`.
- 권한이 필요한 것: `db` `mainDom` `replacer` `fetchLogs` `provider` `sendChat` `inlay`. 처음 부를 때 동의 창이 뜬다.
- 저장: `pluginStorage`(세이브에 묶임, 기기 간 동기화, 권장) · `safeLocalStorage` · `getLocalPluginStorage()` · `getArgument`/`setArgument`.
- 훅: `addRisuScriptHandler('input'|'output'|'process'|'display')` · `addRisuReplacer('beforeRequest'|'afterRequest')` · `registerBodyIntercepter` · `addRisuChatListener('output')` · TTS 전후 처리 · `addProvider`.

---

## 2. 세 앱이 같은 것 (그대로 써도 되는 것)

- CBS 함수 175개(별칭 포함): 이름 완전히 같음.
- Lua 래퍼 함수 18개, 콜백 5개, listenEdit 4종: 같음.
- 트리거 시점 6개, V1·V2 블록 122개: 같음.
- 정규식 시점 4개·플래그·필드: 같음.
- 로어북 데코레이터 36개 공통(바드에 1개 더).
- 토글 줄 문법: 같음.
- 플러그인 v3 메서드 124개 공통, 머리말 규칙, 권한 7종, getDatabase 허용 키(리스의 `askRemoval` 빼고).

## 3. 세 앱이 다른 것

| 부분 | 리스 | 포켓 | 바드 | 우리 규칙 |
|---|---|---|---|---|
| **그룹 채팅** | 있음 | **없음** | **없음** | 그룹 채팅을 가정하지 않는다 |
| **로어북 `enabled:false`(항목 끄기)** | 필드 없음 → **무시되고 켜짐** | 무시되고 켜짐 | 꺼짐 | **`enabled`로 끄지 않는다** — 아래 "발견한 문제" |
| 로어북 매칭 | 부분·전체 낱말 | 같음 | + `@@match_word_boundary`, 한국어 조사 처리 | 공통 데코레이터만 |
| 바드 Grimoire(`bardLore.mode='bard'`) | — | — | 봇 로어북을 검색으로 골라 alwaysActive로 넣음 | 이 모드에서는 키워드·Dusk 판정이 달라진다. 바드 시험에서 꼭 끄고·켜고 둘 다 확인 |
| Lua `setGlobalVar` | 없음 | 없음 | 있음(`toggle_`은 막힘) | 쓰지 않는다. 상태는 채팅 변수로 |
| Lua `getChat`/`getFullChat` 결과 `chatId` | 있음 | 있음 | 없음 | 메시지를 chatId로 찾지 않는다 |
| Lua `setFullChat` 메시지 짝 맞추기 | chatId로 | chatId, 없으면 같은 길이일 때 위치로 | 자체 병합(`mergeLuaFullChat`) | 메시지 수를 바꾸는 편집은 `addChat`/`removeChat`/`setChat`으로 |
| Lua `alertInput` 기본값(3번째 인자) | 있음 | 있음 | 없음 | 기본값 인자를 쓰지 않는다 |
| Lua `generateImage` `name` 옵션·실패 처리 | 옵션 있음, 실패 시 오류 문자열 | 옵션 있음, 실패 시 예외 | 옵션 없음, 실패 시 예외 | `pcall`로 감싸고 name을 기대하지 않는다 |
| 버튼·폼 Lua의 변수 대상 | 지금 열린 채팅 | **버튼을 누른 채팅** | 스크립트가 시작된 채팅 | 버튼 처리 중 채팅이 바뀌는 상황을 가정하지 않는다 |
| CBS 실행 환경 표시(`{{metadata}}` 일부) | 실행 환경별 값 | 늘 서버(`node`) | 늘 `node` | 환경 판별로 분기하지 않는다 |
| 토글 값 저장 | 전역 + "local toggles"(채팅별) | + 채팅에 고정(핀)·토글 프리셋 | + 고정·프리셋·초기화 | 토글은 읽기만, "null이면 기본값" |
| 모듈 켜는 범위 | 전역·채팅·봇·페르소나 내장 | + 폴더 | + **페르소나별 켬**(`personaEnabledModules`) | 기본은 봇·모듈 단위로 켠다고 본다 |
| 에셋 | 목록 그대로 | 큰 목록은 매니페스트로 늦게 불러옴 | 목록 그대로 | `{{asset::이름}}`만 쓰고 목록 길이에 기대지 않는다 |
| 정규식 editoutput | — | — | 원문에 `<!-- OOC_turn -->`가 있으면 정규식이 지워도 다시 붙임 | 응답 맨 앞에 이 주석이 붙을 수 있다고 보고 태그 파싱을 짠다 |
| 온보딩(`onboarding`, `risu-change-var-*`) | 화면 있음 | 필드만, 화면 없음 | 필드만, 화면 없음 | 쓰지 않는다(리스 전용) |
| 플러그인 `createInlay`·`getRemovedNodes` | 있음 | 있음 | **없음** | 쓰면 `if (Risuai.createInlay)`로 확인 |
| 플러그인 `bardWiki.*` | 없음 | 없음 | 있음 | 바드 전용 기능에서만, 있는지 먼저 확인 |
| 플러그인 2.x 설치 | 막힘 | 옵트인(설정 켜야) | 2.1 허용·2.0 옵트인 | **3.0만** 만든다 |
| getDatabase `askRemoval` 키 | 있음 | 없음 | 없음 | 쓰지 않는다 |

### 발견한 문제
- **데스크톱 앱의 "끄기"는 로어북 `enabled=false`를 쓴다**(`src/ui/mapedit.js` `setEnabled`, MCP `enabled`). 그런데 리스·포켓에는 이 필드가 없어서 **꺼 둔 항목이 그대로 켜진다.** vendor의 Dusk 엔진(lorerules)도 `enabled`를 보지 않는다.
  - **2026-12-04 고침**: 저장·내보내기 때 `syncRules`→`syncOff`(src/ui/map.js)가 끈 항목 내용의 장식 줄 묶음 **맨 끝**에 `@@dont_activate`를 붙인다(`extentions.da_off`로 표시, 다시 켜면 뗌, 작성자가 원래 써 둔 것은 `"kept"`로 남김). `enabled:false`도 그대로 둔다(바드·앱 화면용).
  - 맨 끝이어야 하는 이유: 세 앱 모두 장식 줄을 위에서부터 읽고 `@@activate`/`@@dont_activate` 중 **뒤의 것이 이긴다**(lorebook.svelte.ts의 forceState). Dusk 규칙 항목 머리는 `@@activate`로 시작하므로 앞에 붙이면 도로 켜진다. `@@dont_activate`는 '언제나 활성화'보다도 이긴다.
  - Dusk 엔진(collectManaged)은 원래 `enabled===false`를 건너뛴다. 시험: tests/map.mjs '항목 끄기', tests/engine.mjs '끈 항목'.
  - 원본 Dusk Atelier 플러그인 편집기에도 같은 문제가 있는지 확인이 필요하다.

### 2026-12-04 꾸러미 B·G 만들며 확인한 것 (소스 + 앱 시험 창)
- **클래스 이름 접두어**: 리스는 메시지·백그라운드 임베딩 HTML의 class를 `x-risu-이름`으로 바꾸고, `<style>` 선택자도 같이 바꾼다(ParseMarkdown). 그래서 작성자는 그냥 `.dusk-hud`로 쓰면 되지만, 앱·시험 코드에서 DOM을 찾을 때는 `[class*="dusk-hud"]`처럼 찾아야 한다.
- **`{{:else}}`는 `{{#if}}` 안에서 안 먹는다**(리스바드 엔진에서 빈 글이 됨). 갈래가 필요하면 `{{#if {{notequal::A::B}}}}`·`{{#if {{less::…}}}}{{/if}}{{#if {{greaterequal::…}}}}{{/if}}`처럼 조건 두 개로. `notequal`(별칭 not_equal)·`less`·`greaterequal`·`min`·`max`·`{{? 식}}`은 세 앱 cbs.ts에 있다.
- **버튼으로 바로 AI 대답을 받는 공통 방법은 없다**: 트리거 효과 sendAIprompt는 output 트리거 + 저수준 접근에서만 처리된다(index.svelte.ts). 그래서 선택지 버튼은 onButtonClick → `addChat(id, "user", 글)`로 내 메시지를 넣고, 사용자가 **빈 입력으로 보내기**를 누르면 리스가 마지막 내 메시지로 생성한다(DefaultChatScreen: 빈 입력 + 마지막이 user면 그대로 진행). 포켓·바드도 같은 구조로 보이나 실기기 확인 필요.
- 빈 입력으로 보내면 editInput(Lua)이 안 돈다 → Dusk 로어북 엔진(editInput에서 판정)은 그 턴을 새로 판정하지 않을 수 있다. 블럭 엔진은 onStart라 영향 없음. 실기기 확인 필요.

## 4. Dusk 엔진·블럭이 지킬 호환 규칙 (공통 부분집합)

1. CBS·Lua·트리거·데코레이터는 **RISU-API-LIST에서 태그 없는(공통) 이름만** 쓴다. 블럭 해석기 Lua는 생성 후 공통 이름 검사기를 통과해야 한다(만들 것).
2. 상태는 **채팅 변수**에만 둔다. 전역 변수는 토글 읽기에만 쓴다.
3. 시점별 Lua 엔진이 나뉘므로, 블럭 사이 공유값은 전부 변수로 저장한다.
4. 리롤 때 start·output이 다시 돈다. "턴마다 +1" 같은 블럭은 **턴 번호(메시지 수)를 기억해 같은 턴에 두 번 안 더하게** 한다.
5. 화면(editDisplay) 블럭은 값을 바꾸지 않는다(바꿔도 저장 안 됨). 편집기에서 막는다.
6. LLA가 필요한 동작(LLM·이미지·네트워크)은 블럭에 "LLA 필요" 표시를 하고, 켜져 있지 않으면 경고한다.
7. 정규식은 저장 전에 `new RegExp` 검사를 한다.
8. 토글은 `toggle_` 읽기 전용, `'null'` 처리, 고르기 토글은 번호 값.
9. 그룹 채팅·온보딩·바드 전용 API는 쓰지 않는다. 앱별 기능은 "있는지 확인 후"로만.
10. 플러그인은 `//@api 3.0`. 리스·포켓 전용 메서드(`createInlay`·`getRemovedNodes`)는 있는지 확인 후.

## 5. 코드에는 있지만 봇·모듈이 쓸 수 없는 것

리스를 모르는 AI가 이름만 보고 "쓸 수 있겠다"고 판단하지 않게 이유까지 적는다.

- **파이썬 트리거 — 없다고 보면 된다.**
  리스의 스크립트 실행 함수 `runScripted`(`src/ts/process/scriptings.ts`)는 인자 `type`으로 `'lua'`와 `'py'`를 받는다. `'py'`면 브라우저용 파이썬(Pyodide)을 CDN에서 받아 돌리는 코드도 있다.
  그런데 이 함수를 부르는 실제 경로(트리거의 `triggerlua` 효과, listenEdit, 버튼·폼)는 **전부 `type`을 넘기지 않아서 늘 Lua로 돈다.** 트리거 효과 종류에도 파이썬용이 없다.
  `type:'py'`를 넘기는 곳: 리스 0곳, 포켓 0곳, 바드는 테스트 파일 1곳뿐이다(2026-12-04 소스 확인).
  → 봇·모듈 스크립트는 **Lua만** 쓴다. 파이썬 코드를 넣어도 Lua로 실행되어 오류가 난다.
- **그룹 채팅** — 리스에만 있다. 포켓·바드는 그룹 처리를 지웠다. 봇 로직이 그룹(여러 캐릭터 한 채팅)을 가정하면 두 앱에서 깨진다.
- **플러그인 API 2.0·2.1** — 리스는 새로 설치를 막았다(이미 깔린 2.1만 돈다). 포켓·바드는 설정을 켜야 한다. → 새 플러그인은 `//@api 3.0`만.
- **온보딩**(`onboarding` 필드, `risu-change-var-name`·`risu-change-var-value` 속성) — 필드는 세 앱에 다 있지만 편집·실행 화면은 리스에만 있다. → 시작 선택은 첫 메시지 버튼(`risu-btn`)+Lua로 만든다.
- **Lua `setGlobalVar`** — 바드에만 있다(그것도 `toggle_` 키는 막힘). → 상태는 채팅 변수로.
- **앱 설정(프롬프트 프리셋·템플릿·모델 설정)** — 봇·모듈 데이터가 아니다. 플러그인만 바꿀 수 있고(getDatabase 허용 키 안에서), 봇이 이것에 기대면 사용자마다 다르게 돈다.

## 6. 실기기로 확인할 것 (소스만으로 단정하지 않은 것)
- 리스 import/export에서 로어북 항목의 모르는 필드(`extentions.da_*`, 블럭 데이터)가 살아남는지: 봇(.charx/.png)·모듈(.risum) 각각, 세 앱 각각.
- 바드 Grimoire 모드에서 Dusk 규칙 항목(alwaysActive)이 어떻게 골라지는지.
- 포켓의 "버튼을 누른 채팅" 처리와 리롤이 겹칠 때 블럭 상태가 맞는지.
- 세 앱 공통 시험 봇: 턴 끝 +1(리롤 포함), 출력 태그 숨김(editOutput), 버튼(risu-btn), 토글 읽기(체크·고르기), 상태창(editDisplay).
