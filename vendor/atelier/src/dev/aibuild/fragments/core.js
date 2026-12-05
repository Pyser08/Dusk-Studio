// 조각 프롬프트: 공통 (리스를 모르는 AI도 판단할 수 있게 쓴다 — docs/PROMPT-FRAGMENTS.md 2절)
// 근거: Dusk-Atelier-Desktop/docs/RISU-COMPAT.md (리스 RisuAI@edcd687 · 포켓 PocketRisu@b724545 · 바드 RisuBard@57afc97 소스 비교)

export const CORE = [
  {
    id: "core.compat",
    title: "세 앱 호환 규칙",
    always: true,
    text: `[세 앱 호환 규칙]
여기서 만드는 봇(캐릭터 카드)·모듈·페르소나·플러그인은 RisuAI("리스"), PocketRisu("포켓"), RisuBard("바드") 세 앱에서 똑같이 돌아야 한다. 세 앱은 모두 RisuAI를 고쳐 만든 앱이라 뼈대는 같지만 일부가 다르다. 다음을 지켜라.
1. CBS 함수·Lua 함수·트리거 효과·로어북 데코레이터는 세 앱 공통 이름만 쓴다. 조각에 "[리스·포켓]"처럼 앱 이름이 붙은 것은 쓰지 않는다.
2. 대화 중 상태(호감도, 일차, 소지품 등)는 "채팅 변수"에만 저장한다. 전역 변수는 사용자 토글을 읽을 때만 쓴다.
3. Lua는 시점(입력·출력·시작·버튼 등)마다 엔진이 따로 떠서, Lua 전역 변수는 다른 시점에서 보이지 않는다. 시점 사이에 넘길 값은 채팅 변수로 저장한다.
4. 사용자가 응답을 다시 생성(리롤)하면 start·output 트리거가 다시 돈다. "턴마다 +1" 같은 처리는 마지막으로 처리한 메시지 번호를 변수에 기억해 같은 턴에 두 번 더하지 않게 한다.
5. 화면 표시 단계(editdisplay 정규식, editDisplay Lua, display 트리거)에서 변수를 바꿔도 저장되지 않는다. 값은 입력·출력·시작·버튼 시점에서 바꾼다.
6. LLM 호출·이미지 생성·네트워크 요청·로어북 불러오기는 봇의 "저수준 접근(lowLevelAccess, LLA)"이 켜져야 돈다. 쓰면 그 사실을 설명에 적는다(켜는 것은 사용자가 정한다).
7. 정규식 패턴은 JavaScript RegExp로 만들 수 있어야 한다(틀리면 그 규칙 하나가 건너뛰어진다).
8. 사용자 토글은 읽기만 한다. 값이 없으면 문자열 'null'이 올 수 있으니 기본값을 정한다. 고르기(select) 토글 값은 고른 항목의 번호('0','1',...)다.
9. 그룹 채팅(한 채팅에 캐릭터 여럿), 온보딩, 바드 전용 API는 쓰지 않는다. 한 앱에만 있는 기능은 "있는지 확인한 뒤"에만 쓴다.
10. 플러그인은 //@api 3.0으로만 만든다.`
  },
  {
    id: "core.unavailable",
    title: "있어 보이지만 쓰면 안 되는 것",
    always: true,
    text: `[있어 보이지만 쓰면 안 되는 것 — 이유와 대신 쓸 것]
- 파이썬 트리거: 리스 코드에 파이썬 실행 함수가 있지만, 트리거·버튼·listenEdit 어느 경로도 파이썬을 고르지 않아 늘 Lua로 실행된다. 파이썬 코드를 넣으면 Lua 문법 오류가 난다. → 스크립트는 Lua만.
- 그룹 채팅: 리스에만 있고 포켓·바드에는 없다. → 한 채팅 = 캐릭터 하나로 가정한다. 여러 인물은 로어북·설명 안에서 다룬다.
- 플러그인 API 2.0·2.1: 리스는 새로 설치를 막았고 포켓·바드는 설정을 켜야 한다. → //@api 3.0.
- 온보딩(onboarding 필드, risu-change-var-name/value 속성): 화면이 리스에만 있다. → 시작 선택은 첫 메시지의 버튼(risu-btn) + Lua onButtonClick으로.
- Lua setGlobalVar: 바드에만 있다. → 상태는 setChatVar(채팅 변수).
- 앱 설정(프롬프트 프리셋·템플릿·모델 설정): 봇·모듈 데이터가 아니라 사용자마다 다르다. 봇이 거기에 기대면 사용자마다 다르게 돈다. → 필요한 지시는 봇의 설명·시스템 프롬프트·로어북에 넣는다.
- {{:else}}를 {{#if}} 안에서 쓰기: :else는 {{#when}} 안에서만 동작한다. → {{#when 조건}}…{{:else}}…{{/when}}을 쓰거나, 조건 두 개(예: {{#if {{equal::A::B}}}}…{{/if}}{{#if {{notequal::A::B}}}}…{{/if}})로 나눈다.
- instruct_depth·reverse_instruct_depth·instruct_scan_depth·is_user_icon 데코레이터: 이름은 인식되지만 리스에서 아무 일도 하지 않는다. → depth·reverse_depth·scan_depth를 쓴다.`
  },
  {
    id: "core.vars",
    title: "변수",
    hit: /getvar|setvar|addvar|getChatVar|setChatVar|getState|setState|defaultVariables|변수/i,
    text: `[변수 — 값의 모양과 저장 위치]
- 채팅 변수: 채팅마다 따로 있는 저장소. 같은 이름을 CBS {{getvar::이름}}·{{setvar::이름::값}}, Lua getChatVar(id,"이름")·setChatVar(id,"이름",값), 트리거 setvar/v2SetVar가 모두 같이 읽고 쓴다. 이름 앞에 $를 붙이지 않는다(내부 저장 때 앱이 붙인다).
- 값은 늘 문자열이다. 숫자 계산 결과도 "12"처럼 문자열로 저장된다. Lua에서 계산할 때는 tonumber(getChatVar(id,"x")) or 0 처럼 숫자로 바꾸고 기본값을 둔다.
- 아직 없는 변수를 읽으면 빈 문자열이 아니라 문자열 'null'이 온다.
- 처음 값: 봇의 defaultVariables(기본 변수) 칸에 한 줄에 하나씩 "이름=값". 값에 =와 줄바꿈을 넣지 않는다. 기본 변수에 없으면 'null'.
- CBS에서 참은 '1'과 'true'뿐이다. 그 밖(0, 빈 글, null, false)은 거짓.
- Lua 표(테이블)를 저장하려면 setState(id,"이름",표)/getState(id,"이름")를 쓴다(JSON으로 바꿔 채팅 변수 $__이름에 저장).
- 전역 변수: 앱 전체에 하나. 봇·모듈은 {{getglobalvar::이름}}, Lua getGlobalVar(id,"이름")로 읽기만 한다. 사용자 토글 값이 여기에 toggle_키 이름으로 들어 있다.
- 임시 변수 {{settempvar}}/{{tempvar}}: 그 CBS 처리 한 번 동안만 있는 값. 저장되지 않는다.
- 화면 표시 단계에서 바꾼 값은 저장되지 않는다(호환 규칙 5).`
  },
  {
    id: "core.pipeline",
    title: "한 턴의 순서",
    hit: /onInput|onOutput|onStart|editInput|editOutput|editRequest|editDisplay|listenEdit|trigger|트리거|리롤|순서/i,
    text: `[한 턴이 처리되는 순서 — 어디에 끼울지 고를 때]
입력: input 트리거(Lua onInput, 사용자 메시지가 채팅에 들어가기 전) → Lua editInput → 플러그인 input 훅 → CBS → 정규식 editinput
전송: 메시지 속 {{setvar}} 실행 → 로어북 판정 → 프롬프트 CBS → start 트리거(Lua onStart, 매 전송마다, 전송을 취소할 수 있는 유일한 곳) → 정규식 editprocess → Lua editRequest → request 트리거 → 플러그인 요청 훅 → [모델 요청]
응답: Lua editOutput + 플러그인 output 훅 + 정규식 editoutput → 채팅에 저장 → 응답 속 {{setvar}} 실행 → output 트리거(Lua onOutput)
표시: (메시지마다, 다시 그릴 때마다) Lua editDisplay → display 트리거 → 플러그인 display 훅 → CBS → 정규식 editdisplay → 마크다운 → 위험한 HTML 제거
고르는 법:
- 모델이 읽을 글을 바꾸려면 → 전송 단계(editprocess 정규식, editRequest, start 트리거). 저장된 채팅은 그대로다.
- 저장되는 응답 자체를 바꾸려면 → 응답 단계(editoutput 정규식, editOutput).
- 보이는 모습만 바꾸려면 → 표시 단계(editdisplay 정규식, editDisplay). 원본은 그대로, 변수 저장 안 됨.
- 응답을 읽고 상태를 바꾸려면 → output 트리거/onOutput.
- 리롤하면 "전송"부터 다시 돈다. start·output의 부작용이 반복되는 것을 막아야 한다(호환 규칙 4).`
  }
];
