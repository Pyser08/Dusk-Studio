// 프롬프트 칸: 크게 + 오른쪽 아래 '번역'·'확대' 단추. 확대하면 화면 가득 편집(오른쪽에 실시간 번역).
// 어느 칸에서든 글을 고르고 ⌘I(Ctrl+I)를 누르면 고른 부분을 한↔영 번역해 바꾼다.
import { h, I, toast, fail } from "./lib.js";
import { translate, isKo } from "./gtrans.js";

const fire = (t) => t.dispatchEvent(new Event("input", { bubbles: true }));
// 고른 부분 번역해서 바꾸기 (고른 게 없으면 알림)
export async function translateSelection(t) {
  const s = t.selectionStart, e = t.selectionEnd; if (!(e > s)) return toast("번역할 부분을 먼저 골라 주세요.");
  const src = t.value.slice(s, e);
  try { const out = await translate(src); if (t.value.slice(s, e) !== src) return; t.setRangeText(out, s, e, "select"); fire(t); toast(`${isKo(src) ? "영어" : "한국어"}로 바꿨어요`, { undo: () => { t.value = t.value.slice(0, s) + src + t.value.slice(s + out.length); fire(t); } }); } catch (err) { fail(err); }
}
let keyOn = false;
export function watchTranslateKey() {
  if (keyOn) return; keyOn = true;
  addEventListener("keydown", (e) => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "i" && document.activeElement?.tagName === "TEXTAREA") { e.preventDefault(); translateSelection(document.activeElement); } });
}

// 실시간 번역 칸: 글이 바뀌면 0.7초 뒤에 번역
function livePane(get) {
  const out = h("div", { class: "tr-out pre" }), st = h("small", { class: "mu" }); let tm, turn = 0;
  const go = () => { clearTimeout(tm); tm = setTimeout(async () => { const me = ++turn, v = get(); if (!v.trim()) { out.textContent = ""; st.textContent = ""; return; } st.textContent = "번역 중…"; try { const r = await translate(v); if (me !== turn) return; out.textContent = r; st.textContent = `구글 번역 · ${isKo(v) ? "한→영" : "영→한"} · 참고용(원문은 안 바뀌어요)`; } catch (e) { if (me === turn) st.textContent = e.message; } }, 700); };
  return { el: h("div", { class: "tr-pane" }, st, out), go };
}

// field: f()가 만든 label(안에 textarea). obj[key]가 값.
export function bigPrompt(field, obj, key, { title = "프롬프트" } = {}) {
  const t = field.querySelector("textarea"); if (!t) return field;
  t.rows = 16; field.classList.add("pz");
  const tr = livePane(() => t.value); tr.el.hidden = true;
  t.addEventListener("input", () => { if (!tr.el.hidden) tr.go(); });
  const tools = h("div", { class: "pz-tools" },
    h("button", { type: "button", class: "pz-b", title: "실시간 번역 보기 (고른 부분만 바꾸려면 ⌘I)", "aria-label": "번역 보기", "aria-pressed": "false", onclick: (e) => { tr.el.hidden = !tr.el.hidden; e.currentTarget.setAttribute("aria-pressed", String(!tr.el.hidden)); if (!tr.el.hidden) tr.go(); } }, "번역"),
    I("expand", "크게 보기", () => openFull(t, obj, key, title)));
  field.append(tools, tr.el);
  return field;
}

function openFull(src, obj, key, title) {
  const ed = h("textarea", { class: "fz-ed", value: obj[key] ?? "", spellcheck: false, "aria-label": title + " (크게 보기)" });
  const tr = livePane(() => ed.value), sync = () => { obj[key] = ed.value; src.value = ed.value; fire(src); };
  ed.addEventListener("input", () => { sync(); if (!tr.el.hidden) tr.go(); });
  const close = () => { wrap.remove(); removeEventListener("keydown", esc, true); src.focus(); };
  const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  const tbtn = h("button", { type: "button", class: "b flat", "aria-pressed": "true", onclick: () => { tr.el.hidden = !tr.el.hidden; tbtn.setAttribute("aria-pressed", String(!tr.el.hidden)); body.classList.toggle("one", tr.el.hidden); if (!tr.el.hidden) tr.go(); } }, "실시간 번역");
  const body = h("div", { class: "fz-body" }, ed, tr.el);
  const wrap = h("div", { class: "fz", role: "dialog", "aria-label": title + " 크게 보기" },
    h("div", { class: "fz-head" }, h("b", {}, title), h("span", { class: "grow" }), h("button", { type: "button", class: "b flat", title: "고른 부분을 한↔영 번역해 바꿔요 (⌘I)", onclick: () => translateSelection(ed) }, "고른 부분 번역 ⌘I"), tbtn, I("x", "닫기 (Esc)", close)), body);
  document.body.append(wrap); addEventListener("keydown", esc, true); ed.focus(); tr.go();
}
