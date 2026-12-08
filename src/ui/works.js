// 페르소나·플러그인 작업 화면 (아틀리에의 데이터 규칙을 그대로 쓴다)
//   페르소나: 페르소나 빌더 양식(### 섹션 = 폴더, * 항목 = 칸). 칸 ↔ 페르소나 글이 서로 맞춰진다.
//   플러그인: 플러그인 템플릿(DA Interop 포함), 머리말 칸 ↔ 코드 동기화, 검사, 내려받기
import { h, ic, B } from "./lib.js";
import { axisGauge } from "./personpanel.js";
import { AXES, AXIS_LABEL } from "./person.js";
import { peopleAxisBandDescription } from "./axesdef.js";
import { DEFAULT_TEMPLATE, parseTemplate, compose, readValues, fieldKey, freeKey, koName, buildPrompt } from "../../vendor/atelier/src/data/personabuilder.js";
import { buildTemplate, syncMeta, checkCode, toPluginObject, DEFAULT_META } from "../../vendor/atelier/src/data/pluginTemplate.js";
import { parseHeader } from "../../vendor/atelier/src/data/plugins.js";

// ---- 페르소나 ----
export const newPersona = (v4, name) => ({ name: name || "새 페르소나", icon: "", personaPrompt: "", id: v4(), largePortrait: false });
// 섹션마다 카드 머리 설명·아이콘, 칸마다 예시(양식 hint가 비었을 때)
const SEC_UI = {
  "basic info": ["user", "누구인지 한눈에 보이는 정보예요"], appearance: ["image", "보이는 모습이에요. 옷차림은 지금 입고 있는 것"],
  personality: ["spark", "핵심 성격과 겉·속 모습. 아래 성향 막대도 같이 들어가요"], background: ["book", "비밀은 상황이 드러낼 때까지 AI가 숨겨요"],
  speech: ["chat", "말하는 방식·호칭·버릇"], "purity & sexuality": ["eye", "친밀한 장면에서만 참고해요. 평소 성격엔 쓰지 않아요"],
  skills: ["check", "잘하는 것. 여러 개 적어도 돼요"], misc: ["folder", "취향·취미·습관·소지품"], "speech style reference": ["chat", "말투 기준이 되는 예시 대사. AI가 그대로 베끼지는 않아요"],
};
const PH = {
  name: "예: 미라", age: "예: 27", "species/race": "예: 인간", "status/occupation": "예: 바닷가 마을 우편배달부", residence: "예: 등대 옆 낡은 집",
  build: "예: 키 크고 마른 편, 햇볕에 그을린 피부", attire: "예: 낡은 우편 가방, 무릎까지 오는 비옷",
  "core traits": "예: 무뚝뚝하지만 약속은 꼭 지킴", "outward self": "예: 말수 적고 차가워 보임", "private self": "예: 혼자 있을 땐 편지를 몰래 읽어 봄",
  desire: "예: 마을을 떠나 보는 것", fear: "예: 잊히는 것", flaws: "예: 고집이 셈, 사과를 못 함",
  origin: "예: 이 마을 토박이", history: "예: 아버지 뒤를 이어 배달을 시작함", secret: "예: 부치지 못한 편지 한 통",
  manner: "예: 짧게 끊어 말함, 반말", address: "예: {{user}}를 ‘너’라고 부름", "verbal tic": "예: “…그래서?”", "emotional expression": "예: 화나면 더 조용해짐",
  tastes: "예: 좋아함 — 비 오는 날 / 싫어함 — 시끄러운 곳", hobby: "예: 조개껍데기 모으기", habits: "예: 말하기 전에 모자를 고쳐 씀", belongings: "예: 녹슨 회중시계",
};
const AREA = /^(core traits|outward self|private self|history|secret|attire|build|manner|emotional expression|abilities|tastes|desire|fear|flaws|origin)$/i;
const CHIPS = { sex: ["여성", "남성", "기타"] };
const PERS = /^personality$/i, TEND = "Tendencies";
const tendText = (axes) => AXES.filter((a) => Number.isFinite(axes[a]) && !(axes[a] > 40 && axes[a] <= 60)).map((a) => `${AXIS_LABEL[a]} — ${peopleAxisBandDescription(a, axes[a])}`).join("; ");

// 페르소나 데이터: 양식 섹션(+성격 끝 ‘성향’ 줄), 칸 값, 꺼 둔 섹션. 꺼 둔 섹션은 글에서 빠지고 값은 p.da_hold에 남는다
export function personaModel(p) {
  const tpl = p.da_template ?? DEFAULT_TEMPLATE;
  const secs = parseTemplate(tpl).map((s) => PERS.test(s.title) && s.kind === "fields" && !s.fields.some((f) => f.label === TEND) ? { ...s, fields: [...s.fields, { label: TEND, ko: "성향", hint: "" }] } : s);
  const ps = secs.find((s) => PERS.test(s.title) && s.kind === "fields"), tk = ps ? fieldKey(ps.title, TEND) : null;
  const off = p.da_off ?? {}, vals = { ...readValues(secs, p.personaPrompt ?? ""), ...(p.da_hold ?? {}) };
  const keysOf = (s) => s.kind === "free" ? [freeKey(s.title)] : s.kind === "fields" ? s.fields.filter((f) => f.label !== TEND).map((f) => fieldKey(s.title, f.label)) : [];
  const m = { p, secs, ps, tk, off, vals, keysOf, filled: (k) => !!String(m.vals[k] ?? "").trim(),
    text: () => compose(secs, m.vals, off),
    // 글로 다시 쓰고, 꺼 둔 섹션 값은 따로 보관
    save: () => { p.personaPrompt = m.text(); const hold = {}; for (const s of secs) if (off[s.title]) for (const k of [...keysOf(s), ...(s === ps && tk ? [tk] : [])]) if (String(m.vals[k] ?? "").trim()) hold[k] = m.vals[k]; if (Object.keys(hold).length) p.da_hold = hold; else delete p.da_hold; if (Object.keys(off).length) p.da_off = off; else delete p.da_off; },
    setOff: (title, on) => { if (on) off[title] = true; else delete off[title]; m.save(); },
  };
  return m;
}
export const personaSecUi = (s) => SEC_UI[s.title.toLowerCase()] ?? ["folder", ""];

// ctx: { p, dirty, redraw, avatar(el), pickImage(), testing, setTesting(on), ai?(messages) → 글, only?: "head"|"__tend"|섹션 제목, onChange?() }
export function personaEl(ctx) {
  const p = ctx.p, M = personaModel(p), { secs, ps, tk, keysOf, filled } = M;
  const axes = (p.da_axes ??= {});
  let vals = M.vals;
  // 지금 글이 양식 모양이 아니면(직접 쓴 글) 칸을 채울 때 글이 사라지지 않게, 양식으로 바꾸기 전까지 칸을 잠근다
  const lossy = !!String(p.personaPrompt ?? "").trim() && M.text().trim() !== String(p.personaPrompt).trim();
  const raw = h("textarea", { class: "code pa-raw", rows: 10, value: p.personaPrompt ?? "", spellcheck: false, "aria-label": "페르소나 전체 글" });
  const counters = [], meter = h("i"), mtxt = h("small", { class: "mu" });
  const count = () => { let n = 0, m = 0; for (const s of secs) { const ks = keysOf(s), f = ks.filter(filled).length; n += f; m += ks.length; } for (const [s, el] of counters) { const ks = keysOf(s), f = ks.filter(filled).length; el.textContent = `${f}/${ks.length}`; el.classList.toggle("full", f === ks.length); } meter.style.width = (m ? (n / m) * 100 : 0) + "%"; mtxt.textContent = `채운 칸 ${n}/${m}`; };
  const sync = () => { M.save(); raw.value = p.personaPrompt; ctx.dirty(); count(); ctx.onChange?.(); };
  raw.oninput = () => { p.personaPrompt = raw.value; const nv = { ...readValues(secs, raw.value), ...(p.da_hold ?? {}) }; for (const k of Object.keys(vals)) delete vals[k]; Object.assign(vals, nv); for (const [k, el] of inputs) if (document.activeElement !== el) el.value = vals[k] ?? ""; ctx.dirty(); count(); ctx.onChange?.(); };
  const inputs = new Map();
  const field = (sec, f) => {
    const k = fieldKey(sec.title, f.label), label = koName(f.label, f.ko), low = f.label.toLowerCase(), area = AREA.test(f.label) || /설명|성격|배경|외모|말투/.test(f.ko ?? "");
    const el = h(area ? "textarea" : "input", { value: vals[k] ?? "", placeholder: f.hint || PH[low] || "", rows: area ? 2 : null, "aria-label": label, oninput: (e) => { vals[k] = e.target.value; sync(); } }); inputs.set(k, el);
    const chips = CHIPS[low] ? h("span", { class: "pa-chips" }, ...CHIPS[low].map((c) => h("button", { type: "button", onclick: () => { el.value = vals[k] = c; sync(); } }, c))) : null;
    // 버튼을 <label> 안에 두면 label이 버튼을 가리켜서(첫 labelable) 칸 대신 버튼이 눌려요 → 빠른 선택 칸은 div로
    return h(chips ? "div" : "label", { class: "f" + (area ? " wide" : "") }, h("span", {}, label, chips), el);
  };
  const head = (s) => { const [icon, sub] = personaSecUi(s), c = h("small", { class: "pa-cnt" }); counters.push([s, c]);
    return [h("b", {}, ic(icon), koName(s.title, s.ko), M.off[s.title] ? h("small", { class: "pa-offt" }, "꺼짐") : null, c), sub ? h("span", { class: "mu small" }, sub) : null]; };
  const card = (s, open) => {
    if (s.kind === "fixed") return null;
    const body = s.kind === "free"
      ? (() => { const k = freeKey(s.title), el = h("textarea", { value: vals[k] ?? "", placeholder: s.hint || "", rows: 4, "aria-label": koName(s.title, s.ko), oninput: (e) => { vals[k] = e.target.value; sync(); } }); inputs.set(k, el); return h("div", { class: "pa-fg" }, h("label", { class: "f wide" }, el)); })()
      : h("div", { class: "pa-fg" }, s.fields.filter((f) => f.label !== TEND).map((f) => field(s, f)));
    const wide = s.kind === "free" ? " wide" : "", offc = M.off[s.title] ? " off" : "";
    // 순결·성적 성향은 접어 둔다(채워져 있으면 펼침)
    if (/purity|sexual/i.test(s.title) && !open) return h("details", { class: "rp-card pa-card pa-fold" + wide + offc, open: keysOf(s).some(filled) }, h("summary", {}, ...head(s)), body);
    return h("section", { class: "rp-card pa-card" + wide + offc }, h("header", {}, ...head(s)), body);
  };
  const gauges = () => !tk ? null : h("section", { class: "rp-card pa-card wide" }, h("header", {}, h("b", {}, ic("spark"), "성향"), h("span", { class: "mu small" }, "가운데가 보통 · 끝으로 갈수록 뚜렷해요. 끌거나 ←→ 키로 움직여요(지우기 키로 보통). 뚜렷한 성향만 ‘성격’ 칸 끝에 한 줄로 들어가요")),
    h("div", { class: "pg-grid" }, ...AXES.map((a) => axisGauge(axes, a, () => { vals[tk] = tendText(axes); sync(); }))));
  // AI로 채우기(Atelier 페르소나 빌더와 같은 프롬프트): 칸이 다 비었으면 전체 초안, 일부 있으면 빈 칸만. 시트는 영어로 써요
  const aiRow = () => {
    const idea = h("input", { placeholder: "어떤 인물로 할까요? 예: 바닷가 마을의 무뚝뚝한 우편배달부", "aria-label": "페르소나 콘셉트" }), say = h("small", { class: "mu" });
    const go = async (ev) => {
      if (lossy) throw new Error("먼저 ‘양식으로 바꾸기’를 눌러 주세요.");
      const own = Object.fromEntries(Object.entries(vals).filter(([k]) => k !== tk)), aiSecs = secs.map((s) => s === ps ? { ...s, fields: s.fields.filter((f) => f.label !== TEND) } : s);
      const empty = !Object.values(own).some((v) => String(v ?? "").trim()), task = empty ? "draft" : "fill";
      if (empty && !idea.value.trim()) throw new Error("어떤 인물인지 한 줄 적어 주세요.");
      const b = ev?.currentTarget; if (b) b.disabled = true; say.textContent = "AI가 쓰는 중…";
      try {
        const { messages, target } = buildPrompt({ sections: aiSecs, values: own, task, concept: [idea.value.trim(), tk && vals[tk] ? `Personality tendencies: ${vals[tk]}` : ""].filter(Boolean).join("\n") });
        const got = readValues(aiSecs, String((await ctx.ai(messages)) ?? ""));
        let n = 0; for (const [k, v] of Object.entries(got)) if (String(v ?? "").trim() && (!target || target.has(k))) { vals[k] = v; n++; }
        if (!n) throw new Error("AI 답에서 칸을 찾지 못했어요. 다시 해 보세요.");
        sync(); for (const [k, el] of inputs) el.value = vals[k] ?? ""; say.textContent = `${n}칸을 채웠어요. 고치고 싶은 칸은 직접 고쳐요.`;
      } catch (e) { say.textContent = ""; throw e; } finally { if (b) b.disabled = false; }
    };
    return h("div", { class: "pa-ai" }, idea, B("AI로 채우기", go, "pri", "spark"), say);
  };
  const headEl = () => h("div", { class: "pa-head" }, h("button", { class: "pic big", "aria-label": "페르소나 그림 바꾸기", onclick: ctx.pickImage }, ctx.avatar),
    h("div", { class: "grow" }, h("input", { class: "name", value: p.name ?? "", "aria-label": "이름", placeholder: "이름", oninput: (e) => { p.name = e.target.value; ctx.dirty(); ctx.onChange?.(); } }),
      h("p", { class: "mu" }, "시험 대화에서 ‘나’로 쓰는 인물이에요. 카드를 채우면 페르소나 글이 자동으로 만들어져요. 빈 칸은 넣지 않아요."),
      h("div", { class: "pa-meter" }, h("span", { class: "pa-bar" }, meter), mtxt),
      h("label", { class: "ck" }, h("input", { type: "checkbox", checked: ctx.testing, onchange: (e) => ctx.setTesting(e.target.checked) }), "이 페르소나로 시험하기")));
  const warnEl = () => lossy ? h("div", { class: "pa-warn" }, h("p", {}, "지금 페르소나 글은 양식 모양이 아니에요. 아래 ‘전체 글’에서 그대로 고치거나, 양식으로 바꿔서 칸으로 채울 수 있어요. 양식으로 바꾸면 양식에 없는 글은 빠져요."), B("양식으로 바꾸기", () => { p.da_formless = p.personaPrompt; p.personaPrompt = M.text(); ctx.dirty(); ctx.redraw(); }, "flat")) : null;
  const rawEl = (open) => h("details", { class: "pa-sec", open: !!open }, h("summary", {}, "전체 글 (직접 고치면 칸도 같이 바뀌어요)"), h("div", { class: "pa-body" }, raw));
  let el;
  if (ctx.only === "head") el = h("div", { class: "pa" }, headEl(), ctx.ai ? aiRow() : null, warnEl(), rawEl(true));
  else if (ctx.only) { const s = secs.find((x) => x.title === ctx.only); el = h("div", { class: "pa pa-one" + (lossy ? " locked" : "") }, ctx.only === "__tend" ? gauges() : s ? card(s, true) : null); }
  else {
    // 성향 막대(넓은 카드)는 성격 다음 카드 뒤에 둬서 반쪽 카드 둘이 나란히 서게 한다
    const cards = []; let gAt = -1; for (const s of secs) { const c = card(s); if (c) cards.push(c); if (s === ps) gAt = cards.length + 1; if (cards.length === gAt) { cards.push(gauges()); gAt = -1; } }
    if (gAt >= 0) cards.push(gauges());
    el = h("div", { class: "pa" }, headEl(), ctx.ai ? aiRow() : null, warnEl(), h("div", { class: "rp pa-cards" + (lossy ? " locked" : "") }, ...cards), rawEl());
  }
  count();
  return el;
}

// ---- 플러그인 ----
export function newPlugin(existing = []) {
  let n = 1, name = "my_plugin"; const names = new Set(existing.map((x) => x.name)); while (names.has(name)) name = `my_plugin_${++n}`;
  const meta = { ...DEFAULT_META, name, id: name.replace(/_/g, "-"), displayName: n > 1 ? `내 플러그인 ${n}` : "내 플러그인" };
  return { ...toPluginObject(buildTemplate(meta)), da_meta: meta };
}
const metaOf = (pl) => { const hd = parseHeader(pl.script ?? ""); return { ...DEFAULT_META, ...(pl.da_meta ?? {}), name: hd.name || pl.name, displayName: hd.displayName || pl.displayName, version: hd.version || pl.versionOfPlugin || "1.0.0" }; };
// ctx: { pl, dirty, download(name, text) }
export function pluginEl(ctx) {
  const pl = ctx.pl, meta = metaOf(pl);
  const code = h("textarea", { class: "code pl-code", spellcheck: false, value: pl.script ?? "", "aria-label": "플러그인 코드" }), out = h("div", { class: "pl-check" });
  const apply = () => { const o = toPluginObject(code.value); Object.assign(pl, { name: o.name || pl.name, displayName: o.displayName, script: code.value, versionOfPlugin: o.versionOfPlugin, da_meta: { ...meta } }); ctx.dirty(); };
  const check = () => { const r = checkCode(code.value, meta); out.replaceChildren(...(r.length ? r.map((x) => h("p", { class: x.level === "err" ? "bad" : "mu" }, (x.level === "err" ? "오류 · " : "주의 · ") + x.text)) : [h("p", { class: "ok" }, "검사 통과 — 리스 설정 > 플러그인에서 이 파일을 가져오면 돼요.")])); return r; };
  let t; code.oninput = () => { apply(); clearTimeout(t); t = setTimeout(check, 400); };
  code.onkeydown = (e) => { if (e.key === "Tab" && !e.shiftKey && !e.isComposing) { e.preventDefault(); code.setRangeText("  ", code.selectionStart, code.selectionEnd, "end"); code.dispatchEvent(new Event("input")); } };
  const field = (k, label, hint) => h("label", { class: "f" }, h("span", {}, label), h("input", { value: meta[k] ?? "", placeholder: hint, oninput: (e) => { meta[k] = e.target.value.trim(); code.value = syncMeta(code.value, meta); apply(); check(); } }));
  setTimeout(check);
  if (ctx.onChange) code.addEventListener("input", () => { clearTimeout(code._mt); code._mt = setTimeout(ctx.onChange, 300); });
  // 지도에서 노드를 누르면 그 줄로: 줄을 고르고 칸 안에서 그 줄이 위쪽 1/3쯤 오게 스크롤
  const jump = (line) => { const ls = code.value.split("\n"), n = Math.max(1, Math.min(ls.length, line | 0)); let at = 0; for (let k = 0; k < n - 1; k++) at += ls[k].length + 1;
    code.focus({ preventScroll: true }); code.setSelectionRange(at, at + ls[n - 1].length); const lh = parseFloat(getComputedStyle(code).lineHeight) || 19; code.scrollTop = Math.max(0, (n - 1) * lh - code.clientHeight / 3); code.scrollIntoView?.({ block: "nearest" }); };
  return Object.assign(h("div", { class: "plg" },
    h("div", { class: "pl-meta" }, field("displayName", "표시 이름", "내 플러그인"), field("name", "플러그인 이름 (영문)", "my_plugin"), field("version", "버전", "1.0.0"), field("id", "연동 id", "my-plugin"), h("div", { class: "wide" }, field("description", "설명", "Dusk Atelier에 보일 한 줄 설명"))),
    h("div", { class: "pl-bar" }, h("b", {}, "코드"), h("small", { class: "mu" }, "맨 위 머리말·DA Interop 스니펫·본체·등록 코드 순서예요"), h("span", { class: "grow" }), B("검사", check, "flat", "check"), B("내려받기 (.js)", () => { if (check().some((x) => x.level === "err")) throw new Error("오류를 먼저 고쳐 주세요"); ctx.download(`${(meta.name || "plugin").replace(/[^\w.-]+/g, "_")}.js`, code.value); }, "pri", "in")),
    code, out), { jump, code });
}
