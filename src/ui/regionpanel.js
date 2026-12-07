// 지역 그룹 옆 칸: 위에 바로 고르기(규모·기후·계절·지형 칩, 기온·강수·위험도·인구·문명 막대), 아래에 나눠 적는 정보 칸.
// 고르거나 적으면 지역 설명 끝 자동 글이 바로 바뀐다(person 패널과 같은 방식).
import { h } from "./lib.js";
import { SCALES, CLIMATES, SEASONS, TERRAINS, GAUGES, INFO, ensureRegion, stripRegion, withRegion, gaugeWord } from "./region.js";

// 프롬프트 칸에는 사람이 쓴 글만 보이고, 저장할 때 자동 글을 붙인다
export const regionPromptView = (x, rv) => ({ get content() { return stripRegion(rv.content); }, set content(t) { rv.content = withRegion(t, regionName(x), x.extentions?.da_region); } });
export const regionName = (x) => String(x?.comment ?? "").replace(/^\[(소속|장소)\]\s*/, "").trim();

export function regionPanel(x, rv, dirty, opt = {}) {
  const r = ensureRegion(x); r.terrain ??= []; r.g ??= {}; r.info ??= {};
  const sync = () => { rv.content = withRegion(stripRegion(rv.content), regionName(x), r); dirty(); opt.onChange?.(); };
  const card = (title, sub, ...k) => h("section", { class: "rp-card" }, h("header", {}, h("b", {}, title), sub ? h("span", { class: "mu small" }, sub) : null), ...k);
  // 칩 하나 고르기(다시 누르면 뺌) / 여러 개 고르기
  const one = (key, list, label) => { const wrap = h("div", { class: "sp-chips", role: "radiogroup", "aria-label": label });
    const paint = () => wrap.replaceChildren(...list.map((t) => h("button", { type: "button", role: "radio", class: r[key] === t ? "on" : "", "aria-checked": String(r[key] === t), onclick: () => { r[key] = r[key] === t ? "" : t; paint(); sync(); } }, t)));
    paint(); return h("div", { class: "rp-line" }, h("span", { class: "mu small" }, label), wrap); };
  const many = (label) => { const wrap = h("div", { class: "sp-chips", "aria-label": label });
    const paint = () => wrap.replaceChildren(...TERRAINS.map((t) => { const on = r.terrain.includes(t); return h("button", { type: "button", class: on ? "on" : "", "aria-pressed": String(on), onclick: () => { r.terrain = on ? r.terrain.filter((y) => y !== t) : [...r.terrain, t]; paint(); sync(); } }, t); }));
    paint(); return h("div", { class: "rp-line" }, h("span", { class: "mu small" }, label), wrap); };
  const gauge = ([k, label, lo, hi]) => {
    const val = () => (Number.isFinite(r.g[k]) ? r.g[k] : 50);
    const fill = h("i"), dot = h("b"), num = h("small", { class: "pg-n" }), band = h("small", { class: "pg-band mu" });
    const track = h("div", { class: "pg-track", role: "slider", tabIndex: 0, "aria-label": label, "aria-valuemin": 0, "aria-valuemax": 100 }, h("u"), fill, dot);
    const paint = () => { const n = val(); fill.style.left = Math.min(n, 50) + "%"; fill.style.width = Math.abs(n - 50) + "%"; dot.style.left = n + "%"; num.textContent = Number.isFinite(r.g[k]) ? String(n) : "보통"; band.textContent = Number.isFinite(r.g[k]) ? gaugeWord(k, n) : "정하지 않음 (AI에게 안 들어가요)"; track.setAttribute("aria-valuenow", String(n)); track.setAttribute("aria-valuetext", `${n} · ${band.textContent}`); };
    const set = (n) => { r.g[k] = Math.max(0, Math.min(100, Math.round(n))); paint(); sync(); };
    const at = (e) => { const b = track.getBoundingClientRect(); set(((e.clientX - b.left) / b.width) * 100); };
    track.onpointerdown = (e) => { track.setPointerCapture(e.pointerId); track.focus(); at(e); track.onpointermove = at; };
    track.onpointerup = track.onpointercancel = () => { track.onpointermove = null; };
    track.onkeydown = (e) => { const d = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -1, ArrowUp: 1 }[e.key]; if (d) { e.preventDefault(); set(val() + d); } else if (e.key === "Home") set(0); else if (e.key === "End") set(100); else if (e.key === "Delete" || e.key === "Backspace") { delete r.g[k]; paint(); sync(); } };
    paint();
    return h("div", { class: "pgx" }, h("div", { class: "pg-l" }, h("small", { class: "mu" }, lo), h("span", {}, label, " ", num), h("small", { class: "mu" }, hi)), track, band);
  };
  const field = ([k, label, hint]) => h("label", { class: "f" }, h("span", {}, label), h("textarea", { value: r.info[k] ?? "", rows: k === "summary" ? 2 : 3, placeholder: hint, spellcheck: false, "aria-label": label, oninput: (e) => { r.info[k] = e.target.value; sync(); } }));

  return h("div", { class: "rp region" },
    h("p", { class: "mu small" }, "고르고 적은 것은 지역 설명 끝에 자동으로 붙어요. 안의 장소(하위 지역 포함)가 켜지면 같이 AI에게 들어가요. 빈 칸·정하지 않은 막대는 넣지 않아요."),
    card("바로 고르기", "누르면 고르고, 다시 누르면 빼요", one("scale", SCALES, "규모"), one("climate", CLIMATES, "기후"), one("season", SEASONS, "계절"), many("지형 (여러 개)")),
    h("section", { class: "rp-card pg-card" }, h("header", {}, h("b", {}, "환경"), h("span", { class: "mu small" }, "끌거나 ←→ 키로 움직여요(지우기 키로 정하지 않음). 가운데는 보통이라 AI에게 안 들어가요")), h("div", { class: "pg-grid" }, ...GAUGES.map(gauge))),
    card("지역 정보", "칸마다 나눠 적어요", ...INFO.map(field)));
}
