// 페르소나 지도: 가운데 페르소나, 둘레에 섹션 노드. 노드를 누르면 오른쪽 패널에 그 카드가 열린다.
//   보기만 지도일 뿐 저장은 페르소나 글 하나(personaModel) — 리스·다른 앱에서도 그대로 읽힌다.
//   섹션을 끄면 글에서 빠지고 값은 남는다(personaModel.setOff).
import { hl } from "./keyword.js";
import { h, ic } from "./lib.js";
import { personaEl, personaModel, personaDock, shown } from "./persona.js";

const COLORS = ["#3b7ddd", "#1f9d7a", "#9b6cf0", "#c25ec2", "#e08a2c", "#2a9bb5", "#d6a21e", "#6b8e23", "#e5484d", "#8a94a6"];
const W = 210;
// 노드 자리(가운데 기준)와 절반 크기. 많으면(SOP 13~14개) 원 대신 네모로 둘러서 전체 보기에서도 글이 읽히게 한다
const places = (n) => {
  if (n <= 11) return { RX: 430, RY: 300, at: Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; return [Math.cos(a) * 430, Math.sin(a) * 300]; }) };
  const right = Math.ceil((n - 4) / 2), left = n - 4 - right, gap = 105, RX = 370, RY = ((right - 1) * gap) / 2 + 80, col = (k, x) => Array.from({ length: k }, (_, i) => [x, (i - (k - 1) / 2) * gap]);
  return { RX, RY, at: [[120, -RY], ...col(right, RX), [120, RY], [-120, RY], ...col(left, -RX).reverse(), [-120, -RY]] };
};
const short = (t, n = 46) => { t = String(t ?? "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };

// ctx: personaEl의 ctx + { sel, setSel(key) }
export function personaMap(ctx) {
  const p = ctx.p, vp = { x: 0, y: 0, z: 1 };
  const world = h("div", { class: "pm-world" }), map = h("div", { class: "pm-map", tabIndex: 0, "aria-label": ctx.char ? "인물 시트 지도" : "페르소나 지도" }, world);
  const panel = h("aside", { class: "pm-panel", "aria-label": "고르는 칸" });
  let sel = ctx.sel || "head";
  const items = () => { const M = personaModel(p), out = [];
    for (const s of M.secs) { out.push({ key: s.title, s, M });
      if (s === M.ps) out.push({ key: "__tend", s, M, tend: true }); }
    return out; };
  const apply = () => { world.style.transform = `translate(${vp.x}px,${vp.y}px) scale(${vp.z})`; map.classList.toggle("far", vp.z < 0.6); map.style.setProperty("--farfs", Math.min(48, 13 / vp.z) + "px"); map.style.backgroundSize = `${22 * vp.z}px ${22 * vp.z}px`; map.style.backgroundPosition = `${vp.x}px ${vp.y}px`; zl.textContent = Math.round(vp.z * 100) + "%"; };
  const zoomAt = (f, cx, cy) => { const z = Math.max(0.25, Math.min(2, vp.z * f)), r = map.getBoundingClientRect(); cx ??= r.width / 2; cy ??= r.height / 2; vp.x = cx - (cx - vp.x) * (z / vp.z); vp.y = cy - (cy - vp.y) * (z / vp.z); vp.z = z; apply(); };
  const fit = () => { const r = map.getBoundingClientRect(), { RX, RY } = places(items().length); if (!r.width) return; const z = Math.max(0.3, Math.min(1, Math.min(r.width / (RX * 2 + W + 60), (r.height - 120) / (RY * 2 + 110)))); vp.z = z; vp.x = r.width / 2; vp.y = (r.height - 110) / 2; apply(); };   // 아래 AI 입력줄만큼 위로
  const zl = h("button", { "aria-label": "원래 크기", onclick: () => { const r = map.getBoundingClientRect(); vp.z = 1; vp.x = r.width / 2; vp.y = r.height / 2; apply(); } }, "100%");
  const zoom = h("div", { class: "zoom" }, h("button", { "aria-label": "축소", onclick: () => zoomAt(1 / 1.2) }, "−"), zl, h("button", { "aria-label": "확대", onclick: () => zoomAt(1.2) }, "+"), h("button", { class: "fit", onclick: fit }, "전체 보기"));

  const dock = personaDock(ctx); dock.setScope(sel);   // 섹션을 고르면 AI도 그 섹션만 고친다
  const pick = (k) => { sel = k; ctx.setSel?.(k); dock.setScope(k); paintNodes(); paintPanel(); };
  let lt; const later = () => { clearTimeout(lt); lt = setTimeout(() => { if (map.isConnected) paintNodes(); }, 60); };   // 번역이 오면 요약을 한국어로
  function paintNodes() {
    const list = items(), n = list.length, { at } = places(n), svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("class", "pm-lines");
    const M = list[0]?.M ?? personaModel(p);
    let fAll = 0, mAll = 0; for (const s of M.secs) { const ks = M.keysOf(s); mAll += ks.length; fAll += ks.filter(M.filled).length; }
    const center = h("button", { class: "pm-node pm-c" + (sel === "head" ? " sel" : ""), style: `left:${-W / 2 - 20}px;top:-52px;width:${W + 40}px`, onclick: () => pick("head") },
      h("span", { class: "pm-av" }, p.icon ? ctx.avatar.cloneNode(true) : ic("user")), h("span", { class: "pm-ct" }, h("b", {}, p.name || "이름 없음"), h("small", { class: "mu" }, `채운 칸 ${fAll}/${mAll}`), h("span", { class: "pa-bar" }, h("i", { style: `width:${mAll ? (fAll / mAll) * 100 : 0}%` }))));
    const nodes = list.map((it, i) => {
      const [x, y] = at[i], col = COLORS[i % COLORS.length];
      const ln = document.createElementNS(svg.namespaceURI, "line"); ln.setAttribute("x1", "0"); ln.setAttribute("y1", "0"); ln.setAttribute("x2", String(x)); ln.setAttribute("y2", String(y)); ln.setAttribute("stroke", col);
      const { M: m, s } = it, off = !!m.off[s.title];
      let title, cnt, sum, empty;
      if (it.tend) { const t = String(m.vals[m.tk] ?? "").trim(); title = "성향"; cnt = t ? t.split(";").length + "개" : "보통"; const set = Object.values(p.da_axes ?? {}).some(Number.isFinite); sum = t ? short(t.replace(/ — [^;]*/g, ""), 40) : set ? "모두 보통이에요" : "막대로 성향 정하기"; empty = !t && !set; }
      else { const ks = m.keysOf(s), f = ks.filter(m.filled); title = s.ko; cnt = `${f.length}/${ks.length}`; empty = !f.length; sum = empty ? "비어 있어요" : short(f.slice(0, 4).map((k) => shown(m.vals[k], later)).join(" · ")); }
      if (off || empty) ln.setAttribute("stroke-dasharray", "5 5"); svg.append(ln);
      const icon = it.tend ? "spark" : s.icon;
      const sw = it.tend ? null : h("input", { type: "checkbox", class: "pm-sw", checked: !off, title: off ? "꺼짐 — 켜면 글에 다시 들어가요" : "켜짐 — 끄면 이 섹션은 글에서 빠져요(값은 남아요)", "aria-label": `${title} 글에 넣기`,
        onclick: (e) => e.stopPropagation(), onchange: (e) => { m.setOff(s.title, !e.target.checked); ctx.dirty(); paintNodes(); if (sel === s.title || sel === "head") paintPanel(); } });
      return h("div", { class: "pm-node pm-s" + (sel === it.key ? " sel" : "") + (empty ? " pm-empty" : "") + (off || (it.tend && m.off[s.title]) ? " pm-off" : ""), style: `left:${x - W / 2}px;top:${y - 34}px;width:${W}px;--pc:${col}`, "data-key": it.key },
        h("button", { class: "pm-hit", "aria-label": `${title} 열기`, onclick: () => pick(it.key) }),
        h("div", { class: "pm-t" }, h("span", { class: "pm-ic" }, ic(icon)), h("b", {}, title), h("small", { class: "pa-cnt" }, cnt), sw),
        h("small", { class: "pm-sum mu" }, off ? "꺼짐 · " + sum : hl(sum)), h("span", { class: "pm-far" }, title));
    });
    world.replaceChildren(svg, center, ...nodes);
  }
  function paintPanel() {
    const it = items().find((x) => x.key === sel);
    if (sel !== "head" && !it) sel = "head";
    const top = sel === "head" ? null : h("div", { class: "pm-ph" }, h("button", { class: "b flat", onclick: () => pick("head") }, ic("back"), ctx.char ? "인물" : "페르소나"), h("span", { class: "grow" }),
      it && !it.tend && it.M.off[it.s.title] ? h("small", { class: "mu" }, "꺼 둔 섹션이에요. 지도의 스위치로 켜면 글에 들어가요.") : null);
    panel.replaceChildren(...[top, personaEl({ ...ctx, only: sel, onChange: paintNodes })].filter(Boolean));
  }
  // 끌어서 옮기기 · 휠로 확대/축소
  map.onpointerdown = (e) => { if (e.target.closest(".pm-node,.zoom")) return; map.setPointerCapture(e.pointerId); map.classList.add("panning"); const sx = e.clientX - vp.x, sy = e.clientY - vp.y; map.onpointermove = (m) => { vp.x = m.clientX - sx; vp.y = m.clientY - sy; apply(); }; };
  map.onpointerup = map.onpointercancel = () => { map.onpointermove = null; map.classList.remove("panning"); };
  map.onwheel = (e) => { e.preventDefault(); const r = map.getBoundingClientRect(); if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY / 300), e.clientX - r.left, e.clientY - r.top); else { vp.x -= e.deltaX; vp.y -= e.deltaY; apply(); } };
  map.onkeydown = (e) => { if (e.target !== map) return; if (e.key === "+" || e.key === "=") zoomAt(1.2); else if (e.key === "-") zoomAt(1 / 1.2); };
  paintNodes(); paintPanel();
  const el = h("div", { class: "pmw" }, h("div", { class: "pm-left" }, map, zoom, h("div", { class: "legend pm-leg" }, h("small", { class: "mu" }, "노드를 누르면 오른쪽에서 고쳐요 · 스위치를 끄면 글에서 빠져요")), dock.el), panel);
  requestAnimationFrame(() => { fit(); });
  return el;
}
