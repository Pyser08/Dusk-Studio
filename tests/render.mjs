// 리스 화면 그대로 보기·AI가 받는 글: 순수 함수 시험
import test from "node:test"; import assert from "node:assert/strict";
import { risuCss, risuMsgHtml, RISU_VARS } from "../src/ui/risuscreen.js";
import { markSegs } from "../src/ui/preview.js";

test("리스 화면 CSS: 리스 기본 색 변수와 .chattext 규칙을 범위 안에만", () => {
  const css = risuCss(".risu-screen");
  assert.ok(css.startsWith(".risu-screen{"));
  for (const k of ["--FontColorStandard", "--risu-theme-bgcolor", "--FontColorQuote1"]) assert.ok(css.includes(k + ":" + RISU_VARS[k]), k);
  assert.ok(css.includes(":where(.risu-screen) .chattext p{color:var(--FontColorStandard)"));
  // 범위 밖으로 새는 규칙이 없어야 한다: 모든 규칙이 범위로 시작
  const rules = css.split("}").map((r) => r.trim()).filter((r) => r.includes("{")).map((r) => r.slice(0, r.indexOf("{")));
  const top = (sel) => { const out = [""]; let d = 0; for (const ch of sel) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && !d) out.push(""); else out[out.length - 1] += ch; } return out; };
  for (const sel of rules) for (const one of top(sel)) assert.ok(/^(\.risu-screen|:where\(\.risu-screen\))/.test(one.trim()), "범위 밖: " + one);
});

test("리스 메시지 겉모양: 표준 테마 배치, 이름·주소는 이스케이프", () => {
  const html = risuMsgHtml({ name: "<마리>", avatar: 'a"b.png', html: "<p>안녕</p>", role: "char", i: -1 });
  assert.ok(html.includes('class="risu-chat"') && html.includes('class="text chat-width chattext prose prose-invert minw-0"'));
  assert.ok(html.includes("&lt;마리&gt;") && !html.includes("<마리>"));
  assert.ok(html.includes("a&quot;b.png"));
  assert.ok(html.includes("<p>안녕</p>"));
  assert.ok(risuMsgHtml({ name: "나", html: "", role: "user" }).includes('data-role="user"'));
  assert.ok(risuMsgHtml({ name: "봇", html: "" }).includes('<div class="risu-icon">봇</div>'));
});

test("AI가 받는 글: 켜진 설정의 글 자리에 표시", () => {
  const text = "앞부분\n마리는 성당의 수녀다.\n[마리의 속성 — 아래는 모두 마리에게 딸린 설정이다]\n신앙: 빛\n중간\n지역 이야기 첫 줄은 이렇다\n끝";
  const parts = markSegs(text, [{ text: "마리는 성당의 수녀다.\n[마리의 속성 — 아래는 모두 마리에게 딸린 설정이다]\n신앙: 빛", n: 0 }, { text: "지역 이야기 첫 줄은 이렇다\n{{getvar::x}} 바뀐 줄", n: 1 }, { text: "없는 글입니다아아", n: 2 }]);
  assert.equal(parts.map(([x]) => x).join(""), text, "조각을 이으면 원래 글");
  assert.deepEqual(parts.filter(([, n]) => n >= 0).map(([x, n]) => [n, x.split("\n")[0]]), [[0, "마리는 성당의 수녀다."], [1, "지역 이야기 첫 줄은 이렇다"]]);
  assert.deepEqual(markSegs("그냥 글", []), [["그냥 글", -1]]);
  assert.deepEqual(markSegs("", [{ text: "x", n: 0 }]), [["", -1]]);
});
