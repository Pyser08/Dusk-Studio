import test from "node:test"; import assert from "node:assert/strict";
import { codeLinks, wordAt, langOf } from "../src/ui/codefield.js";
const K = { lore: "globalLore", regex: "customscript" };
test("코드 속 연결: 변수·로어북·정규식", () => {
  const o = { globalLore: [{ comment: "호감도 규칙", key: "", content: "" }], customscript: [{ comment: "상태창" }] };
  const L = codeLinks(`local a = getChatVar(id, "love")\nsetChatVar(id, "mood", "x")\nprint("호감도 규칙", '상태창') {{getvar::hp}}`, o, K);
  assert.deepEqual(L.map((x) => x.key).sort(), ["v:mood", "v:love", "v:hp", "n:c:호감도 규칙", "x:상태창"].sort());
  assert.equal(L.find((x) => x.key === "v:love").how, "읽음");
});
test("커서 낱말", () => {
  const s = 'getChatVar(id, "love")'; assert.equal(wordAt(s, s.indexOf("lo") + 1), "love");
  assert.equal(wordAt("{{getvar::hp}}", 11), "hp");
  assert.equal(langOf("code"), "lua"); assert.equal(langOf("out"), "replace");
});
