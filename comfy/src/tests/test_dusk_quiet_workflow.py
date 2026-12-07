"""Dusk Comfy: 서버 시작 때 기본 삽화 워크플로가 없으면(Dusk 판은 삽화 워크플로를 뺐다) 오류 안내를 남기지 않는다."""
import ast
import asyncio
import datetime
import os
from pathlib import Path
import unittest

SOURCE = Path(__file__).resolve().parents[1]


def load_update_workflow(missing):
    tree = ast.parse((SOURCE / "server.py").read_text(encoding="utf-8"))
    node = next(n for n in tree.body if isinstance(n, ast.AsyncFunctionDef) and n.name == "update_workflow_if_needed")
    ns = {
        "os": os, "datetime": datetime,
        "current_original_workflow": None, "current_api_workflow": {"old": 1}, "current_conversion_info": {},
        "get_workflow_file": lambda workflow_type=None: missing,
        "get_comfy_workflow_source_path": lambda workflow_type=None: missing,
    }
    exec(compile(ast.Module(body=[node], type_ignores=[]), "server.py", "exec"), ns)
    return ns


class QuietMissingIllustrationWorkflow(unittest.TestCase):
    missing = str(SOURCE / "no-such-dir" / "배포_공방_삽화_ANIMA_V4.json")

    def test_startup_check_leaves_no_error(self):
        ns = load_update_workflow(self.missing)
        self.assertFalse(asyncio.run(ns["update_workflow_if_needed"](allow_convert=False, quiet_missing=True)))
        self.assertNotIn("error", ns["current_conversion_info"])
        self.assertIsNone(ns["current_api_workflow"])

    def test_explicit_request_still_reports_missing_file(self):
        ns = load_update_workflow(self.missing)
        self.assertFalse(asyncio.run(ns["update_workflow_if_needed"]()))
        self.assertIn("ANIMA_V4", ns["current_conversion_info"].get("error", ""))


if __name__ == "__main__":
    unittest.main()
