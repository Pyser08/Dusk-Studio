// 플러그인 코드 구조 지도(읽기 전용): 설정 인자 · 시작(맨 위 코드)과 훅 · 함수 · 쓰는 API를 칸별로 놓고,
//   등록·호출·읽기 관계를 선으로 잇는다. 노드를 누르면 오른쪽 코드 칸에서 그 줄로 간다. 저장되는 건 코드 그대로.
import { h, ic } from "./lib.js";
import { pluginEl } from "./works.js";
import { scanPlugin } from "./plugscan.js";

const W = 200, NH = 58, GAP = 14, CG = 84;
const COL = { arg: 0, top: 1, hook: 1, fn: 2, api: 3 };
const KIND = { arg: ["설정", "#1f9d7a", "gear"], top: ["시작", "#5b5bd6", "plug"], hook: ["훅", "#9b6cf0", "bolt"], fn: ["함수", "#3b7ddd", "flow"], api: ["API", "#e08a2c", "out"] };
const HEAD = ["설정 (//@arg)", "시작 · 훅", "함수", "쓰는 API"];
const kindOf = (id) => id === "top" ? "top" : id.split(":")[0];

// ctx: pluginEl의 ctx + { sel, setSel(id) }
export function pluginMap(ctx) {
  const pl = ctx.pl, vp = { x: 24, y: 20, z: 1 };
  const world = h("div", { class: "pm-world" }), map = h("div", { class: "pm-map plm", tabIndex: 0, "aria-label": "플러그인 코드 지도" }, world);
  const banner = h("div", { class: "plm-err", hidden: true });
  let sel = ctx.sel || null, R = null, pos = new Map(), cycle = new Map();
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
  const pick = (id) => { if (sel !== id) cycle.delete(id); sel = id; ctx.setSel?.(id); mark(); ed.jump(lineOf(id)); };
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
    for (const x of R.hooks) cols[1].push(node(x.id, x.label, `${x.api} · ${x.line}번째 줄`, x.line));
    for (const f of R.funcs) cols[2].push(node(f.id, f.name, `${f.line}번째 줄${f.calls ? ` · ${f.calls}곳에서 부름` : ""}`, f.line, f.calls ? "" : " lone"));
    for (const a of R.apis) cols[3].push(node(a.id, a.label, [...new Set(a.uses.map((u) => u.name))].slice(0, 3).join(", ") + ` · ${a.uses.length}곳`, a.uses[0]?.line ?? 1));
    const els = [], heads = [];
    cols.forEach((list, c) => { const x = c * (W + CG); heads.push(h("div", { class: "plm-h", style: `left:${x}px;top:0;width:${W}px` }, HEAD[c], h("small", {}, String(list.length))));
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
    banner.hidden = !R.error;
    if (R.error) banner.replaceChildren(ic("x"), h("span", {}, `코드를 끝까지 읽지 못했어요 — ${R.error.line}번째 줄: ${R.error.msg}. 거기까지 읽은 것만 보여요.`), h("button", { class: "b flat", onclick: () => ed.jump(R.error.line) }, "그 줄로"));
    if (sel && !pos.has(sel)) sel = null;
    mark();
  }
  map.onpointerdown = (e) => { if (e.target.closest(".pm-node,.zoom")) return; map.setPointerCapture(e.pointerId); map.classList.add("panning"); const sx = e.clientX - vp.x, sy = e.clientY - vp.y; map.onpointermove = (m) => { vp.x = m.clientX - sx; vp.y = m.clientY - sy; apply(); }; };
  map.onpointerup = map.onpointercancel = () => { map.onpointermove = null; map.classList.remove("panning"); };
  map.onwheel = (e) => { e.preventDefault(); const r = map.getBoundingClientRect(); if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY / 300), e.clientX - r.left, e.clientY - r.top); else { vp.x -= e.deltaX; vp.y -= e.deltaY; apply(); } };
  map.onkeydown = (e) => { if (e.target !== map) return; if (e.key === "+" || e.key === "=") zoomAt(1.2); else if (e.key === "-") zoomAt(1 / 1.2); else if (e.key === "Escape") { sel = null; mark(); } };
  paint();
  const el = h("div", { class: "pmw" }, h("div", { class: "pm-left" }, banner, map, zoom, h("div", { class: "legend pm-leg" }, ...["arg", "hook", "fn", "api"].map((k) => h("span", {}, h("i", { class: "bkdot", style: `background:${KIND[k][1]}` }), KIND[k][0])), h("small", { class: "mu" }, "누르면 그 줄로 · API는 누를 때마다 다음 쓰는 곳"))), h("aside", { class: "pm-panel plm-panel", "aria-label": "코드" }, ed));
  requestAnimationFrame(() => { fit(); if (sel) pick(sel); });
  return el;
}
