# Dusk Atelier Desktop (개인용 시험판)

봇·모듈을 만들고 리스와 같은 엔진으로 바로 시험하는 앱이에요. 리스 서버와 화면은 들어 있지 않아요.

- `vendor/risubard` — RisuBard 엔진 원본(`risubard.commit`). **고치지 않아요.** `build-engine.mjs`가 화면 없이 묶고 저장소(`src/engine/storage.ts`)만 바꿔 끼워요.
- `vendor/atelier` — Dusk Atelier v2.2.44(`atelier.commit`). AI 제작 컨트롤러와 SDStudio를 써요.
- `src/ui` — 화면(홈 → 카드 작업판 → 카드 크게 열기, 아래 AI 입력줄, 오른쪽 시험). `insight.js`는 점검·쓰인 설정(순수 함수) · `src/main.cjs` — 저장, 요청 대신 보내기, 키 암호화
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
