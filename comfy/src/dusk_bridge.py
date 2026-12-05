"""Dusk Studio 연동 (Dusk Comfy 개조분, CC BY-NC-SA 4.0).

Dusk Studio가 인물 하나의 외모 태그 + 복장 목록 + 씬 목록(기본 ALL-IN-ONE 241개)을 보내면,
복장 × 씬마다 기존 에셋 생성 경로(_asset_generate_from_body)로 차례대로 만든다.
결과는 원래 구조 그대로 asset/<인물>/<복장>/<씬>/ 에 쌓인다(폴더는 생성 경로가 자동으로 만든다).

프리셋 카탈로그에도 남긴다(공방 화면에서 다시 만들 수 있게):
  외모   "Dusk · <인물>"        = 외모 태그
  복장   "<복장 이름>"           = 그 복장 태그 (복장 이름이 없으면 "default")
  표정   "<씬 이름>"             = 씬 태그 (예: happy.clear)
같은 이름 복장을 다른 인물이 쓰면 생성 직전에 그 인물의 태그로 덮어쓴다(작업은 한 번에 하나씩 돈다).

HTTP (127.0.0.1 설정 서버와 같은 앱):
  GET  /api/dusk/health
  POST /api/dusk/batch            {character, appearance, outfits:[{name,tags}], scenes:[{name,prompt,size?}], options?}
  GET  /api/dusk/batch/{id}       진행·결과
  POST /api/dusk/batch/{id}/cancel
  GET  /api/dusk/batches
그림 파일은 원래 경로 /api/asset_mode/characters/{c}/outfits/{o}/expressions/{e}/images/{f} 로 받는다.
"""
from __future__ import annotations

import asyncio
import time
import traceback
import uuid
from typing import Any, Awaitable, Callable

from aiohttp import web

VERSION = "dusk-bridge-1"
SIZES = {"portrait": (832, 1216), "landscape": (1216, 832), "square": (1024, 1024)}
_batches: dict[str, dict[str, Any]] = {}
_queue: "asyncio.Queue[str] | None" = None
_worker: "asyncio.Task | None" = None


def split_tags(text: str) -> list[str]:
    return [t.strip() for t in str(text or "").replace("\n", ",").split(",") if t.strip()]


def _clean(name: str, fallback: str) -> str:
    s = " ".join(str(name or "").replace("/", " ").replace("\\", " ").split()).strip(" .")
    return s[:80] or fallback


def _set_preset(asset_mode, category: str, name: str, tags: list[str]) -> None:
    store = asset_mode.get_local_tags()
    asset_mode._tags = store
    store.setdefault(category, {})[name] = list(tags)
    asset_mode.save_tags()


def _public(b: dict) -> dict:
    return {k: v for k, v in b.items() if not k.startswith("_")}


def register(app: web.Application, asset_mode, generate: Callable[[dict], Awaitable[dict]]) -> None:
    async def worker():
        assert _queue is not None
        while True:
            bid = await _queue.get()
            b = _batches.get(bid)
            if not b or b["state"] == "cancelled":
                continue
            b["state"] = "running"
            char = b["character"]
            try:
                app_key = f"Dusk · {char}"
                if b["_appearance"]:
                    _set_preset(asset_mode, "appearances", app_key, b["_appearance"])
                try:
                    if char not in asset_mode.get_tags().get("characters", {}):
                        asset_mode.add_character(char)
                except Exception:
                    traceback.print_exc()
                for job in b["items"]:
                    if b["state"] == "cancelled":
                        break
                    if job["state"] != "wait":
                        continue
                    job["state"] = "running"
                    try:
                        _set_preset(asset_mode, "outfits", job["outfit"], b["_outfits"][job["outfit"]])
                        _set_preset(asset_mode, "expressions", job["scene"], b["_scenes"][job["scene"]]["tags"])
                        w, h = SIZES.get(b["_scenes"][job["scene"]].get("size") or "portrait", SIZES["portrait"])
                        body = {**b["_options"], "character": char, "appearance": app_key if b["_appearance"] else "",
                                "outfit": job["outfit"], "expression": job["scene"], "img_w": w, "img_h": h}
                        r = await generate(body)
                        if isinstance(r, dict) and r.get("success", True) and not r.get("error"):
                            job.update(state="done", file=r.get("filename") or r.get("file") or "", result={k: r[k] for k in ("filename", "path", "url") if k in r})
                        else:
                            job.update(state="error", error=str((r or {}).get("error") or "생성 실패"))
                    except Exception as e:  # 한 장 실패는 기록하고 다음으로
                        traceback.print_exc()
                        job.update(state="error", error=f"{type(e).__name__}: {e}")
                    b["done"] = sum(1 for j in b["items"] if j["state"] in ("done", "error"))
                    b["updated"] = time.time()
                if b["state"] != "cancelled":
                    b["state"] = "finished"
            except Exception as e:
                traceback.print_exc()
                b.update(state="error", error=f"{type(e).__name__}: {e}")
            b["updated"] = time.time()

    def ensure_worker():
        global _queue, _worker
        if _queue is None:
            _queue = asyncio.Queue()
        if _worker is None or _worker.done():
            _worker = asyncio.get_event_loop().create_task(worker())

    async def health(_r: web.Request) -> web.Response:
        return web.json_response({"ok": True, "version": VERSION})

    async def create(r: web.Request) -> web.Response:
        try:
            body = await r.json()
            char = _clean(body.get("character"), "")
            if not char:
                return web.json_response({"success": False, "error": "인물 이름이 없어요"}, status=400)
            outfits = body.get("outfits") or [{"name": "", "tags": ""}]
            scenes = body.get("scenes") or []
            if not scenes:
                return web.json_response({"success": False, "error": "씬이 없어요"}, status=400)
            o_map, s_map, items = {}, {}, []
            for o in outfits:
                name = _clean(o.get("name"), "default")
                o_map[name] = split_tags(o.get("tags"))
            for s in scenes:
                name = _clean(s.get("name"), "")
                if name:
                    s_map[name] = {"tags": split_tags(s.get("prompt")), "size": s.get("size") or ""}
            for o in o_map:
                for s in s_map:
                    items.append({"outfit": o, "scene": s, "state": "wait"})
            bid = uuid.uuid4().hex[:12]
            _batches[bid] = {"id": bid, "character": char, "state": "queued", "done": 0, "total": len(items), "items": items,
                             "created": time.time(), "updated": time.time(),
                             "_appearance": split_tags(body.get("appearance")), "_outfits": o_map, "_scenes": s_map,
                             "_options": dict(body.get("options") or {})}
            ensure_worker()
            assert _queue is not None
            await _queue.put(bid)
            return web.json_response({"success": True, "id": bid, "total": len(items)})
        except Exception as e:
            traceback.print_exc()
            return web.json_response({"success": False, "error": f"{type(e).__name__}: {e}"}, status=500)

    async def status(r: web.Request) -> web.Response:
        b = _batches.get(r.match_info["bid"])
        return web.json_response(_public(b) if b else {"success": False, "error": "없는 작업"}, status=200 if b else 404)

    async def cancel(r: web.Request) -> web.Response:
        b = _batches.get(r.match_info["bid"])
        if not b:
            return web.json_response({"success": False, "error": "없는 작업"}, status=404)
        if b["state"] in ("queued", "running"):
            b["state"] = "cancelled"
        return web.json_response({"success": True})

    async def listing(_r: web.Request) -> web.Response:
        return web.json_response([{k: v for k, v in _public(b).items() if k != "items"} for b in _batches.values()])

    app.router.add_get("/api/dusk/health", health)
    app.router.add_post("/api/dusk/batch", create)
    app.router.add_get("/api/dusk/batches", listing)
    app.router.add_get("/api/dusk/batch/{bid}", status)
    app.router.add_post("/api/dusk/batch/{bid}/cancel", cancel)
