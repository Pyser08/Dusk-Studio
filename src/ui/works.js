// 페르소나·플러그인 작업 화면 (아틀리에의 데이터 규칙을 그대로 쓴다)
//   페르소나: 페르소나 빌더 양식(### 섹션 = 폴더, * 항목 = 칸). 칸 ↔ 페르소나 글이 서로 맞춰진다.
//   플러그인: 플러그인 템플릿(DA Interop 포함), 머리말 칸 ↔ 코드 동기화, 검사, 내려받기
import { h, ic, B } from "./lib.js";
import { DEFAULT_TEMPLATE, parseTemplate, compose, readValues, fieldKey, freeKey, koName, buildPrompt } from "../../vendor/atelier/src/data/personabuilder.js";
import { buildTemplate, syncMeta, checkCode, toPluginObject, DEFAULT_META } from "../../vendor/atelier/src/data/pluginTemplate.js";
import { parseHeader } from "../../vendor/atelier/src/data/plugins.js";

// ---- 페르소나 ----
export const newPersona = (v4, name) => ({ name: name || "새 페르소나", icon: "", personaPrompt: "", id: v4(), largePortrait: false });
// ctx: { p, dirty, redraw, avatar(el), pickImage(), testing, setTesting(on), ai?(messages) → 글 }
export function personaEl(ctx) {
  const p = ctx.p, tpl = p.da_template ?? DEFAULT_TEMPLATE, secs = parseTemplate(tpl);
  let vals = readValues(secs, p.personaPrompt ?? "");
  // 지금 글이 양식 모양이 아니면(직접 쓴 글) 칸을 채울 때 글이 사라지지 않게, 양식으로 바꾸기 전까지 칸을 잠근다
  const lossy = !!String(p.personaPrompt ?? "").trim() && compose(secs, vals).trim() !== String(p.personaPrompt).trim();
  const raw = h("textarea", { class: "code pa-raw", rows: 10, value: p.personaPrompt ?? "", spellcheck: false, "aria-label": "페르소나 전체 글" });
  const sync = () => { p.personaPrompt = compose(secs, vals); raw.value = p.personaPrompt; ctx.dirty(); };
  raw.oninput = () => { p.personaPrompt = raw.value; vals = readValues(secs, raw.value); for (const [k, el] of inputs) if (document.activeElement !== el) el.value = vals[k] ?? ""; ctx.dirty(); };
  const inputs = new Map();
  const field = (k, label, hint, area) => { const el = h(area ? "textarea" : "input", { value: vals[k] ?? "", placeholder: hint || "", rows: area ? 3 : null, "aria-label": label, oninput: (e) => { vals[k] = e.target.value; sync(); } }); inputs.set(k, el); return h("label", { class: "f" }, h("span", {}, label), el); };
  const sec = (s) => s.kind === "fixed" ? null : h("details", { class: "pa-sec", open: true }, h("summary", {}, koName(s.title, s.ko)),
    h("div", { class: "pa-body" }, s.kind === "free" ? field(freeKey(s.title), koName(s.title, s.ko), s.hint, true) : s.fields.map((f) => field(fieldKey(s.title, f.label), koName(f.label, f.ko), f.hint, /설명|성격|배경|외모|말투|look|personality|background|appearance/i.test(f.label + (f.ko ?? ""))))));
  // AI로 채우기(Atelier 페르소나 빌더와 같은 프롬프트): 칸이 다 비었으면 전체 초안, 일부 있으면 빈 칸만. 시트는 영어로 써요
  const aiRow = () => {
    const idea = h("input", { placeholder: "어떤 인물로 할까요? 예: 바닷가 마을의 무뚝뚝한 우편배달부", "aria-label": "페르소나 콘셉트" }), say = h("small", { class: "mu" });
    const go = async (ev) => {
      if (lossy) throw new Error("먼저 ‘양식으로 바꾸기’를 눌러 주세요.");
      const empty = !Object.values(vals).some((v) => String(v ?? "").trim()), task = empty ? "draft" : "fill";
      if (empty && !idea.value.trim()) throw new Error("어떤 인물인지 한 줄 적어 주세요.");
      const b = ev?.currentTarget; if (b) b.disabled = true; say.textContent = "AI가 쓰는 중…";
      try {
        const { messages, target } = buildPrompt({ sections: secs, values: vals, task, concept: idea.value.trim() });
        const got = readValues(secs, String((await ctx.ai(messages)) ?? ""));
        let n = 0; for (const [k, v] of Object.entries(got)) if (String(v ?? "").trim() && (!target || target.has(k))) { vals[k] = v; n++; }
        if (!n) throw new Error("AI 답에서 칸을 찾지 못했어요. 다시 해 보세요.");
        sync(); for (const [k, el] of inputs) el.value = vals[k] ?? ""; say.textContent = `${n}칸을 채웠어요. 고치고 싶은 칸은 직접 고쳐요.`;
      } catch (e) { say.textContent = ""; throw e; } finally { if (b) b.disabled = false; }
    };
    return h("div", { class: "pa-ai" }, idea, B("AI로 채우기", go, "pri", "spark"), say);
  };
  return h("div", { class: "pa" },
    h("div", { class: "pa-head" }, h("button", { class: "pic big", "aria-label": "페르소나 그림 바꾸기", onclick: ctx.pickImage }, ctx.avatar),
      h("div", { class: "grow" }, h("input", { class: "name", value: p.name ?? "", "aria-label": "이름", placeholder: "이름", oninput: (e) => { p.name = e.target.value; ctx.dirty(); } }),
        h("p", { class: "mu" }, "시험 대화에서 ‘나’로 쓰는 인물이에요. 아래 칸을 채우면 페르소나 글이 자동으로 만들어져요."),
        h("label", { class: "ck" }, h("input", { type: "checkbox", checked: ctx.testing, onchange: (e) => ctx.setTesting(e.target.checked) }), "이 페르소나로 시험하기"))),
    ctx.ai ? aiRow() : null,
    lossy ? h("div", { class: "pa-warn" }, h("p", {}, "지금 페르소나 글은 양식 모양이 아니에요. 아래 ‘전체 글’에서 그대로 고치거나, 양식으로 바꿔서 칸으로 채울 수 있어요. 양식으로 바꾸면 양식에 없는 글은 빠져요."), B("양식으로 바꾸기", () => { p.da_formless = p.personaPrompt; p.personaPrompt = compose(secs, vals); ctx.dirty(); ctx.redraw(); }, "flat")) : null,
    h("div", { class: "pa-grid" + (lossy ? " locked" : "") }, secs.map(sec)),
    h("details", { class: "pa-sec" }, h("summary", {}, "전체 글 (직접 고치면 위 칸도 같이 바뀌어요)"), h("div", { class: "pa-body" }, raw)));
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
  return h("div", { class: "plg" },
    h("div", { class: "pl-meta" }, field("displayName", "표시 이름", "내 플러그인"), field("name", "플러그인 이름 (영문)", "my_plugin"), field("version", "버전", "1.0.0"), field("id", "연동 id", "my-plugin"), h("div", { class: "wide" }, field("description", "설명", "Dusk Atelier에 보일 한 줄 설명"))),
    h("div", { class: "pl-bar" }, h("b", {}, "코드"), h("small", { class: "mu" }, "맨 위 머리말·DA Interop 스니펫·본체·등록 코드 순서예요"), h("span", { class: "grow" }), B("검사", check, "flat", "check"), B("내려받기 (.js)", () => { if (check().some((x) => x.level === "err")) throw new Error("오류를 먼저 고쳐 주세요"); ctx.download(`${(meta.name || "plugin").replace(/[^\w.-]+/g, "_")}.js`, code.value); }, "pri", "in")),
    code, out);
}
