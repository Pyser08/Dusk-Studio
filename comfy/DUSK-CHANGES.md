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

## 이 컴퓨터 전용으로 (2026-12-07)
- 비밀번호·로그인 없앰: `src/frontend_auth.py`를 로그인 없는 입구로 바꾸고 `frontend/login.html`을 지움. 대시보드는 바로 열린다.
- 서버를 `127.0.0.1`에만 연다(`server.py`의 `HOST`). 원본은 외부 접속용으로 `0.0.0.0`.
- 외부 접속 막음: 터널(cloudflared)·Tailscale 시작 API는 403으로 거절. 설정 서버의 외부 연결 게이트웨이(`0.0.0.0:28202`)는 띄우지 않음.
- 대시보드의 삽화·감정 삽화 탭 묶음과 설정 화면의 삽화·감정 삽화 작업 공간을 숨김(에셋·배경 에셋·로라·설정만).
- Dusk Studio가 뒤에서 켜고(`NO_BROWSER=1`, 브라우저 안 열림) 앱을 끄면 같이 끈다. 화면은 Dusk Studio 창 안에 띄운다.

## 앱 안에 함께 넣기 (2026-12-07, 브랜치 claude/comfy-merge)
- Dusk Studio 설치판에 이 폴더를 함께 넣는다(electron-builder extraResources, 설치판엔 실행에 필요한 것만). 앱이 처음 켤 때 사용자 폴더로 복사하고, 앱이 새 판이면 코드만 덮어쓴다(data/·config/·Python 환경·ComfyUI·모델은 그대로). 따로 내려받기(comfy-dist 브랜치·git clone) 없음.
- 라이선스: 원작자 허락으로 AGPL-3.0 (2026-12-07). 조건: 원본 커밋 26abeb5(2026-12-04)까지만(`UPSTREAM.commit`이 바로 그 커밋), 암호화된 워크플로 팩은 필요한 것만 풀어서, AGPL에서 쓸 수 없는 에셋은 빼기.
- 뺀 에셋: 한국어 단부르 태그 CSV(CC BY-SA 4.0)와 고지, Noto Sans KR 폰트. 자동완성 CSV는 사용자가 `data/auto_complete/`에 직접 넣는다. 말풍선 폰트는 시스템 폰트로 대체된다.
- 뺀 것: `Comfy공방.exe`, `build_exe.bat`, `repair_git_update.bat`(git 업데이트는 앱 업데이트가 대신함), 고운 폰트와 그 고지(수정·재배포 조건이 맞지 않음, `modes/font_assets.py`의 기본 폰트 목록에서도 제거).

## 워크플로 팩 평문으로, Base64 래핑 끔 (2026-12-07)
- 원작자 허락 조건대로 암호화 팩 `comfy_installer/resources/workflows.soyawfp`을 빼고, 필요한 워크플로 23개만 평문으로 `comfy_installer/resources/workflows/`에 넣었다(`pack.json`에 배포판 v6의 바인딩·SHA-256·항목 목록). 빠진 것: 삽화 워크플로 5개(삽화 ANIMA V4, 삽화 ANIMA+ILXL V4, 삽화 DUAL VAE, 삽화 MOSS 4·8STEP). `install_manifest.json`의 워크플로 목록에서도 같이 뺐다.
- 폴더 팩은 `crypto.extract_plain_workflow_pack`이 키 없이 SHA-256을 확인하며 복원한다(`extract_workflow_pack`에 폴더를 주면 이쪽으로 감). 설치(`service.start_basic_install`), 업데이트(`panel_updates`), 동기화 확인(`workflow_library.workflow_pack_needs_sync`)이 이 폴더를 쓴다. 암호화 팩(.soyawfp)을 올려 쓰는 원래 기능은 그대로다.
- 설정 화면의 "02 · 암호키" 칸과 "암호키 미입력" 설치 막힘을 없앴다(`settings_ui/src/pages.tsx`, `InstallControls.tsx`, `settings_server.py`).
- Gemini/Vertex Base64 래핑(제공사 안전 필터를 피하려는 송수신 방식)은 쓰지 않는다: `modes/llm_service.py`의 `_gemini_base64_enabled`가 늘 False를 돌려주고, 대시보드·설정 화면의 해당 토글을 숨겼다(`frontend/static/app.css`, `settings_ui/src/LlmPage.tsx`). 나머지 코드는 그대로 둠. 그림·파일 전송에 쓰는 base64는 건드리지 않았다.
- 서버 시작 때 기본 삽화 워크플로(`배포_공방_삽화_ANIMA_V4.json`)가 없으면 "찾을 수 없습니다" 오류를 남기지 않고 조용히 건너뛴다(`server.py`의 `update_workflow_if_needed(quiet_missing=True)`, 시작 경로 세 곳만). 화면에서 직접 다시 읽기·삽화 생성 때는 원래대로 알린다. 시험: `tests/test_dusk_quiet_workflow.py`.

## Dusk Studio 일괄 생성 연동 2판 (2026-12-07)
- `dusk_bridge.py`(dusk-bridge-2): 앱이 SD 스튜디오 규칙으로 펼친 그릴 목록(`items`: 복장·씬·프롬프트·복장 태그·네거티브·시드·크기·앱 쪽 표시값)을 받는다. 예전 모양(복장 × 씬)도 받는다.
- 작업 상태(지금 그리는 항목 포함) 조회, 취소, 다시 그리기(`/retry`, 키를 안 주면 실패한 것만)를 더했다.
- 작업을 `data/dusk/batches.json`에 남겨 서버를 껐다 켜도 남은 것을 이어 그린다(끝난 작업은 최근 30개만).
- `modes/asset_mode.py`: `apply_dusk_overrides`가 요청의 `dusk_negative`(앞에 덧붙임)·`dusk_seed`([SEED] 블록 교체)를 적용한다. 이 값이 없는 원래 요청은 그대로다.
- 시험: `tests/test_dusk_bridge.py`.

## FFmpeg 받는 곳 (2026-12-08)
- `ensure_video_tools.py`: gyan.dev/ffmpeg/builds/packages에서 8.1.2가 지워져 처음 실행 때 404로 멈추던 것을, gyan이 같은 빌드를 영구 보관하는 GitHub 저장소(GyanD/codexffmpeg 릴리스 8.1.2)에서 받게 바꿨다. essentials·full 두 파일 모두 SHA-256이 기존 값과 같은 것을 확인했다.
