// 지도 보기: 로어북·꾸미기(정규식)·동작(Lua·트리거)·변수를 한 판에 노드로 보여 준다.
// 배치는 브라우저 레이아웃(폴더 = 상자, 노드 = 칩)에 맡기고, 그린 뒤 위치를 재서 SVG로 선을 긋는다.
//   실선 화살표  : 연쇄(rule.chain) — 켜지면 대상도 확률로 같이 켠다
//   점선         : 조건(rule.cond with/without) — 다른 항목이 켜졌는지/안 켜졌는지 본다
//   가는 선      : 변수 읽기·쓰기 — 고른 노드의 것만 그린다(전부 그리면 읽을 수 없다)
import { h, ic } from "./lib.js";
import { ruleOf, ridOf, folderIdOf, parentOf, defaultRule, nativeContent, bodyOf } from "../../vendor/atelier/src/engine/lorerules.js";
import { syncLoreTrigger, isLoreTrigger } from "../../vendor/atelier/src/engine/lorelua.js";
import { newId } from "../../vendor/atelier/src/engine/util.js";
// 맨 앞 트리거가 사용자가 쓴 Lua인가 (Dusk가 만든 로어북 규칙 Lua는 빼고)
export const userLua = (trig) => trig?.[0]?.effect?.[0]?.type === "triggerlua" && !isLoreTrigger(trig[0]);

// ---- 연쇄 고치기 (순수: 배열을 바로 바꾼다. 화면은 app.js의 change()로 감싼다) ----
// 연쇄는 Dusk 규칙이 붙은 항목에서만 돈다 → 규칙이 없으면 기본 규칙(키워드로 켜짐, 확률 100%)을 붙이고
// 내용을 리스가 읽는 모양(@@activate + 변수 문)으로 감싼다. 규칙 계산은 봇에 같이 들어가는 Lua 트리거가 한다.
export function ensureRule(e) {
  const x = (e.extentions ??= {}); if (!x.da_rid) x.da_rid = newId();
  if (!ruleOf(e)) { const rule = { ...defaultRule(), scan: Math.max(1, Number(e.scanDepth) || 4) }; x.da_rule = rule; e.content = nativeContent(e.content ?? "", rule, x.da_rid); }
  return x.da_rid;
}
// 편집 칸에서는 본문만 보여 주고, 고치면 다시 감싼다. '항상 전하기'는 규칙의 조건을 비우는 것(빈 조건 = 매 턴 켜짐)
export function ruledView(e) {
  return {
    get content() { return ruleOf(e) ? bodyOf(e.content) : e.content ?? ""; },
    set content(v) { const r = ruleOf(e); e.content = r ? nativeContent(v, r, ridOf(e)) : v; },
    get alwaysActive() { const r = ruleOf(e); return r ? !(r.cond ?? []).some((c) => c.t === "keys") : !!e.alwaysActive; },
    set alwaysActive(v) { e.alwaysActive = !!v; const r = e.extentions?.da_rule; if (!r) return; const rest = (r.cond ?? []).filter((c) => c.t !== "keys"); r.cond = v ? rest : [{ t: "keys" }, ...rest]; }
  };
}
// 로어북이 바뀌면 봇에 같이 들어가는 규칙 Lua를 맞춘다 (바뀐 게 없으면 그대로)
export function syncRules(o, k) { const r = syncLoreTrigger(o[k.trig] ?? [], o[k.lore] ?? []); if (r.changed) o[k.trig] = r.triggers; return r.changed; }
export const chainOf = (a, b) => (ruleOf(a)?.chain ?? []).find((c) => c.rid === ridOf(b)) ?? null;
// dir: { ab: 확률|null, ba: 확률|null } — null이면 그 방향을 없앤다
export function setChain(o, k, ai, bi, dir) {
  const lore = o[k.lore], a = lore[ai], b = lore[bi]; if (!a || !b || a === b) return;
  const one = (s, t, prob) => { if (prob == null && !ruleOf(s)) return; const rid = ensureRule(t); ensureRule(s); const r = s.extentions.da_rule, l = (r.chain ??= []).filter((c) => c.rid !== rid); if (prob != null) l.push({ rid, prob: Math.max(1, Math.min(100, Math.round(Number(prob) || 100))) }); r.chain = l; };
  one(a, b, dir.ab); one(b, a, dir.ba);
  o[k.trig] = syncLoreTrigger(o[k.trig] ?? [], lore).triggers;
}

const NAME = (x) => x.comment || x.key || "(이름 없음)";
const WHEN = { editdisplay: "화면", editoutput: "출력", editinput: "입력", editprocess: "요청", edittrans: "번역", disabled: "끔" };
const uniq = (a) => [...new Set(a.filter(Boolean))];
// 글에서 변수 읽기·쓰기 찾기 (CBS와 Lua)
export function varsIn(text) {
  const t = String(text ?? ""), r = [], w = [];
  for (const m of t.matchAll(/\{\{\s*(getvar|getglobalvar|setvar|addvar|setdefaultvar)::([^:}]+)/g)) (m[1].startsWith("get") ? r : w).push(m[2].trim());
  for (const m of t.matchAll(/\b(getChatVar|getGlobalVar|setChatVar|setGlobalVar)\s*\(\s*[^,]+,\s*["']([^"']+)["']/g)) (m[1].startsWith("get") ? r : w).push(m[2].trim());
  const mine = (x) => !/^da_/.test(x); // da_로 시작하는 건 Dusk 규칙이 쓰는 내부 변수
  return { r: uniq(r).filter(mine), w: uniq(w).filter(mine) };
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
  const pc = (p) => (p != null && Number(p) !== 100 ? p + "%" : "");
  for (const n of nodes) for (const c of n.rule?.chain ?? []) { const t = byRid.get(c.rid); if (!t || t === n) continue; const back = edges.find((e) => e.kind === "chain" && e.from === t.id && e.to === n.id); if (back) { back.both = true; back.pba = c.prob; back.label = back.pab === c.prob ? pc(c.prob) : `${back.pab ?? 100}% ⇄ ${c.prob ?? 100}%`; } else edges.push({ kind: "chain", from: n.id, to: t.id, a: n, b: t, pab: c.prob, label: pc(c.prob) }); }
  for (const n of nodes) for (const c of n.rule?.cond ?? []) if ((c.t === "with" || c.t === "without") && byRid.get(c.rid)) edges.push({ kind: c.t, from: byRid.get(c.rid).id, to: n.id });
  // 폴더 나무: 부모가 없는(또는 없는 폴더를 가리키는) 것은 맨 위
  for (const f of folders.values()) { const p = folders.get(f.parent); if (p && p !== f) p.subs.push(f); }
  const top = [], free = [];
  for (const n of nodes) { const p = folders.get(n.parent); (p ? p.kids : free).push(n); }
  for (const f of folders.values()) if (!folders.get(f.parent) || f.parent === f.fid) top.push(f);
  const regex = (o[k.regex] ?? []).map((x, i) => { const n = { id: "r" + i, t: "regex", i, name: x.comment || "(이름 없음)", x, state: x.type === "disabled" ? "off" : "idle", tag: WHEN[x.type] ?? x.type }; const io = varsIn((x.in ?? "") + "\n" + (x.out ?? "")); for (const a of io.r) { v(a).r.push(n.id); edges.push({ kind: "read", from: "v:" + a, to: n.id }); } for (const a of io.w) { v(a).w.push(n.id); edges.push({ kind: "write", from: n.id, to: "v:" + a }); } return n; });
  const trig = o[k.trig] ?? [], act = [], code = userLua(trig) ? trig[0].effect[0].code ?? "" : "";
  if (code) { const fns = [...code.matchAll(/function\s+([\w.:]+)\s*\(/g)].map((m) => m[1]); const n = { id: "lua", t: "lua", i: 0, name: "Lua", sub: fns.slice(0, 6).join(" · ") + (fns.length > 6 ? ` 외 ${fns.length - 6}` : ""), state: "idle" }; act.push(n); const io = varsIn(code); for (const a of io.r) { v(a).r.push(n.id); edges.push({ kind: "read", from: "v:" + a, to: n.id }); } for (const a of io.w) { v(a).w.push(n.id); edges.push({ kind: "write", from: n.id, to: "v:" + a }); } }
  const rest = trig.filter((t) => !isLoreTrigger(t)).length - (code ? 1 : 0); if (rest > 0) act.push({ id: "trig", t: "trig", i: 0, name: "트리거", sub: `${rest}개`, state: "idle" });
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
  const mk = ctx.marks ?? {}, MK = { new: "새로", chg: "수정", del: "삭제" };
  const node = (n) => h("button", { class: `nd s-${n.state}${mk[n.name] ? " m-" + mk[n.name] : ""}${n.id === sel ? " sel" : ""}${near.has(n.id) ? " near" : ""}${n.rule ? " ruled" : ""}`, "data-id": n.id, title: [STATE[n.state], ctx.why?.get(n.i), n.group && `택일 그룹: ${n.group}`].filter(Boolean).join("\n"), onclick: (e) => { e.stopPropagation(); ctx.pick(n); } },
    n.t === "lore" ? h("span", { class: "pt", title: "끌어서 다른 설정에 놓으면 연쇄", onpointerdown: (e) => startLink(e, n) }) : null, h("span", { class: "dot" }), h("span", { class: "nm" }, n.name), mk[n.name] ? h("span", { class: "pm" }, MK[mk[n.name]]) : n.group ? h("span", { class: "grp" }, n.group) : null,
    n.keys?.length && n.state !== "always" ? h("span", { class: "sub keys" }, n.keys.slice(0, 3).map((x) => h("i", {}, x)), n.keys.length > 3 ? `+${n.keys.length - 3}` : null) : n.state === "always" ? h("span", { class: "sub" }, "항상 전해요") : n.sub ? h("span", { class: "sub" }, n.sub) : n.tag ? h("span", { class: "sub" }, n.tag) : null);
  const count = (f) => f.kids.length + f.subs.reduce((s, x) => s + count(x), 0), lit = (f) => f.kids.filter((n) => n.state === "active").length + f.subs.reduce((s, x) => s + lit(x), 0);
  const HUES = [265, 200, 155, 30, 330, 95, 0, 180];
  const box = (f, d = 0, hue = null) => { const shut = fold.has(f.id), on = lit(f), c = f.x.extentions?.da_folder?.color; hue ??= HUES[M.top.indexOf(f) % HUES.length] ?? 265;
    const kind = /^\[소속\]/.test(f.x.comment ?? "") ? "소속" : /^\[장소\]/.test(f.x.comment ?? "") ? "장소" : "";
    return h("div", { class: `fb d${d}${shut ? " shut" : ""}`, "data-id": f.id, style: c ? `--fc:${c}` : `--fc:hsl(${hue} 55% 55%)` },
    h("button", { class: "fh", "aria-expanded": String(!shut), onclick: () => { shut ? fold.delete(f.id) : fold.add(f.id); ctx.redraw(); } }, ic("back"), h("i", { class: "fdot" }), h("b", {}, f.name), kind ? h("span", { class: "fkind" }, kind) : null, h("span", { class: "cnt" + (on ? " lit" : "") }, on ? `${on}/${count(f)}` : String(count(f)))),
    shut ? null : h("div", { class: "fk" }, f.subs.map((x) => box(x, d + 1, hue)), f.kids.map(node))); };
  const lane = (title, n, icon, kids, cls = "") => h("section", { class: "lane " + cls }, h("h3", {}, ic(icon), title, n != null ? h("small", {}, String(n)) : null), h("div", { class: "lk" }, kids));
  const varNode = (v) => h("button", { class: `nd var${v.id === sel ? " sel" : ""}${near.has(v.id) ? " near" : ""}`, "data-id": v.id, onclick: (e) => { e.stopPropagation(); ctx.pick({ id: v.id, t: "var" }); } }, h("span", { class: "nm" }, "$" + v.name), h("span", { class: "sub" }, [v.init != null ? `처음 ${v.init || "빈 값"}` : "", `읽음 ${v.r.length} · 씀 ${v.w.length}`].filter(Boolean).join(" · ")));
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.classList.add("wires");
  const inner = h("div", { class: "mapin" }, svg,
    lane("세계", M.total, "book", [...M.top.map((f) => box(f)), ...M.free.map(node), ...Object.entries(mk).filter(([nm, m]) => m === "new" && !M.nodes.some((x) => x.name === nm) && !M.regex.some((x) => x.name === nm)).map(([nm]) => h("div", { class: "nd ghost m-new" }, h("span", { class: "dot" }), h("span", { class: "nm" }, nm), h("span", { class: "pm" }, "새로"), h("span", { class: "sub" }, "수정안을 적용하면 생겨요"))), M.total ? null : h("p", { class: "mu" }, "설정 카드가 없어요")], "wide"),
    h("div", { class: "lanes" }, lane("꾸미기", M.regex.length, "brush", M.regex.length ? M.regex.map(node) : h("p", { class: "mu" }, "없어요")), lane("동작", null, "bolt", M.act.length ? M.act.map(node) : h("p", { class: "mu" }, "없어요")), lane("변수", M.vars.length, "var", M.vars.length ? M.vars.map(varNode) : h("p", { class: "mu" }, "쓰는 변수가 없어요"))));
  const vp = ctx.view, el = h("div", { class: "map" + (sel ? " focus" : ""), tabIndex: 0, "aria-label": "지도", onclick: () => ctx.pick(null) }, inner,
    h("div", { class: "legend" }, ...["active", "always", "idle", "off"].map((s) => h("span", { class: "s-" + s }, h("i", { class: "dot" }), STATE[s])), h("span", {}, h("i", { class: "ln chain" }), "연쇄"), h("span", {}, h("i", { class: "ln cond" }), "조건")),
    h("div", { class: "zoom" }, h("button", { "aria-label": "축소", onclick: (e) => { e.stopPropagation(); zoomBy(1 / 1.2); } }, "−"), h("button", { "aria-label": "원래 크기", onclick: (e) => { e.stopPropagation(); vp.x = vp.y = 0; vp.z = 1; apply(); } }, Math.round(vp.z * 100) + "%"), h("button", { "aria-label": "확대", onclick: (e) => { e.stopPropagation(); zoomBy(1.2); } }, "+"), h("button", { class: "fit", onclick: (e) => { e.stopPropagation(); fit(); } }, "전체 보기")));
  // 화면에 다 들어오게: 판 크기를 재서 배율을 맞춘다(키우지는 않는다)
  const fit = () => { const r = el.getBoundingClientRect(), w = inner.scrollWidth, hh = inner.scrollHeight - 120; vp.z = Math.max(0.25, Math.min(1, (r.width - 20) / w, (r.height - 20) / hh)); vp.x = Math.max(10, (r.width - w * vp.z) / 2); vp.y = 10; apply(); requestAnimationFrame(wire); };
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
    svg.replaceChildren(defs); mids.clear();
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
      svg.append(mk("path", { d, "data-a": e.from, "data-b": e.to, class: `w ${e.kind}${hot ? " hot" : ""}`, "marker-end": e.kind === "chain" ? "url(#ah)" : "url(#ahm)", ...(e.both ? { "marker-start": "url(#ah)" } : {}) }));
      if (e.kind === "chain") { const last = svg.lastChild, mid = last.getPointAtLength(last.getTotalLength() / 2); lx = mid.x; ly = mid.y; const hit = mk("path", { d, class: "hit" }); hit.addEventListener("click", (ev) => { ev.stopPropagation(); popEdge(e, lx, ly); }); svg.append(hit); mids.set(e.from + ">" + e.to, [lx, ly]); }
      if (e.label) { const t = mk("text", { x: lx, y: ly - 8, class: "wl" }); t.textContent = e.label; svg.append(t); }
    }
  };
  // ---- 끌어서 잇기: 위쪽 점을 눌러 끌고 다른 설정 노드에 놓는다 ----
  const mids = new Map(); let pop = null;
  const toMap = (cx, cy) => { const r = inner.getBoundingClientRect(); return [(cx - r.left) / vp.z, (cy - r.top) / vp.z]; };
  function startLink(e, n) {
    e.stopPropagation(); e.preventDefault(); closePop(); const src = inner.querySelector(`[data-id="${n.id}"]`).getBoundingClientRect(), [sx, sy] = toMap(src.left + src.width / 2, src.top);
    const tmp = document.createElementNS(svg.namespaceURI, "path"); tmp.setAttribute("class", "w chain temp"); tmp.setAttribute("marker-end", "url(#ah)"); svg.append(tmp); el.classList.add("linking");
    const target = (ev) => document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.nd[data-id^="l"]');
    const move = (ev) => { const [x, y] = toMap(ev.clientX, ev.clientY), lift = Math.max(30, Math.abs(y - sy) * 0.3); tmp.setAttribute("d", `M${sx} ${sy}C${sx} ${sy - lift},${x} ${y - lift},${x} ${y}`); for (const d of inner.querySelectorAll(".nd.drop")) d.classList.remove("drop"); const t = target(ev); if (t && t.dataset.id !== n.id) t.classList.add("drop"); };
    const up = (ev) => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); tmp.remove(); el.classList.remove("linking"); const t = target(ev); for (const d of inner.querySelectorAll(".nd.drop")) d.classList.remove("drop"); if (!t || t.dataset.id === n.id) return;
      const b = M.nodes.find((x) => x.id === t.dataset.id); if (!b) return; const had = chainOf(n.x, b.x); if (!had) ctx.link(n.i, b.i, { ab: 100, ba: chainOf(b.x, n.x)?.prob ?? null }); ctx.afterLink = { from: n.id, to: b.id }; ctx.redraw(); };
    addEventListener("pointermove", move); addEventListener("pointerup", up); move(e);
  }
  // 선 가운데 옵션: 방향(→ ← ⇄), 확률, 끊기
  function closePop(keep) { pop?.remove(); pop = null; if (!keep) ctx.afterLink = null; }
  function popEdge(e, x, y) {
    closePop(true); ctx.afterLink = { from: e.from, to: e.to }; const A = e.a, B = e.b, pab = chainOf(A.x, B.x)?.prob ?? null, pba = chainOf(B.x, A.x)?.prob ?? null, dir = pab != null && pba != null ? "both" : pab != null ? "ab" : "ba";
    const num = (v, set) => h("label", { class: "pp" }, h("input", { type: "number", min: 1, max: 100, value: v ?? 100, onchange: (ev) => set(ev.target.value) }), "%");
    const save = (ab, ba) => { ctx.link(A.i, B.i, { ab, ba }); ctx.afterLink = { from: e.from, to: e.to }; ctx.redraw(); };
    const opt = (d, label, t) => h("button", { class: dir === d ? "on" : "", title: t, onclick: () => save(d === "ba" ? null : pab ?? pba ?? 100, d === "ab" ? null : pba ?? pab ?? 100) }, label);
    pop = h("div", { class: "epop", role: "dialog", "aria-label": "연쇄 옵션", onclick: (ev) => ev.stopPropagation(), onpointerdown: (ev) => ev.stopPropagation() },
      h("div", { class: "seg" }, opt("ab", `${A.name} → ${B.name}`, "앞이 켜지면 뒤도 켠다"), opt("ba", "←", `${B.name}이(가) 켜지면 ${A.name}도`), opt("both", "⇄ 쌍방", "어느 쪽이 켜져도 다른 쪽을 켠다")),
      h("div", { class: "row2" }, dir !== "ba" ? h("span", { class: "mu" }, "→ 확률", num(pab, (v) => save(v, pba))) : null, dir !== "ab" ? h("span", { class: "mu" }, "← 확률", num(pba, (v) => save(pab, v))) : null, h("button", { class: "b flat bad", onclick: () => { ctx.link(A.i, B.i, { ab: null, ba: null }); ctx.redraw(); } }, "끊기")));
    pop.style.left = x * vp.z + vp.x + "px"; pop.style.top = y * vp.z + vp.y + "px"; el.append(pop);
  }
  el.addEventListener("pointerdown", () => closePop());
  requestAnimationFrame(() => requestAnimationFrame(() => { wire(); const al = ctx.afterLink; if (al) { const e = M.edges.find((x) => x.kind === "chain" && ((x.from === al.from && x.to === al.to) || (x.from === al.to && x.to === al.from))), m = e && mids.get(e.from + ">" + e.to); if (m) popEdge(e, m[0], m[1]); else ctx.afterLink = null; } }));
  el.rewire = wire;
  el.addEventListener("pointerover", (e) => { const id = e.target.closest?.("[data-id]")?.dataset.id; if (id === el.hov) return; el.hov = id; for (const p of svg.querySelectorAll(".w")) p.classList.toggle("hov", !!id && (p.dataset.a === id || p.dataset.b === id)); });
  return el;
}
