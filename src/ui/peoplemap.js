// 인물만 보기: 지도에서 인물 노드만 또렷하게 두고, 인물을 누르면 이어진 노드가 그 둘레로 펼쳐진다.
// 자리는 화면에서만 옮긴다(transform). 지도에 저장된 배치·폴더 접힘은 그대로다.
const ANG = Math.PI * 2, KO = { attach: "붙음", chain: "켜면", chained: "켜짐", both: "서로 켬", with: "켜졌을 때만", without: "안 켜졌을 때만", need: "이게 켜져야", ban: "이게 꺼져야", read: "읽음", write: "바꿈", place: "소속" };
const ORDER = ["attach", "place", "rel", "chain", "cond", "var"];

// 한 인물에 이어진 것 (순수). id = 노드 id, label = 선에 적을 말, via = 관계 노드를 거쳐 이어진 상대 인물이면 그 관계 노드 id
export function fanOf(M, id) {
  const me = M.nodes.find((n) => n.id === id), out = new Map(); if (!me) return [];
  const rid = me.x.extentions?.da_rid, add = (to, kind, label, via) => { if (!to || to === id) return; const o = out.get(to); if (!o) out.set(to, { id: to, kind, label, ...(via ? { via } : {}) }); else if (label && !via && !o.via && !o.label.split(" · ").includes(label)) o.label = o.label ? o.label + " · " + label : label; };
  const gdesc = (fid) => M.folders.get(fid)?.kids.find((n) => n.gdesc)?.id;
  if (rid) for (const n of M.nodes) if (n.attach === rid) add(n.id, "attach", KO.attach);
  add(gdesc(me.parent), "place", M.folders.get(me.parent)?.kind === "region" ? "지역" : KO.place);
  for (const e of M.edges) {
    const from = e.from === id, o = from ? e.to : e.to === id ? e.from : null; if (!o) continue;
    if (e.kind === "rel" && !from) { add(o, "rel", M.edges.find((q) => q.kind === "rel" && q.from === o && q.label)?.label || "관계"); for (const q of M.edges) if (q.kind === "rel" && q.from === o && q.to !== id) add(q.to, "rel", "", o); }
    else if (e.kind === "chain") add(o, "chain", e.both ? KO.both : from ? KO.chain : KO.chained);
    else if (e.kind === "with") add(o, "cond", from ? KO.with : KO.need);
    else if (e.kind === "without") add(o, "cond", from ? KO.without : KO.ban);
    else if (e.kind === "read" || e.kind === "write") add(o, "var", KO[e.kind]);
    else if (e.kind === "place") add(o.startsWith("f:") ? gdesc(o.slice(2)) : o, "place", KO.place);
  }
  // 관계 노드로 이어진 상대는 다른 선이 있어도 관계 노드 바깥에 둔다 (관계 노드가 먼저 오게)
  return [...out.values()].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || !!a.via - !!b.via);
}

// 둘레 자리 (순수). c = 가운데 상자 {x,y,w,h}, items = [{id,w,h,via}] → { id: {x,y} } (왼쪽 위). 서로도, 가운데와도 겹치지 않는다
export function fanLayout(c, items, gap = 30) {
  const cx = c.x + c.w / 2, cy = c.y + c.h / 2, put = [{ ...c }], out = {}, at = new Map();
  const gx = gap * 2.6, hit = (a) => put.some((b) => a.x < b.x + b.w + gx && b.x < a.x + a.w + gx && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap);
  const ring = items.filter((x) => !x.via), far = items.filter((x) => x.via);
  const place = (it, ang, r0) => { for (let r = r0; ; r += 16) { const a = { x: cx + Math.cos(ang) * r * 1.25 - it.w / 2, y: cy + Math.sin(ang) * r - it.h / 2, w: it.w, h: it.h }; if (r < 20000 && hit(a)) continue; put.push(a); out[it.id] = { x: Math.round(a.x), y: Math.round(a.y) }; at.set(it.id, { ang, r }); return; } };
  ring.forEach((it, i) => place(it, -Math.PI / 2 + (i * ANG) / ring.length, 130));
  for (const it of far) { const v = at.get(it.via) ?? { ang: 0, r: 130 }; place(it, v.ang, v.r + 40); }
  return out;
}

// 지도에 붙이기. env = { el, inner, svg, vp, M, keyOf, apply, wire, get/set(펼친 인물의 열쇠), hint, fitT, fitB }
export function peopleView(env) {
  const { el, inner, svg, vp, M } = env, calm = matchMedia("(prefers-reduced-motion:reduce)").matches, EASE = "cubic-bezier(.2,1.25,.35,1)";
  const nd = (id) => inner.querySelector(`.nd[data-id="${CSS.escape(id)}"]`), ids = () => M.nodes.filter((n) => n.kind === "person").map((n) => n.id);
  let turn = 0, cur = null;                       // cur = { id, items: [{…, el, x, y, dx, dy}] }
  // 판 위 자리(옮기기 전). transform은 offsetLeft에 안 들어가므로 움직이는 중에도 맞다
  const base = (x) => { let l = 0, t = 0; for (let e = x; e && e !== inner; e = e.offsetParent) { l += e.offsetLeft; t += e.offsetTop; if (e !== x) { l += e.clientLeft; t += e.clientTop; } } return { x: l, y: t, w: x.offsetWidth, h: x.offsetHeight }; };
  const look = (rects, move) => { if (!rects.length) return; const r = el.getBoundingClientRect(), P = 24, x0 = Math.min(...rects.map((q) => q.x)), y0 = Math.min(...rects.map((q) => q.y)), x1 = Math.max(...rects.map((q) => q.x + q.w)), y1 = Math.max(...rects.map((q) => q.y + q.h)), W = r.width - P * 2 - 36, H = r.height - env.fitT - env.fitB;
    vp.z = Math.max(0.2, Math.min(1, W / (x1 - x0), H / (y1 - y0))); vp.x = P + (W - (x1 - x0) * vp.z) / 2 - x0 * vp.z; vp.y = env.fitT + (H - (y1 - y0) * vp.z) / 2 - y0 * vp.z;
    const go = move && !calm; inner.classList.toggle("glide", !!go); env.apply(); clearTimeout(inner.gt); if (go) inner.gt = setTimeout(() => inner.classList.remove("glide"), 520); };
  const lines = (c, items, anim) => { for (const x of svg.querySelectorAll(".fw,.fwl")) x.remove(); const NS = svg.namespaceURI, mid = (q) => [q.x + q.w / 2, q.y + q.h / 2], by = new Map(items.map((x) => [x.id, x]));
    // 상자 테두리에서 시작하고 끝나게 자른 선
    const edge = (q, [tx, ty]) => { const [mx, my] = mid(q), dx = tx - mx, dy = ty - my, k = Math.min(dx ? q.w / 2 / Math.abs(dx) : 9, dy ? q.h / 2 / Math.abs(dy) : 9, 1); return [mx + dx * k, my + dy * k]; };
    items.forEach((it, i) => { const from = by.get(it.via) ?? c, a = edge(from, mid(it)), b = edge(it, mid(from)), p = document.createElementNS(NS, "path"); p.setAttribute("d", `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`); p.setAttribute("class", "fw k-" + it.kind); p.setAttribute("pathLength", "1"); p.dataset.to = it.id; svg.append(p);
      if (anim) p.animate([{ strokeDasharray: "1 1", strokeDashoffset: 1 }, { strokeDasharray: "1 1", strokeDashoffset: 0 }], { duration: 300, delay: i * 45, fill: "backwards" });
      if (it.label) { const t = document.createElementNS(NS, "text"); t.setAttribute("x", (a[0] + b[0]) / 2); t.setAttribute("y", (a[1] + b[1]) / 2 + 4); t.setAttribute("class", "fwl k-" + it.kind); t.textContent = it.label; svg.append(t); if (anim) t.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 220 + i * 45, fill: "backwards" }); } }); };
  const clear = () => { for (const x of inner.querySelectorAll(".fan,.fanc")) { x.classList.remove("fan", "fanc"); x.style.transform = ""; } for (const x of svg.querySelectorAll(".fw,.fwl")) x.remove(); el.classList.remove("fanned"); cur = null; };
  const people = (move) => look(ids().map(nd).filter(Boolean).map(base), move);
  const hint = () => env.hint(cur ? (cur.items.length ? `이어진 노드 ${cur.items.length}개 · 한 번 더 누르면 열려요 · 빈 곳을 누르면 접혀요` : "아직 이어진 노드가 없어요 · 한 번 더 누르면 열려요") : ids().length ? `인물 ${ids().length}명 · 누르면 이어진 노드가 펼쳐져요` : "아직 인물 노드가 없어요");
  function open(id, anim = true) { const me = ++turn, c0 = nd(id); clear(); if (!c0) { env.set(null); return hint(); }
    const go = anim && !calm, c = base(c0), items = fanOf(M, id).map((it) => ({ ...it, el: nd(it.id) })).filter((it) => it.el).map((it) => ({ ...it, ...((b) => ({ bx: b.x, by: b.y, w: b.w, h: b.h }))(base(it.el)) }));
    for (const it of items) if (it.via && !items.some((x) => x.id === it.via)) delete it.via;
    const pos = fanLayout(c, items); el.classList.add("fanned"); c0.classList.add("fanc"); cur = { id, items };
    items.forEach((it, i) => { Object.assign(it, pos[it.id]); it.el.classList.add("fan"); const to = `translate(${it.x - it.bx}px,${it.y - it.by}px)`; it.el.style.transform = to;
      // 인물은 제자리에서, 나머지는 고른 인물 한가운데에서 튀어나온다
      if (go) it.el.animate([it.el.dataset.person ? { transform: "none" } : { transform: `translate(${c.x + c.w / 2 - it.w / 2 - it.bx}px,${c.y + c.h / 2 - it.h / 2 - it.by}px) scale(.15)`, opacity: 0 }, { transform: to, opacity: 1 }], { duration: 420, delay: i * 45, easing: EASE, fill: "backwards" }); });
    env.set(env.keyOf(id)); lines(c, items, go); look([c, ...items], anim); hint(); return me; }
  function shut(anim = true) { if (!cur) return; const me = ++turn, { id, items } = cur, c = base(nd(id)); env.set(null); for (const x of svg.querySelectorAll(".fw,.fwl")) x.remove();
    if (!anim || calm) { clear(); people(false); env.wire(); return hint(); }
    const run = items.map((it, i) => it.el.animate([{ transform: it.el.style.transform, opacity: 1 }, it.el.dataset.person ? { transform: "none" } : { transform: `translate(${c.x + c.w / 2 - it.w / 2 - it.bx}px,${c.y + c.h / 2 - it.h / 2 - it.by}px) scale(.15)`, opacity: 0 }], { duration: 220, delay: (items.length - 1 - i) * 15, easing: "ease-in", fill: "both" }));
    Promise.allSettled(run.map((a) => a.finished)).then(() => { if (me === turn) { clear(); people(true); hint(); setTimeout(() => { if (me === turn && el.isConnected) env.wire(); }, 540); } for (const a of run) a.cancel(); }); }
  // 인물을 누르면 열기 대신 펼친다. 펼친 인물을 다시 누르면 평소처럼 연다
  el.addEventListener("click", (e) => { if (e.shiftKey || e.metaKey || e.ctrlKey || el.classList.contains("panning") || e.target.closest("button,.epop")) return;
    const r = e.target.closest(".ref"), x = r ? nd(r.dataset.ref) : e.target.closest(".nd[data-person]"); if (!x?.dataset.person || !inner.contains(x) || cur?.id === x.dataset.id) return; e.stopPropagation(); open(x.dataset.id); }, true);
  const view = () => (cur ? look([base(nd(cur.id)), ...cur.items], true) : people(true));
  return { open, shut, people, view, hint, on: () => !!cur, ids, lines: () => cur && lines(base(nd(cur.id)), cur.items, false) };
}
