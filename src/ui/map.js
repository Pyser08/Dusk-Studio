// 지도 보기: 로어북·꾸미기(정규식)·동작(Lua·트리거)·변수를 한 판에 노드로 보여 준다.
// 배치는 브라우저 레이아웃(폴더 = 상자, 노드 = 칩)에 맡기고, 그린 뒤 위치를 재서 SVG로 선을 긋는다.
//   실선 화살표  : 연쇄(rule.chain) — 켜지면 대상도 확률로 같이 켠다
//   점선         : 조건(rule.cond with/without) — 다른 항목이 켜졌는지/안 켜졌는지 본다
//   가는 선      : 변수 읽기·쓰기 — 고른 노드의 것만 그린다(전부 그리면 읽을 수 없다)
import { h, ic } from "./lib.js";
import { ruleOf, ridOf, folderIdOf, parentOf } from "../../vendor/atelier/src/engine/lorerules.js";

const NAME = (x) => x.comment || x.key || "(이름 없음)";
const WHEN = { editdisplay: "화면", editoutput: "출력", editinput: "입력", editprocess: "요청", edittrans: "번역", disabled: "끔" };
const uniq = (a) => [...new Set(a.filter(Boolean))];
// 글에서 변수 읽기·쓰기 찾기 (CBS와 Lua)
export function varsIn(text) {
  const t = String(text ?? ""), r = [], w = [];
  for (const m of t.matchAll(/\{\{\s*(getvar|getglobalvar|setvar|addvar|setdefaultvar)::([^:}]+)/g)) (m[1].startsWith("get") ? r : w).push(m[2].trim());
  for (const m of t.matchAll(/\b(getChatVar|getGlobalVar|setChatVar|setGlobalVar)\s*\(\s*[^,]+,\s*["']([^"']+)["']/g)) (m[1].startsWith("get") ? r : w).push(m[2].trim());
  return { r: uniq(r), w: uniq(w) };
}

// 판에 올릴 것 모으기 (순수: 시험할 수 있게 DOM 없이)
export function mapModel(o, k) {
  const lore = o[k.lore] ?? [], nodes = [], folders = new Map(), edges = [], vars = new Map();
  const v = (name) => { if (!vars.has(name)) vars.set(name, { id: "v:" + name, name, r: [], w: [] }); return vars.get(name); };
  const byRid = new Map();
  lore.forEach((x, i) => { const fid = folderIdOf(x); if (fid) folders.set(fid, { id: "f:" + fid, fid, i, name: NAME(x).replace(/^\[(소속|장소)\]\s*/, ""), parent: parentOf(x), x, kids: [], subs: [] }); });
  lore.forEach((x, i) => {
    if (folderIdOf(x)) return;
    const rule = ruleOf(x), n = { id: "l" + i, t: "lore", i, name: NAME(x), x, rule, parent: parentOf(x), state: x.enabled === false ? "off" : x.alwaysActive ? "always" : "idle", group: rule?.group?.trim() || "", keys: (x.key ?? "").split(",").map((s) => s.trim()).filter(Boolean) };
    nodes.push(n); const rid = ridOf(x); if (rid) byRid.set(rid, n);
    const io = varsIn(x.content); for (const s of rule?.set ?? []) if (s.name) io.w.push(String(s.name).trim()); for (const c of rule?.cond ?? []) if (c.t === "var" && c.name) io.r.push(String(c.name).trim());
    for (const a of uniq(io.r)) { v(a).r.push(n.id); edges.push({ kind: "read", from: "v:" + a, to: n.id }); }
    for (const a of uniq(io.w)) { v(a).w.push(n.id); edges.push({ kind: "write", from: n.id, to: "v:" + a }); }
  });
  for (const n of nodes) for (const c of n.rule?.chain ?? []) { const t = byRid.get(c.rid); if (t) edges.push({ kind: "chain", from: n.id, to: t.id, label: c.prob != null && c.prob !== 100 ? c.prob + "%" : "" }); }
  for (const n of nodes) for (const c of n.rule?.cond ?? []) if ((c.t === "with" || c.t === "without") && byRid.get(c.rid)) edges.push({ kind: c.t, from: byRid.get(c.rid).id, to: n.id });
  // 폴더 나무: 부모가 없는(또는 없는 폴더를 가리키는) 것은 맨 위
  for (const f of folders.values()) { const p = folders.get(f.parent); if (p && p !== f) p.subs.push(f); }
  const top = [], free = [];
  for (const n of nodes) { const p = folders.get(n.parent); (p ? p.kids : free).push(n); }
  for (const f of folders.values()) if (!folders.get(f.parent) || f.parent === f.fid) top.push(f);
  const regex = (o[k.regex] ?? []).map((x, i) => { const n = { id: "r" + i, t: "regex", i, name: x.comment || "(이름 없음)", x, state: x.type === "disabled" ? "off" : "idle", tag: WHEN[x.type] ?? x.type }; const io = varsIn((x.in ?? "") + "\n" + (x.out ?? "")); for (const a of io.r) { v(a).r.push(n.id); edges.push({ kind: "read", from: "v:" + a, to: n.id }); } for (const a of io.w) { v(a).w.push(n.id); edges.push({ kind: "write", from: n.id, to: "v:" + a }); } return n; });
  const trig = o[k.trig] ?? [], act = [], code = trig[0]?.effect?.[0]?.type === "triggerlua" ? trig[0].effect[0].code ?? "" : "";
  if (code) { const fns = [...code.matchAll(/function\s+([\w.:]+)\s*\(/g)].map((m) => m[1]); const n = { id: "lua", t: "lua", i: 0, name: "Lua", sub: fns.slice(0, 6).join(" · ") + (fns.length > 6 ? ` 외 ${fns.length - 6}` : ""), state: "idle" }; act.push(n); const io = varsIn(code); for (const a of io.r) { v(a).r.push(n.id); edges.push({ kind: "read", from: "v:" + a, to: n.id }); } for (const a of io.w) { v(a).w.push(n.id); edges.push({ kind: "write", from: n.id, to: "v:" + a }); } }
  const rest = trig.length - (code ? 1 : 0); if (rest > 0) act.push({ id: "trig", t: "trig", i: 0, name: "트리거", sub: `${rest}개`, state: "idle" });
  for (const line of String(o.defaultVariables ?? "").split("\n")) { const m = line.match(/^\s*([^=\s]+)\s*=(.*)$/); if (m) v(m[1]).init = m[2].trim(); }
  return { nodes, folders, top, free, regex, act, vars: [...vars.values()].sort((a, b) => a.name.localeCompare(b.name)), edges, total: nodes.length };
}

const STATE = { active: "이번에 켜짐", always: "항상 켜짐", idle: "키워드를 기다림", off: "꺼 둠" };
// ctx: { o, k, open(t,i), sel: 노드 id, fold: Set(폴더 id, 접힌 것), view: {x,y,z}, active: Set(로어북 i), why: Map(i→이유), redraw() }
export function mapEl(ctx) {
  const M = mapModel(ctx.o, ctx.k), fold = ctx.fold, sel = ctx.sel;
  if (ctx.autoFold && !ctx.fold.size && M.total > 80) for (const f of M.folders.values()) fold.add(f.id);
  for (const n of M.nodes) if (ctx.active?.has(n.i) && n.state !== "off") n.state = "active";
  const near = new Set(sel ? M.edges.filter((e) => e.from === sel || e.to === sel).flatMap((e) => [e.from, e.to]) : []);
  const node = (n) => h("button", { class: `nd s-${n.state}${n.id === sel ? " sel" : ""}${near.has(n.id) ? " near" : ""}${n.rule ? " ruled" : ""}`, "data-id": n.id, title: [STATE[n.state], ctx.why?.get(n.i), n.group && `택일 그룹: ${n.group}`].filter(Boolean).join("\n"), onclick: (e) => { e.stopPropagation(); ctx.pick(n); } },
    h("span", { class: "dot" }), h("span", { class: "nm" }, n.name), n.group ? h("span", { class: "grp" }, n.group) : null,
    n.keys?.length ? h("span", { class: "sub" }, n.keys.slice(0, 3).join(", ") + (n.keys.length > 3 ? "…" : "")) : n.sub ? h("span", { class: "sub" }, n.sub) : n.tag ? h("span", { class: "sub" }, n.tag) : null);
  const count = (f) => f.kids.length + f.subs.reduce((s, x) => s + count(x), 0), lit = (f) => f.kids.filter((n) => n.state === "active").length + f.subs.reduce((s, x) => s + lit(x), 0);
  const box = (f, d = 0) => { const shut = fold.has(f.id), on = lit(f); return h("div", { class: `fb d${d % 3}${shut ? " shut" : ""}`, "data-id": f.id },
    h("button", { class: "fh", "aria-expanded": String(!shut), onclick: () => { shut ? fold.delete(f.id) : fold.add(f.id); ctx.redraw(); } }, ic("back"), h("b", {}, f.name), h("small", {}, `${count(f)}` + (on ? ` · ${on} 켜짐` : ""))),
    shut ? null : h("div", { class: "fk" }, f.subs.map((x) => box(x, d + 1)), f.kids.map(node))); };
  const lane = (title, kids, cls = "") => h("section", { class: "lane " + cls }, h("h3", {}, title), h("div", { class: "lk" }, kids));
  const varNode = (v) => h("button", { class: `nd var${v.id === sel ? " sel" : ""}${near.has(v.id) ? " near" : ""}`, "data-id": v.id, onclick: (e) => { e.stopPropagation(); ctx.pick({ id: v.id, t: "var" }); } }, h("span", { class: "nm" }, "$" + v.name), h("span", { class: "sub" }, [v.init != null ? `처음 ${v.init || "빈 값"}` : "", `읽음 ${v.r.length} · 씀 ${v.w.length}`].filter(Boolean).join(" · ")));
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.classList.add("wires");
  const inner = h("div", { class: "mapin" }, svg,
    lane(`세계 ${M.total}`, [...M.top.map((f) => box(f)), ...M.free.map(node), M.total ? null : h("p", { class: "mu" }, "설정 카드가 없어요")], "wide"),
    h("div", { class: "lanes" }, lane(`꾸미기 ${M.regex.length}`, M.regex.length ? M.regex.map(node) : h("p", { class: "mu" }, "없어요")), lane("동작", M.act.length ? M.act.map(node) : h("p", { class: "mu" }, "없어요")), lane(`변수 ${M.vars.length}`, M.vars.length ? M.vars.map(varNode) : h("p", { class: "mu" }, "쓰는 변수가 없어요"))));
  const vp = ctx.view, el = h("div", { class: "map", tabIndex: 0, "aria-label": "지도", onclick: () => ctx.pick(null) }, inner,
    h("div", { class: "legend" }, ...["active", "always", "idle", "off"].map((s) => h("span", { class: "s-" + s }, h("i", { class: "dot" }), STATE[s])), h("span", {}, h("i", { class: "ln chain" }), "연쇄"), h("span", {}, h("i", { class: "ln cond" }), "조건")),
    h("div", { class: "zoom" }, h("button", { "aria-label": "축소", onclick: (e) => { e.stopPropagation(); zoomBy(1 / 1.2); } }, "−"), h("button", { "aria-label": "원래 크기", onclick: (e) => { e.stopPropagation(); vp.x = vp.y = 0; vp.z = 1; apply(); } }, Math.round(vp.z * 100) + "%"), h("button", { "aria-label": "확대", onclick: (e) => { e.stopPropagation(); zoomBy(1.2); } }, "+")));
  const apply = () => { inner.style.transform = `translate(${vp.x}px,${vp.y}px) scale(${vp.z})`; const z = el.querySelector(".zoom button:nth-child(2)"); if (z) z.textContent = Math.round(vp.z * 100) + "%"; };
  const zoomBy = (f, cx, cy) => { const r = el.getBoundingClientRect(); cx ??= r.width / 2; cy ??= r.height / 2; const z = Math.min(2.5, Math.max(0.25, vp.z * f)); vp.x = cx - ((cx - vp.x) * z) / vp.z; vp.y = cy - ((cy - vp.y) * z) / vp.z; vp.z = z; apply(); };
  el.onwheel = (e) => { e.preventDefault(); if (e.ctrlKey || e.metaKey) { const r = el.getBoundingClientRect(); zoomBy(Math.exp(-e.deltaY / 300), e.clientX - r.left, e.clientY - r.top); } else { vp.x -= e.deltaX; vp.y -= e.deltaY; apply(); } };
  let drag = null; el.onpointerdown = (e) => { if (e.button !== 0 || e.target.closest("button")) return; drag = { x: e.clientX - vp.x, y: e.clientY - vp.y, moved: false }; el.setPointerCapture(e.pointerId); };
  el.onpointermove = (e) => { if (!drag) return; drag.moved = true; vp.x = e.clientX - drag.x; vp.y = e.clientY - drag.y; apply(); el.classList.add("panning"); };
  el.onpointerup = (e) => { if (drag?.moved) e.stopPropagation(); drag = null; el.classList.remove("panning"); };
  el.addEventListener("click", (e) => { if (el.classList.contains("panning")) e.stopPropagation(); }, true);
  apply();
  // 선 긋기: 노드가 접힌 폴더 안이면 그 폴더 상자에 붙인다
  const wire = () => {
    const pos = new Map(), base = inner.getBoundingClientRect(), z = vp.z;
    for (const d of inner.querySelectorAll("[data-id]")) { const r = d.getBoundingClientRect(); pos.set(d.dataset.id, { x: (r.left - base.left) / z, y: (r.top - base.top) / z, w: r.width / z, h: r.height / z }); }
    const where = (id) => { if (pos.has(id)) return pos.get(id); const n = M.nodes.find((x) => x.id === id); let f = n && M.folders.get(n.parent); while (f) { if (pos.has(f.id) && fold.has(f.id)) return pos.get(f.id); f = M.folders.get(f.parent); } return null; };
    svg.setAttribute("width", inner.scrollWidth); svg.setAttribute("height", inner.scrollHeight);
    const NS = svg.namespaceURI, mk = (t, a) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
    const defs = mk("defs", {}); for (const [id, c] of [["ah", "var(--ac)"], ["ahm", "var(--mu)"]]) { const m = mk("marker", { id, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 9, markerHeight: 9, markerUnits: "userSpaceOnUse", orient: "auto-start-reverse" }); m.append(mk("path", { d: "M0 0L10 5L0 10z", fill: c })); defs.append(m); }
    svg.replaceChildren(defs);
    for (const e of M.edges) {
      const isVar = e.kind === "read" || e.kind === "write"; if (isVar && !(sel && (e.from === sel || e.to === sel))) continue;
      const a = where(e.from), b = where(e.to); if (!a || !b || a === b) continue;
      // 연쇄·조건: 위쪽 점에서 나가 위쪽 점으로 들어간다. 같은 열(위아래로 붙은 노드)이면 옆으로 둥글게 돌아간다.
      // 변수 선: 서로 마주 보는 옆면끼리 잇는다.
      const acx = a.x + a.w / 2, bcx = b.x + b.w / 2; let d, lx, ly;
      if (isVar || Math.abs(acx - bcx) < Math.min(a.w, b.w) * 0.6) {
        const right = isVar ? bcx >= acx : true, ax = right ? a.x + a.w : a.x, bx = isVar ? (right ? b.x : b.x + b.w) : b.x + b.w, ay = a.y + a.h / 2, by = b.y + b.h / 2, bend = isVar ? (right ? 60 : -60) : 26 + Math.abs(by - ay) * 0.12;
        d = isVar ? `M${ax} ${ay}C${ax + bend} ${ay},${bx - bend} ${by},${bx} ${by}` : `M${ax} ${ay}C${ax + bend} ${ay},${bx + bend} ${by},${bx} ${by}`; lx = Math.max(ax, bx) + bend * 0.8; ly = (ay + by) / 2;
      } else {
        const ax = acx, ay = a.y, bx = bcx, by = b.y, lift = Math.max(36, Math.abs(bx - ax) * 0.2 + Math.abs(by - ay) * 0.1);
        d = `M${ax} ${ay}C${ax} ${ay - lift},${bx} ${by - lift},${bx} ${by}`; lx = (ax + bx) / 2; ly = Math.min(ay, by) - lift * 0.75;
      }
      const hot = sel && (e.from === sel || e.to === sel);
      svg.append(mk("path", { d, class: `w ${e.kind}${hot ? " hot" : ""}`, "marker-end": e.kind === "chain" ? "url(#ah)" : isVar || e.kind === "with" || e.kind === "without" ? "url(#ahm)" : "" }));
      if (e.label) { const t = mk("text", { x: lx, y: ly, class: "wl" }); t.textContent = e.label; svg.append(t); }
    }
  };
  requestAnimationFrame(() => requestAnimationFrame(wire));
  el.rewire = wire;
  return el;
}
