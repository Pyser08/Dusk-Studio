// 키워드 색: SOP 칸 이름·“Want:” 같은 머리말·따옴표·{{user}}를 본문과 다른 색으로. 화면에만 쓰고 저장되는 글은 안 바꾼다.
import { h } from "./lib.js";
import { SOP_SECS } from "./sop.js";
import { isKo, shown } from "./gtrans.js";

const ALIAS = { "Mask / Leak": "감추는 모습 · 새는 모습", "Mask/Leak": "감추는 모습 · 새는 모습", "Primary Vulnerability": "행동에 드러나는 약점", Concealment: "숨기는 방식", Posture: "자세 · 움직임", Gestures: "손짓 · 시선", Mask: "감추는 모습", Leak: "새는 모습", Want: "바람", Need: "필요", Fear: "두려움" };
export const LABEL_KO = new Map([...SOP_SECS.flatMap((s) => s.fields.map((f) => [f.label, f.ko])), ...SOP_SECS.map((s) => [s.title, s.ko]), ...Object.entries(ALIAS)]);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"), LABEL = new RegExp("(?<![A-Za-z])(" + [...LABEL_KO.keys()].sort((a, b) => b.length - a.length).map(esc).join("|") + ")(?![A-Za-z])", "g");
const cut = (t, re, f) => { const out = []; let i = 0; for (const m of t.matchAll(re)) { if (m.index > i) out.push(t.slice(i, m.index)); out.push(f(m)); i = m.index + m[0].length; } if (i < t.length) out.push(t.slice(i)); return out; };

// 시트 글: 줄·‘|’ 조각 맨 앞의 “머리말:”, ### 제목, 따옴표, {{…}}
const SHEET = /^(#{2,4} .+)$|(?<=^|^- |\| ?)([^\s|:：#“"‘-][^|:：\n.]{0,38}[:：])(?=\s|$)|(\{\{[^}\n]+\}\})|([“‘"][^”’"\n]{2,90}[”’"])/gm;
export const hl = (t) => cut(String(t ?? ""), SHEET, (m) => h("span", { class: m[1] ? "kw kh" : m[2] ? "kw" : m[3] ? "kv" : "kq" }, m[0]));
const names = (t) => cut(t, LABEL, (m) => h("span", { class: "kw", title: m[0] }, LABEL_KO.get(m[0])));
// 검토 항목: 칸 이름은 한국어로, 인용한 영어는 번역으로(원문은 올려 보면), 고치는 방법(→ 뒤)은 또렷하게
export function reviewText(text) {
  const el = h("span", { class: "kr" }), m = /^(.{1,160}?)\s+[—–-]\s+([\s\S]+)$/.exec(text), head = m && m[1].replace(LABEL, "").replace(/[\s/·,>&]|Optional:?/g, "").length < 14 ? m[1] : "", body = head ? m[2] : text, at = body.lastIndexOf(" → ");
  let wait; const again = () => { clearTimeout(wait); wait = setTimeout(put, 30); };
  const part = (t) => /[A-Za-z]{2}/.test(t) && !/[가-힣]/.test(t) && !isKo(t) ? hl(shown(t, again)) : cut(t, /(["“])([^"”]{3,}?)(["”])/g, (q) => /[A-Za-z]{2,}[ ,.]+[A-Za-z]{2,}/.test(q[2]) ? h("span", { class: "kq", title: q[2] }, "“" + shown(q[2], again) + "”") : h("span", { class: "kq" }, q[0])).flatMap((x) => typeof x === "string" ? names(x) : [x]);
  function put() { el.replaceChildren(...(head ? [h("b", { class: "kf" }, ...names(head)), h("br")] : []), ...part(at > 0 ? body.slice(0, at) : body), ...(at > 0 ? [h("span", { class: "kfix" }, "→ ", ...part(body.slice(at + 3)))] : [])); }
  put(); return el;
}
