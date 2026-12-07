// 관계 노드 옆 칸 · 숨은 속성 카드 · 인물 현재 위치 카드. 고치면 dirty() → 저장할 때 syncRules가 인물 덩어리를 다시 맞춘다
import { h } from "./lib.js";
import { REL_TYPES, nm, relOf, relText, affWord, HIDE_OPS, hideOf, hideLabel, regionsOf, whereOf, whereText } from "./relations.js";
import { folderIdOf, parentOf, personAff } from "../../vendor/atelier/src/engine/lorerules.js";

const persons = (lore) => (lore ?? []).filter((e) => e?.extentions?.da_kind === "person" && !folderIdOf(e));
const card = (title, sub, ...k) => h("section", { class: "rp-card" }, h("header", {}, h("b", {}, title), sub ? h("span", { class: "mu small" }, sub) : null), ...k);
const line = (label, ...k) => h("div", { class: "rp-line" }, h("span", { class: "mu small" }, label), ...k);

// ---- 관계 노드 ----
export function relPanel(x, lore, dirty, opt = {}) {
  const r = relOf(x); r.aff ??= {}; r.call ??= {};
  const ps = persons(lore), byRid = new Map(ps.map((p) => [p.extentions.da_rid, p]));
  const who = (s) => byRid.get(r[s]);
  const live = h("pre", { class: "autoblk", "aria-label": "인물에게 들어가는 글" });
  const paint = () => { const a = who("a"), b = who("b"); live.textContent = a && b ? [relText(x, a, b), relText(x, b, a)].filter(Boolean).join("\n\n") || "(아직 적은 것이 없어 들어가는 글이 없어요)" : "(두 인물을 골라 주세요)"; };
  const sync = (rename) => { if (rename) { const a = who("a"), b = who("b"); if (a && b) { x.comment = `[관계] ${nm(a) || "인물"} ↔ ${nm(b) || "인물"}`; opt.onRename?.(); } } paint(); dirty(); };
  const pick = (s) => h("select", { "aria-label": s === "a" ? "첫째 인물" : "둘째 인물", onchange: (e) => { r[s] = e.target.value; sync(true); redrawNames(); } },
    h("option", { value: "" }, "인물 고르기"), ...ps.map((p) => h("option", { value: p.extentions.da_rid, selected: p.extentions.da_rid === r[s] }, nm(p) || "이름 없음")));
  const nA = h("b"), nB = h("b"), nA2 = h("b"), nB2 = h("b");
  const redrawNames = () => { const A = nm(who("a")) || "첫째", B = nm(who("b")) || "둘째"; for (const [el, t] of [[nA, A], [nB, B], [nA2, A], [nB2, B]]) el.textContent = t; };
  // 관계 종류: 칩 + 직접 쓰기
  const chips = h("div", { class: "sp-chips", role: "radiogroup", "aria-label": "관계 종류" }), typeIn = h("input", { value: r.type ?? "", placeholder: "직접 쓰기 (예: 계약 결혼한 사이)", "aria-label": "관계 종류 직접 쓰기", oninput: (e) => { r.type = e.target.value; paintChips(); sync(); } });
  const paintChips = () => chips.replaceChildren(...REL_TYPES.map((t) => h("button", { type: "button", role: "radio", class: r.type === t ? "on" : "", "aria-checked": String(r.type === t), onclick: () => { r.type = r.type === t ? "" : t; typeIn.value = r.type; paintChips(); sync(); } }, t)));
  // 호감 막대(0~100). 지우기 버튼으로 '정하지 않음'
  const bar = (dir, A, B) => { const out = h("small", { class: "mu" }), inp = h("input", { type: "range", min: 0, max: 100, step: 5, value: Number.isFinite(Number(r.aff[dir])) && r.aff[dir] !== "" && r.aff[dir] != null ? r.aff[dir] : 50, "aria-label": "호감" });
    const show = () => { const set = r.aff[dir] !== undefined && r.aff[dir] !== "" && r.aff[dir] != null; out.textContent = set ? `${affWord(r.aff[dir])} (${r.aff[dir]})` : "정하지 않음 (AI에게 안 들어가요)"; };
    inp.oninput = () => { r.aff[dir] = Number(inp.value); show(); sync(); };
    show(); return h("div", { class: "rel-bar" }, h("span", { class: "small" }, A, " → ", B), inp, out, h("button", { type: "button", class: "b flat small", onclick: () => { delete r.aff[dir]; inp.value = 50; show(); sync(); } }, "지우기")); };
  const call = (dir, A, B) => h("label", { class: "f" }, h("span", {}, A, "이(가) ", B, "을(를) 부르는 호칭"), h("input", { value: r.call[dir] ?? "", placeholder: "예: 오빠 / 선배님 / 이름만", oninput: (e) => { r.call[dir] = e.target.value; sync(); } }));
  const area = (key, label, hint) => h("label", { class: "f" }, h("span", {}, label), h("textarea", { value: r[key] ?? "", rows: 3, placeholder: hint, spellcheck: false, oninput: (e) => { r[key] = e.target.value; sync(); } }));
  paintChips(); redrawNames(); paint();
  return h("div", { class: "rp rel" },
    h("p", { class: "mu small" }, "두 인물 사이의 관계예요. 이 노드는 따로 들어가지 않고, 두 인물 로어북 안에 각자 시점으로 합쳐져요(인물이 켜질 때 같이)."),
    card("누구와 누구", null, h("div", { class: "row tight" }, pick("a"), h("span", { class: "mu" }, "↔"), pick("b"))),
    card("관계 종류", "고르거나 직접 써요", chips, typeIn),
    card("마음 (호감)", "서로 다를 수 있어요", bar("ab", nA, nB), bar("ba", nB2, nA2)),
    card("호칭", null, call("ab", h("b", {}, nm(who("a")) || "첫째"), h("b", {}, nm(who("b")) || "둘째")), call("ba", h("b", {}, nm(who("b")) || "둘째"), h("b", {}, nm(who("a")) || "첫째"))),
    card("사건·메모", null, area("events", "둘 사이에 있었던 일", "예: 어릴 적 같은 마을에서 자람. 3년 전 크게 싸우고 연락이 끊김"), area("note", "그 밖에", "예: 둘 다 서로 좋아하는 걸 숨기고 있다")),
    h("div", { class: "autoprev" }, h("small", { class: "mu" }, "↓ 두 인물 덩어리에 각각 들어가는 글"), live));
}

// ---- 숨은 속성 (붙은 노드·관계 노드) ----
export function hideCard(x, person, dirty) {
  const c0 = hideOf(x), st = { on: !!c0, v: c0?.v ?? "aff", op: c0?.op ?? ">=", val: c0?.val ?? "50" };
  const aff = personAff(person), info = h("small", { class: "mu" });
  const save = () => { if (st.on && String(st.v).trim()) (x.extentions ??= {}).da_hide = { v: String(st.v).trim(), op: st.op, val: String(st.val).trim() }; else delete x.extentions?.da_hide; info.textContent = st.on ? `${hideLabel(hideOf(x), person)}일 때만 들어가요${st.v === "aff" && !aff ? " — 이 인물은 호감도가 꺼져 있어 늘 들어가요" : ""}` : "늘 들어가요"; body.hidden = !st.on; dirty(); };
  const varIn = h("input", { value: st.v === "aff" ? "" : st.v, placeholder: "변수 이름 (예: 신뢰도)", hidden: st.v === "aff", "aria-label": "변수 이름", oninput: (e) => { st.v = e.target.value; save(); } });
  const src = h("select", { "aria-label": "무엇을 볼지", onchange: (e) => { st.v = e.target.value === "aff" ? "aff" : varIn.value; varIn.hidden = e.target.value === "aff"; save(); } }, h("option", { value: "aff", selected: st.v === "aff" }, `${nm(person) || "인물"} 호감도${aff ? ` ($${aff.var})` : ""}`), h("option", { value: "var", selected: st.v !== "aff" }, "다른 변수"));
  const body = h("div", { class: "row tight", hidden: !st.on }, src, varIn, h("select", { "aria-label": "비교", onchange: (e) => { st.op = e.target.value; save(); } }, ...HIDE_OPS.map(([o, t]) => h("option", { value: o, selected: o === st.op }, t))), h("input", { value: st.val, size: 5, "aria-label": "값", oninput: (e) => { st.val = e.target.value; save(); } }));
  const ck = h("label", { class: "ck" }, h("input", { type: "checkbox", checked: st.on, onchange: (e) => { st.on = e.target.checked; save(); } }), "조건이 맞을 때만 보이기 (숨은 속성)");
  info.textContent = st.on ? `${hideLabel(c0, person)}일 때만 들어가요` : "늘 들어가요";
  return card("숨은 속성", "비밀·과거·진짜 정체처럼 나중에 풀리는 설정", ck, body, info);
}

// ---- 인물 현재 위치 ----
export function whereCard(x, lore, dirty) {
  const regs = regionsOf(lore), out = h("pre", { class: "autoblk", "aria-label": "위치 글" });
  const paint = () => { out.textContent = whereText(x, lore) || "(지역을 고르면 그 지역의 기후·지형·분위기가 짧게 붙어요)"; };
  const inner = () => { let f = (lore ?? []).find((e) => folderIdOf(e) === parentOf(x)), g = 0; while (f && g++ < 50) { if (f.extentions?.da_folder?.kind === "region") return f; f = (lore ?? []).find((e) => folderIdOf(e) === parentOf(f)); } return null; };
  const auto = inner();
  const sel = h("select", { "aria-label": "현재 위치", onchange: (e) => { const v = e.target.value; if (v === "") delete x.extentions.da_at; else x.extentions.da_at = v; paint(); dirty(); } },
    h("option", { value: "" }, auto ? `들어 있는 지역 (${nm(auto)})` : "정하지 않음"), ...regs.map((f) => h("option", { value: folderIdOf(f), selected: folderIdOf(f) === x.extentions?.da_at }, nm(f) || "지역")));
  paint();
  if (!regs.length) return card("현재 위치", "지역 그룹이 아직 없어요. 지도에서 우클릭 → '지역 그룹 만들기'로 만들면 여기서 고를 수 있어요");
  return card("현재 위치", "고른 지역의 기후·분위기가 이 인물 덩어리에 짧게 붙어요", line("지역", sel), out);
}
export { whereOf };
