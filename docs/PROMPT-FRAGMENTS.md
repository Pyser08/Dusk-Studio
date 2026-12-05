# 조각 프롬프트 (2026-12-04 계획 → 2026-12-05 만듦)

## 0. 만든 것 (2026-12-05)
- 조각 54개 + 앱 전용 4개. 원본 `Dusk-Atelier/src/dev/aibuild/fragments/`(feat 10e8229f, dev-0.4.0 09937af8) → vendor 복사.
  - `core.js`(호환·못 쓰는 것·변수·한 턴 순서) · `lore.js`(기본·데코레이터 5묶음·끄기·Dusk) · `cbs.js`(문법 + 사전 8묶음) · `scripts.js`(정규식 3·트리거 기본/V1/V2 7묶음·Lua 8) · `works.js`(배경·버튼·에셋·토글·봇·모듈·페르소나·플러그인 + API 5묶음).
  - 사전(CBS 설명·V2 블록 설명과 칸·플러그인 메서드 주석)은 리스 소스에서 생성: `node tools/fragment-dict.mjs`(원본 저장소) → `dict.gen.js`. 세 앱 중 일부에만 있는 이름은 자동으로 "[리스·포켓만]" 표시.
  - 고르는 규칙 `pickFragments({task, text, budget})`: always(호환·못 쓰는 것·앱 용어) + 작업별(tasks) + 원고·요청에 나온 이름·말(hit) 순, 한도(기본 8000자, 블럭 AI 6000자)를 넘는 조각은 뺀다.
- 붙는 곳: 아틀리에 AI 제작 `composeMessages`(원본·플러그인·데스크톱 공통, `opts.fragments:false`로 끔) · 데스크톱 블럭 AI(`blockAiMessages`) · MCP `get_guide`(목록/본문).
- 앱 전용(`src/ui/fragments.js`): `core.app-terms`(APP-TERMS 1·2·3·6절, 늘) · `terms.gimmick`(4절) · `terms.blocks`(5절) · `block.schema`.
- 검사: 원본 `tests/aibuild-fragments.test.js`, 데스크톱 `tests/fragments.mjs`(RISU-API-LIST 이름 빠짐없음·화면 말 빠짐없음·붙는지).
- **아직 안 한 것**: 5절의 "리스를 모르는 모델로 판단 문제 풀기"와 조각 있음/없음 효과 측정(실제 모델 필요). 데코레이터·플래그 설명은 소스로 확인했지만 세 앱 실기기 예시 실행은 안 함.


사용자 결정: **리스의 모든 방식(플러그인·모듈·트리거·데코레이터 등)을 빠짐없이 조각 프롬프트로 만든다.**
AI(앱 내 API·MCP)가 작업할 때 필요한 조각만 골라 붙인다. 정확도는 올리고 토큰은 조금씩만 늘린다(장기기억 작업 때 정한 토큰 균형 원칙과 같음).

근거 자료: [APP-TERMS.md](APP-TERMS.md)(앱 용어 사전) · [RISU-COMPAT.md](RISU-COMPAT.md)(동작·세 앱 차이·호환 규칙) · [RISU-API-LIST.md](RISU-API-LIST.md)(이름 전부, 자동 생성) · [AI-EDIT-GUIDE.md](AI-EDIT-GUIDE.md)(수정안 형식) · `../Dusk-Atelier/HandOff/LORE-RULES-2.4.0.md`(Dusk 규칙 규약).

## 1. 지금 상태
- 아틀리에 AI 제작(`vendor/atelier/src/dev/aibuild/core.js`)은 공통 지시 `COMMON` + 작업별 한두 줄 `instruction`만 있다. 리스 문법 설명은 거의 없다(예시 JSON 정도).
- Dusk 로어북은 `duskdesign.js`가 "설계 JSON"을 받는 방식이다(AI가 `@@`·`extentions`를 직접 쓰지 않음). 이 방식은 유지한다.
- MCP 도구 설명(`src/mcp/tools.cjs`)에도 칸 목록 일부만 있다.

## 2. 조각 하나의 모양 (모두 같은 틀)

**가장 중요한 원칙(사용자 결정): 리스를 전혀 모르는 AI가 조각만 읽고 판단할 수 있을 만큼 자세히 쓴다.**
- 리스 용어(로어북, 트리거, LLA, runVar, 토글 등)는 처음 나올 때 한 줄로 풀어 쓴다. "다들 아는" 전제를 두지 않는다.
- "무엇이 있다"만 쓰지 말고 **언제 쓰고 언제 쓰면 안 되는지, 왜 그런지**를 같이 쓴다. AI가 두 방식 중 하나를 골라야 할 때 조각만으로 고를 수 있어야 한다.
- **코드에는 있지만 실제로는 못 쓰는 것**도 이유와 함께 적는다(예: 파이썬 트리거. RISU-COMPAT 5절). 이름만 보고 "쓸 수 있겠다"고 착각하지 않게.
- 값의 모양을 구체적으로 적는다(문자열인지, 없으면 무엇이 오는지, 번호인지 글자인지).
- 길이 목표는 이 원칙보다 아래다. 판단에 필요하면 길어져도 되고, 대신 분야를 더 잘게 쪼갠다.
- 다 쓰면 "리스를 모르는 AI" 역할로 읽혀 보고(리스 지식 없이 조각만 준 모델), 그 모델이 예시 작업을 제대로 판단하는지로 검사한다(5절).

```
id: lua.listenEdit          ← 분야.이름
언제 붙나: 작업 lua · 변경 타입 lua/block(editOutput·editDisplay 쓰는 블럭)
길이 목표: 300~900자 (사전형 조각은 분야별로 쪼개서 각 1500자 이내)
본문:
  1) 한 줄 요약 (무엇을 하는 방식인가)
  2) 리스에서 언제·어떻게 도는가 (RISU-COMPAT 1절 기준)
  3) 쓰는 법: 필드/문법/함수 이름과 짧은 예 1개
  4) 세 앱 차이: 공통이면 "세 앱 공통", 아니면 앱별 한 줄 + 우리 규칙
  5) 하지 말 것 (흔한 실수 2~3개) + 언제 다른 방식을 써야 하는지
  6) 처음 나온 리스 용어 풀이
출처: 소스 파일·확인 날짜 (RISU-API-LIST 기준 커밋)
```
- 이름·필드는 RISU-API-LIST에서 그대로 가져온다(손으로 옮겨 적지 않는다). 사전형 조각은 `tools/risu-api-list.mjs`처럼 **생성 스크립트로 이름 목록을 채우고 설명만 사람이 쓴다.**
- 세 앱 중 한 곳에만 있는 이름은 조각에 "[바드 전용]"처럼 표시하고, 기본 조각에서는 빼서 AI가 쓰지 않게 한다.

## 3. 만들 조각 전체 목록

### 공통
| id | 내용 |
|---|---|
| `core.compat` | 세 앱 호환 규칙 10개(RISU-COMPAT 4절). **모든 작업에 붙인다** |
| `core.vars` | 채팅 변수·전역 변수·기본값 순서·`'null'`·문자열·참값·표시 단계 쓰기 무효 |
| `core.pipeline` | 한 턴의 순서(입력→전송→응답→표시), 리롤 때 다시 도는 곳 |
| `core.proposal` | 수정안 형식(변경 타입 전부)·이름으로 찾기·why 필수·보안 칸은 제안만 |
| `core.app-terms` | **앱에서만 쓰는 말**(노드·그룹·연쇄·꾸미기·바탕·기믹 이름·블럭·꾸러미 등) ↔ 데이터. 원본은 [APP-TERMS.md](APP-TERMS.md). **늘 붙인다** |

### CBS
| id | 내용 |
|---|---|
| `cbs.basics` | 문법, 안쪽부터 평가, 거짓 블럭 안도 일단 평가됨, `{{setvar}}`는 메시지 속 runVar 때만, 오타는 그대로 남음 |
| `cbs.vars` | getvar·setvar·addvar·setdefaultvar·getglobalvar·tempvar 계열 |
| `cbs.logic` | `#if`·`#when`(연산자 포함)·`#each`·`#pure`·비교·논리 함수 |
| `cbs.math` | 계산·난수·주사위·반올림 등 |
| `cbs.text` | 문자열·배열·딕셔너리·JSON 함수 |
| `cbs.chat` | 메시지·채팅 정보·역할·턴·시간 함수 |
| `cbs.who` | char·user·persona·description 등 인물 함수 |
| `cbs.display` | asset·image·inlay·button·화면 전용 함수, 이스케이프 함수 |
| `cbs.misc` | 모듈 확인(moduleenabled)·metadata·기타. 환경 판별에 기대지 말 것 |

(분류는 RISU-API-LIST의 175개를 빠짐없이 나눠 담는다. 어느 조각에도 안 들어간 이름이 있으면 생성 스크립트가 실패하게 한다.)

### 로어북
| id | 내용 |
|---|---|
| `lore.basics` | 필드 16개(key·secondkey·selective·alwaysActive·insertorder·mode·폴더·useRegex·activationPercent 등), 판정 범위·재귀, 키워드 없는 항목은 안 살펴봄 |
| `lore.decorators.activate` | activate·dont_activate·activate_only_after·activate_only_every·probability·keep/dont_activate_after_match·is_greeting |
| `lore.decorators.position` | depth·reverse_depth·instruct_depth·reverse_instruct_depth·position·role·inject_at·inject_lore·inject_prepend·inject_replace·prepend·append·replace·end·priority |
| `lore.decorators.keys` | additional_keys·exclude_keys·exclude_keys_all·match_full_word·match_partial_word·match_word_boundary[바드 전용]·scan_depth·instruct_scan_depth |
| `lore.decorators.recursion` | recursive·unrecursive·no_recursive_search |
| `lore.decorators.misc` | ignore_on_max_context·disable_ui_prompt·is_user_icon |
| `lore.off` | 항목 끄기는 `enabled` 말고 Dusk `on:false` + `@@dont_activate`(세 앱 공통) |
| `lore.dusk` | Dusk 규칙 항목: 설계 JSON으로 쓰기(duskdesign), 종류(인물·설정·장소·시스템), 그룹·연쇄·확률 |
| `lore.dusk.gimmicks` | 기믹 14종 각각(덱·게이지·수식 확률·예약 연쇄·단계·반복 피로도·장소 이동·판정·시계·호감도·단계적 공개·업적/엔딩·날씨 흐름·고르기). 기믹마다 작은 조각으로 쪼개도 됨 |

(데코레이터 37종이 빠짐없이 들어갔는지 생성 스크립트로 검사한다.)

### 정규식
| id | 내용 |
|---|---|
| `regex.basics` | 4시점(editinput·editoutput·editprocess·editdisplay)과 쓰임, 필드 6개, 캡처 참조 |
| `regex.flags` | `ableFlag`, `<cbs>` `<inject>` `<move_top>` `<move_bottom>` `<repeat_back>` `<no_end_nl>` `<order N>`, out의 `@@` 특수 동작 |
| `regex.html` | 화면용 HTML/CSS, 새니타이즈에서 살아남는 것, 바드 OOC 주석 |

### 트리거
| id | 내용 |
|---|---|
| `trigger.basics` | 시점 6개(start·input·output·display·request·manual), 조건(var·exists·chatindex), display·request에서 허용되는 효과 제한 |
| `trigger.v1` | V1 효과 전부(setvar·systemprompt·impersonate·command·stop·runtrigger·cutchat·modifychat·extractRegex·showAlert·sendAIprompt·runLLM·runAxLLM·runImgGen·checkSimilarity) |
| `trigger.v2.flow` | Header·If·IfAdvanced·Else·EndIndent·Loop·LoopNTimes·BreakLoop·RunTrigger·StopTrigger·Wait·Comment·ConsoleLog |
| `trigger.v2.vars` | SetVar·DeclareLocalVar·Calculate·Random·배열 블록 전부·딕셔너리 블록 전부 |
| `trigger.v2.text` | 문자열 블록 전부(Concat·Split·Replace·CharAt·ToLower/Upper·RegexTest·ExtractRegex·Tokenize) |
| `trigger.v2.chat` | 메시지 읽기·고치기·자르기·검색, DisplayState, RequestState, UpdateGUI |
| `trigger.v2.lore` | 로어북 읽기·만들기·고치기·지우기·활성화·alwaysActive 블록 전부 |
| `trigger.v2.char` | 캐릭터 설명·첫 메시지·작가 노트·전역 노트·페르소나 설명 블록 |
| `trigger.v2.ai` | RunLLM·SendAIprompt·ImgGen·CheckSimilarity·Impersonate·Command·Alert 입력/고르기 (LLA 필요 표시) |

(V1·V2 블록 122개가 빠짐없이 들어갔는지 검사한다.)

### Lua
| id | 내용 |
|---|---|
| `lua.basics` | 시점별 엔진 분리, 첫 인자 id, 콜백 5개(onInput·onOutput·onStart·onButtonClick·onFormSubmit), 버튼 이름 = 전역 함수, 오류는 콘솔만, `async`/`:await()` |
| `lua.listenEdit` | editInput·editOutput·editRequest·editDisplay, 각각 받는 값과 돌려줄 값, LLA 강제 해제 |
| `lua.chat` | getChat·getFullChat·setFullChat·getRecentChats·addChat·insertChat·removeChat·setChat·cutChat·getChatLength·getChatRole·setChatRole·reloadChat·reloadDisplay (chatId는 바드에 없음) |
| `lua.vars` | getChatVar·setChatVar·setChatVarChanged·getState·setState·setStateChanged·getGlobalVar (setGlobalVar는 바드 전용, 쓰지 말 것) |
| `lua.char` | getName·setName·getDescription·setDescription·getCharacterFirstMessage·setCharacterFirstMessage·getPersonaName·getPersonaDescription·이미지 함수·getAuthorsNote·배경 임베딩 읽기/쓰기 |
| `lua.lore` | getLoreBooks·loadLoreBooks(LLA)·upsertLocalLoreBook |
| `lua.ai` | LLM·axLLM·simpleLLM·generateImage·similarity·request·getTokens (LLA, request 제한, generateImage는 pcall) |
| `lua.ui` | alertNormal·alertError·alertInput·alertSelect·alertConfirm·stopChat·cbs·log·hash·sleep |

(Lua 함수 55+18개가 빠짐없이 들어갔는지 검사한다.)

### 화면·상호작용
| id | 내용 |
|---|---|
| `ui.background` | backgroundHTML·모듈 backgroundEmbedding, CSS 범위(.chattext 등), 새니타이즈 |
| `ui.interact` | risu-btn·risu-trigger·risu-form·risu-id·risu-ctrl·risu-mark, `{{button}}`, 각각 어떤 Lua·트리거를 부르나 (온보딩 risu-change-var-*는 리스 전용, 쓰지 말 것) |
| `ui.assets` | additionalAssets·emotionImages·`{{asset::}}`·인레이, 포켓 매니페스트 주의 |

### 토글
| id | 내용 |
|---|---|
| `toggle.syntax` | 줄 문법 전부(체크·select·text·textarea·group·groupEnd·divider·caption), 정의 위치 3곳, `toggle_키` 읽기, 고르기는 번호, `'null'` 처리, 읽기 전용 |
| `toggle.blocks` | 토글 블럭으로 쓰는 법(우리 것, BLOCKS-PLAN 7절) |

### 봇·모듈·페르소나·플러그인
| id | 내용 |
|---|---|
| `bot.fields` | 봇 칸 전부(desc·personality·scenario·firstMessage·alternateGreetings·systemPrompt·postHistoryInstructions·exampleMessage·defaultVariables·backgroundHTML·creatorNotes·tags·customModuleToggle·loreSettings·lowLevelAccess·에셋). 그룹 채팅 가정 금지 |
| `module.basics` | 모듈 필드 전부(lorebook·regex·trigger·assets·backgroundEmbedding·customModuleToggle·namespace·lowLevelAccess·mcp·cjs·hideIcon·icon), 켜는 범위(바드 페르소나별 포함), 봇과 합쳐짐, Apply는 복사 |
| `persona.basics` | name·personaPrompt(빌더 양식)·icon·note·largePortrait·embeddedModule(페르소나 엔진 자리) |
| `plugin.basics` | 머리말 전부, iframe·async, 권한 7종, 저장소 3종, 정리(onUnload), 3.0만 |
| `plugin.api.data` | 캐릭터·채팅·DB 읽기/쓰기, getDatabase 허용 키 |
| `plugin.api.hooks` | scriptHandler 4종·replacer 2종·body 가로채기·chatListener·TTS 전후 처리 |
| `plugin.api.ui` | UI 등록·메인 DOM(SafeElement 제약)·자기 iframe |
| `plugin.api.net` | risuFetch·nativeFetch·provider(addProvider)·MCP·플러그인 채널 |
| `plugin.api.app` | 바드 bardWiki, 리스·포켓 createInlay·getRemovedNodes — "있는지 확인 후" 패턴 |

(플러그인 메서드 132개가 빠짐없이 들어갔는지 검사한다.)

### 우리 엔진 (블럭 착수 후)
| id | 내용 |
|---|---|
| `block.schema` | 블럭 JSON 규약(언제·만약·하기) — **만듦**: `src/mcp/blockdoc.cjs` BLOCK_SCHEMA·BLOCK_CHANGE_DOC (앱 안 AI 블럭 작업과 MCP propose_changes가 붙임) |
| `block.pack.<A~I>` | 꾸러미마다 하나(상태 태그·상태창·선택지 버튼·연출 감독·문체·소지품·퀘스트·NPC 화면 밖·출력 검사). **A 상태 태그 만듦**: blockdoc.cjs의 꾸러미 문단 + 꾸러미가 봇에 넣는 사용법 블럭 글(src/ui/packs.js buildStatusPack) |

### 일부러 뺀 것 → `core.unavailable` 조각 하나로 만든다
그룹 채팅 · 파이썬 트리거 · 플러그인 2.x · 온보딩 · 앱 설정(프리셋·프롬프트 템플릿). "쓰지 말 것"만 적지 않고, **왜 못 쓰는지와 대신 무엇을 쓰는지**를 RISU-COMPAT 5절 수준으로 적는다. 늘 붙인다(짧게).

## 4. 붙이는 규칙
- 작업 → 조각 표를 코드로 둔다(예: 작업 `lua` → core.* + lua.basics + lua.vars + 수정 대상이 쓰는 함수 분야만).
- 수정 대상에 실제로 나온 이름으로 분야를 고른다(예: Lua에 `LLM(`이 있으면 lua.ai). 모르는 이름이 나오면 해당 사전 조각을 더 붙인다.
- `core.compat`·`core.proposal`·`core.app-terms`·`core.unavailable`은 늘 붙인다.
- MCP는 같은 조각을 도구(`get_guide(id)`)로 읽게 한다. 외부 에이전트가 필요한 것만 꺼내 읽는다.

## 5. 검사·평가
- 빠짐없음 검사: RISU-API-LIST의 각 묶음 이름이 어느 조각에 하나 이상 있어야 한다(생성 스크립트가 실패로 알림).
- 정확성: 조각마다 예시를 세 앱 실기기에서 한 번씩 돌려 본다(RISU-COMPAT 6절과 같이).
- 자세함: 리스 지식을 쓰지 말라고 한 모델에게 조각만 주고 판단 문제("이 상황에 트리거와 정규식 중 무엇?", "이 Lua는 세 앱에서 도나?" 등)를 풀게 한다. 틀린 문제는 조각 설명을 보강한다.
- 효과 측정: 같은 요청 세트(작업별 5~10개)로 조각 없음/있음을 비교한다. 검사기(문법·공통 이름·호환 규칙) 통과율과 토큰을 같이 본다. 한 번 결과로 좋아졌다고 하지 않는다.

## 6. 어디에 둘지 (착수 때 확인)
- 추천: 원본 Dusk-Atelier `src/dev/aibuild/fragments/`에 먼저 두고 vendor로 patch → 데스크톱 앱·플러그인 편집기·MCP가 같은 조각을 쓴다(엔진 기능을 원본에서 먼저 만드는 규칙과 같음).
