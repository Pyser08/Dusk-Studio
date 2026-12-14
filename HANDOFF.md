# HandOff — 다음 세션용 (2026-12-04 기준)

새 세션은 이 문서 → `README.md` → 필요한 소스만 읽는다. 사용자는 한국어로 짧게 지시한다. 답도 한국어로, 실물 결과 위주로.

## 이 앱은
Dusk Atelier의 스탠드얼론(Electron) 판. 봇·모듈·페르소나·플러그인을 만들고, RisuBard 엔진으로 바로 시험한다.
봇빌더(magarindev-ctrl/BotBuilder)는 원작자에게서 위임받았다 — GPL 신경 안 씀, 라이선스는 Dusk와 같게(사용자 결정).

## 지금까지 된 것 (git log 18개 커밋, 원격 없음·푸시 안 함)
- **홈**: 황혼 빛 머리, AI 연결 상태, 봇/모듈 만들기 입력, 내 작품(봇·모듈·페르소나·플러그인 거르기·찾기).
- **지도 보기(기본)** `src/ui/map.js` · 편집 함수 `src/ui/mapedit.js`(순수):
  - 폴더(그룹) 상자·노드, 자유 배치(22px 격자, 크기 조절, 겹침 자동 풀기, 위치는 앱 저장소 `layout:<종류>:<id>`), 자동 정렬.
  - 우클릭 메뉴로 노드(인물·설정·장소·시스템)·그룹(그룹·소속·설정·시스템) 만들기, 고르기 상자(보라), ⌘·Ctrl·Shift 다중 선택, ⌘G 묶기, 색(그룹 색 상속), 종류 바꾸기.
  - 연쇄 잇기(위쪽 점 끌기) + 선 가운데 옵션(한쪽·쌍방·확률·예약 N턴·고르기).
  - 기믹 설정: 하위 소속 고르기, 연쇄 고르기, 인물 호감도(♡ 표시), 수식 확률, 게이지, 이벤트 덱, 판정, 반복 피로도, 시간대, 상태 흐름, 시계, 장소 이동(이어진 장소), 단계적 공개, 업적·엔딩.
  - Dusk 규칙 항목이 기본. 저장할 때 `syncRules`가 Dusk 로어북 엔진(Lua 트리거)을 넣고, 키워드 없는 규칙 항목엔 alwaysActive를 붙인다(리스가 안 살펴보는 문제).
- **카드 보기**(예전 작업판), **옆 패널 편집**(규칙 항목은 본문만 보이게 `ruledView`).
- **미리보기 창**(오른쪽 아래) `src/ui/preview.js`: 화면(HTML·CSS, .chattext)·흐름(정규식 단계)·변수.
- **시험 창**: 리스처럼(배경 HTML, 아바타, 첫 메시지 ‹ ›, 버튼 Lua). `sendChat` 뒤 `endGeneration`(빠뜨리면 두 번째부터 막힘 — 고침).
- **AI 제작 중계·검토** `src/ui/live.js`·`review.js`: 스트리밍 표시, 항목별 줄 diff, 보조 모델로 변경 설명, 바로 적용.
- **외부 에이전트(MCP)** `src/mcp/*`: 127.0.0.1·토큰, Claude Code(HTTP)·Claude 앱/Codex(stdio 중계 bridge.cjs). 수정안만, 적용은 사용자.
- **페르소나**(SOP 양식 전용, 예전 글은 열 때 옮김 `src/ui/persona.js`)·**플러그인**(아틀리에 템플릿·검사·내려받기) `src/ui/works.js`.
- **AI 공통 기준**(사용자 결정 12-14): 모든 AI 기능에 작업 중 표시·멈추기(`src/ui/aibusy.js`, `labeled()`)·스트리밍(`onText`)·모델 고르기(`modelPick`). 예외: API 연결의 시험 대화는 일괄로 받음(스트리밍 안 되는 중계 서버 때문), Codex CLI는 조각을 안 줌.
- **인물 노드 SOP**(12-14) `src/ui/personsop.js`: 시트는 `da_person.sop = {on, text, …}`, 프롬프트에는 `person.js personBlock`이 예전 칸 대신 넣음. 전체 켜기는 앱 저장소 `dusk.sopall.<작품>`. AI 설계는 `person.sop`(말로 된 부탁 → `sopAsk`)만 쓰고, 적용 뒤 `sopAfter`가 시트를 쓴다. 성인 항목은 그 인물의 나이가 18살 이상으로 적혔을 때만(`strictAdult`). 시험 `tests/nodesop.mjs`.
- **움직임**(12-15) `src/ui/motion.js` 한곳. 화면을 통째로 다시 그리는 앱이라 CSS 등장 애니메이션을 새로 붙이지 말 것(글 쓸 때마다 튄다). 새로 뜨는 창은 `NEW`, hidden이 풀리는 것은 `SHOW`, 화면·패널 전환은 `startMotion`의 상태 비교, 지도 노드는 `shot`→`settle`. `scale`·`translate` 속성만 쓴다. 시험 `tests/motion.mjs`.
- **인물만 보기**(12-14) `src/ui/peoplemap.js`: 지도 위쪽 단추. `fanOf`(이어진 것)·`fanLayout`(둘레 자리)은 순수, 자리는 transform만 써서 저장된 배치·접힘을 안 바꾼다(`ppl`이면 배치 복사본 사용, 끌기 막음). 상태 `S.mapPpl`·`S.mapFan`, 시험 `tests/people.mjs`.
- **키워드 색**(12-14) `src/ui/keyword.js`: `hl()`=시트 글의 머리말·따옴표·{{…}}, `reviewText()`=검토 항목(칸 이름 한국어·인용 번역). 화면에만. 인물 시트 지도는 `S.sopNode`·`drawSopNode`(app.js), 페르소나·시트 지도에서는 `dirty()`가 화면을 다시 안 그린다.
- **SD 스튜디오 서랍**(2026-12-04 사용자 요청으로 복구): 오른쪽 물방울 → 화면 3/4 서랍, 아틀리에 SD 스튜디오 화면 그대로(host.js openStudio). 앱 화면판 `src/ui/sdview.js`는 남아 있지만 보기 전환에서 뺐다.
- **옆 패널**: 늘 오른쪽 1/3(`max(380px,33%)`), 접는 칸(details) 없이 다 펼침.

## vendor 규칙
- `vendor/risubard`는 고치지 않는다(엔진 진입점 `src/engine/entry.ts`에서 필요한 함수만 내보냄).
- `vendor/atelier`는 `atelier.commit`(3041e06) **+ 아래 Dusk-Atelier 커밋들의 엔진 변경을 patch로 옮긴 상태**다. 통째로 덮지 말 것(원본이 앞서 있음).
  - 3a77a0ed(고르기) · 2ff4b03(호감도) · 6166ce5(수식 확률·게이지·덱) · 8674bc8(기믹 9) — engine/lorerules.js, engine/lorelua.js, engine/affwords.js, data/lorerules.js
  - bf20a30b(블럭 1단계)·1a7e0676(판정 기록)·752d2563(prompt getvar)·9b633105(선택지 버튼)·2aeedb9f(대답 글 조건) — engine/blocks.js, engine/blockslua.js, engine/luacheck.js는 **통째 복사**(새 파일)
  - 원본 문서: `../Dusk-Atelier/HandOff/LORE-RULES-2.4.0.md`(데이터 규약·JS=Lua 규칙)
- 엔진 기능은 **원본 Dusk-Atelier에서 먼저**(JS+Lua+비교 시험) 만들고 여기로 patch → 지도 UI. 원본 브랜치는 feat/2.4.0-newUI와 dev-0.4.0 둘 다에 넣어 왔다(cherry-pick -x).

## 실행·시험
    npm run build && npm start
    npm test                      # 단위(tests/map.mjs 등) + 엔진 + 앱 e2e(카드 보기 흐름)
- e2e는 가짜 모델 서버. 실제 앱 동작은 playwright `_electron`으로 띄워 확인해 왔다(스크립트 예: 세션 scratchpad의 gimt.mjs·g9.mjs — 남아 있지 않을 수 있음).
- vendor Lua=JS 비교: 원본 `tests/lorelua.test.js`의 경로를 vendor로 바꿔 돌린다(wasmoon은 `../RisuBard/node_modules/wasmoon`).

## 남은 일 (사용자가 고른 순서 아님 — 다음에 물어볼 것)
- [ ] **블럭 흐름 + 롤플레잉 엔진** — 1단계 뼈대 됨(BLOCKS-PLAN 11절), 2단계 팔레트·블럭 노드 됨(BLOCKS-PLAN 11-2절). 3단계(시험 깜빡임·판정 보기·AI가 블럭 수정안) 됨(11-3절). 4단계 꾸러미 A(상태 태그) 됨(11-4절). 5단계 꾸러미 B 상태창·G 선택지 버튼 됨(11-5절). 6단계 E 연출 감독·H 문체·시점 됨(11-6절). 7단계 C 소지품·D 퀘스트 됨(11-7절). 8단계 F·I 됨 — 꾸러미 9개 모두 완료(11-8절). 남은 것: 세 앱 실기기 확인, 실제 모델로 품질, 남은 일 목록의 나머지(조각 프롬프트 전체, 플러그인 편집기 기믹 화면, 페르소나 AI·SD 등). 계획: `BLOCKS-PLAN.md`(왼쪽 팔레트, 사용성 최우선, 토글 블럭). 리스 동작·세 앱 호환은 `docs/RISU-COMPAT.md`, AI 수정 범위는 `docs/AI-EDIT-GUIDE.md`, 이름 목록은 `node tools/risu-api-list.mjs` → `docs/RISU-API-LIST.md`.
- [x] **로어북 끄기가 리스·포켓에서 안 먹음** — 고침(2026-12-04): 끈 항목은 장식 줄 끝에 `@@dont_activate`(docs/RISU-COMPAT.md 3절). 실기기 확인은 아직.
- [x] 옆 패널 이름을 리스 그대로(활성화 키·프롬프트·언제나 활성화·배치 순서·멀티플 키·두번째 키·정규식 사용), 세부 조건은 Dusk 규칙 칸(src/ui/rulepanel.js), 리스 필드는 '리스 설정'으로.
- [ ] **실기기로 확인할 것**(docs/RISU-COMPAT.md 6절): ① 우리 필드(`extentions.da_*`·블럭 데이터)가 봇(.charx/.png)·모듈(.risum) 내보내기/들여오기에서 세 앱 각각 살아남는지 ② 바드 Grimoire 모드에서 Dusk 규칙 항목이 어떻게 골라지는지 ③ 포켓의 '버튼 누른 채팅' 처리와 리롤이 겹칠 때 상태 ④ 세 앱 공통 시험 봇(턴 끝 +1·리롤, 출력 태그 숨김, 버튼, 토글 읽기, 상태창).
- [x] **조각 프롬프트 만들기** — 만듦(2026-12-05, docs/PROMPT-FRAGMENTS.md 0절). 남은 것: 실제 모델로 판단 문제·효과 측정.
- [x] **앱 용어 알아듣기** — 됨(2026-12-05): APP-TERMS.md를 지금 화면에 맞게 고침(블럭·자동 규칙·꾸러미·노드 안 연결 줄), `tools/app-terms-check.mjs`로 빠진 말 검사(npm test), AI 조각 core.app-terms로 늘 붙음, MCP get_guide.
- [ ] Dusk Atelier 플러그인 편집기에도 기믹 설정 화면 + 키워드 없는 규칙 항목 alwaysActive 처리(원본 문서 '남은 일').
- [ ] 그림 보기 남은 것: 실제 NovelAI 생성은 토큰이 없어 미확인, 바이브·레퍼런스·캐릭터 위치 프롬프트·조각 모음·폴더·세트·비교·가져오기/백업 화면, webp 변환, 봇 안 사본(botdata.writeSnap), 페르소나용.
- [x] 페르소나 SOP 양식 + AI 초안→검토→수정 (`src/ui/persona.js`·`src/ui/sop.js`, 원문 `src/ui/sop/text.js`, 시험 `tests/sop.mjs`). SOP 원작자 허락 받음(12-15 사용자 확인).
- [ ] 봇빌더 v1.2.6 응답 형식 이식(블록·살리기·분할·캐시) — 변경 설명을 본 응답에 합쳐 호출 하나로.
- [ ] 노드 위치를 카드에 같이 저장할지(지금은 앱 저장소만).
- [ ] MCP 연결 문구의 bridge 경로는 개발 폴더 기준 — 설치판으로 묶을 때 바꿔야 함.
- [x] 라이선스: **AGPL-3.0**(2026-12-05 GPL-3.0으로 정했다가 2026-12-07 Dusk Comfy를 함께 넣으며 AGPL-3.0으로 바꿈). LICENSE·NOTICE.md 넣음. 공개 전 확인: Yumi 프로바이더 코드·tide 출처(NOTICE.md 끝).
- [ ] 새 저장소 이름 **Dusk Studio**(`Dusk-Studio`) — 만들 때 package.json name·앱 이름 바꾸기(Electron 앱 이름이 바뀌면 저장 폴더가 바뀌니 옮기기 확인).
- [ ] 베타에서는 모듈·페르소나·플러그인을 잠시 꺼 둘 예정(사용자 말, 2026-12-05).
