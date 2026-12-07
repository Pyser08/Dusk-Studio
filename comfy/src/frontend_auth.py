"""Dusk Comfy: 비밀번호 없이 이 컴퓨터(127.0.0.1)에서만 여는 대시보드 입구.

원본(Comfy공방)은 외부 접속을 위해 비밀번호·로그인 세션을 두었지만, Dusk Comfy는 Dusk Studio가
같은 컴퓨터에서만 부르므로 서버를 127.0.0.1에만 열고 로그인을 없앴다. 다른 모듈이 쓰는 이름은 그대로 둔다.
"""
import traceback
from pathlib import Path

from aiohttp import web

SESSION_COOKIE_NAME = "soya_frontend_session"  # 예전 이름 호환용(쓰지 않음)


class FrontendAuthManager:
    """로그인 없음: 모든 요청을 허락한다(서버가 127.0.0.1에서만 열리므로)."""

    def __init__(self, auth_file: str | Path | None = None, **_):
        self.auth_file = Path(auth_file) if auth_file else None

    @property
    def state(self) -> str:
        return "disabled"

    def refresh(self, *, force: bool = False) -> str:
        return "disabled"

    def verify_session(self, token: object = None) -> bool:
        return True


class FrontendAuthController:
    def __init__(self, manager: FrontendAuthManager, *, index_file: str | Path, login_file: str | Path | None = None):
        self.manager = manager
        self.index_file = Path(index_file)
        self._cache: tuple[tuple[int, int], bytes] | None = None

    def _load_index_body(self) -> bytes:
        stat = self.index_file.stat()
        key = (stat.st_mtime_ns, stat.st_size)
        if self._cache and self._cache[0] == key:
            return self._cache[1]
        body = self.index_file.read_bytes()
        self._cache = (key, body)
        return body

    def register_routes(self, app: web.Application) -> None:
        app.router.add_get("/", self.handle_frontend)
        app.router.add_get("/api/frontend-auth/status", self.handle_status)

    async def handle_frontend(self, request: web.Request) -> web.StreamResponse:
        if not self.index_file.is_file():
            print(f"[FRONTEND] 프런트엔드 파일 없음: {self.index_file}")
            return web.Response(text="Frontend not found. frontend/index.html 필요", status=404)
        try:
            body = self._load_index_body()
        except Exception as exc:
            print(f"[FRONTEND] 프런트엔드 파일 로드 실패: {type(exc).__name__}: {exc} path={self.index_file}")
            traceback.print_exc()
            return web.Response(text="Frontend could not be loaded.", status=500)
        return web.Response(body=body, content_type="text/html", charset="utf-8",
                            headers={"Cache-Control": "no-cache, no-store, must-revalidate", "Accept-Ranges": "none"})

    async def handle_status(self, request: web.Request) -> web.Response:
        r = web.json_response({"success": True, "state": "disabled", "authenticated": True})
        r.headers["Cache-Control"] = "no-store"
        return r
