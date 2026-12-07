"""Dusk Comfy 연동(dusk_bridge): 항목 목록 받기, 네거티브·시드·크기 전달, 취소·다시 그리기, 디스크 저장·이어 그리기."""
import asyncio
import importlib
import json
import tempfile
from pathlib import Path
import unittest

from aiohttp import web
from aiohttp.test_utils import TestClient, TestServer


class FakeAssetMode:
    def __init__(self):
        self.tags = {"characters": {}}

    def get_local_tags(self):
        return self.tags

    def get_tags(self):
        return self.tags

    def save_tags(self):
        pass

    def add_character(self, name):
        self.tags["characters"][name] = {}


async def wait_state(client, bid, states, n=200):
    for _ in range(n):
        st = await (await client.get(f"/api/dusk/batch/{bid}")).json()
        if st["state"] in states:
            return st
        await asyncio.sleep(0.01)
    raise AssertionError(st)


class DuskBridgeTests(unittest.TestCase):
    def setUp(self):
        import dusk_bridge
        self.bridge = importlib.reload(dusk_bridge)
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.data = Path(tmp.name)

    def make(self, generate):
        app = web.Application()
        self.am = FakeAssetMode()
        self.bridge.register(app, self.am, generate, self.data)
        return app

    def run_client(self, app, fn):
        async def go():
            async with TestClient(TestServer(app)) as client:
                await fn(client)
        asyncio.run(go())

    def test_items_carry_prompt_negative_seed_size_and_meta(self):
        seen = []

        async def generate(body):
            seen.append(body)
            return {"success": True, "filename": f"{body['expression']}.png"}

        async def fn(client):
            r = await (await client.post("/api/dusk/batch", json={"character": "hina", "items": [
                {"key": "a", "outfit": "school", "scene": "smile", "prompt": "smile, 1girl", "outfit_tags": "uniform", "negative": "bad hands", "seed": 7, "w": 896, "h": 1152, "cid": "c1", "sid": "s1"},
                {"key": "b", "outfit": "", "scene": "cry", "prompt": "crying"},
            ]})).json()
            self.assertTrue(r["success"])
            st = await wait_state(client, r["id"], {"finished"})
            self.assertEqual([j["state"] for j in st["items"]], ["done", "done"])
            self.assertEqual(st["items"][0]["cid"], "c1")
            self.assertEqual(st["items"][1]["outfit"], "default")

        self.run_client(self.make(generate), fn)
        self.assertEqual(seen[0]["dusk_negative"], "bad hands")
        self.assertEqual(seen[0]["dusk_seed"], 7)
        self.assertEqual((seen[0]["img_w"], seen[0]["img_h"]), (896, 1152))
        self.assertNotIn("dusk_seed", seen[1])
        self.assertEqual(self.am.tags["outfits"]["school"], ["uniform"])
        saved = json.loads((self.data / "dusk" / "batches.json").read_text(encoding="utf-8"))
        self.assertEqual(saved[0]["state"], "finished")

    def test_old_shape_still_works(self):
        async def generate(body):
            return {"success": True, "filename": "x.png"}

        async def fn(client):
            r = await (await client.post("/api/dusk/batch", json={"character": "hina", "appearance": "red hair",
                                                                   "outfits": [{"name": "a", "tags": "t"}, {"name": "b", "tags": "u"}],
                                                                   "scenes": [{"name": "s1", "prompt": "p"}, {"name": "s2", "prompt": "q", "size": "landscape"}]})).json()
            self.assertEqual(r["total"], 4)
            st = await wait_state(client, r["id"], {"finished"})
            self.assertEqual(st["items"][1]["w"], 1216)

        self.run_client(self.make(generate), fn)
        self.assertEqual(self.am.tags["appearances"]["Dusk · hina"], ["red hair"])

    def test_retry_failed_and_selected(self):
        calls = {"n": 0}

        async def generate(body):
            calls["n"] += 1
            if body["expression"] == "bad" and calls["n"] < 3:
                return {"success": False, "error": "boom"}
            return {"success": True, "filename": f"{calls['n']}.png"}

        async def fn(client):
            r = await (await client.post("/api/dusk/batch", json={"character": "hina", "items": [
                {"key": "1", "scene": "bad", "prompt": "x"}, {"key": "2", "scene": "good", "prompt": "y"}]})).json()
            st = await wait_state(client, r["id"], {"finished"})
            self.assertEqual(st["items"][0]["state"], "error")
            n = await (await client.post(f"/api/dusk/batch/{r['id']}/retry", json={})).json()
            self.assertEqual(n["count"], 1)
            st = await wait_state(client, r["id"], {"finished"})
            self.assertEqual(st["items"][0]["state"], "done")
            await client.post(f"/api/dusk/batch/{r['id']}/retry", json={"keys": ["2"]})
            st = await wait_state(client, r["id"], {"finished"})
            self.assertEqual(st["items"][1]["file"], "4.png")

        self.run_client(self.make(generate), fn)

    def test_cancel_stops_remaining(self):
        gate = asyncio.Event()

        async def generate(body):
            await gate.wait()
            return {"success": True, "filename": "x.png"}

        async def fn(client):
            r = await (await client.post("/api/dusk/batch", json={"character": "hina", "items": [
                {"key": str(i), "scene": f"s{i}", "prompt": "x"} for i in range(3)]})).json()
            st = await wait_state(client, r["id"], {"running"})
            self.assertEqual(st["current"]["scene"], "s0")
            await client.post(f"/api/dusk/batch/{r['id']}/cancel")
            gate.set()
            st = await wait_state(client, r["id"], {"cancelled"})
            await asyncio.sleep(0.05)
            st = await (await client.get(f"/api/dusk/batch/{r['id']}")).json()
            self.assertEqual([j["state"] for j in st["items"]], ["done", "wait", "wait"])

        self.run_client(self.make(generate), fn)

    def test_resume_after_restart(self):
        store = self.data / "dusk" / "batches.json"
        store.parent.mkdir(parents=True)
        store.write_text(json.dumps([{"id": "old1", "character": "hina", "state": "running", "done": 1, "total": 2, "items": [
            {"key": "1", "outfit": "default", "scene": "a", "prompt": "x", "w": 832, "h": 1216, "state": "done", "file": "a.png"},
            {"key": "2", "outfit": "default", "scene": "b", "prompt": "y", "w": 832, "h": 1216, "state": "running"}]}]), encoding="utf-8")
        seen = []

        async def generate(body):
            seen.append(body["expression"])
            return {"success": True, "filename": "b.png"}

        async def fn(client):
            st = await wait_state(client, "old1", {"finished"})
            self.assertEqual(st["done"], 2)

        self.run_client(self.make(generate), fn)
        self.assertEqual(seen, ["b"])


if __name__ == "__main__":
    unittest.main()
