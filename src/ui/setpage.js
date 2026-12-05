// 설정 화면(따로 한 화면): 왼쪽 메뉴 · 오른쪽 내용. AI 연결 / 메인·보조 모델 / 참고 자료 / 외부 에이전트 / 시험할 때의 나
import { h, B, I, toast, fail, sure, menu } from "./lib.js";
import { USABLE, newConn, connOf, listModels } from "./aisettings.js";
import { kindOf } from "../../vendor/atelier/src/engine/provider/catalog.js";
import { listFragments, getFragment, addFragments, removeFragments, setDisabled } from "../../vendor/atelier/src/dev/aibuild/fragments/index.js";

const TABS = [["conn", "AI 연결"], ["model", "메인·보조 모델"], ["refs", "참고 자료"], ["mcp", "외부 에이전트"], ["me", "시험할 때의 나"]];
const LS_OFF = "dusk.fragOff", LS_REFS = "dusk.userRefs";
const readJson = (k, d) => { try { return JSON.parse(localStorage.getItem(k) ?? "") ?? d; } catch { return d; } };

// 참고 자료: 꺼 둔 조각과 내가 만든 참고 자료를 조각 목록에 반영 (앱 시작·바꿀 때)
export function applyRefs() {
  const mine = readJson(LS_REFS, []);
  removeFragments(listFragments().filter((x) => x.user).map((x) => x.id));
  addFragments(mine.filter((r) => r.text?.trim()).map((r) => { const words = String(r.keys ?? "").split(",").map((w) => w.trim()).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")); return { id: r.id, title: r.title || "내 참고 자료", user: true, always: !!r.always, hit: words.length ? new RegExp(words.join("|"), "i") : undefined, text: `[참고 — ${r.title || "내 참고 자료"}]\n${r.text.trim()}` }; }));
  setDisabled(readJson(LS_OFF, []));
}

export function openSettings(env, tab = "conn") {
  document.querySelector(".setpage")?.remove();
  const a = env.secrets.api, st = { tab, models: a.models };
  const save = () => { env.applyApi(); env.saveSecrets().then((ok) => { if (!ok) toast("이 컴퓨터에선 암호화 저장을 쓸 수 없어 앱을 닫으면 키가 사라져요.", { bad: true }); }); };
  const body = h("div", { class: "sp-body" }), nav = h("nav", { class: "sp-nav" });
  const close = () => { page.remove(); removeEventListener("keydown", esc); env.draw(); };
  const esc = (e) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) close(); };
  const page = h("div", { class: "setpage", role: "dialog", "aria-label": "설정" }, h("div", { class: "sp-head" }, h("b", {}, "설정"), h("small", { class: "mu" }, "Dusk Studio " + __STUDIO__), I("x", "닫기", close)), h("div", { class: "sp-main" }, nav, body));
  const inp = (o, k, p = {}) => h("input", { type: p.type ?? "text", value: o[k] ?? "", placeholder: p.ph ?? "", spellcheck: false, autocomplete: "off", "aria-label": p.label ?? k, oninput: (e) => { o[k] = p.type === "number" ? (e.target.value === "" ? undefined : +e.target.value) : e.target.value; save(); p.then?.(); } });
  const fld = (t, el, hint) => h("label", { class: "f" }, h("span", {}, t), el, hint ? h("small", { class: "mu" }, hint) : null);
  const card = (title, ...k) => h("section", { class: "sp-card" }, title ? h("h4", {}, title) : null, ...k);
  const paint = () => {
    nav.replaceChildren(...TABS.map(([k, t]) => h("button", { class: st.tab === k ? "on" : "", onclick: () => { st.tab = k; paint(); } }, t)));
    body.replaceChildren(...(PANES[st.tab]?.() ?? []));
  };

  // ── AI 연결: 공급자마다 하나. 키는 운영체제 보안 저장소에 ──
  const connCard = (c) => {
    const k = kindOf(c.kind), models = st.models[c.id] ?? [], out = h("small", { class: "mu" }, models.length ? `모델 ${models.length}개 불러옴` : "");
    return card(null,
      h("div", { class: "sp-ct" }, h("b", {}, c.name), h("small", { class: "mu" }, `${k.label} · ${c.format}`), h("span", { class: "grow" }), I("trash", "연결 지우기", async () => { if (!(await sure(`‘${c.name}’ 연결을 지울까요? 저장한 키도 지워져요.`))) return; a.conns = a.conns.filter((x) => x !== c); for (const w of ["main", "sub"]) if (a[w].conn === c.id) a[w] = { conn: "", model: "" }; save(); paint(); })),
      h("div", { class: "row" }, fld("이름", inp(c, "name")), fld(k.keyOptional ? "API 키 (없어도 돼요)" : "API 키", inp(c, "key", { type: "password", ph: "붙여 넣기", label: "API 키" }))),
      !k.baseUrl || c.kind === "custom" || c.fullUrl ? fld("주소", inp(c, "baseUrl", { ph: k.baseUrl || "https://…/v1", label: "주소" }), c.fullUrl ? "전체 요청 주소(예전 설정)" : "OpenAI 호환은 …/v1 까지") : null,
      c.kind === "custom" ? fld("요청 형식", h("select", { onchange: (e) => { c.format = e.target.value; save(); paint(); } }, [["openai", "OpenAI 호환"], ["anthropic", "Anthropic"], ["gemini", "Gemini"]].map(([v, t]) => h("option", { value: v, selected: c.format === v }, t)))) : null,
      h("div", { class: "row tight" }, B(models.length ? "모델 다시 불러오기" : "모델 불러오기", async () => { out.textContent = "불러오는 중…"; try { st.models[c.id] = await listModels(c); save(); paint(); } catch (e) { out.textContent = ""; fail(e); } }, "flat", "undo"), out));
  };
  const PANES = {
    conn: () => [h("p", { class: "mu" }, "쓰는 공급자를 추가하고 키를 넣어요. 키는 운영체제 보안 저장소로 암호화해 이 컴퓨터에만 둬요. 모델은 ‘메인·보조 모델’에서 골라요."),
      ...a.conns.map(connCard),
      h("div", { class: "row tight" }, h("button", { class: "b pri", type: "button", onclick: (e) => menu(e.currentTarget, USABLE.map(([k, v]) => ({ t: v.label, on: () => { const c = newConn(k); a.conns.push(c); if (!a.main.conn) a.main.conn = c.id; save(); paint(); } }))) }, "+ 연결 추가"))],
    model: () => {
      const pickRow = (w, title, sub) => {
        const s = a[w], c = connOf(a, s.conn), models = st.models[s.conn] ?? [];
        const sel = h("select", { "aria-label": title + " 연결", onchange: (e) => { s.conn = e.target.value; save(); paint(); } }, h("option", { value: "" }, w === "sub" ? "메인과 같게" : "연결 고르기"), a.conns.map((x) => h("option", { value: x.id, selected: x.id === s.conn }, x.name)));
        const m = inp(s, "model", { ph: w === "sub" ? "비우면 메인 모델" : "예: gemini-2.5-flash", label: title + " 모델" });
        const chips = h("div", { class: "sp-chips" }), q = h("input", { type: "search", placeholder: "모델 찾기 (예: flash, claude)", "aria-label": title + " 모델 찾기" });
        const draw = () => { const ws = q.value.toLowerCase().split(/\s+/).filter(Boolean), list = models.filter((x) => ws.every((y) => x.toLowerCase().includes(y))).slice(0, 120); chips.replaceChildren(...list.map((x) => h("button", { type: "button", class: x === s.model ? "on" : "", onclick: () => { s.model = x; save(); paint(); } }, x))); };
        q.oninput = draw; draw();
        return card(title, h("p", { class: "mu small" }, sub), h("div", { class: "row" }, fld("연결", sel), fld("모델", m)), c && models.length ? [q, chips] : c ? h("small", { class: "mu" }, "‘AI 연결’에서 모델을 불러오면 여기서 눌러 고를 수 있어요.") : null);
      };
      return [pickRow("main", "메인 모델", "봇 만들기·고치기, 시험 대화에 써요."),
        pickRow("sub", "보조 모델", "수정안 설명(무엇을·왜) 같은 가벼운 일에 써요. 비워 두면 메인 모델을 써요."),
        card("길이", h("div", { class: "row" }, fld("최대 컨텍스트", inp(a, "maxContext", { type: "number" })), fld("최대 응답", inp(a, "maxResponse", { type: "number" }))))];
    },
    refs: () => {
      const off = new Set(readJson(LS_OFF, [])), mine = readJson(LS_REFS, []);
      const setOff = (id, v) => { v ? off.add(id) : off.delete(id); localStorage.setItem(LS_OFF, JSON.stringify([...off])); applyRefs(); };
      const saveMine = () => { localStorage.setItem(LS_REFS, JSON.stringify(mine)); applyRefs(); };
      const list = listFragments().filter((x) => !x.user);
      const row = (x) => h("details", { class: "sp-ref" }, h("summary", {}, h("input", { type: "checkbox", checked: !off.has(x.id), "aria-label": x.title + " 켜기", onclick: (e) => e.stopPropagation(), onchange: (e) => setOff(x.id, !e.target.checked) }), h("span", { class: "grow" }, x.title), h("small", { class: "mu" }, (x.always ? "늘 · " : "") + x.size.toLocaleString() + "자")), h("pre", {}, getFragment(x.id)));
      return [h("p", { class: "mu" }, "AI에게 일을 시킬 때 작업과 원고에 맞는 참고 자료만 골라 붙여요(필요한 것만 붙여 토큰을 아껴요). 끄면 자동으로 붙지 않아요."),
        card("내 참고 자료", h("p", { class: "mu small" }, "직접 쓴 안내를 붙여요. 키워드가 요청·원고에 나오면 붙고, ‘늘 붙이기’면 매번 붙어요."),
          ...mine.map((r, i) => h("div", { class: "sp-mine" }, h("div", { class: "row tight" }, inp(r, "title", { ph: "제목", label: "참고 자료 제목", then: saveMine }), inp(r, "keys", { ph: "키워드1, 키워드2", label: "키워드", then: saveMine }), h("label", { class: "ck" }, h("input", { type: "checkbox", checked: !!r.always, onchange: (e) => { r.always = e.target.checked; saveMine(); } }), "늘 붙이기"), I("trash", "지우기", () => { mine.splice(i, 1); saveMine(); paint(); })),
            h("textarea", { rows: 4, value: r.text ?? "", placeholder: "AI에게 알려 줄 내용", "aria-label": "참고 자료 내용", oninput: (e) => { r.text = e.target.value; saveMine(); } }))),
          h("div", { class: "row tight" }, B("참고 자료 추가", () => { mine.push({ id: "user." + Math.random().toString(36).slice(2, 8), title: "", keys: "", text: "" }); saveMine(); paint(); }, "flat", "plus"))),
        card("기본 참고 자료 " + list.length + "개", ...list.map(row))];
    },
    mcp: () => [card("외부 에이전트 연결 (MCP)", env.mcpBox())],
    me: () => { const people = h("div"); const pp = () => people.replaceChildren(...(env.db().personas ??= []).map((p, i) => h("details", { class: "opt", open: i === env.db().selectedPersona }, h("summary", {}, p.name + (i === env.db().selectedPersona ? " · 사용 중" : "")), env.ck("이 페르소나로 시험", env.two(() => env.db().selectedPersona === i, (x) => { if (x) env.db().selectedPersona = i; env.per(); }), "v", () => { pp(); env.drawTest(); }), env.f("이름", p, "name", { then: env.per }), env.f("설명", p, "personaPrompt", { area: 1, then: env.per }))));
      pp(); return [card("시험할 때의 나", people, B("페르소나 추가", () => { env.db().personas.push({ name: "새 페르소나", icon: "", personaPrompt: "", id: globalThis.crypto.randomUUID() }); env.dirty(); pp(); }, "flat", "plus"))]; }
  };
  paint(); document.body.append(page); addEventListener("keydown", esc);
  return Promise.resolve();
}
