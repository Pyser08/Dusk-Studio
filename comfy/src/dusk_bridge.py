"""Dusk Studio 연동 (Dusk Comfy 개조분, AGPL-3.0).

Dusk Studio가 인물 하나의 그릴 목록을 보내면 기존 에셋 생성 경로(_asset_generate_from_body)로 차례대로 만든다.
결과는 원래 구조 그대로 asset/<인물>/<복장>/<씬>/ 에 쌓인다(폴더는 생성 경로가 자동으로 만든다).

두 가지 모양을 받는다.
  1) 항목 목록(dusk-bridge-2): items:[{key, outfit, scene, prompt, outfit_tags?, negative?, seed?, w?, h?, ...}]
     SD 스튜디오와 같은 규칙(복장마다 다른 씬, 조합 전부, 조각 랜덤, 상위·하위·폴더 프롬프트)으로 앱이 다 펼쳐서 보낸다.
     prompt는 표정(씬) 프리셋으로, outfit_tags는 복장 프리셋으로 들어간다. negative는 네거티브 앞에 덧붙고,
     seed가 있으면 그 값으로 고정한다(asset_mode.apply_dusk_overrides). w·h는 그대로 크기로 쓴다.
     항목의 다른 칸(cid·sid 등)은 그대로 돌려준다.
  2) 예전 모양(dusk-bridge-1): appearance + outfits:[{name,tags}] × scenes:[{name,prompt,size?}]

프리셋 카탈로그에도 남긴다(공방 화면에서 다시 만들 수 있게):
  외모 "Dusk · <인물>" = 외모 태그(예전 모양만), 복장 "<복장 이름>" = 그 복장 태그, 표정 "<씬 이름>" = 마지막으로 그린 씬 태그.

작업 상태는 data/dusk/batches.json에 저장한다. 서버가 다시 켜지면 끝나지 않은 작업을 이어서 그린다.

HTTP (127.0.0.1 설정 서버와 같은 앱):
  GET  /api/dusk/health
  POST /api/dusk/batch                 위 두 모양 중 하나 (+ options: 생성 본문에 그대로 얹을 값)
  GET  /api/dusk/batch/{id}            진행·결과 (current: 지금 그리는 항목)
  POST /api/dusk/batch/{id}/cancel
  POST /api/dusk/batch/{id}/retry      {keys?: [...]} 그 항목(없으면 실패한 것 전부)을 다시 그린다
  GET  /api/dusk/batches
그림 파일은 원래 경로 /api/asset_mode/characters/{c}/outfits/{o}/expressions/{e}/images/{f} 로 받는다.
"""
from __future__ import annotations

import asyncio
import json
import os
import time
import traceback
import uuid
from pathlib import Path
from typing import Any, Awaitable, Callable

from aiohttp import web

VERSION = "dusk-bridge-2"
SIZES = {"portrait": (832, 1216), "landscape": (1216, 832), "square": (1024, 1024)}
KEEP_FINISHED = 30
_batches: dict[str, dict[str, Any]] = {}
_queue: "asyncio.Queue[str] | None" = None
_worker: "asyncio.Task | None" = None
_store: Path | None = None


def split_tags(text: str) -> list[str]:
    return [t.strip() for t in str(text or "").replace("\n", ",").split(",") if t.strip()]


def _clean(name: str, fallback: str) -> str:
    s = " ".join(str(name or "").replace("/", " ").replace("\\", " ").split()).strip(" .")
    return s[:80] or fallback


def _size(w: Any, h: Any, named: str = "") -> tuple[int, int]:
    try:
        w, h = int(w), int(h)
        if 64 <= w <= 4096 and 64 <= h <= 4096:
            return w, h
    except (TypeError, ValueError):
        pass
    return SIZES.get(named or "portrait", SIZES["portrait"])


def _set_preset(asset_mode, category: str, name: str, tags: list[str]) -> None:
    store = asset_mode.get_local_tags()
    asset_mode._tags = store
    store.setdefault(category, {})[name] = list(tags)
    asset_mode.save_tags()


def _public(b: dict) -> dict:
    out = {k: v for k, v in b.items() if not k.startswith("_")}
    cur = next((j for j in b.get("items", []) if j.get("state") == "running"), None)
    out["current"] = {k: cur[k] for k in ("key", "outfit", "scene") if k in cur} if cur else None
    return out


def _items_from_old(body: dict) -> tuple[list[dict], list[str]]:
    o_map: dict[str, list[str]] = {}
    for o in body.get("outfits") or [{"name": "", "tags": ""}]:
        o_map[_clean(o.get("name"), "default")] = split_tags(o.get("tags"))
    items = []
    for o, otags in o_map.items():
        for s in body.get("scenes") or []:
            name = _clean(s.get("name"), "")
            if not name:
                continue
            w, h = _size(None, None, s.get("size") or "")
            items.append({"key": f"{o}|{name}", "outfit": o, "scene": name, "prompt": s.get("prompt") or "",
                          "outfit_tags": ", ".join(otags), "w": w, "h": h})
    return items, split_tags(body.get("appearance"))


def _norm_item(i: int, x: dict) -> dict | None:
    scene = _clean(x.get("scene"), "")
    if not scene:
        return None
    w, h = _size(x.get("w"), x.get("h"), x.get("size") or "")
    seed = x.get("seed")
    try:
        seed = int(seed) if seed not in (None, "") else None
    except (TypeError, ValueError):
        seed = None
    item = {k: v for k, v in x.items() if isinstance(k, str) and not k.startswith("_")}
    item.update(key=str(x.get("key") or i), outfit=_clean(x.get("outfit"), "default"), scene=scene,
                prompt=str(x.get("prompt") or ""), outfit_tags=str(x.get("outfit_tags") or ""),
                negative=str(x.get("negative") or ""), seed=seed, w=w, h=h, state="wait")
    return item


def _save() -> None:
    if _store is None:
        return
    try:
        finished = sorted((b for b in _batches.values() if b["state"] not in ("queued", "running")), key=lambda b: b.get("updated", 0))
        for b in finished[:-KEEP_FINISHED]:
            _batches.pop(b["id"], None)
        _store.parent.mkdir(parents=True, exist_ok=True)
        tmp = _store.with_suffix(".tmp")
        tmp.write_text(json.dumps(list(_batches.values()), ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, _store)
    except Exception:
        traceback.print_exc()


def _load() -> list[str]:
    """저장된 작업을 읽고, 끝나지 않은 작업 id를 돌려준다(그리던 항목은 처음부터 다시)."""
    if _store is None or not _store.is_file():
        return []
    try:
        data = json.loads(_store.read_text(encoding="utf-8"))
    except Exception:
        traceback.print_exc()
        return []
    pending = []
    for b in data if isinstance(data, list) else []:
        if not isinstance(b, dict) or not b.get("id"):
            continue
        for j in b.get("items", []):
            if j.get("state") == "running":
                j["state"] = "wait"
        if b.get("state") in ("queued", "running"):
            b["state"] = "queued"
            pending.append(b["id"])
        _batches[b["id"]] = b
    return pending


def register(app: web.Application, asset_mode, generate: Callable[[dict], Awaitable[dict]], data_dir: str | os.PathLike | None = None) -> None:
    global _store
    if data_dir is not None:
        _store = Path(data_dir) / "dusk" / "batches.json"
    pending = _load()

    async def run_job(b: dict, job: dict) -> None:
        char = b["character"]
        app_key = f"Dusk · {char}" if b.get("_appearance") else ""
        _set_preset(asset_mode, "outfits", job["outfit"], split_tags(job.get("outfit_tags")))
        _set_preset(asset_mode, "expressions", job["scene"], split_tags(job.get("prompt")))
        body = {**b.get("_options", {}), "character": char, "appearance": app_key,
                "outfit": job["outfit"], "expression": job["scene"], "img_w": job["w"], "img_h": job["h"]}
        if job.get("negative"):
            body["dusk_negative"] = job["negative"]
        if job.get("seed") is not None:
            body["dusk_seed"] = job["seed"]
        job["started"] = time.time()
        r = await generate(body)
        job["ended"] = time.time()
        if isinstance(r, dict) and r.get("success", True) and not r.get("error"):
            job.update(state="done", file=r.get("filename") or r.get("file") or "", error="",
                       result={k: r[k] for k in ("filename", "path", "url") if k in r})
        else:
            job.update(state="error", error=str((r or {}).get("error") or "생성 실패"))

    async def worker():
        assert _queue is not None
        while True:
            bid = await _queue.get()
            b = _batches.get(bid)
            if not b or b["state"] not in ("queued", "running"):
                continue
            b["state"] = "running"
            char = b["character"]
            try:
                if b.get("_appearance"):
                    _set_preset(asset_mode, "appearances", f"Dusk · {char}", b["_appearance"])
                try:
                    if char not in asset_mode.get_tags().get("characters", {}):
                        asset_mode.add_character(char)
                except Exception:
                    traceback.print_exc()
                while b["state"] != "cancelled":
                    job = next((j for j in b["items"] if j["state"] == "wait"), None)  # 다시 그리기로 앞 항목이 돌아와도 집는다
                    if job is None:
                        break
                    job["state"] = "running"
                    _save()
                    try:
                        await run_job(b, job)
                    except Exception as e:  # 한 장 실패는 기록하고 다음으로
                        traceback.print_exc()
                        job.update(state="error", error=f"{type(e).__name__}: {e}")
                    b["done"] = sum(1 for j in b["items"] if j["state"] in ("done", "error"))
                    b["updated"] = time.time()
                    _save()
                if b["state"] != "cancelled":
                    b["state"] = "finished"
            except Exception as e:
                traceback.print_exc()
                b.update(state="error", error=f"{type(e).__name__}: {e}")
            b["updated"] = time.time()
            _save()

    def ensure_worker():
        global _queue, _worker
        if _queue is None:
            _queue = asyncio.Queue()
        if _worker is None or _worker.done():
            _worker = asyncio.get_event_loop().create_task(worker())

    async def enqueue(bid: str) -> None:
        ensure_worker()
        assert _queue is not None
        await _queue.put(bid)

    async def on_startup(_app: web.Application) -> None:
        for bid in pending:
            await enqueue(bid)

    async def health(_r: web.Request) -> web.Response:
        return web.json_response({"ok": True, "version": VERSION})

    async def create(r: web.Request) -> web.Response:
        try:
            body = await r.json()
            char = _clean(body.get("character"), "")
            if not char:
                return web.json_response({"success": False, "error": "인물 이름이 없어요"}, status=400)
            if body.get("items"):
                items = [x for x in (_norm_item(i, x) for i, x in enumerate(body["items"]) if isinstance(x, dict)) if x]
                appearance = split_tags(body.get("appearance"))
            else:
                raw, appearance = _items_from_old(body)
                items = [x for x in (_norm_item(i, x) for i, x in enumerate(raw)) if x]
            if not items:
                return web.json_response({"success": False, "error": "씬이 없어요"}, status=400)
            bid = uuid.uuid4().hex[:12]
            _batches[bid] = {"id": bid, "character": char, "state": "queued", "done": 0, "total": len(items), "items": items,
                             "created": time.time(), "updated": time.time(), "meta": body.get("meta") or {},
                             "_appearance": appearance, "_options": dict(body.get("options") or {})}
            _save()
            await enqueue(bid)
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
            b["updated"] = time.time()
            _save()
        return web.json_response({"success": True})

    async def retry(r: web.Request) -> web.Response:
        b = _batches.get(r.match_info["bid"])
        if not b:
            return web.json_response({"success": False, "error": "없는 작업"}, status=404)
        try:
            body = await r.json() if r.can_read_body else {}
        except Exception:
            body = {}
        keys = set(map(str, body.get("keys") or []))
        n = 0
        for j in b["items"]:
            if j["state"] == "running":
                continue
            if (keys and j["key"] in keys) or (not keys and j["state"] == "error"):
                j.update(state="wait", error="", file="")
                n += 1
        if n:
            b["done"] = sum(1 for j in b["items"] if j["state"] in ("done", "error"))
            was = b["state"]
            b["state"] = "queued" if was != "running" else "running"
            b["updated"] = time.time()
            _save()
            if was != "running":
                await enqueue(b["id"])
        return web.json_response({"success": True, "count": n})

    async def listing(_r: web.Request) -> web.Response:
        return web.json_response([{k: v for k, v in _public(b).items() if k != "items"} for b in _batches.values()])

    app.on_startup.append(on_startup)
    app.router.add_get("/api/dusk/health", health)
    app.router.add_post("/api/dusk/batch", create)
    app.router.add_get("/api/dusk/batches", listing)
    app.router.add_get("/api/dusk/batch/{bid}", status)
    app.router.add_post("/api/dusk/batch/{bid}/cancel", cancel)
    app.router.add_post("/api/dusk/batch/{bid}/retry", retry)
