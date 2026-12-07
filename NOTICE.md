# NOTICE — Dusk Studio 라이선스와 함께 들어 있는 코드

Dusk Studio(이 저장소)는 **GNU GPL-3.0**(LICENSE 전문)으로 배포합니다 (2026-12-05 결정).
앱의 시험 창이 RisuBard 엔진(GPL-3.0-only)을 그대로 묶어 쓰기 때문입니다.

## 함께 들어 있는 코드
| 코드 | 위치 | 원래 라이선스 | 비고 |
|---|---|---|---|
| RisuBard 엔진 | `vendor/risubard` (커밋은 `vendor/risubard.commit`) | GPL-3.0-only | 원본 그대로, `build-engine.mjs`가 화면 없이 묶음 |
| Dusk Atelier | `vendor/atelier` (커밋은 `vendor/atelier.commit`) | Dusk Atelier 라이선스(소스 공개·허락제) | 저작권자가 이 앱 안의 사본을 GPL-3.0으로도 배포 (원본 저장소의 라이선스는 그대로) |
| 봇빌더 v0.3.2 | `vendor/atelier/src/dev/aibuild` | 위임받은 프로젝트 | 저작권자 결정으로 함께 GPL-3.0 |
| fflate·msgpackr·@noble·RE2JS | `vendor/atelier/src/vendor` | MIT | GPL과 함께 써도 됨 |
| 리스 소스에서 뽑은 API 설명 | `vendor/atelier/src/dev/aibuild/fragments/dict.gen.js` | RisuAI GPL-3.0 | `tools/fragment-dict.mjs`로 생성 |

## 앱이 설치해 쓰는 별도 프로그램 (배포 묶음에는 안 들어감)
| 프로그램 | 받는 곳 | 라이선스 | 비고 |
|---|---|---|---|
| ComfyUI | github.com/comfyanonymous/ComfyUI (정해진 버전 태그) | GPL-3.0 | 설정 › 로컬 그림에서 사용자가 설치하면 앱 데이터 폴더에 받아 앱이 직접 켜고 끈다. 127.0.0.1에서만 연결. 그림 흐름(워크플로)은 ComfyUI 기본 노드로 이 앱이 만든다(`src/ui/comfylink.js`) |
| uv | github.com/astral-sh/uv 릴리스 | MIT/Apache-2.0 | ComfyUI용 Python 3.12·패키지 설치에만 쓴다 |
| PyTorch 등 Python 패키지 | PyPI·download.pytorch.org | 각자의 라이선스 | ComfyUI requirements.txt 그대로 |

## 확인이 필요한 것 (공개 전에)
- Yumi Provider Manager에서 가져온 일부 코드(`vendor/atelier/src/engine/provider/` 등): 원작자 허락은 Dusk Atelier 라이선스 기준이었음 → GPL 배포도 괜찮은지 확인.
- `vendor/atelier/src/tide`: 출처·라이선스 확인.
- 그 밖에 Dusk Atelier NOTICE.md에 적힌 외부 코드 중 앱 번들에 들어가는 것.
