// 페르소나 작업 화면 — 늘 SOP 양식(sop.js)으로 쓴다. 칸 ↔ 페르소나 글이 서로 맞춰진다.
//   예전 빌더 양식으로 쓴 글은 열 때 SOP 칸으로 옮긴다(adoptSop). 원래 글은 p.da_formless·p.da_old에 남는다.
//   AI는 아래 입력줄(personaDock) 하나로: 초안 · 빈 칸 채우기 · 말로 고치기 · 검토(OOC 1) → 고른 것만 수정(OOC 2)
import { h, ic, B, I, toast, grow, fail } from "./lib.js";
import { axisGauge } from "./personpanel.js";
import { AXES, AXIS_LABEL } from "./person.js";
import { peopleAxisBandDescription } from "./axesdef.js";
import { DEFAULT_TEMPLATE, parseTemplate, compose, readValues, fieldKey } from "../../vendor/atelier/src/data/personabuilder.js";
import { TEND_SEC, readTend, NO_NAME, titleTyped, SOP_SECS, ADULT_SEC, GENITALS, READING_NOTE, CATS, isAdultKey, readSop, writeSop, isOldForm, moveOld, looksMinor, knownAdult, strictAdult, draftPrompt, editPrompt, reviewPrompt, revisePrompt, readReport } from "./sop.js";

import { isKo, translateAuto, TR_KEY, trOn, shown } from "./gtrans.js";
import { hl, reviewText } from "./keyword.js";
export { trOn, shown };

// 자동번역(구글, 보기용): 영어 칸 아래엔 한국어, 한국어 칸 아래엔 영어와 ‘영어로 넣기’. 저장되는 글은 안 바뀐다
export const trButton = (redraw) => h("button", { type: "button", class: "b flat pa-trb", title: "칸 아래에 번역을 보여 줘요. 켜 두면 칸의 글을 구글 번역으로 보내요", "aria-pressed": String(trOn()), onclick: () => { localStorage.setItem(TR_KEY, trOn() ? "0" : "1"); redraw(); } }, "자동번역");
// 칸 아래 번역 줄 → { el, go(즉시) }
function trLine(get, put) {
  const el = h("div", { class: "pa-tr", hidden: true }); let tm, turn = 0;
  const run = async () => { const me = ++turn, v = str(get()); if (!trOn() || !v) { el.hidden = true; return; } const r = await translateAuto(v); if (me !== turn) return;
    if (r === null) { el.hidden = false; el.replaceChildren(h("span", {}, "지금은 번역하지 못했어요."), h("button", { type: "button", onclick: () => run() }, "다시")); return; } if (!r || r === v) { el.hidden = true; return; }
    el.hidden = false; el.replaceChildren(...[h("span", { lang: isKo(v) ? "en" : "ko" }, ...hl(r)), isKo(v) ? h("button", { type: "button", onclick: (e) => { e.preventDefault(); put(r); } }, "영어로 넣기") : null].filter(Boolean)); };
  return { el, go: (now) => { clearTimeout(tm); if (now) run(); else tm = setTimeout(run, 700); } };
}

export const newPersona = (v4, name) => ({ name: name || NO_NAME, icon: "", personaPrompt: "", id: v4(), largePortrait: false });
const AGE = fieldKey("Basic Information", "Age / Gender"), TEND = "Tendencies", CORE = "Core Identity", TK = fieldKey(CORE, TEND), str = (v) => String(v ?? "").trim();
const withTend = (s) => ({ ...s, fields: [...s.fields, { label: TEND, ko: "성향", hint: "" }] });
const ALL = SOP_SECS.map((s) => s.title === CORE ? withTend(s) : s);
const tendText = (axes) => AXES.filter((a) => Number.isFinite(axes[a]) && !(axes[a] > 40 && axes[a] <= 60)).map((a) => `${AXIS_LABEL[a]} — ${peopleAxisBandDescription(a, axes[a])}`).join("; ");

// 페르소나 데이터: 섹션(+핵심 정체성 끝 ‘성향’ 줄), 칸 값, 꺼 둔 섹션. 꺼 둔 섹션은 글에서 빠지고 값은 p.da_hold에 남는다
export function personaModel(p) {
  const off = p.da_off ?? {}, prompt = String(p.personaPrompt ?? ""), got = readSop(prompt, ALL), vals = { ...got.vals, ...(p.da_hold ?? {}) };
  const keysOf = (s) => s.fields.filter((f) => f.label !== TEND).map((f) => fieldKey(s.title, f.label));
  // 성인 항목은 나이 칸이 18살 이상일 때(또는 이미 적혀 있을 때)만 나온다. 18살 미만으로 읽히면 늘 막는다
  const adultOn = () => !looksMinor(vals) && (knownAdult(vals) || Object.keys(vals).some((k) => isAdultKey(k) && str(vals[k])));
  const cut = (yes) => yes ? ALL : ALL.filter((s) => s.title !== ADULT_SEC).map((s) => s.title === "Appearance" ? { ...s, fields: s.fields.filter((f) => fieldKey(s.title, f.label) !== GENITALS) } : s);
  const m = { p, secs: cut(adultOn()), tk: TK, off, vals, keysOf, adultOn, lossy: got.lost > 0, filled: (k) => !!str(vals[k]),
    read: (t) => readSop(t, ALL).vals,
    text: () => writeSop(cut(adultOn()), vals, off, READING_NOTE),
    // 글로 다시 쓰고, 꺼 둔 섹션·막힌 성인 항목 값은 따로 보관
    save: () => { p.personaPrompt = m.text(); const keep = {}, blocked = !adultOn(); for (const s of ALL) for (const f of s.fields) { const k = fieldKey(s.title, f.label); if ((off[s.title] || (blocked && isAdultKey(k))) && str(vals[k])) keep[k] = vals[k]; } if (Object.keys(keep).length) p.da_hold = keep; else delete p.da_hold; if (Object.keys(off).length) p.da_off = off; else delete p.da_off; },
    setOff: (title, on) => { if (on) off[title] = true; else delete off[title]; m.save(); },
    // AI에게 성적 항목을 맡겨도 되나: 성인인 게 분명하고 그 섹션을 끄지 않았을 때만
    aiAdult: (concept = "") => !off[ADULT_SEC] && !looksMinor(vals, concept) && knownAdult(vals, concept),
    aiSecs: (adult) => cut(adult).filter((s) => !off[s.title]).map((s) => ({ ...s, fields: s.fields.filter((f) => f.label !== TEND) })),
  };
  m.ps = m.secs.find((s) => s.title === CORE);
  return m;
}
// 예전 양식 → SOP. 양식에 없던 글이 섞여 있으면 저절로 옮기지 않고(false) 화면에서 고르게 한다
const oldSecs = () => parseTemplate(DEFAULT_TEMPLATE).map((s) => s.title === "Personality" ? withTend(s) : s);
const bare = (t) => String(t ?? "").replace(/^#{2,4}\s+Reference Rules[^\n]*\n[\s\S]*?(?=^#{2,4}\s|$(?![\s\S]))/m, "").replace(/\s+/g, " ").trim();
export function adoptSop(p, force) {
  delete p.da_template; if (!isOldForm(p)) return false;
  const secs = oldSecs(), text = String(p.personaPrompt ?? ""), on = readValues(secs, text); if (!force && bare(compose(secs, on, {})) !== bare(text)) return false;
  p.da_formless = text; p.da_old = { da_hold: p.da_hold, da_off: p.da_off };
  const a = moveOld(on), b = moveOld(p.da_hold ?? {}), used = new Set(Object.keys(a).map((k) => k.split("::")[0])), off = {};
  for (const k of Object.keys(b)) { const t = k.split("::")[0]; if (used.has(t)) delete b[k]; else off[t] = true; }   // 꺼 뒀던 글이 다시 켜지지 않게
  p.personaPrompt = ""; delete p.da_hold; p.da_off = off; const N = personaModel(p); Object.assign(N.vals, a, b); N.save(); return true;
}
const KEEP = ["personaPrompt", "da_axes", "da_hold", "da_off"];   // 되돌리기에 담는 것(한 번 앞까지)
const stash = (p) => { p.da_prev = Object.fromEntries(KEEP.filter((k) => p[k] !== undefined).map((k) => [k, JSON.parse(JSON.stringify(p[k]))])); };
const unstash = (p) => { const v = p.da_prev; if (!v) return; delete p.da_prev; for (const k of KEEP) if (k in v) p[k] = v[k]; else delete p[k]; };

// ctx: { p, dirty, redraw, avatar(el), pickImage(), testing, setTesting(on), ai(messages) → 글, only?: "head"|"__tend"|섹션 제목, onChange?() }
export function personaEl(ctx) {
  const p = ctx.p, M = personaModel(p), { secs, keysOf, filled, vals, lossy } = M, axes = (p.da_axes ??= {});
  const raw = h("textarea", { class: "code pa-raw", rows: 10, value: p.personaPrompt ?? "", spellcheck: false, "aria-label": "페르소나 전체 글" });
  const counters = [], meter = h("i"), mtxt = h("small", { class: "mu" }), inputs = new Map(), lines = new Map();
  const count = () => { let n = 0, m = 0; for (const s of secs) { const ks = keysOf(s); n += ks.filter(filled).length; m += ks.length; } for (const [s, el] of counters) { const ks = keysOf(s), f = ks.filter(filled).length; el.textContent = `${f}/${ks.length}`; el.classList.toggle("full", f === ks.length); } meter.style.width = (m ? (n / m) * 100 : 0) + "%"; mtxt.textContent = `채운 칸 ${n}/${m}`; };
  const sync = () => { M.save(); raw.value = p.personaPrompt; ctx.dirty(); count(); ctx.onChange?.(); };
  raw.oninput = () => { p.personaPrompt = raw.value; const nv = { ...M.read(raw.value), ...(p.da_hold ?? {}) }; for (const k of Object.keys(vals)) delete vals[k]; Object.assign(vals, nv); for (const [k, el] of inputs) { el.value = vals[k] ?? ""; lines.get(k)?.go(); } ctx.dirty(); count(); ctx.onChange?.(); };
  // 나이를 고쳐 성인 항목이 나오거나 막히면, 또는 양식에 맞게 되거나 어긋나면 다시 그린다
  const adult0 = M.adultOn(), recheck = () => { const N = personaModel(p); if (N.adultOn() !== adult0 || N.lossy !== lossy) ctx.redraw(); }; raw.onchange = recheck;
  const field = (sec, f) => { const k = fieldKey(sec.title, f.label), el = h(f.area ? "textarea" : "input", { value: vals[k] ?? "", placeholder: f.hint, rows: f.area ? 2 : null, "aria-label": f.ko, title: `${f.label}: ${f.guide}`, oninput: (e) => { vals[k] = e.target.value; sync(); tr.go(); }, onchange: sec.title === "Basic Information" ? recheck : null }), tr = trLine(() => vals[k], (v) => { el.value = vals[k] = v; sync(); tr.go(true); }); inputs.set(k, el); lines.set(k, tr); tr.go(true); if (f.area) grow(el); return h("div", { class: "f" + (f.area ? " wide" : "") }, h("label", {}, h("span", {}, f.ko), el), tr.el); };
  const card = (s) => { const c = h("small", { class: "pa-cnt" }); counters.push([s, c]);
    return h("section", { class: "rp-card pa-card" + (M.off[s.title] ? " off" : "") }, h("header", {}, h("b", {}, ic(s.icon), s.ko, M.off[s.title] ? h("small", { class: "pa-offt" }, "꺼짐") : null, c), h("span", { class: "mu small" }, s.sub)), h("div", { class: "pa-fg" }, s.fields.filter((f) => f.label !== TEND).map((f) => field(s, f)))); };
  const gauges = () => h("section", { class: "rp-card pa-card wide" }, h("header", {}, h("b", {}, ic("spark"), "성향"), h("span", { class: "mu small" }, "가운데가 보통 · 끝으로 갈수록 뚜렷해요. 끌거나 ←→ 키로 움직여요(지우기 키로 보통). 뚜렷한 성향만 ‘핵심 정체성’ 끝에 한 줄로 들어가요")),
    h("div", { class: "pg-grid" }, ...AXES.map((a) => axisGauge(axes, a, () => { vals[TK] = tendText(axes); sync(); }))));
  const headEl = () => ctx.char ? h("div", { class: "pa-head" }, h("div", { class: "grow" }, h("b", { class: "name" }, p.name || "이름 없음"), h("p", { class: "mu" }, "이 인물의 SOP 시트예요. 적은 칸만 AI에게 들어가요. 이름·키·복장·{{user}}와의 관계는 인물 노드에서 고쳐요."), h("div", { class: "pa-meter" }, h("span", { class: "pa-bar" }, meter), mtxt))) : h("div", { class: "pa-head" }, h("button", { class: "pic big", "aria-label": "페르소나 그림 바꾸기", onclick: ctx.pickImage }, ctx.avatar),
    h("div", { class: "grow" }, h("input", { class: "name", value: p.name ?? "", "aria-label": "이름", placeholder: "이름", oninput: (e) => { titleTyped(p, e.target.value); ctx.dirty(); ctx.onChange?.(); } }),
      h("p", { class: "mu" }, "시험 대화에서 ‘나’로 쓰는 인물이에요. 아는 칸만 채우면 페르소나 글이 자동으로 만들어져요. 빈 칸은 넣지 않아요." + (adult0 ? "" : " 성인 항목은 나이 칸이 18살 이상일 때만 나와요.")),
      h("div", { class: "pa-meter" }, h("span", { class: "pa-bar" }, meter), mtxt),
      h("label", { class: "ck" }, h("input", { type: "checkbox", checked: ctx.testing, onchange: (e) => ctx.setTesting(e.target.checked) }), "이 페르소나로 시험하기")));
  const warnEl = () => !lossy ? null : h("div", { class: "pa-warn" }, h("p", {}, "지금 글에 SOP 양식과 다른 내용이 있어요. AI로 옮기면 글을 읽고 맞는 칸에 나눠 담아요. ‘맞는 것만 옮기기’는 양식에 없는 글을 빼요."),
    B("AI로 옮기기", () => docks.get(p.id)?.move(), "pri", "spark"), B("맞는 것만 옮기기", () => { stash(p); if (!adoptSop(p, true)) { p.da_formless = p.personaPrompt; M.save(); } ctx.dirty(); ctx.redraw(); }, "flat"));
  const rawEl = (open) => [h("details", { class: "pa-sec", open: !!open }, h("summary", {}, "전체 글 (직접 고치면 칸도 같이 바뀌어요)"), h("div", { class: "pa-body" }, raw)),
    str(p.da_formless) ? h("details", { class: "pa-sec" }, h("summary", {}, "SOP로 옮기기 전 글"), h("div", { class: "pa-body" }, h("textarea", { class: "code", rows: 8, readOnly: true, value: p.da_formless, "aria-label": "SOP로 옮기기 전 글" }))) : null];
  let el;
  if (ctx.only === "node") el = h("div", { class: "pa" }, lossy ? warnEl() : null, h("div", { class: "pa-meter" }, h("span", { class: "pa-bar" }, meter), mtxt), h("div", { class: "rp pa-cards" + (lossy ? " locked" : "") }, ...secs.map(card), gauges()), rawEl());
  else if (ctx.only === "head") el = h("div", { class: "pa" }, headEl(), warnEl(), rawEl(true));
  else if (ctx.only) { const s = secs.find((x) => x.title === ctx.only); el = h("div", { class: "pa pa-one" + (lossy ? " locked" : "") }, ctx.only === "__tend" ? gauges() : s ? card(s) : null); }
  else el = h("div", { class: "pa" }, headEl(), warnEl(), h("div", { class: "rp pa-cards" + (lossy ? " locked" : "") }, ...secs.map(card), gauges()), rawEl());
  count(); return el;
}

// 검토 항목 목록(고르기). on(): 고른 게 바뀔 때. on이 null이면 못 누른다
export function reviewRows(rv, on) {
  return h("div", { class: "pa-rvl" }, ...rv.items.map((x) => { const keep = x.cat === "KEEP", el = keep ? null : h("input", { type: "checkbox", checked: !!x.on, disabled: !on, "aria-label": `${x.n}번 고르기`, onchange: (e) => { x.on = e.target.checked; on?.(); } });
    return h(keep ? "div" : "label", { class: "pa-rvi" + (keep ? " keep" : "") }, el ?? h("span", {}), h("span", { class: "pa-rvc", "data-cat": x.cat }, CATS[x.cat] ?? "기타"), h("span", {}, h("b", {}, x.n + ". "), reviewText(x.text), rv.top.includes(x.n) ? h("small", { class: "pa-rvs" }, "효과 큼") : null)); }));
}

// ---- AI 입력줄 ---- 봇 화면의 아래 입력줄과 같은 모양. 화면을 다시 그려도 하던 말·결과가 남게 상태는 페르소나별로 둔다
const states = new Map(), docks = new Map();
// → { el, setScope(섹션 제목|null) }
export function personaDock(ctx) {
  const p = ctx.p; let S = states.get(p.id); if (!S) states.set(p.id, (S = { text: "", scope: null, busy: "", open: false, me: "", say: "", bad: false, diff: [] }));
  const root = h("div", { class: "dock pdock" });
  // 인물 노드(ctx.char): 노드에 적힌 글도 자료로 주고, 성인 여부는 그 인물의 나이로만 본다
  const own = () => str(ctx.material?.()), concept = () => [str(p.da_concept), own()].filter(Boolean).join("\n\n"), who = ctx.char ? { who: "char", world: ctx.world?.() ?? "" } : {}, adultOf = (M, c = "") => !ctx.char ? M.aiAdult(c) : !M.off[ADULT_SEC] && strictAdult(str(M.vals[AGE]) || str(ctx.age?.()), [own(), str(p.da_concept), c].join("\n"));
  const koOf = (k) => { const [t, l] = k.split("::"); if (t === TEND_SEC) return "성향 · " + AXIS_LABEL[l]; return SOP_SECS.find((s) => s.title === t)?.fields.find((f) => f.label === l)?.ko ?? l; };
  // 성향 막대: 전체를 고치거나 ‘성향’ 노드를 골랐을 때만 AI에게 맡긴다. free: 아직 안 정한 막대만(초안·빈 칸 채우기는 손으로 둔 막대를 안 건드린다)
  const tendFor = (M, free) => (S.scope && S.scope !== TEND_SEC) || M.off[CORE] ? [] : AXES.map((id) => ({ id, low: peopleAxisBandDescription(id, 0), high: peopleAxisBandDescription(id, 100), now: p.da_axes?.[id] })).filter((t) => !free || !Number.isFinite(t.now));
  const tendVals = (t, tend, named = (v) => v === null ? "" : String(v)) => Object.fromEntries(Object.entries(readTend(t, tend.map((x) => x.id))).map(([id, v]) => [fieldKey(TEND_SEC, id), named(v, id)]));
  const tendLive = (t, tend) => tendVals(t, tend, (v, id) => v === null ? "보통" : `${v} · ${peopleAxisBandDescription(id, v)}`);
  const scoped = (secs) => S.scope ? secs.filter((s) => s.title === S.scope) : secs;
  const empty = () => { const M = personaModel(p); return !Object.keys(M.vals).some((k) => k !== TK && M.filled(k)); };
  // 받는 중인 글: view(글) → 칸 값으로 읽어 지금 쓰는 칸을 보여 주고, 지도의 그 섹션을 깜빡인다. view가 없으면(검토) 글 끝부분
  let liveT; const onText = (t) => { if (!S.live) return; S.live.text = t; if (liveT) return; liveT = setTimeout(() => { liveT = null; docks.get(p.id)?.drawLive(); }, 90); };
  const ask = async (messages, view) => { S.live = { text: "", view }; const t = str(await ctx.ai(messages, { onText, job: S.job })); if (!t) throw new Error("AI가 빈 답을 보냈어요. 다시 해 보세요."); return t; };
  // 한 번에 하나씩. 끝나면 지금 화면에 떠 있는 입력줄을 고친다(기다리는 동안 화면이 다시 그려졌을 수 있다)
  const work = async (me, label, f) => {
    if (S.busy) throw new Error("AI가 아직 일하는 중이에요."); Object.assign(S, { busy: label, open: true, me, say: "", bad: false, diff: [], live: null, halted: false, job: {} }); (docks.get(p.id) ?? { paint }).paint(); let changed = false;
    try { changed = await f(); } catch (e) { console.error(e); S.say = String(e?.message ?? e); S.bad = true; S.halted = !!S.job?.halted || /^멈췄어요/.test(S.say); if (me && !S.text) S.text = me; } finally { S.busy = ""; S.live = null; document.querySelectorAll(".pm-s.live").forEach((n) => n.classList.remove("live")); const d = docks.get(p.id); if (d?.live()) { if (changed) d.redraw(); else d.paint(); } }
  };
  // 값 넣기: next의 키만 바꾼다(빈 값 = 지우기). 기다리는 동안 글이 바뀌었으면 넣지 않는다
  const apply = (next, at, what, clear) => {
    if (String(p.personaPrompt ?? "") !== at) throw new Error("기다리는 동안 글이 바뀌어서 넣지 않았어요. 다시 해 보세요.");
    stash(p); if (clear) { p.da_formless = at; p.personaPrompt = ""; }
    const N = personaModel(p), diff = [], axes = (p.da_axes ??= {}), say = (id, v) => Number.isFinite(v) ? `${v} · ${peopleAxisBandDescription(id, v)}` : ""; for (const [k, v] of Object.entries(next)) {
      if (k.startsWith(TEND_SEC + "::")) { const id = k.split("::")[1], a0 = axes[id], b0 = v === "" ? undefined : +v; if (a0 === b0) continue; diff.push([k, say(id, a0), say(id, b0)]); if (b0 === undefined) delete axes[id]; else axes[id] = b0; const t = tendText(axes); if (t) N.vals[TK] = t; else delete N.vals[TK]; continue; }
      const a = str(N.vals[k]), b = str(v); if (a === b) continue; diff.push([k, a, b]); if (b) N.vals[k] = b; else delete N.vals[k]; }
    if (!diff.length) { if (clear) unstash(p); else delete p.da_prev; throw new Error("AI 답에 바뀐 칸이 없어요. 조금 더 자세히 적어 보세요."); }
    N.save(); ctx.dirty(); S.diff = diff; S.say = what(diff); return true;
  };
  const tendOf = (M) => M.filled(TK) ? `Personality tendencies: ${M.vals[TK]}` : "";
  // 성인인 게 분명하지 않으면 받은 성적 칸도 버린다(초안이 정한 나이까지 본다)
  const safe = (got, M, adult, c) => Object.fromEntries(Object.entries(got).filter(([k]) => !isAdultKey(k) || (adult && !looksMinor({ ...M.vals, ...got }, c))));
  // 기본 성향: 보통(50)까지 모두 정해 둔다. AI가 빠뜨린 막대가 있으면 그것만 한 번 더 묻는다(그래도 안 오면 적힌 것만)
  const baseTend = async (raw, tend, o) => {
    const num = (t) => Object.fromEntries(Object.entries(tendVals(t, tend)).filter(([, v]) => v !== "")), got = num(raw), left = tend.filter((t) => !(fieldKey(TEND_SEC, t.id) in got)); if (!left.length) return got;
    try { return { ...num(await ask(draftPrompt({ ...who, ...o, tend: left }), (t) => tendLive(t, left))), ...got }; } catch (e) { if (S.job?.halted || /^멈췄어요/.test(String(e?.message))) throw e; console.error(e); return got; }
  };
  const draft = async (text, from = "") => {   // 초안·빈 칸 채우기. from: 양식과 다른 글을 통째로 자료로
    const M = personaModel(p), at = String(p.personaPrompt ?? ""), src = [text, text === p.da_concept ? own() : concept(), from].filter(Boolean).join("\n\n"), adult = adultOf(M, src), secs = scoped(M.aiSecs(adult)), all = M.aiSecs(adult), base = from ? {} : M.vals, tend = tendFor(M, true);
    if (!secs.length && !tend.length) throw new Error(S.scope === TEND_SEC && !M.off[CORE] ? "성향 막대가 이미 다 정해져 있어요. 바꾸려면 말로 적어 주세요." : "꺼 둔 섹션이에요. 지도의 스위치로 켜 주세요.");
    const raw = await ask(draftPrompt({ ...who, tend, secs, all, vals: base, concept: [src, tendOf(M)].filter(Boolean).join("\n"), adult }), (t) => ({ ...safe(readSop(t, secs).vals, M, adult, src), ...tendLive(t, tend) })), sheet = safe(readSop(raw, secs).vals, M, adult, src), got = { ...sheet, ...await baseTend(raw, tend, { secs: [], all, vals: { ...base, ...sheet }, concept: src, adult }) };
    if (text && !from) p.da_concept = text;
    return apply(Object.fromEntries(Object.entries(got).filter(([k]) => from || !M.filled(k))), at, (d) => { const n = d.filter(([k]) => k.startsWith(TEND_SEC)).length; return [d.length - n ? `${d.length - n}칸을 채웠어요.` : "", n ? `성향 ${n}개를 정했어요.` : "", "적어 둔 것은 안 건드렸어요."].filter(Boolean).join(" "); }, !!from);
  };
  const edit = async (text) => {   // 말로 고치기: 바꿀 칸만 받는다
    const M = personaModel(p), at = p.personaPrompt, adult = adultOf(M, text), secs = scoped(M.aiSecs(adult)), tend = tendFor(M); if (!secs.length && !tend.length) throw new Error("꺼 둔 섹션이에요. 지도의 스위치로 켜 주세요.");
    const none = tend.length && !tend.some((t) => Number.isFinite(t.now));   // 막대를 정한 적이 없으면 바꾸면서 기본 성향도 만든다
    const raw = await ask(editPrompt({ ...who, tend, base: !!none, secs, all: M.aiSecs(adult), vals: M.vals, request: text, concept: [concept(), tendOf(M)].filter(Boolean).join("\n"), adult }), (t) => ({ ...safe(readSop(t, secs).vals, M, adult, text), ...tendLive(t, tend) })), sheet = readSop(raw, secs).vals, got = { ...sheet, ...(none ? await baseTend(raw, tend, { secs: [], all: M.aiSecs(adult), vals: { ...M.vals, ...sheet }, concept: [concept(), text].filter(Boolean).join("\n\n"), adult }) : tendVals(raw, tend)) };
    for (const k of Object.keys(got)) if (/^[([]?\s*(remove|empty|delete)d?\s*[)\]]?$/i.test(got[k])) got[k] = "";
    return apply(safe(got, M, adult, text), at, (d) => `${d.length}곳을 고쳤어요.`);
  };
  const sheetOf = (M) => writeSop(M.aiSecs(adultOf(M)), M.vals, {}, "");   // Reading Note·성향 줄은 앱이 맡으므로 검토에서 뺀다
  const review = async () => { const M = personaModel(p), at = p.personaPrompt, report = await ask(reviewPrompt({ ...who, sheet: sheetOf(M), concept: concept() })), r = readReport(report);
    p.da_review = { report, items: r.items.filter((x) => !x.note), top: r.top, at }; ctx.dirty(); return false; };
  const fix = async (picked, notes) => {
    const M = personaModel(p), at = p.personaPrompt, adult = adultOf(M), secs = M.aiSecs(adult), keys = secs.flatMap((s) => s.fields.map((f) => fieldKey(s.title, f.label)));
    const next = readSop(await ask(revisePrompt({ ...who, sheet: sheetOf(M), concept: concept(), report: p.da_review.report, picked, notes, adult }), (t) => safe(readSop(t, secs).vals, M, adult)), secs).vals, had = keys.filter(M.filled), gone = had.filter((k) => !next[k]);
    // 답이 중간에 끊기면 뒤쪽 칸이 통째로 사라진다 → 절반 넘게 없거나 핵심 전제가 없으면 넣지 않는다
    if (gone.length * 2 > had.length || gone.some((k) => k.endsWith("::Core Premise"))) throw new Error("AI 답이 중간에 끊긴 것 같아서 넣지 않았어요. 다시 해 보거나 응답 길이를 늘려 주세요.");
    const ok = apply(Object.fromEntries(keys.map((k) => [k, next[k] ?? ""])), at, (d) => `${d.length}칸을 고쳤어요.`); delete p.da_review; return ok;
  };
  const doDraft = (t) => work(t || "빈 칸을 채워 줘", "AI가 쓰는 중…", () => draft(t));
  const move = () => work("이 글을 SOP 칸으로 옮겨 줘", "AI가 옮기는 중…", () => draft("", String(p.personaPrompt)));
  const send = () => {
    const t = S.text.trim(), M = personaModel(p), picked = p.da_review && S.open ? p.da_review.items.filter((x) => x.on) : [];
    if (S.busy) throw new Error("AI가 아직 일하는 중이에요.");
    if (picked.length) { S.text = ""; return work(`고른 ${picked.length}개대로 고쳐 줘` + (t ? ` — ${t}` : ""), "2차 검토 중…", () => fix(picked, t)); }
    if (M.lossy) throw new Error("먼저 글을 SOP 칸으로 옮겨 주세요.");
    if (!t) throw new Error(empty() ? "어떤 인물인지 한 줄 적어 주세요." : "어떻게 바꿀지 적어 주세요.");
    S.text = ""; return empty() ? doDraft(t) : work(t, "AI가 고치는 중…", () => edit(t));
  };
  const doReview = () => { if (personaModel(p).lossy) throw new Error("먼저 글을 SOP 칸으로 옮겨 주세요."); return work("1차 검토해 줘", "1차 검토 중…", review); };
  const reviewList = (rv) => {
    const pickAll = (f) => { for (const x of rv.items) if (x.cat !== "KEEP") x.on = f(x); ctx.dirty(); paint(); }, boxes = rv.items.filter((x) => x.cat !== "KEEP");
    return [h("div", { class: "tb" }, h("p", { class: "mu small" }, "2차 검토에서 고른 항목만 고쳐요. 더 바라는 점은 아래 입력줄에 같이 적어요." + (rv.at !== p.personaPrompt ? " 검토한 뒤에 글이 바뀌었으니 다시 검토하면 더 정확해요." : "")), rv.items.length ? reviewRows(rv, ctx.dirty) : h("pre", { class: "pa-rvraw" }, rv.report)),
      h("div", { class: "foot pa-rvt" }, boxes.length ? B("2차 검토 · 고른 대로 수정", () => { if (!rv.items.some((x) => x.on)) throw new Error("고칠 항목을 골라 주세요."); return send(); }, "pri", "check") : null, rv.top.length ? B("효과 큰 것만 고르기", () => pickAll((x) => rv.top.includes(x.n)), "flat") : null, boxes.length ? B("모두 고르기", () => pickAll(() => true), "flat") : null, boxes.length ? B("모두 풀기", () => pickAll(() => false), "flat") : null, B("검토 닫기", () => { delete p.da_review; S.open = false; ctx.dirty(); paint(); }, "flat"))];
  };
  const halt = () => { if (S.job) S.job.halted = true; S.job?.abort?.(); S.job?.stop?.("멈췄어요. 글은 그대로예요."); };
  const trText = (tag, v) => { const el = h(tag, { title: v }), put = () => { el.replaceChildren(...hl(shown(v, put))); }; put(); return el; };   // 번역이 오면 그 글자만 바꾼다(창을 다시 그리면 보던 자리를 잃는다)
  const talk = () => {
    const rv = !S.busy && !S.diff.length ? p.da_review : null; if (!S.open || !(S.busy || S.say || rv)) return null;
    return h("div", { class: "talk" }, h("div", { class: "th" }, h("b", { class: "grow" }, rv ? "1차 검토 결과" : "AI와 대화"), I("x", "닫기", () => { S.open = false; paint(); })),
      !rv || S.say ? h("div", { class: "tb" }, S.me ? h("p", { class: "me" }, S.me) : null, S.busy ? h("div", { class: "livebox" }) : h("p", { class: S.bad ? "pa-bad" : "" }, S.say),
        // 새로 채운 칸만 있으면 이름만 짧게(창이 지도를 덮지 않게), 고친 칸이 있으면 전후로
        S.diff.length && S.diff.every(([, a]) => !a) ? h("p", { class: "mu small" }, S.diff.map(([k]) => koOf(k)).join(" · ")) : S.diff.map(([k, a, b]) => h("div", { class: "df" }, h("b", {}, koOf(k)), a ? trText("del", a) : null, b ? trText("span", b) : h("span", { class: "mu" }, "(뺐어요)")))) : null,
      rv ? reviewList(rv) : null,
      S.diff.length && p.da_prev ? h("div", { class: "foot pa-rvt" }, h("small", { class: "mu grow" }, "이미 저장됐어요. 그냥 나가도 바뀐 글이 남아요."), B("바꾸기 전으로", () => { unstash(p); Object.assign(S, { diff: [], say: "", open: false }); ctx.dirty(); ctx.redraw(); }, "", "back"), B("확정하기", () => { delete p.da_prev; Object.assign(S, { diff: [], say: "", me: "", open: false }); ctx.dirty(); paint(); }, "pri", "check")) : null);
  };
  const input = grow(h("textarea", { rows: 1, value: S.text, "aria-label": "AI에게 시키기", oninput: (e) => { S.text = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); Promise.resolve().then(send).catch(fail); } } }), 160);
  function drawLive() {
    const box = root.querySelector(".livebox"); if (!box || !S.busy) return; const t = S.live?.text ?? "", vals = t && S.live.view ? S.live.view(t) : {}, keys = Object.keys(vals), secs = [...new Set(keys.map((k) => k.split("::")[0]))];
    for (const n of document.querySelectorAll(".pm-s")) n.classList.toggle("live", n.dataset.key === secs.at(-1));
    const pre = h("pre", {}, keys.length ? keys.flatMap((k) => [h("span", { class: "kw" }, koOf(k) + ":"), " ", ...hl(vals[k]), "\n"]) : S.live?.view ? "" : t.slice(-1400));
    box.replaceChildren(...[h("div", { class: "lh" }, h("span", { class: "pulse" }), h("b", {}, t ? S.busy : "AI가 생각하는 중…"), t ? h("small", { class: "mu" }, (keys.length ? keys.length + "칸 · " : "") + t.length.toLocaleString() + "자") : null, secs.length ? h("span", { class: "chip" }, SOP_SECS.find((s) => s.title === secs.at(-1))?.ko ?? "성향") : null), pre.textContent ? h("div", { class: "lt" }, pre) : null].filter(Boolean)); pre.scrollTop = pre.scrollHeight;
  }
  function paint() {
    const none = empty(), rv = p.da_review, sec = S.scope === TEND_SEC ? { ko: "성향" } : S.scope && SOP_SECS.find((s) => s.title === S.scope), focus = document.activeElement === input, top = root.querySelector(".talk .tb")?.scrollTop ?? 0, was = root.querySelector(".talk")?.dataset.of; input.value = S.text;
    input.placeholder = none && ctx.char ? "더 바라는 점을 적거나, 지금 설정으로 채워요" : none ? "어떤 인물로 할까요? — “바닷가 마을의 무뚝뚝한 27살 우편배달부”" : "AI에게 말로 시키기 — “말투를 더 짧고 거칠게”";
    const scope = sec ? h("button", { class: "scope", type: "button", title: "누르면 전체로", "aria-label": `${sec.ko}만 고치는 중, 전체로 바꾸기`, onclick: () => { S.scope = null; paint(); } }, sec.ko + " ×") : h("span", { class: "scope" }, ctx.char ? "이 인물" : "전체");
    const btns = none ? (ctx.char ? [B("지금 설정으로 채우기", () => doDraft(""), "flat", "spark")] : []) : [B("빈 칸 채우기", () => { if (personaModel(p).lossy) throw new Error("먼저 글을 SOP 칸으로 옮겨 주세요."); return doDraft(""); }, "flat"), rv && !S.open ? B("검토 보기", () => { Object.assign(S, { open: true, say: "", diff: [], me: "" }); paint(); }, "flat") : B(rv ? "다시 1차 검토" : "1차 검토", doReview, "flat")];
    const go = S.busy ? I("stop", "멈추기", halt, "pri") : I("send", "AI에게 보내기", send, "pri"), mdl = ctx.modelPick?.() ?? []; for (const b of [...btns, ...mdl]) b.disabled = !!S.busy;
    root.replaceChildren(...[talk(), h("div", { class: "cmp" }, scope, input, ...btns, mdl.length ? h("span", { class: "mdl" }, ...mdl) : null, go)].filter(Boolean)); { const t = root.querySelector(".talk"), of = S.busy ? "busy" : S.diff.length ? "diff" : "review"; if (t) { t.dataset.of = of; if (was === of) t.querySelector(".tb").scrollTop = top; } } drawLive(); input.dispatchEvent(new Event("input")); if (focus) input.focus();
  }
  const run = { fill: (t) => empty() ? doDraft(t) : t ? work(t, "AI가 고치는 중…", () => edit(t)) : doDraft(""), review: doReview, stop: halt,
    fix: () => { const l = p.da_review?.items.filter((x) => x.on && x.cat !== "KEEP") ?? []; return work(`고른 ${l.length}개대로 고쳐 줘`, "2차 검토 중…", () => fix(l, "")); } };
  if (ctx.headless) return { state: S, run };   // 화면 없이 일만(전체 인물)
  docks.set(p.id, { live: () => root.isConnected, paint, drawLive, redraw: ctx.redraw, move }); paint();
  return { el: root, setScope: (t) => { const v = t === TEND_SEC || SOP_SECS.some((s) => s.title === t) ? t : null; if (v !== S.scope) { S.scope = v; paint(); } } };
}
