// 플러그인 작업 화면 (아틀리에의 데이터 규칙을 그대로 쓴다). 페르소나는 persona.js
//   플러그인 템플릿(DA Interop 포함), 머리말 칸 ↔ 코드 동기화, 검사, 내려받기
import { h, B } from "./lib.js";
import { codeEditor } from "../../vendor/atelier/src/ui/codeedit.js";
import { buildTemplate, syncMeta, checkCode, toPluginObject, DEFAULT_META } from "../../vendor/atelier/src/data/pluginTemplate.js";
import { parseHeader } from "../../vendor/atelier/src/data/plugins.js";

// ---- 플러그인 ----
export function newPlugin(existing = []) {
  let n = 1, name = "my_plugin"; const names = new Set(existing.map((x) => x.name)); while (names.has(name)) name = `my_plugin_${++n}`;
  const meta = { ...DEFAULT_META, name, id: name.replace(/_/g, "-"), displayName: n > 1 ? `내 플러그인 ${n}` : "내 플러그인" };
  return { ...toPluginObject(buildTemplate(meta)), da_meta: meta };
}
const metaOf = (pl) => { const hd = parseHeader(pl.script ?? ""); return { ...DEFAULT_META, ...(pl.da_meta ?? {}), name: hd.name || pl.name, displayName: hd.displayName || pl.displayName, version: hd.version || pl.versionOfPlugin || "1.0.0" }; };
// ctx: { pl, dirty, download(name, text) }
export function pluginEl(ctx) {
  const pl = ctx.pl, meta = metaOf(pl), out = h("div", { class: "pl-check" });
  // 코드 편집기(색칠·줄 번호·괄호 짝·Tab). 줄바꿈을 바꾸면 편집기를 새로 만들어 끼운다(값·스크롤 유지)
  const WRAP_KEY = "dusk.plwrap", src0 = pl.script ?? "", long = (src0.length / Math.max(1, src0.split("\n").length)) > 400;
  // 아주 큰 압축 파일은 줄바꿈을 걸면 화면이 몇 초씩 멈춘다 → 이때는 줄바꿈을 막고, 지도 설명의 '펼친 코드'로 읽게 한다
  const heavy = long && src0.length > 300000;
  let wrapOn = !heavy && (localStorage.getItem(WRAP_KEY) ? localStorage.getItem(WRAP_KEY) === "1" : long);
  const slot = h("div", { class: "pl-code-slot" });
  let ed = null, code = null, mark = null;
  const apply = () => { const o = toPluginObject(code.value); Object.assign(pl, { name: o.name || pl.name, displayName: o.displayName, script: code.value, versionOfPlugin: o.versionOfPlugin, da_meta: { ...meta } }); ctx.dirty(); };
  const check = () => { const r = checkCode(code.value, meta); out.replaceChildren(...(r.length ? r.map((x) => h("p", { class: x.level === "err" ? "bad" : "mu" }, (x.level === "err" ? "오류 · " : "주의 · ") + x.text)) : [h("p", { class: "ok" }, "검사 통과 — 리스 설정 > 플러그인에서 이 파일을 가져오면 돼요.")])); return r; };
  let t, mt;
  const build = (value) => {
    const keep = ed ? { top: ed.el.scrollTop, a: code.selectionStart, b: code.selectionEnd } : null;
    ed = codeEditor(value, { label: "플러그인 코드", lang: "js", wrap: wrapOn, onChange: () => { apply(); clearTimeout(t); t = setTimeout(check, 400); if (ctx.onChange) { clearTimeout(mt); mt = setTimeout(ctx.onChange, 300); } paintMark(); } });
    ed.el.classList.add("pl-ed"); code = ed.textarea; code.classList.add("pl-code"); slot.replaceChildren(ed.el);
    if (keep) requestAnimationFrame(() => { ed.el.scrollTop = keep.top; code.setSelectionRange(keep.a, keep.b); paintMark(); });
  };
  // 고른 함수 범위를 배경색으로(CSS Highlight API: 색칠된 pre의 글자 위에 범위를 칠한다)
  const textPos = (pre, i) => { const w = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT); let n, at = 0; while ((n = w.nextNode())) { if (at + n.data.length >= i) return [n, i - at]; at += n.data.length; } return null; };
  function paintMark() {
    if (typeof CSS === "undefined" || !CSS.highlights) return;
    requestAnimationFrame(() => requestAnimationFrame(() => { // 편집기가 다시 그린 뒤
      CSS.highlights.delete("plfn");
      if (!mark || !ed) return; const pre = ed.el.querySelector("pre"), a = textPos(pre, mark[0]), b = textPos(pre, Math.min(mark[1], code.value.length)); if (!a || !b) return;
      const r = new Range(); r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]); CSS.highlights.set("plfn", new Highlight(r));
    }));
  }
  const setMark = (a, b) => { mark = a == null ? null : [a, b]; paintMark(); };
  const wrapBtn = h("button", { type: "button", class: "b flat", title: "긴 줄을 칸 너비에 맞춰 접어 보기", "aria-pressed": String(wrapOn), onclick: () => { wrapOn = !wrapOn; localStorage.setItem(WRAP_KEY, wrapOn ? "1" : "0"); wrapBtn.classList.toggle("on", wrapOn); wrapBtn.setAttribute("aria-pressed", String(wrapOn)); build(code.value); } }, "줄바꿈");
  wrapBtn.classList.toggle("on", wrapOn);
  if (heavy) { wrapBtn.disabled = true; wrapBtn.title = "파일이 크고 한 줄이 아주 길어서(압축된 코드) 줄바꿈을 켜면 느려져요. 지도에서 칸을 누르면 설명 카드에 그 부분을 펼쳐 보여 줘요."; }
  build(src0);
  const field = (k, label, hint) => h("label", { class: "f" }, h("span", {}, label), h("input", { value: meta[k] ?? "", placeholder: hint, oninput: (e) => { meta[k] = e.target.value.trim(); ed.value = syncMeta(code.value, meta); apply(); check(); } }));
  setTimeout(check);
  // 글자 위치 i가 편집기 안에서 어디 있는지(색칠된 pre 기준)
  const posOf = (i) => { const pre = ed.el.querySelector("pre"), p = textPos(pre, i); if (!p) return null; const r = new Range(); r.setStart(p[0], p[1]); r.setEnd(p[0], Math.min(p[1] + 1, p[0].data.length)); const rc = r.getClientRects()[0] ?? r.getBoundingClientRect(), box = ed.el.getBoundingClientRect(); return { y: rc.top - box.top + ed.el.scrollTop, x: rc.left - box.left + ed.el.scrollLeft }; };
  // 커서만 시작에 두고(선택색이 글자를 가리지 않게) 범위는 보라색 강조로. 가로는 시작이 안 보일 때만 움직인다
  const show = (A, B, sel = false) => { code.focus({ preventScroll: true }); code.setSelectionRange(A, sel ? B : A); const p = posOf(A); if (!p) return; ed.el.scrollTop = Math.max(0, p.y - ed.el.clientHeight / 3); if (!wrapOn) ed.el.scrollLeft = p.x > ed.el.clientWidth * 0.75 ? Math.max(0, p.x - ed.el.clientWidth / 4) : 0; ed.el.scrollIntoView?.({ block: "nearest" }); };
  // 지도에서 노드를 누르면 그 줄로 / 글자 위치로(한 줄이 아주 긴 압축 코드용)
  const jump = (line) => { const ls = code.value.split("\n"), n = Math.max(1, Math.min(ls.length, line | 0)); let at = 0; for (let k = 0; k < n - 1; k++) at += ls[k].length + 1; show(at, at + ls[n - 1].length, true); };
  const jumpAt = (a, b) => { const v = code.value, A = Math.max(0, Math.min(v.length, a | 0)), B = Math.max(A, Math.min(v.length, b | 0)); show(A, B); };
  return Object.assign(h("div", { class: "plg" },
    h("div", { class: "pl-meta" }, field("displayName", "표시 이름", "내 플러그인"), field("name", "플러그인 이름 (영문)", "my_plugin"), field("version", "버전", "1.0.0"), field("id", "연동 id", "my-plugin"), h("div", { class: "wide" }, field("description", "설명", "Dusk Atelier에 보일 한 줄 설명"))),
    h("div", { class: "pl-bar" }, h("b", {}, "코드"), h("small", { class: "mu" }, "맨 위 머리말·DA Interop 스니펫·본체·등록 코드 순서예요"), h("span", { class: "grow" }), wrapBtn, B("검사", check, "flat", "check"), B("내려받기 (.js)", () => { if (check().some((x) => x.level === "err")) throw new Error("오류를 먼저 고쳐 주세요"); ctx.download(`${(meta.name || "plugin").replace(/[^\w.-]+/g, "_")}.js`, code.value); }, "pri", "in")),
    slot, out), { jump, jumpAt, setMark, get code() { return code; } });
}
