# Dusk Studio ℵ-1 (베타)

> 예전 이름 Dusk Atelier Desktop. 베타에서는 모듈·페르소나·플러그인 만들기를 꺼 뒀어요(`DUSK_ALL=1`로 켜면 보임). 라이선스 GPL-3.0(`LICENSE`, 함께 든 코드는 `NOTICE.md`).

봇·모듈을 만들고 리스와 같은 엔진으로 바로 시험하는 앱이에요. 리스 서버와 화면은 들어 있지 않아요.

> **다음 세션은 `HANDOFF.md`부터** — 지금 상태·vendor 규칙·남은 일.

- `vendor/risubard` — RisuBard 엔진 원본(`risubard.commit`). **고치지 않아요.** `build-engine.mjs`가 화면 없이 묶고 저장소(`src/engine/storage.ts`)만 바꿔 끼워요.
- `vendor/atelier` — Dusk Atelier v2.2.44(`atelier.commit`) + 로어북 엔진 2.4.0 변경을 patch로 옮긴 것(목록은 `HANDOFF.md`). AI 제작 컨트롤러·SDStudio·Dusk 규칙 엔진을 써요.
- `src/ui` — 화면(홈 → 지도/카드 작업판 → 옆 패널·시트, 아래 AI 입력줄, 오른쪽 시험, 오른쪽 아래 미리보기). `map.js` 지도·`mapedit.js` 편집(순수)·`preview.js`·`live.js`·`review.js`·`mcp.js`·`works.js`(페르소나·플러그인). `src/mcp` 외부 에이전트 서버. `insight.js`는 점검·쓰인 설정(순수 함수) · `src/main.cjs` — 저장, 요청 대신 보내기, 키 암호화
- 리스바드 전용 장기기억은 원본 스위치로 꺼 뒀어요.

## 실행 (Node 22.12 이상)
    npm i && node node_modules/electron/install.js
    npm run build && npm start
엔진을 다시 묶을 때 `../RisuBard/node_modules`(바꾸려면 `RISU_MODULES`)가 필요해요.

## 시험
    npm test
`tests/insight.mjs`(점검·근거) · `tests/engine.mjs`(엔진만) · `tests/app.mjs`(앱 전체, 임시 데이터·가짜 모델)

## 공개 배포 전
RisuBard 코드(GPL-3.0)가 앱에 직접 들어가므로 배포하면 앱 전체에 GPL-3.0이 걸려요. Dusk Atelier 허락제 라이선스와 함께 둘 수 있는지 먼저 정해야 해요.
