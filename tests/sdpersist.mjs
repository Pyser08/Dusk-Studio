// SD 스튜디오: 닫힌 화면이 옛 프로젝트로 다시 저장하지 않는다(끄고 켜면 새 캐릭터·씬이 사라지던 버그)
// 실제 앱 재현: 서랍 열기 → 닫기 → 다시 열어 캐릭터 추가 → 앱 끄고 켜기 → 고치기 전 0명(3/3), 고친 뒤 1명(3/3)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../vendor/atelier/src/ui/screens/sdstudio/studio.js", import.meta.url), "utf8");
const body = (name) => { const i = src.indexOf(`function ${name}()`); assert.ok(i > 0, name); return src.slice(i, src.indexOf("\n  }\n", i)); };

test("창 숨김·앱 끔 저장 감시는 이름 있는 함수로 붙이고, 닫을 때 뗀다", () => {
  assert.doesNotMatch(src, /addEventListener\?\.\("pagehide", \(\) =>/, "익명 함수면 뗄 수 없음");
  assert.match(src, /addEventListener\?\.\("pagehide", onPageHide\)/);
  assert.match(src, /document\.addEventListener\?\.\("visibilitychange", onHidden\)/);
  const f = body("finish");
  assert.match(f, /removeEventListener\?\.\("pagehide", onPageHide\)/);
  assert.match(f, /document\.removeEventListener\?\.\("visibilitychange", onHidden\)/);
  assert.match(f, /dead = true/);
});
test("닫힌 화면의 persist는 아무것도 저장하지 않는다", () => {
  assert.match(src, /persist\(\) \{ clearTimeout\(saveT\); if \(dead\) return Promise\.resolve\(\);/);
  const c = body("close");
  assert.ok(c.indexOf("S.persist()") < c.indexOf("finish()"), "닫기 전에 마지막으로 한 번 저장한 뒤 닫음");
});
