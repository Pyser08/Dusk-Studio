// 플러그인 코드 구조 지도(읽기 전용): 설정 인자 · 시작(맨 위 코드)과 훅 · 함수 · 쓰는 API를 칸별로 놓고,
//   등록·호출·읽기 관계를 선으로 잇는다. 노드를 누르면 오른쪽 코드 칸에서 그 줄로 간다. 저장되는 건 코드 그대로.
import { h, ic } from "./lib.js";
import { pluginEl } from "./works.js";
import { scanPlugin, prettify } from "./plugscan.js";
import { codeEditor } from "../../vendor/atelier/src/ui/codeedit.js";
import { explainNode, explainMessages, snippetOf, hashText, nameHint, whenOf } from "./plugexplain.js";

const W = 200, NH = 58, GAP = 14, CG = 84;
const COL = { arg: 0, top: 1, hook: 1, fn: 2, api: 3 };
const KIND = { arg: ["설정", "#1f9d7a", "gear"], top: ["시작", "#5b5bd6", "plug"], hook: ["훅", "#9b6cf0", "bolt"], fn: ["함수", "#3b7ddd", "flow"], api: ["API", "#e08a2c", "out"] };
const HEAD = ["설정 (//@arg)", "시작 · 훅", "함수", "쓰는 API"];
const kindOf = (id) => id === "top" ? "top" : id.split(":")[0];

// ctx: pluginEl의 ctx + { sel, setSel(id) }
export function pluginMap(ctx) {
  const pl = ctx.pl, vp = { x: 24, y: 20, z: 1 };
  const world = h("div", { class: "pm-world" }), map = h("div", { class: "pm-map plm", tabIndex: 0, "aria-label": "플러그인 코드 지도" }, world);
  const banner = h("div", { class: "plm-err", hidden: true }), note = h("div", { class: "plm-note", hidden: true });
  // 찾기: 함수 이름·코드에 적힌 글로
  const results = h("div", { class: "plm-res", hidden: true });
  const find = h("input", { class: "plm-find", type: "search", placeholder: "함수·적힌 글 찾기", "aria-label": "함수나 코드에 적힌 글로 찾기", oninput: () => {
    const q = find.value.trim().toLowerCase(); if (!q || !R) { results.hidden = true; return; }
    const hits = R.funcs.filter((f) => f.name.toLowerCase().includes(q) || f.doc?.toLowerCase().includes(q) || f.strs?.some((t) => t.toLowerCase().includes(q))).slice(0, 30);
    results.hidden = false; results.replaceChildren(...(hits.length ? hits.map((f) => h("button", { class: "plm-hit", onclick: () => { results.hidden = true; find.value = ""; pick(f.id); } }, h("b", {}, f.name), h("small", { class: "mu" }, f.doc || f.strs?.find((t) => t.toLowerCase().includes(q)) || f.strs?.[0] || nameHint(f.name) || ""))) : [h("small", { class: "mu" }, "찾지 못했어요")])); } });
  let sel = ctx.sel || null, R = null, pos = new Map(), cycle = new Map();
  const CAP = 80, extra = new Set(); let hidden = 0; // 함수가 많으면(압축된 플러그인 등) 중요한 것만 깔고, 나머지는 찾기·설명의 연결로 꺼낸다
  const ensure = (id) => { if (id && !pos.has(id) && R?.funcs.some((f) => f.id === id)) { extra.add(id); paint(); } };
  const ed = pluginEl({ ...ctx, onChange: () => { paint(); } });
  const apply = () => { world.style.transform = `translate(${vp.x}px,${vp.y}px) scale(${vp.z})`; map.classList.toggle("far", vp.z < 0.45); map.style.setProperty("--farfs", Math.min(44, 13 / vp.z) + "px"); map.style.backgroundSize = `${22 * vp.z}px ${22 * vp.z}px`; map.style.backgroundPosition = `${vp.x}px ${vp.y}px`; zl.textContent = Math.round(vp.z * 100) + "%"; };
  const zoomAt = (f, cx, cy) => { const z = Math.max(0.2, Math.min(2, vp.z * f)), r = map.getBoundingClientRect(); cx ??= r.width / 2; cy ??= r.height / 2; vp.x = cx - (cx - vp.x) * (z / vp.z); vp.y = cy - (cy - vp.y) * (z / vp.z); vp.z = z; apply(); };
  const size = () => { let w = 0, hh = 0; for (const p of pos.values()) { w = Math.max(w, p.x + W); hh = Math.max(hh, p.y + NH); } return [w, hh]; };
  const fit = () => { const r = map.getBoundingClientRect(); if (!r.width) return; const [w, hh] = size(); vp.z = Math.max(0.25, Math.min(1, (r.width - 40) / (w || 1), (r.height - 80) / (hh + 40 || 1))); vp.x = Math.max(16, (r.width - w * vp.z) / 2); vp.y = 20; apply(); };
  const zl = h("button", { "aria-label": "원래 크기", onclick: () => { vp.z = 1; apply(); } }, "100%");
  const zoom = h("div", { class: "zoom" }, h("button", { "aria-label": "축소", onclick: () => zoomAt(1 / 1.2) }, "−"), zl, h("button", { "aria-label": "확대", onclick: () => zoomAt(1.2) }, "+"), h("button", { class: "fit", onclick: fit }, "전체 보기"));

  const lineOf = (id) => {
    if (id === "top") return 1;
    const k = kindOf(id);
    if (k === "api") { const a = R.apis.find((x) => x.id === id); if (!a) return 1; const n = (cycle.get(id) ?? -1) + 1; cycle.set(id, n % a.uses.length); return a.uses[n % a.uses.length].line; }
    return (k === "arg" ? R.args : k === "fn" ? R.funcs : R.hooks).find((x) => x.id === id)?.line ?? 1;
  };
  const pick = (id, jump = true) => { ensure(id); if (sel !== id) cycle.delete(id); sel = id; ctx.setSel?.(id); mark(); explain(); if (!jump) return; const x = [...(R?.funcs ?? []), ...(R?.hooks ?? [])].find((y) => y.id === id); ed.setMark?.(x && x.to > x.from ? x.from : null, x?.to); if (x && x.to > x.from) ed.jumpAt(x.from, x.to); else ed.jump(lineOf(id)); };
  // 오른쪽 위 '쉬운 설명' 카드: 고른 칸(없으면 플러그인 전체)을 JS 몰라도 읽게
  const card = h("section", { class: "plx", "aria-live": "polite" });
  const aiKey = (info, snip) => "dusk.plx." + hashText(info.kind + info.title + "\n" + snip);
  // 고른 함수·훅의 코드만 펼쳐서(압축된 코드면 줄바꿈·들여쓰기) 색과 줄 번호를 붙여 보여 준다. 읽기 전용
  function codeView(info) {
    if (!info.at || !(info.at[1] > info.at[0]) || !["함수", "훅"].includes(info.kind)) return "";
    const raw = ed.code.value.slice(info.at[0], info.at[1]), cut = raw.length > 30000, part = cut ? raw.slice(0, 30000) : raw;
    const longLine = part.split("\n").some((l) => l.length > 200), text = longLine ? prettify(part) : part;
    const v = codeEditor(text + (cut ? "\n// …(길어서 뒤는 생략)" : ""), { label: "펼친 코드", lang: "js", minHeight: "120px", maxHeight: "320px" });
    v.textarea.readOnly = true; v.el.classList.add("plx-code");
    return h("details", { class: "plx-s plx-cv", open: longLine || text.split("\n").length <= 40 }, h("summary", {}, h("h4", {}, longLine ? "이 부분 코드 (읽기 좋게 펼침)" : "이 부분 코드")), v.el);
  }
  function explain() {
    if (!R) return;
    const info = explainNode(R, sel && pos.has(sel) ? sel : "top"); if (!info) return card.replaceChildren();
    const snip = snippetOf(ed.code.value, info), key = aiKey(info, snip), saved = localStorage.getItem(key);
    const aiBox = h("div", { class: "plx-ai", hidden: !saved }, saved ? h("p", {}, saved) : "");
    const ask = ctx.ai && info.kind !== "API" ? h("button", { class: "b flat sm", title: "이 부분 코드만 AI에게 보내 쉬운 말로 풀어 달라고 해요", onclick: async (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = "AI가 읽는 중…"; aiBox.hidden = false; aiBox.classList.add("on"); const live = h("p", { class: "pre" }, ""); aiBox.replaceChildren(h("div", { class: "lh" }, h("span", { class: "pulse" }), h("b", {}, "AI가 쓰는 중")), live);
      try { const t = String(await ctx.ai(explainMessages(info, snip), { onText: (t) => { live.textContent = t; } }) ?? "").trim(); if (!t) throw new Error("AI가 빈 답을 줬어요"); localStorage.setItem(key, t); aiBox.replaceChildren(h("p", {}, t)); b.textContent = "AI 설명 다시"; }
      catch (err) { aiBox.replaceChildren(h("p", { class: "bad" }, "AI 설명을 받지 못했어요: " + (err?.message ?? err))); b.textContent = "AI로 쉽게 설명"; }
      finally { b.disabled = false; aiBox.classList.remove("on"); } } }, saved ? "AI 설명 다시" : "AI로 쉽게 설명") : null;
    const item = (x) => x.ref && (pos.has(x.ref) || x.ref.startsWith("fn:")) ? h("li", {}, h("button", { class: "plx-ref", title: "지도에서 이 칸으로", onclick: () => pick(x.ref) }, x.t)) : h("li", {}, x.t);
    card.replaceChildren(
      h("div", { class: "plx-h" }, h("small", { class: "plx-k" }, info.kind), h("b", {}, info.title), info.sub ? h("small", { class: "mu" }, info.sub) : "", h("span", { class: "grow" }), ask ? h("span", { class: "mdl" }, ...(ctx.modelPick?.("sub") ?? [])) : "", ask ?? "",
        info.kind !== "시작" ? h("button", { class: "b flat sm", title: "고른 칸 풀고 플러그인 전체 설명 보기", onclick: () => { sel = null; ctx.setSel?.(null); mark(); explain(); ed.setMark?.(null); } }, "전체") : ""),
      h("p", { class: "plx-lead" }, info.lead), aiBox,
      ...info.sections.map((x) => h("div", { class: "plx-s" }, h("h4", {}, x.h), h("ul", {}, ...x.items.map(item)))),
      codeView(info),
      info.from && info.kind !== "시작" ? h("small", { class: "mu" }, info.to > info.from ? `코드 ${info.from}~${info.to}번째 줄` : `코드 ${info.from}번째 줄`) : "");
  }
  // 고른 노드와 이어진 선·노드만 또렷하게
  function mark() {
    const near = new Set(sel ? [sel] : []); for (const e of R?.edges ?? []) if (e.from === sel || e.to === sel) { near.add(e.from); near.add(e.to); }
    for (const n of world.querySelectorAll(".plm-n")) { n.classList.toggle("sel", n.dataset.id === sel); n.classList.toggle("dim", !!sel && !near.has(n.dataset.id)); }
    for (const p of world.querySelectorAll(".plm-e")) { const on = p.dataset.from === sel || p.dataset.to === sel; p.classList.toggle("on", on); p.classList.toggle("dim", !!sel && !on); }
  }
  function paint() {
    R = scanPlugin(ed.code.value); pos = new Map();
    const cols = [[], [], [], []];
    const node = (id, title, sub, line, extra = "") => ({ id, title, sub, line, extra });
    for (const a of R.args) cols[0].push(node(a.id, a.name, a.type + (a.extra ? " · " + a.extra : ""), a.line));
    cols[1].push(node("top", R.header.displayName || R.header.name || pl.displayName || pl.name || "플러그인", `${R.header.version ? "v" + R.header.version + " · " : ""}맨 위 코드 · API ${R.header.api || "?"}`, 1));
    for (const x of R.hooks) cols[1].push(node(x.id, x.label, whenOf(x), x.line));
    // 보여 줄 함수 고르기
    let funcs = R.funcs;
    if (funcs.length > CAP) {
      const keep = new Set(extra); if (sel?.startsWith("fn:")) keep.add(sel);
      const score = (f) => (f.doc ? 6 : 0) + Math.min(6, f.strs?.length ?? 0) * 2 + Math.min(8, f.calls) + (f.name.length > 2 ? 3 : 0);
      const byId = new Map(funcs.map((f) => [f.id, f])), entry = new Set([...R.hooks.map((x) => x.id), ...R.args.map((x) => x.id)]);
      // 1순위: 훅·설정에 바로 이어진 함수 → 2순위: 맨 위 코드가 부르는 함수 → 나머지는 점수순. 모두 합쳐 CAP개까지
      const tiers = [R.edges.filter((e) => entry.has(e.from) || entry.has(e.to)).flatMap((e) => [e.from, e.to]), R.edges.filter((e) => e.from === "top").map((e) => e.to), funcs.map((f) => f.id)];
      for (const ids of tiers) for (const f of [...new Set(ids)].map((i) => byId.get(i)).filter(Boolean).sort((a, b) => score(b) - score(a))) { if (keep.size >= CAP + extra.size) break; keep.add(f.id); }
      funcs = funcs.filter((f) => keep.has(f.id)); hidden = R.funcs.length - funcs.length;
    } else hidden = 0;
    for (const f of funcs) { const hint = f.doc || nameHint(f.name) || (f.name.length <= 2 && f.strs?.[0] ? `“${f.strs[0].slice(0, 30)}”` : ""); cols[2].push(node(f.id, f.name, `${hint ? hint + " · " : ""}${f.calls ? `${f.calls}곳에서 부름` : "부르는 곳 없음"}`, f.line, f.calls ? "" : " lone")); }
    for (const a of R.apis) cols[3].push(node(a.id, a.label, [...new Set(a.uses.map((u) => u.name))].slice(0, 3).join(", ") + ` · ${a.uses.length}곳`, a.uses[0]?.line ?? 1));
    const els = [], heads = [];
    // 함수가 많으면 여러 줄(칸)로 나눠 깐다: 한 칸 높이는 다른 칸 중 가장 긴 것 또는 14개 정도
    const rows = Math.max(14, cols[0].length, cols[1].length, cols[3].length), lay = [];
    cols.forEach((list, c) => { if (c !== 2 || list.length <= rows) return lay.push({ list, head: HEAD[c], n: list.length }); for (let q = 0; q < list.length; q += rows) lay.push({ list: list.slice(q, q + rows), head: q ? "" : HEAD[c], n: list.length }); });
    lay.forEach(({ list, head, n: cnt }, c) => { const x = c * (W + CG); if (head) heads.push(h("div", { class: "plm-h", style: `left:${x}px;top:0;width:${W}px` }, head, h("small", {}, String(cnt))));
      list.forEach((n, r) => { const y = 34 + r * (NH + GAP), k = kindOf(n.id), [kl, col, icon] = KIND[k]; pos.set(n.id, { x, y });
        els.push(h("div", { class: "plm-n pm-node" + n.extra, "data-id": n.id, style: `left:${x}px;top:${y}px;width:${W}px;height:${NH}px;--pc:${col}` },
          h("button", { class: "pm-hit", "aria-label": `${n.title} 코드로 가기`, title: `${kl} · ${n.line}번째 줄로 가기`, onclick: () => pick(n.id) }),
          h("div", { class: "pm-t" }, h("span", { class: "pm-ic" }, ic(icon)), h("b", {}, n.title), h("small", { class: "plm-k" }, kl)), h("small", { class: "pm-sum mu" }, n.sub), h("span", { class: "pm-far" }, n.title))); }); });
    // 선: 오른쪽 → 왼쪽, 같은 칸이면 바깥으로 휘게
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("class", "pm-lines");
    for (const e of R.edges) { const a = pos.get(e.from), b = pos.get(e.to); if (!a || !b) continue;
      let d; const ay = a.y + NH / 2, by = b.y + NH / 2;
      if (b.x > a.x) d = `M${a.x + W},${ay} C${a.x + W + CG / 2},${ay} ${b.x - CG / 2},${by} ${b.x},${by}`;
      else if (b.x < a.x) d = `M${a.x},${ay} C${a.x - CG / 2},${ay} ${b.x + W + CG / 2},${by} ${b.x + W},${by}`;
      else { const o = Math.min(90, 26 + Math.abs(by - ay) / 6); d = `M${a.x + W},${ay} C${a.x + W + o},${ay} ${b.x + W + o},${by} ${b.x + W},${by}`; }
      const p = document.createElementNS(svg.namespaceURI, "path"); p.setAttribute("d", d); p.setAttribute("class", "plm-e k-" + e.kind); p.dataset.from = e.from; p.dataset.to = e.to;
      const t = document.createElementNS(svg.namespaceURI, "title"); t.textContent = { reg: "등록", call: "부름", api: "씀", arg: "읽음", argw: "씀" }[e.kind] + (e.n > 1 ? ` ×${e.n}` : ""); p.append(t); svg.append(p); }
    world.replaceChildren(svg, ...heads, ...els);
    note.hidden = !hidden; note.replaceChildren(h("span", {}, `${R.minified ? "압축된 플러그인이라 함수 이름이 지워져 있어요. " : ""}함수 ${R.funcs.length}개 중 ${R.funcs.length - hidden}개만 깔았어요(훅에 바로 이어진 것·단서가 많은 것). 나머지는 찾기나 설명 속 연결로 열어요.`));
    banner.hidden = !R.error;
    if (R.error) banner.replaceChildren(ic("x"), h("span", {}, `코드를 끝까지 읽지 못했어요 — ${R.error.line}번째 줄: ${R.error.msg}. 거기까지 읽은 것만 보여요.`), h("button", { class: "b flat", onclick: () => ed.jump(R.error.line) }, "그 줄로"));
    if (sel && !pos.has(sel)) sel = null;
    mark(); explain();
  }
  map.onpointerdown = (e) => { if (e.target.closest(".pm-node,.zoom")) return; map.setPointerCapture(e.pointerId); map.classList.add("panning"); const sx = e.clientX - vp.x, sy = e.clientY - vp.y; map.onpointermove = (m) => { vp.x = m.clientX - sx; vp.y = m.clientY - sy; apply(); }; };
  map.onpointerup = map.onpointercancel = () => { map.onpointermove = null; map.classList.remove("panning"); };
  map.onwheel = (e) => { e.preventDefault(); const r = map.getBoundingClientRect(); if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY / 300), e.clientX - r.left, e.clientY - r.top); else { vp.x -= e.deltaX; vp.y -= e.deltaY; apply(); } };
  map.onkeydown = (e) => { if (e.target !== map) return; if (e.key === "+" || e.key === "=") zoomAt(1.2); else if (e.key === "-") zoomAt(1 / 1.2); else if (e.key === "Escape") { sel = null; mark(); explain(); ed.setMark?.(null); } };
  paint();
  const el = h("div", { class: "pmw" }, h("div", { class: "pm-left" }, h("div", { class: "plm-top" }, banner, note, h("div", { class: "plm-search" }, find, results)), map, zoom, h("div", { class: "legend pm-leg" }, ...["arg", "hook", "fn", "api"].map((k) => h("span", {}, h("i", { class: "bkdot", style: `background:${KIND[k][1]}` }), KIND[k][0])), h("small", { class: "mu" }, "누르면 그 줄로 · API는 누를 때마다 다음 쓰는 곳"))), h("aside", { class: "pm-panel plm-panel", "aria-label": "쉬운 설명과 코드" }, card, ed));
  requestAnimationFrame(() => { fit(); if (sel) pick(sel); });
  return el;
}
