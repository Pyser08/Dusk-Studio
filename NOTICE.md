# NOTICE — Dusk Studio 라이선스와 함께 들어 있는 코드

Dusk Studio(이 저장소)는 **GNU AGPL-3.0**(LICENSE 전문)으로 배포합니다 (2026-12-07, GPL-3.0에서 변경).
앱의 시험 창이 RisuBard 엔진(GPL-3.0-only)을 묶어 쓰고(GPL-3.0 제13조로 AGPL과 함께 쓸 수 있음),
soya님의 Comfy공방 개조판(Dusk Comfy)을 앱 안에 함께 넣었기 때문입니다.

## 함께 들어 있는 코드
| 코드 | 위치 | 원래 라이선스 | 비고 |
|---|---|---|---|
| RisuBard 엔진 | `vendor/risubard` (커밋은 `vendor/risubard.commit`) | GPL-3.0-only | 원본 그대로, `build-engine.mjs`가 화면 없이 묶음 |
| Dusk Atelier | `vendor/atelier` (커밋은 `vendor/atelier.commit`) | Dusk Atelier 라이선스(소스 공개·허락제) | 저작권자가 이 앱 안의 사본을 GPL-3.0으로도 배포 (원본 저장소의 라이선스는 그대로) |
| 봇빌더 v0.3.2 | `vendor/atelier/src/dev/aibuild` | 위임받은 프로젝트 | 저작권자 결정으로 함께 GPL-3.0 |
| fflate·msgpackr·@noble·RE2JS | `vendor/atelier/src/vendor` | MIT | GPL과 함께 써도 됨 |
| Dusk Comfy (soya님 Comfy공방 개조판) | `comfy/` (설치판엔 `resources/comfy`) | 원래 CC BY-NC-SA 4.0 → 원작자에게 AGPL-3.0 허락 요청 | 로컬 그림 만들기. 앱이 뒤에서 켜는 Python 엔진(127.0.0.1 전용). 바꾼 점은 `comfy/DUSK-CHANGES.md` |
| 한국어 태그 CSV | `comfy/src/auto_complete` | CC BY-SA 4.0 | 원본 고지 그대로 |
| Noto Sans KR | `comfy/src/defaults/fonts` | SIL OFL 1.1 | 원본 고지 그대로 |
| 리스 소스에서 뽑은 API 설명 | `vendor/atelier/src/dev/aibuild/fragments/dict.gen.js` | RisuAI GPL-3.0 | `tools/fragment-dict.mjs`로 생성 |

## 확인이 필요한 것 (공개 전에)
- **Comfy공방 AGPL 허락**: soya님의 답을 받기 전에는 이 판(claude/comfy-merge)을 main에 합치거나 배포하지 않는다. 허락을 받으면 `comfy/src/LICENSE`를 AGPL-3.0으로 바꾸고 날짜를 적는다.
- 고운(GriunXHangeul Gowoon) 폰트는 수정·재배포 조건이 맞지 않아 뺐다(필요하면 사용자가 직접 올려 씀).
- Yumi Provider Manager에서 가져온 일부 코드(`vendor/atelier/src/engine/provider/` 등): 원작자 허락은 Dusk Atelier 라이선스 기준이었음 → GPL 배포도 괜찮은지 확인.
- `vendor/atelier/src/tide`: 출처·라이선스 확인.
- 그 밖에 Dusk Atelier NOTICE.md에 적힌 외부 코드 중 앱 번들에 들어가는 것.
