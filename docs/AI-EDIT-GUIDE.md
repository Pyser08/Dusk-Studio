# AI가 고칠 수 있는 것 — 봇·모듈·페르소나·플러그인·엔진 (2026-12-04)

원칙(사용자 결정): **봇·모듈·페르소나·플러그인에 들어가는 모든 요소는 AI가 바꿀 수 있어야 한다.**
엔진(Dusk 규칙·기믹·블럭·꾸러미)과 토글도 포함한다. 사람은 같은 것을 지도와 블럭 화면에서 고친다.
AI 경로는 둘이다. **앱 내 API(주력)**와 **외부 에이전트 MCP**(Claude 앱·Claude Code·Codex). 같은 기능은 두 경로에서 똑같이 동작해야 한다.

리스에서 각 요소가 하는 일은 [RISU-COMPAT.md](RISU-COMPAT.md) 1절, 이름 목록은 [RISU-API-LIST.md](RISU-API-LIST.md),
Dusk 규칙 항목의 데이터 규약은 `../Dusk-Atelier/HandOff/LORE-RULES-2.4.0.md`를 본다.

## 1. 공통 규칙 (모든 AI 수정)

1. **수정안 → 검토 → 적용.** AI는 직접 적용하지 않는다. 검토 화면에 전후 차이와 항목별 "무엇을·왜"가 뜨고, 사용자가 적용하거나 버린다(지금 MCP `propose_changes`와 같은 흐름).
2. **설명은 필수.** 바뀐 항목마다 한두 문장. 블럭·엔진은 JSON 줄이 아니라 **문장 단위**로 보여 준다(예: "체력 경고 기준 30 → 20").
3. **검사를 통과해야 적용 버튼이 켜진다.** 정규식 문법, Lua 문법, 블럭 빈칸, 토글 줄 문법, 플러그인 머리말, **세 앱 공통 이름 검사**(RISU-COMPAT 4절).
4. **이름으로 찾는다.** 로어북·꾸미기는 `comment`, 블럭·꾸러미는 `id`와 표시 이름. 인덱스는 쓰지 않는다(그 사이에 바뀔 수 있음).
5. **오래된 수정안은 막는다.** 수정안을 낸 뒤 원본이 바뀌면 `stale`로 표시하고 다시 내게 한다(지금 MCP에 있음).
6. **보안 칸은 AI가 켜지 못한다.** 봇·모듈 `lowLevelAccess`, 플러그인 권한은 AI가 "켜야 한다"고 제안만 하고, 사용자가 따로 체크한다.
7. **앱의 말을 알아듣고 앱의 말로 답한다.** 사용자는 "노드", "연쇄", "꾸미기", "꾸러미"처럼 화면의 말로 요청한다. [APP-TERMS.md](APP-TERMS.md)로 데이터에 옮기고, 뜻이 둘 이상이면 수정안 전에 묻고, 설명도 필드 이름이 아니라 앱의 말로 쓴다.

## 2. 요소별 표

"지금"은 2026-12-04 코드 기준이다. ✅ = AI가 고칠 수 있음, △ = 일부만, ✗ = 못 고침.

### 2-1. 봇 (character)
| 요소 | 저장 위치 | 리스에서 하는 일 | MCP 지금 | 할 일 |
|---|---|---|---|---|
| 소개·성격·시나리오 | `desc` `personality` `scenario` | 프롬프트 본문 | ✅ | — |
| 첫 장면·다른 첫 장면 | `firstMessage` `alternateGreetings` | 첫 메시지(CBS·HTML 가능) | ✅(다른 첫 장면은 도구 설명에 빠져 있음) | 도구 설명에 칸 목록 갱신 |
| 시스템 프롬프트·탈옥 뒤 지시·예시 대화 | `systemPrompt` `postHistoryInstructions` `exampleMessage` | 프롬프트 | ✅(설명에 일부 빠짐) | 위와 같음 |
| 처음 변수 | `defaultVariables` (`이름=값` 줄) | 채팅 변수 기본값 | ✅ | 블럭이 쓰는 변수와 맞는지 검사 |
| 배경 HTML | `backgroundHTML` | 화면 배경·상태창 자리 | ✅ | — |
| 로어북 항목 | `globalLore[]` | 키워드·데코레이터로 프롬프트에 들어감 | △ 이름·키워드·본문·종류·그룹·켜짐 | **기믹 설정(da_rule: 연쇄·확률·덱·게이지·판정·단계 등)을 고칠 수 없음** → `rule` 변경 타입 추가. 켜짐은 `enabled` 말고 세 앱 공통 방식으로(RISU-COMPAT 3절 "발견한 문제") |
| 로어북 그룹 | 폴더 항목(`mode:'folder'`, `da_folder`) | 묶음·하위 고르기 | △ 이름으로 넣기만 | 그룹 자체 설정(고르기·덱) 고치기 |
| 꾸미기(정규식) | `customscript[]` | 4시점 텍스트 바꾸기 | ✅(플래그 `flag`/`ableFlag`는 없음) | 플래그 칸 추가 |
| Lua | `triggerscript[]`의 `triggerlua` | 시점별 스크립트 | ✅ 사용자 Lua 통째로 | Dusk 엔진 트리거는 건드리지 않게(지금도 분리됨). 블럭이 만든 트리거도 분리 |
| V1·V2 트리거 블록 | `triggerscript[]` | 노코드 트리거 | ✗ | 읽기만이라도 제공. 새로 만들 때는 블럭(우리 것)을 권장 |
| 봇 토글 | `customModuleToggle` | 사이드바 토글 | ✗(봇 칸 목록에 없음) | 칸 추가 + 토글 블럭과 연결(3절) |
| 로어북 설정 | `loreSettings` (`scanDepth` 등) | 로어북 판정 범위 | ✗ | 칸 추가 |
| 에셋·감정 이미지 | `additionalAssets` `emotionImages` | `{{asset::}}`·감정 표시 | ✗ | 이름 목록 읽기 + SD 스튜디오 연결 |
| 저수준 접근 | `lowLevelAccess` | LLM·네트워크 Lua 허용 | ✗(의도적) | 제안만(1절 6) |
| 이름·태그·제작자 메모 | `name` `tags` `creatorNotes` | 표시용 | ✗ | 칸 추가 |

### 2-2. 모듈 (RisuModule)
| 요소 | 저장 위치 | 리스에서 하는 일 | MCP 지금 | 할 일 |
|---|---|---|---|---|
| 설명 | `description` | 표시 | ✅ | — |
| 로어북·정규식·트리거 | `lorebook` `regex` `trigger` | 봇 것과 합쳐서 돎 | 봇과 같음(△) | 봇과 같음 |
| 배경 임베딩 | `backgroundEmbedding` | 화면 | ✅(칸 목록에만 있고 도구 설명엔 없음) | 설명 갱신 |
| 모듈 토글 | `customModuleToggle` | 사이드바 토글 | ✅(위와 같음) | 토글 블럭과 연결 |
| 네임스페이스 | `namespace` | `{{moduleenabled::}}` 식별 | ✗ | 칸 추가(바꾸면 참조가 깨진다는 경고) |
| 저수준 접근 | `lowLevelAccess` | 모듈 트리거 권한 | ✗(의도적) | 제안만 |
| 에셋 | `assets` | `{{asset::}}` | ✗ | 봇과 같음 |

### 2-3. 페르소나 (RisuPersona)
| 요소 | 저장 위치 | 리스에서 하는 일 | 지금 | 할 일 |
|---|---|---|---|---|
| 이름 | `name` | `{{user}}` | ✗(MCP에 페르소나 없음) | MCP·앱 내 API에 페르소나 추가 |
| 페르소나 글 | `personaPrompt` (아틀리에 페르소나 빌더 양식) | `{{persona}}`, 프롬프트 | 앱 화면만(AI 만들기는 남은 일) | 빌더 칸 단위로 수정안 |
| 아이콘·노트·큰 초상 | `icon` `note` `largePortrait` | 표시 | ✗ | 칸 추가(아이콘은 SD 스튜디오) |
| 내장 모듈 | `embeddedModule` | 페르소나를 쓰면 같이 켜짐 | ✗ | **페르소나용 엔진은 여기에 담는다** → 모듈과 같은 편집 경로 |

### 2-4. 플러그인 (API v3)
| 요소 | 저장 위치 | 리스에서 하는 일 | 지금 | 할 일 |
|---|---|---|---|---|
| 머리말 | `//@name` `//@api 3.0` `//@version` `//@display-name` `//@arg` `//@link` `//@update-url` | 설치·설정·업데이트 | 앱 템플릿·검사(`syncMeta`·`checkCode`) | AI 수정안에 머리말 검사 포함. `@name`은 바꾸지 못하게 |
| 본문 코드 | JS | 샌드박스에서 실행 | ✗(MCP에 플러그인 없음) | 플러그인 수정안 타입 추가(코드 전체 + 설명) |
| 사용자 설정 | `//@arg` 값 | `getArgument` | ✗ | 칸 단위 수정 |
| 권한 | 실행 중 동의 | db·mainDom 등 | — | AI는 필요한 권한을 **목록으로 설명**만 |

### 2-5. 엔진·블럭·토글 (새로 만들 것, BLOCKS-PLAN)
| 요소 | 저장 위치(계획) | 리스에서 하는 일 | 할 일 |
|---|---|---|---|
| 블럭 | 숨은 데이터 항목 `extentions.da_blocks` | 저장 때 Lua 트리거로 바뀌어 돎 | `block` 변경 타입: upsert(문장 칸 단위)·remove·on/off |
| 꾸러미(엔진) | 그룹 상자 + 블럭 묶음 | 위와 같음 | `pack` 변경 타입: 넣기(꾸러미 이름+설정값)·빼기 |
| 토글 블럭 | 블럭 + `customModuleToggle` 줄 | 사이드바 토글 → `toggle_키` | 블럭을 고치면 토글 줄이 같이 바뀜(사람·AI 둘 다 블럭만 고침) |
| 기존 기믹 칸 | `extentions.da_rule` 등 | Dusk 로어북 엔진이 읽음 | `rule` 변경 타입(2-1과 같음) |

## 3. 변경 타입 초안 (MCP·앱 내 API 공통)

> **2026-12-04 구현됨 — 블럭·토글**: `block`(upsert/remove, id 또는 name) · `toggle`(upsert/remove, key 또는 name). 규약 설명 원문은 `src/mcp/blockdoc.cjs`(앱 안 AI 프롬프트와 MCP propose_changes 설명이 같이 씀). 적용은 `src/ui/blockai.js` applyBlockChanges — 고칠 곳(오류)이 있는 블럭은 거절하고 그 이유를 돌려준다. get_work 요약에 `flow: { blocks: [{ id, name, on, text(문장), json }], toggles }`. 검토 화면은 블럭을 JSON 대신 문장으로 비교한다(review.js blockItems). 앱 안 AI는 옆 패널이 블럭·토글이거나, 지도에서 블럭을 고른 채이거나, '전체'에서 요청에 블럭·토글이라는 말이 있으면 '블럭' 작업으로 간다.

지금 있는 것: `lore`(upsert/remove) · `regex`(upsert/remove) · `field` · `lua`. 아래를 더한다.

```jsonc
{ "type": "rule",   "name": "로어북 이름", "set": { "prob": "30+{{getvar::긴장}}", "chain": [{ "to": "다른 항목", "prob": 50 }] }, "why": "…" }
{ "type": "block",  "op": "upsert", "id": "hp_warn", "title": "체력 경고",
  "when": { "is": "turn_end" },
  "if":   [{ "is": "compare", "var": "체력", "op": "<", "value": 30 }],
  "do":   [{ "is": "prompt", "text": "부상으로 숨이 가쁨", "for": 1 }], "why": "…" }
{ "type": "block",  "op": "remove" | "toggle", "id": "hp_warn", "why": "…" }
{ "type": "pack",   "op": "add", "pack": "status_tags", "options": { "vars": ["체력", "돈"] }, "why": "…" }
{ "type": "toggle", "op": "upsert", "key": "dusk_hud", "label": "상태창 보기", "kind": "check" | "select" | "text", "options": ["간단", "자세히"], "why": "…" }
{ "type": "persona", "field": "personaPrompt" | "name" | "note", "value": "…", "why": "…" }
{ "type": "plugin",  "code": "//@name …\n…", "why": "…" }
```
- 블럭 JSON 규약은 뼈대 단계(BLOCKS-PLAN 5절 1단계)에서 확정하고, 이 문서와 MCP 도구 설명을 같이 고친다.
- AI에게 줄 안내(도구 설명·앱 내 프롬프트)에는 RISU-COMPAT 4절의 호환 규칙 요약을 넣는다.

## 4. AI에게 줄 읽기 도구 (있어야 할 것)
- 지금 있음: `list_works` `open_work` `get_work` `read_items` `probe_keywords`(봇만) `preview`(봇만) `proposal_status`.
- 더할 것: 블럭·꾸러미 목록과 각 블럭의 문장 표시 / 변수 지도(누가 읽고 쓰나) / 토글 목록 / 페르소나·플러그인 목록·읽기 / "이 블럭이 이 문장에서 켜지나" 시험(모델 호출 없이) / 공통 이름 검사 결과.
