// 코드 칸: 플러그인과 같은 코드 편집기(색칠·줄 번호·짝 괄호·Tab) + 아래에 "연결" 칩.
// 연결 = 코드가 읽고 쓰는 변수, 이름으로 부르는 로어북·정규식. 칩을 누르거나 코드에서 ⌘/Ctrl+클릭하면 지도에서 그 노드를 보여 준다.
import { codeEditor } from "../../vendor/atelier/src/ui/codeedit.js";
import { h } from "../../vendor/atelier/src/ui/dom.js";
import { varsIn } from "./map.js";
import { ridOf, folderIdOf } from "../../vendor/atelier/src/engine/lorerules.js";

// 칸 이름 → 색칠 언어
export const langOf = (key) => ({ in: "regex", out: "replace", code: "lua", backgroundHTML: "replace", trig: "js" }[key] ?? "text");

// 코드 안 연결 찾기 (순수). → [{ key, name, kind: "var"|"lore"|"regex", how }]
export function codeLinks(text, o, k) {
  const t = String(text ?? ""), out = [], seen = new Set(), add = (x) => { if (!seen.has(x.key)) { seen.add(x.key); out.push(x); } };
  const v = varsIn(t);
  for (const n of v.w) add({ key: "v:" + n, name: n, kind: "var", how: "씀" });
  for (const n of v.r) add({ key: "v:" + n, name: n, kind: "var", how: seen.has("v:" + n) ? "씀" : "읽음" });
  const quoted = new Set([...t.matchAll(/["'`]([^"'`\n]{2,80})["'`]/g)].map((m) => m[1].trim()));
  for (const e of o?.[k?.lore] ?? []) { const nm = String(e?.comment ?? "").trim(); if (nm && !folderIdOf(e) && quoted.has(nm)) add({ key: "n:" + (ridOf(e) || "c:" + nm), name: nm, kind: "lore", how: "부름" }); }
  for (const x of o?.[k?.regex] ?? []) { const nm = String(x?.comment ?? "").trim(); if (nm && quoted.has(nm)) add({ key: "x:" + nm, name: nm, kind: "regex", how: "부름" }); }
  return out;
}
// 커서 자리의 낱말(따옴표 안이면 따옴표 안 전체)
export function wordAt(text, i) {
  const line0 = text.lastIndexOf("\n", i - 1) + 1, line1 = (text.indexOf("\n", i) + 1 || text.length + 1) - 1, line = text.slice(line0, line1), c = i - line0;
  for (const m of line.matchAll(/["'`]([^"'`]+)["'`]|::([^:}]+)/g)) { const s = m.index, e = s + m[0].length; if (c >= s && c <= e) return (m[1] ?? m[2]).trim(); }
  const L = line.slice(0, c).match(/[\w가-힣]*$/)[0], R = line.slice(c).match(/^[\w가-힣]*/)[0];
  return L + R;
}

// opt: { label, value, lang, placeholder, onInput(v), links: (text)=>[...], show(key) }
export function codeField(opt) {
  const chips = h("div", { class: "code-links" });
  const paint = (v) => { const L = opt.links?.(v) ?? []; chips.replaceChildren(...(L.length ? [h("small", { class: "mu" }, "연결"), ...L.map((x) => h("button", { type: "button", class: "chip " + x.kind, title: "지도에서 보기", onclick: () => opt.show?.(x.key) }, `${x.kind === "var" ? "변수" : x.kind === "lore" ? "로어북" : "정규식"} ${x.name} · ${x.how}`))] : [])); };
  const ed = codeEditor(opt.value ?? "", { label: opt.label, lang: opt.lang, placeholder: opt.placeholder, minHeight: opt.minHeight ?? "120px", onChange: (v) => { opt.onInput?.(v); clearTimeout(t); t = setTimeout(() => paint(v), 300); } });
  let t = 0;
  ed.textarea.addEventListener("click", (e) => { if (!(e.metaKey || e.ctrlKey)) return; const w = wordAt(ed.value, ed.textarea.selectionStart); const x = (opt.links?.(ed.value) ?? []).find((l) => l.name === w); if (x) { e.preventDefault(); opt.show?.(x.key); } });
  paint(ed.value);
  return { el: h("div", { class: "codef" }, ed.el, chips), ed };
}
