# NOTICE — Dusk Studio 라이선스와 함께 들어 있는 코드

Dusk Studio(이 저장소)는 **GNU AGPL-3.0**(LICENSE 전문)으로 배포합니다 (2026-12-07, GPL-3.0에서 변경).
앱의 시험 창이 RisuBard 엔진(GPL-3.0-only)을 묶어 쓰고(GPL-3.0 제13조로 AGPL과 함께 쓸 수 있음),
soya님의 Comfy공방 개조판(Dusk Comfy)을 앱 안에 함께 넣었기 때문입니다.

## 함께 들어 있는 코드
| 코드 | 위치 | 원래 라이선스 | 비고 |
|---|---|---|---|
| RisuBard 엔진 | `vendor/risubard` (커밋은 `vendor/risubard.commit`) | GPL-3.0-only | 원본 그대로, `build-engine.mjs`가 화면 없이 묶음 |
| Dusk Atelier | `vendor/atelier` (커밋은 `vendor/atelier.commit`) | Dusk Atelier 라이선스(소스 공개·허락제) | 저작권자가 이 앱 안의 사본을 AGPL-3.0으로도 배포 (원본 저장소의 라이선스는 그대로) |
| 봇빌더 v0.3.2 | `vendor/atelier/src/dev/aibuild` | 위임받은 프로젝트 | 저작권자 결정으로 함께 AGPL-3.0 |
| fflate·msgpackr·@noble·RE2JS | `vendor/atelier/src/vendor` | MIT | AGPL과 함께 써도 됨 |
| Dusk Comfy (soya님 Comfy공방 개조판) | `comfy/` (설치판엔 `resources/comfy`) | 원래 CC BY-NC-SA 4.0 → 원작자 허락으로 AGPL-3.0 (2026-12-07, 원본 커밋 26abeb5까지) | 로컬 그림 만들기. 앱이 뒤에서 켜는 Python 엔진(127.0.0.1 전용). 바꾼 점은 `comfy/DUSK-CHANGES.md` |
| Danbooru Tag RAG 코드 | `comfy/src/modes/danbooru_rag` | MIT | 원본 고지 그대로 |
| 리스 소스에서 뽑은 API 설명 | `vendor/atelier/src/dev/aibuild/fragments/dict.gen.js` | RisuAI GPL-3.0 | `tools/fragment-dict.mjs`로 생성 |
| SOP(Sort Of Persona) 양식·검토·수정 지침 | `src/ui/sop/text.js`, `vendor/atelier/src/data/personasop.js` | CC BY-NC-SA 4.0 (원작 Rashalight, 앱의 AGPL과 별개) | 원작자 허락을 받아 앱에 함께 넣음(2026-12-15 확인). 원문 그대로, 원래 라이선스 유지. 출처·바뀐 점은 `src/ui/sop/LICENSE_AND_ATTRIBUTION.md` |

## Comfy공방 허락 조건
- **Comfy공방 AGPL 허락 조건 (soya님, 2026-12-07)**: ① 원본 커밋 26abeb5(2026-12-04)까지만 ② 암호화된 워크플로 팩(`workflows.soyawfp`)은 AGPL과 맞지 않으니 필요한 것만 풀어서 가져갈 것 ③ 단부르 태그·폰트처럼 AGPL에서 쓸 수 없는 에셋은 빼기. 세 조건 모두 맞춤: 단부르 태그 CSV·Noto·고운 폰트 뺌, 암호화 팩 대신 필요한 워크플로 23개만 평문으로(`comfy/src/comfy_installer/resources/workflows/`).

## 확인이 필요한 것 (공개 전에)
- Yumi Provider Manager에서 가져온 일부 코드(`vendor/atelier/src/engine/provider/` 등): 원작자 허락은 Dusk Atelier 라이선스 기준이었음 → AGPL 배포도 괜찮은지 확인.
- `vendor/atelier/src/tide`: 출처·라이선스 확인.
- 그 밖에 Dusk Atelier NOTICE.md에 적힌 외부 코드 중 앱 번들에 들어가는 것.
