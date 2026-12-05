# Dusk Comfy — Comfy공방 개조판

이 폴더는 soya님의 **comfyui_hooking_server(Comfy공방)** 을 Dusk Studio용으로 고친 별도 프로그램입니다.

- 원본: https://github.com/lbh848/comfyui_hooking_server (가져온 커밋: `UPSTREAM.commit`)
- 저작권: Copyright (c) 2026 soya
- 라이선스: **CC BY-NC-SA 4.0** (원본 그대로, `src/LICENSE`). 이 폴더의 고친 부분도 같은 라이선스입니다.
- 비상업: 이 폴더(와 이것을 함께 묶은 배포본)는 판매·유료 배포할 수 없습니다.
- 원작자 허락: Dusk Studio에서 개조해 쓰는 것을 원작자에게 허락받았습니다(2026-12-05).
- Dusk Studio(GPL-3.0, 저장소 루트)와는 **코드를 섞지 않고** 로컬 HTTP(127.0.0.1)로만 연결합니다. 함께 내려받아 같이 동작하지만 서로 다른 프로그램입니다.
- 함께 들어 있는 제3자 데이터·글꼴은 각자의 라이선스를 따릅니다(`README.md`의 Third-Party Licenses).

## 바꾼 것
- 이름: 화면 브랜드를 "Dusk Comfy"로(창 제목·작업 공간 전환 단추).
- 삽화·감정 삽화 작업 공간을 끔(`WorkshopNavigation.tsx`의 `disabledWorkshops`, 전환 목록에서도 숨김). 에셋·배경 에셋·로라·설정만 남음. 백엔드 코드는 아직 그대로 둠.
- 색: 설정 화면(settings_ui) 장미색 팔레트를 Dusk Studio 보라색 팔레트로.
- 업데이트: 공식 저장소를 `Pyser08/Dusk-Studio`의 `comfy-dist` 브랜치로(`comfy_installer/updater.py`, `packaging/windows/repair_git_update.ps1`). 그 브랜치는 저장소의 `comfy/` 폴더만 떼어 CI(`.github/workflows/comfy-dist.yml`)가 올린다.
- macOS 번들 ID를 `io.github.pyser08.duskcomfy`로.
- 원본의 `.github`(macOS 패키지 워크플로)는 뺐다.

## Dusk Studio 연동
- `src/dusk_bridge.py` 추가: `/api/dusk/health`, `/api/dusk/batch` (인물 × 복장 × 씬 일괄 생성, 차례대로), 진행·취소 API.
- `src/server.py`: 에셋 생성 처리 본문을 `_asset_generate_from_body(body)`로 분리(동작 동일), bridge 등록 한 줄 추가.
