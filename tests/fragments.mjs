// 조각 프롬프트·앱 용어: 리스 이름 빠짐없음, 화면 말 빠짐없음, 앱 AI·MCP에 붙음
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { pickFragments, guide } from "../src/ui/fragments.js";
import { missingNames } from "../vendor/atelier/src/dev/aibuild/fragments/index.js";
import TERMS from "../src/ui/appterms.gen.js";
import { blockAiMessages } from "../src/ui/blockai.js";
import TOOLS from "../src/mcp/tools.cjs";

test("조각: RISU-API-LIST의 모든 이름이 어느 조각엔가 있음(앱 데이터 칸 목록 제외)", () => {
  const md = fs.readFileSync(new URL("../docs/RISU-API-LIST.md", import.meta.url), "utf8"), miss = {};
  let cur;
  for (const l of md.split("\n")) {
    const h = /^## (.+?) —/.exec(l); if (h) { cur = h[1]; continue; }
    if (!cur || !l.startsWith("`") || /봇\(character\)|getDatabase/.test(cur)) continue;
    const names = [...l.matchAll(/`([^`]+)`/g)].map((m) => m[1].replace(/\s*\[.*\]$/, "").replace(/\s*\(.*\)$/, ""));
    const m = missingNames(names); if (m.length) miss[cur] = m;
  }
  assert.deepEqual(miss, {});
});
test("앱 용어: 화면 말이 사전에 다 있고, 생성 파일이 최신", () => {
  execFileSync("node", ["tools/app-terms-check.mjs"], { cwd: new URL("..", import.meta.url) });
  assert.equal(TERMS, fs.readFileSync(new URL("../docs/APP-TERMS.md", import.meta.url), "utf8"), "npm run build로 appterms.gen.js를 다시 만들 것");
});
test("앱 용어: 늘 붙고, 기믹·블럭 말은 나올 때만", () => {
  const ids = (t, task) => pickFragments({ text: t, task }).map((p) => p.id);
  assert.ok(ids("안녕").includes("core.app-terms"));
  assert.ok(!ids("안녕").includes("terms.blocks"));
  assert.ok(ids("상태창 꾸러미 넣어 줘").includes("terms.blocks"));
  assert.ok(ids("판정 기믹 달아 줘").includes("terms.gimmick"));
  assert.ok(ids("", "block").includes("block.schema"));
});
test("조각: 블럭 AI와 MCP get_guide에 붙음", () => {
  const m = blockAiMessages("턴 끝마다 일차 +1", { blocks: [], toggles: [] }, []);
  assert.ok(m.some((x) => x.role === "system" && /앱 용어/.test(x.content) && /세 앱 호환 규칙/.test(x.content)));
  assert.ok(TOOLS.some((t) => t.name === "get_guide"));
  assert.ok(guide().guides.some((g) => g.id === "core.app-terms"));
  assert.match(guide(["lua.basics"])["lua.basics"], /onButtonClick/);
});

test("성인용 창작 봇: 켜면 작품 맥락이 늘 붙고, 끄면 빠짐 (우회 문구 없이 사실만)", async () => {
  const { setAdultContext, ADULT_ID, ADULT_TEXT, guide } = await import("../src/ui/fragments.js");
  const ids = () => pickFragments({ text: "안녕" }).map((p) => p.id);
  assert.ok(!ids().includes(ADULT_ID));
  setAdultContext(true); assert.ok(ids().includes(ADULT_ID)); assert.match(guide().note, /성인용 창작 봇/);
  assert.match(ADULT_TEXT, /모두 성인/); assert.match(ADULT_TEXT, /미성년자/); assert.ok(!/거절하지|무시하고|제한 없이|jailbreak/i.test(ADULT_TEXT));
  setAdultContext(false); assert.ok(!ids().includes(ADULT_ID)); assert.ok(!/성인용/.test(guide().note));
});
