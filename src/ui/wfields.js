// 세계관 노드 칸: 노드 틀의 칸 줄("라벨|종류:인자~예시:")을 칸으로 나눠 따로 적게 한다.
// 값은 항목의 extentions.da_wfields = { 라벨: 값 } 에 두고, 프롬프트 끝에 {{// dusk-fields}} … {{// /dusk-fields}} 글로 자동으로 넣는다(빈 칸은 안 넣음).
// 칸 종류: text(기본) · pick(하나 고르기) · multi(여러 개) · bar(막대, 낮은 끝~높은 끝) · stars(별 1~5) · tier(등급 단계) · num(숫자+단위) · tags(쉼표 태그)
// 도우미: 예시 칩(눌러서 넣기), 🎲(고르는 칸 무작위), 채운 칸 진행도, 붙는 글 길이.
// 예전 방식(본문에 "직업 이름:\n하루 일과:" 줄을 적어 둔 노드)은 처음 열 때 값을 칸으로 옮긴다.
import { h } from "./lib.js";
import { templateOf } from "./worlds.js";

const OVERVIEW = ["세계 이름", "한 줄 소개~마법이 사라져 가는 대륙/좀비가 퍼진 지 3년 된 서울", "분위기·톤|multi:밝음,잔잔함,진지함,어두움,코믹,긴장감,몽환적", "현실감|bar:동화 같음,냉혹한 현실", "주인공이 놓인 상황", "이 세계에서 중요한 것"];
// 칸 줄 하나 → { label, type, args, ex }
export function parseSpec(line) {
  let s = String(line ?? "").trim().replace(/:$/, ""), ex = [];
  const t = s.indexOf("~"); if (t >= 0) { ex = s.slice(t + 1).split("/").map((x) => x.trim()).filter(Boolean); s = s.slice(0, t); }
  const b = s.indexOf("|"); if (b < 0) return { label: s.trim(), type: "text", args: [], ex };
  const label = s.slice(0, b).trim(), rest = s.slice(b + 1), c = rest.indexOf(":"), type = (c < 0 ? rest : rest.slice(0, c)).trim(), args = c < 0 ? [] : rest.slice(c + 1).split(",").map((x) => x.trim()).filter(Boolean);
  return { label, type, args, ex };
}
// 이 항목의 칸 정의들 (세계관 노드가 아니거나 칸이 없으면 [])
export function specsOf(e) {
  const ref = String(e?.extentions?.da_wnode ?? ""); if (!ref) return [];
  if (ref.endsWith(".overview")) return OVERVIEW.map(parseSpec);
  const t = templateOf(ref); if (!t) return [];
  return String(t.body ?? "").split("\n").map((l) => l.trim()).filter((l) => /:$/.test(l)).map(parseSpec);
}
export const fieldsOf = (e) => specsOf(e).map((x) => x.label);
export const hasFields = (e) => specsOf(e).length > 0;
export const titleOf = (e) => { const ref = String(e?.extentions?.da_wnode ?? ""); return ref.endsWith(".overview") ? "세계관 개요" : templateOf(ref)?.name ?? ""; };

// 막대 값(0~100) → 말: 아주 낮은 끝 / 낮은 끝 쪽 / 중간 / 높은 끝 쪽 / 아주 높은 끝
export function barWord(n, lo, hi) { n = Number(n); if (!Number.isFinite(n)) return ""; return n <= 15 ? `아주 ${lo}` : n <= 40 ? `${lo} 쪽` : n < 60 ? "중간" : n < 85 ? `${hi} 쪽` : `아주 ${hi}`; }
const v = (s) => String(s ?? "").trim();
export function isFilled(spec, val) { if (val == null) return false; if (Array.isArray(val)) return val.length > 0; if (spec.type === "bar" || spec.type === "stars") return String(val) !== "" && Number.isFinite(Number(val)); return v(val) !== ""; }
// 칸 값 → AI에게 들어갈 글
export function valueText(spec, val) {
  if (!isFilled(spec, val)) return "";
  switch (spec.type) {
    case "multi": case "tags": return (Array.isArray(val) ? val : String(val).split(",")).map(v).filter(Boolean).join(", ");
    case "bar": return `${barWord(val, spec.args[0] ?? "낮음", spec.args[1] ?? "높음")} (${spec.args[0] ?? "낮음"}~${spec.args[1] ?? "높음"} 중 ${Math.round(Number(val))})`;
    case "stars": return `${"★".repeat(Number(val))}${"☆".repeat(5 - Number(val))} (5단계 중 ${Number(val)})`;
    case "tier": return spec.args.length ? `${v(val)} (${spec.args[0]}→${spec.args.at(-1)} 중)` : v(val);
    case "num": return `${v(val)}${spec.args[0] ?? ""}`;
    default: return v(val).replace(/\n+/g, " / ");
  }
}

const OPEN = "{{// dusk-fields}}", CLOSE = "{{// /dusk-fields}}";
const RE = /\n*\{\{\/\/ dusk-fields\}\}[\s\S]*?\{\{\/\/ \/dusk-fields\}\}\n*/g;
export const stripFields = (t) => String(t ?? "").replace(RE, "\n").replace(/^\n+|\n+$/g, "");
// fields: 라벨 배열 또는 칸 정의 배열
const asSpecs = (fields) => (fields ?? []).map((f) => (typeof f === "string" ? { label: f, type: "text", args: [], ex: [] } : f));
export function fieldsBlock(title, name, fields, vals) {
  const lines = asSpecs(fields).map((s) => { const t = valueText(s, vals?.[s.label]); return t ? `${s.label}: ${t}` : ""; }).filter(Boolean);
  if (!lines.length) return "";
  return `${OPEN}\n[${title}${name ? " — " + name : ""}]\n${lines.join("\n")}\n${CLOSE}`;
}
export const withFields = (text, title, name, fields, vals) => { const b = fieldsBlock(title, name, fields, vals), t = stripFields(text); return b ? (t ? t + "\n\n" + b : b) : t; };

// 예전 본문 → 칸: "칸 이름: 값" 줄(그 아래 이어지는 줄 포함)을 칸 값으로 옮기고, 나머지 글은 그대로 둔다
export function splitLegacy(text, fields) {
  const set = new Set(fields), vals = {}, rest = []; let cur = null;
  for (const line of String(text ?? "").split("\n")) {
    const m = /^\s*([^:\n]{1,40}?)\s*:\s*(.*)$/.exec(line);
    if (m && set.has(m[1].trim())) { cur = m[1].trim(); vals[cur] = m[2]; continue; }
    if (cur && line.trim() && !/^\s*\[/.test(line)) { vals[cur] = (vals[cur] ? vals[cur] + "\n" : "") + line; continue; }
    cur = null; rest.push(line);
  }
  for (const k of Object.keys(vals)) vals[k] = vals[k].trim();
  return { vals, rest: rest.join("\n").replace(/^\n+|\n+$/g, "") };
}
// 글로 적힌 값 → 칸 값 (예전 본문·AI가 쓴 "위험도: 4", "계열: 불, 물", "벌이: 70"). 못 읽으면 undefined
export function parseValue(s, text) {
  const t = v(text); if (!t) return undefined; const num = Number((t.match(/-?\d+(\.\d+)?/) ?? [])[0]);
  switch (s.type) {
    case "pick": case "tier": return s.args.find((a) => a === t) ?? s.args.find((a) => t.startsWith(a)) ?? s.args.find((a) => t.includes(a));
    case "multi": { const got = s.args.filter((a) => t.split(/[,，、/·]\s*|\s+/).includes(a) || t.includes(a)); return got.length ? got : undefined; }
    case "tags": return t.split(/[,，、]/).map(v).filter(Boolean);
    case "stars": { const st = (t.match(/★/g) ?? []).length; const n = st || num; return n >= 1 && n <= 5 ? Math.round(n) : undefined; }
    case "bar": { if (Number.isFinite(num) && num >= 0 && num <= 100) return Math.round(num); const bare = (x) => String(x ?? "").replace(/^아주\s*/, ""), lo = bare(s.args[0]), hi = bare(s.args[1]), very = /아주|매우|극/.test(t); if (hi && t.includes(hi)) return very ? 95 : 75; if (lo && t.includes(lo)) return very ? 5 : 25; if (/중간|보통/.test(t)) return 50; return undefined; }
    case "num": return Number.isFinite(num) ? String(num) : undefined;
    default: return t;
  }
}
// 칸 값이 아직 없으면 본문에서 옮긴다 → 바뀌었으면 true. view: { content } (사람이 쓴 글이 보이는 쪽)
// 고르는 칸(막대·별·고르기)은 글을 읽어 값으로 바꾼다. 못 읽은 값은 "칸 이름: 값" 줄로 본문에 남긴다
export function migrateFields(e, view, name) {
  const specs = specsOf(e); if (!specs.length || e.extentions.da_wfields) return false;
  const own = stripFields(view.content), { vals, rest } = splitLegacy(own, specs.map((s) => s.label)), out = {}, keep = [];
  for (const s of specs) { if (!v(vals[s.label])) continue; const x = parseValue(s, vals[s.label]); if (x !== undefined && !(Array.isArray(x) && !x.length)) out[s.label] = x; else keep.push(`${s.label}: ${v(vals[s.label])}`); } // 못 읽은 값은 버리지 않고 본문에 남긴다
  e.extentions.da_wfields = out;
  view.content = withFields([rest, ...keep].filter(Boolean).join("\n"), titleOf(e), name, specs, e.extentions.da_wfields);
  return true;
}
// 프롬프트 칸에는 사람이 쓴 글만, 저장할 때 칸 글을 붙인다
export const fieldsPromptView = (e, view, nameOf) => ({ get content() { return stripFields(view.content); }, set content(t) { view.content = withFields(t, titleOf(e), nameOf(), specsOf(e), e.extentions?.da_wfields); } });

const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const CHOICE = ["pick", "multi", "bar", "stars", "tier"];
// 무작위: 고르는 칸은 그 안에서, 글 칸은 예시가 있으면 예시 중 하나
export function randomValue(s) {
  switch (s.type) {
    case "pick": case "tier": return s.args.length ? pickOne(s.args) : undefined;
    case "multi": { if (!s.args.length) return undefined; const n = 1 + Math.floor(Math.random() * Math.min(3, s.args.length)); return [...s.args].sort(() => Math.random() - 0.5).slice(0, n).sort((a, b) => s.args.indexOf(a) - s.args.indexOf(b)); }
    case "bar": return Math.round(Math.random() * 20) * 5;
    case "stars": return 1 + Math.floor(Math.random() * 5);
    default: return s.ex.length ? pickOne(s.ex) : undefined;
  }
}

export function fieldsPanel(e, view, dirty, { nameOf = () => "", onChange } = {}) {
  const specs = specsOf(e), vals = (e.extentions.da_wfields ??= {}), title = titleOf(e);
  const prog = h("span", { class: "wf-prog" }), size = h("small", { class: "mu wf-size" });
  const paintHead = () => { const n = specs.filter((s) => isFilled(s, vals[s.label])).length; prog.replaceChildren(h("i", { style: `width:${Math.round((n / specs.length) * 100)}%` })); prog.title = `${specs.length}칸 중 ${n}칸 적음`; prog.setAttribute("aria-label", prog.title); size.textContent = `${n}/${specs.length}칸 · 붙는 글 ${fieldsBlock(title, nameOf(), specs, vals).length}자`; };
  const sync = () => { view.content = withFields(stripFields(view.content), title, nameOf(), specs, vals); dirty(); paintHead(); onChange?.(); };
  const set = (k, x) => { if (x == null || (Array.isArray(x) && !x.length) || (typeof x === "string" && !x.trim())) delete vals[k]; else vals[k] = x; sync(); };
  const short = (s) => /이름|언제|어디|누구|크기|시대|모델|가주|장문인|부원/.test(s.label) && !s.ex.length;
  const rows = specs.map((s) => {
    const body = h("div", { class: "wf-in" }), paint = () => body.replaceChildren(widget(s));
    const dice = CHOICE.includes(s.type) || s.ex.length ? h("button", { type: "button", class: "wf-dice", title: "무작위로 채우기", "aria-label": s.label + " 무작위", onclick: () => { const x = randomValue(s); if (x !== undefined) { set(s.label, x); paint(); } } }, "🎲") : null;
    const clear = h("button", { type: "button", class: "wf-x", title: "비우기", "aria-label": s.label + " 비우기", onclick: () => { set(s.label, null); paint(); } }, "×");
    function widget(s) {
      const cur = vals[s.label];
      if (s.type === "pick" || s.type === "tier") { const at = s.args.indexOf(cur); return h("div", { class: "sp-chips wf-chips" + (s.type === "tier" ? " tier" : ""), role: "radiogroup", "aria-label": s.label }, s.args.map((a, i) => h("button", { type: "button", role: "radio", "aria-checked": String(cur === a), class: [cur === a ? "on" : "", s.type === "tier" && at >= i && cur !== a ? "lit" : ""].filter(Boolean).join(" "), onclick: () => { set(s.label, cur === a ? null : a); paint(); } }, a))); }
      if (s.type === "multi") { const on = new Set(Array.isArray(cur) ? cur : []); return h("div", { class: "sp-chips wf-chips", "aria-label": s.label }, s.args.map((a) => h("button", { type: "button", "aria-pressed": String(on.has(a)), class: on.has(a) ? "on" : "", onclick: () => { on.has(a) ? on.delete(a) : on.add(a); set(s.label, s.args.filter((x) => on.has(x))); paint(); } }, a))); }
      if (s.type === "stars") { const n = Number(cur) || 0; return h("div", { class: "wf-stars", role: "radiogroup", "aria-label": s.label }, [1, 2, 3, 4, 5].map((i) => h("button", { type: "button", role: "radio", "aria-checked": String(n === i), "aria-label": `${i}점`, class: i <= n ? "on" : "", onclick: () => { set(s.label, n === i ? null : i); paint(); } }, i <= n ? "★" : "☆"))); }
      if (s.type === "bar") { const lo = s.args[0] ?? "낮음", hi = s.args[1] ?? "높음", has = isFilled(s, cur), n = has ? Number(cur) : 50;
        const word = h("small", { class: "wf-word" }, has ? barWord(n, lo, hi) : "정하지 않음 (끌어서 정해요)");
        const r = h("input", { type: "range", min: 0, max: 100, step: 5, value: n, class: "wf-range" + (has ? "" : " unset"), "aria-label": s.label, oninput: (ev) => { vals[s.label] = Number(ev.target.value); r.classList.remove("unset"); word.textContent = barWord(vals[s.label], lo, hi); sync(); } });
        return h("div", { class: "wf-bar" }, h("div", { class: "wf-ends" }, h("small", { class: "mu" }, lo), word, h("small", { class: "mu" }, hi)), r); }
      if (s.type === "num") return h("div", { class: "wf-num" }, h("input", { type: "number", value: cur ?? "", "aria-label": s.label, oninput: (ev) => set(s.label, ev.target.value) }), h("span", { class: "mu" }, s.args[0] ?? ""));
      if (s.type === "tags") { const list = Array.isArray(cur) ? cur : []; const inp = h("input", { placeholder: "적고 엔터", "aria-label": s.label + " 추가", onkeydown: (ev) => { if (ev.key === "Enter" && ev.target.value.trim()) { ev.preventDefault(); set(s.label, [...list, ...ev.target.value.split(",").map((x) => x.trim()).filter(Boolean)]); paint(); body.querySelector("input")?.focus(); } } });
        return h("div", { class: "wf-tags" }, ...list.map((t, i) => h("span", { class: "wf-tag" }, t, h("button", { type: "button", "aria-label": t + " 빼기", onclick: () => { set(s.label, list.filter((_, j) => j !== i)); paint(); } }, "×"))), inp); }
      const ta = h(short(s) ? "input" : "textarea", { value: cur ?? "", rows: short(s) ? null : 2, spellcheck: false, "aria-label": s.label, oninput: (ev) => set(s.label, ev.target.value) });
      return s.ex.length ? h("div", {}, ta, h("div", { class: "wf-ex" }, h("small", { class: "mu" }, "예:"), ...s.ex.map((x) => h("button", { type: "button", title: "눌러서 넣기", onclick: () => { const now = v(vals[s.label]); set(s.label, now ? now + ", " + x : x); paint(); } }, x)))) : ta;
    }
    paint();
    return h("div", { class: "wf-row t-" + s.type }, h("div", { class: "wf-l" }, h("span", {}, s.label), h("span", { class: "wf-tools" }, dice, clear)), body);
  });
  const rollAll = h("button", { type: "button", class: "b flat small", title: "고르는 칸 중 빈 칸만 무작위로 채워요 (글 칸은 그대로)", onclick: () => { for (const s of specs) if (CHOICE.includes(s.type) && !isFilled(s, vals[s.label])) { const x = randomValue(s); if (x !== undefined) vals[s.label] = x; } sync(); wrap.replaceWith(fieldsPanel(e, view, dirty, { nameOf, onChange })); } }, "🎲 빈 칸 무작위");
  paintHead();
  const wrap = h("section", { class: "rp-card wfields" }, h("header", { class: "wf-h" }, h("b", {}, title), prog, size, specs.some((s) => CHOICE.includes(s.type)) ? rollAll : null), h("p", { class: "mu small" }, "칸마다 따로 적거나 골라요. 적은 칸만 프롬프트 끝에 자동으로 붙어 AI에게 들어가요. 🎲 무작위 · × 비우기."), ...rows);
  return wrap;
}
