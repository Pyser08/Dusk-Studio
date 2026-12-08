# Dusk Studio ו‎-3 (바브-3, 베타)

> 판 이름은 히브리 글자로 붙여요: ℵ-1(알레프) → ו‎-1·2·3(바브). 설치 파일 이름에는 판 이름을 넣지 않아요(아카·README의 ‘최신 릴리스’ 링크가 판이 바뀌어도 안 깨지게).

> **사용 안내서**: https://pyser08.github.io/Dusk-Studio/site/ (원본 `docs/site`, 내용은 `tools/build-site.mjs`에서 고치고 `node tools/build-site.mjs`로 다시 만들어요)

> 예전 이름 Dusk Atelier Desktop. 베타에서는 모듈·페르소나·플러그인 만들기를 꺼 뒀어요(`DUSK_ALL=1`로 켜면 보임). 라이선스 AGPL-3.0(`LICENSE`, 함께 든 코드는 `NOTICE.md`). 로컬 그림 만들기(Dusk Comfy, soya님 Comfy공방 개조판)가 앱 안에 들어 있어요.

봇·모듈을 만들고 리스와 같은 엔진으로 바로 시험하는 앱이에요. 리스 서버와 화면은 들어 있지 않아요.

> **다음 세션은 `HANDOFF.md`부터** — 지금 상태·vendor 규칙·남은 일.

> **견본 봇** `samples/` — 기능을 거의 다 쓴 로어북 122개짜리 「등불섬 연대기」(charx·json·SD 스튜디오 백업). 앱 홈 › **예제**에서 바로 열 수 있고(로어북 100개 시험 봇도 같이, 둘 다 예제 튜토리얼이 붙음), 여는 법과 기능별 위치는 `samples/README.md`.

- `vendor/risubard` — RisuBard 엔진 원본(`risubard.commit`). **고치지 않아요.** `build-engine.mjs`가 화면 없이 묶고 저장소(`src/engine/storage.ts`)만 바꿔 끼워요.
- `vendor/atelier` — Dusk Atelier v2.2.44(`atelier.commit`) + 로어북 엔진 2.4.0 변경을 patch로 옮긴 것(목록은 `HANDOFF.md`). AI 제작 컨트롤러·SDStudio·Dusk 규칙 엔진을 써요.
- `src/ui` — 화면(홈 → 지도/카드 작업판 → 옆 패널·시트, 아래 AI 입력줄, 오른쪽 시험, 오른쪽 아래 미리보기). `map.js` 지도·`mapedit.js` 편집(순수)·`preview.js`·`live.js`·`review.js`·`mcp.js`·`works.js`(페르소나·플러그인). `src/mcp` 외부 에이전트 서버. `insight.js`는 점검·쓰인 설정(순수 함수) · `src/main.cjs` — 저장, 요청 대신 보내기, 키 암호화
- 리스바드 전용 장기기억은 원본 스위치로 꺼 뒀어요.

## 설치판 (윈도우·맥·리눅스)
릴리스에서 내려받아요. 서명하지 않은 베타라 처음 열 때 운영체제가 막을 수 있어요.
- **맥**: `Dusk-Studio-mac-arm64.dmg`(애플 실리콘) 또는 `-x64.dmg`(인텔). ‘손상되었거나 열 수 없음’이 뜨면 터미널에서 `xattr -cr "/Applications/Dusk Studio.app"` 후 다시 열어요.
- **윈도우**: `Dusk-Studio-win-x64.exe`(설치) 또는 `.zip`(압축만 풀어 실행). SmartScreen이 뜨면 ‘추가 정보 → 실행’.
- **리눅스**: `.AppImage`에 실행 권한을 주고(`chmod +x`) 실행, 또는 `.tar.gz`를 풀어 `dusk-studio` 실행.

설치판 만들기: `npm run dist:mac` / `dist:win` / `dist:linux` (맥에서 셋 다 만들 수 있어요, 결과는 `dist/`). 태그를 올리면 GitHub Actions가 운영체제마다 만들고 켜서 확인한 뒤 릴리스 초안에 붙여요(`.github/workflows/release.yml`).

## 구독으로 쓰기 (Claude Code·Codex)

Claude·ChatGPT 구독이 있으면 API 키 없이 쓸 수 있어요. Claude Code나 Codex를 설치하고 터미널에서 한 번 로그인한 뒤, **설정 → AI 연결 → + 연결 추가 → Claude Code (구독)/Codex (구독)**을 고르세요. 봇 만들기·수정·시험 대화·보조 모델이 모두 그 CLI를 거쳐요(요청마다 CLI를 실행해 첫 답이 몇 초 느려요).

## 실행 (Node 22.12 이상)
    npm i && node node_modules/electron/install.js
    npm run build && npm start
엔진을 다시 묶을 때 `../RisuBard/node_modules`(바꾸려면 `RISU_MODULES`)가 필요해요.

## 시험
    npm test
`tests/insight.mjs`(점검·근거) · `tests/engine.mjs`(엔진만) · `tests/app.mjs`(앱 전체, 임시 데이터·가짜 모델)

## 공개 배포 전
앱은 **AGPL-3.0**으로 배포해요(2026-12-07, LICENSE·NOTICE.md). RisuBard 엔진(GPL-3.0-only)을 묶어 쓰는데 GPL-3.0 제13조로 AGPL과 함께 쓸 수 있고, Dusk Comfy(AGPL)를 앱 안에 함께 넣어요. 함께 든 코드의 원래 라이선스는 NOTICE.md에 있어요.
