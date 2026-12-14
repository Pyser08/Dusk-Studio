// 움직임 한곳에 모으기. 이 앱은 값이 바뀔 때마다 화면을 통째로 다시 그리므로 CSS 등장 애니메이션을 그냥 붙이면 글 쓰는 동안 계속 튄다.
// 그래서 '새로 열렸다 · 다른 화면이 됐다 · 자리가 바뀌었다'를 앞 상태와 견줘 알아낸 때에만 돌린다.
// scale·translate 속성만 쓴다(transform으로 자리를 잡는 요소와 안 부딪힘). 운영체제의 '동작 줄이기'가 켜져 있으면 아무것도 안 한다.
const calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
export const POP = "cubic-bezier(.2,1.45,.4,1)", EASE = "cubic-bezier(.2,.85,.25,1)";
export const play = (el, kf, o = {}) => (!el?.isConnected || calm() ? null : el.animate(kf, { duration: 280, easing: POP, fill: "backwards", ...o }));
const IN = [{ opacity: 0, scale: 0.86, translate: "0 14px" }, { opacity: 1, scale: 1, translate: "0 0" }];
// 여럿이 차례로 쫙
export const stagger = (els, { step = 26, max = 32, kf = IN, duration = 340, delay = 0 } = {}) => [...els].slice(0, max).forEach((e, i) => play(e, kf, { delay: delay + i * step, duration }));

// ---- 누르면 통 ----
// 누르는 동안 줄이면 가장자리 눌림이 씹히므로 누른 뒤에 튄다. 눌러서 화면이 다시 그려졌으면 같은 자리에 새로 생긴 같은 단추를 튕긴다.
const HIT = "button,[role=button],[role=tab],[role=menuitem],summary,.chip", same = (a, b) => a.tagName === b.tagName && (a.getAttribute("aria-label") ?? a.textContent) === (b.getAttribute("aria-label") ?? b.textContent);
const again = (el, r, sel) => { if (el.isConnected) return el; const x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest(sel); return x && same(x, el) ? x : null; };
const tap = (e) => { const el = e.target.closest?.(HIT); if (!el || el.disabled || e.target.closest("input,textarea,select,.hit")) return; const r = el.getBoundingClientRect(); if (!r.width) return;
  requestAnimationFrame(() => { const x = again(el, r, HIT); if (!x) return; const k = Math.min(0.1, 9 / Math.max(r.width, r.height)); play(x, [{ scale: 1 - k, easing: "ease-out" }, { scale: 1 + k * 0.55, offset: 0.5, easing: "ease-in-out" }, { scale: 1 }], { duration: 260, easing: "linear", fill: "none" }); }); };
// 스위치: 동그라미가 늘어났다 붙는다
const flip = (e) => { const el = e.target; if (el?.type !== "checkbox") return; const r = el.getBoundingClientRect(), on = el.checked;
  requestAnimationFrame(() => { const x = el.isConnected ? el : document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (x?.type !== "checkbox" || x.checked !== on) return; const [a, b] = on ? ["2px", "16px"] : ["16px", "2px"];
    play(x, [{ left: a, width: "14px" }, { left: on ? "8px" : "2px", width: "22px", offset: 0.4 }, { left: b, width: "14px" }], { pseudoElement: "::after", duration: 260, easing: EASE }); }); };

// ---- 새로 뜨는 것 ----
let at = { x: 0, y: 0, t: -1e9 };
const fromTap = (el) => { const r = el.getBoundingClientRect(), on = performance.now() - at.t < 600; el.style.transformOrigin = on ? `${Math.max(0, Math.min(r.width, at.x - r.left))}px ${Math.max(0, Math.min(r.height, at.y - r.top))}px` : "50% 0"; };
const NEW = [
  [".menu", (m) => { fromTap(m); play(m, [{ opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1 }], { duration: 220 }); if (m.children.length <= 24) [...m.children].forEach((b, i) => play(b, [{ opacity: 0, translate: "0 -8px" }, { opacity: 1, translate: "0 0" }], { duration: 200, delay: 20 + i * 12, easing: EASE })); }],
  [".epop:not(.still)", (m) => play(m, [{ opacity: 0, scale: 0.85, translate: "0 -6px" }, { opacity: 1, scale: 1, translate: "0 0" }], { duration: 240 })],
  ["dialog", (d) => { play(d, [{ opacity: 0, scale: 0.88, translate: "0 22px" }, { opacity: 1, scale: 1, translate: "0 0" }], { duration: 320 }); }],
  [".toast", (t) => play(t, [{ opacity: 0, scale: 0.8, translate: "0 26px" }, { opacity: 1, scale: 1, translate: "0 0" }], { duration: 360 })],
  [".aijob", (t) => play(t, [{ opacity: 0, scale: 0.8, translate: "0 -26px" }, { opacity: 1, scale: 1, translate: "0 0" }], { duration: 360 })],
  [".setpage,.fz", (t) => play(t, [{ opacity: 0, translate: "0 18px" }, { opacity: 1, translate: "0 0" }], { duration: 260, easing: EASE })],
];
// 숨어 있다가 나타나는 것 (hidden이 풀릴 때)
const side = (t) => play(t, [{ opacity: 0, translate: "56px 0", scale: 0.97 }, { opacity: 1, translate: "0 0", scale: 1 }], { duration: 340 }), rise = (t) => play(t, [{ opacity: 0, translate: "0 24px", scale: 0.96 }, { opacity: 1, translate: "0 0", scale: 1 }], { duration: 320 });
const SHOW = [[".sheet,.test,.pv", side], [".talk,.bulk,.pbar", rise]];
// 닫힐 때: 지운 자리에 모습만 잠깐 남겨 밀어낸다
export function leave(el) { if (!el || el.hidden || calm()) return; const g = el.cloneNode(true), y = el.querySelector(".sb")?.scrollTop ?? 0; g.inert = true; g.setAttribute("aria-hidden", "true"); g.style.pointerEvents = "none"; for (const x of [g, ...g.querySelectorAll("*")]) for (const a of ["id", "aria-label", "data-key", "data-id", "role"]) x.removeAttribute(a); g.classList.add("leaving"); el.after(g); const s = g.querySelector(".sb"); if (s) s.scrollTop = y;
  g.animate([{ opacity: 1, translate: "0 0" }, { opacity: 0, translate: "48px 0" }], { duration: 150, easing: "ease-in", fill: "forwards" }).finished.finally(() => g.remove()); }

// ---- 화면이 바뀐 것 ----
// look()이 주는 지금 상태를 앞 상태와 견준다. { screen, sheet, msgs: [대화, 개수], } — 같으면(다시 그리기만 한 것) 아무것도 안 한다
export function start(look) {
  addEventListener("pointerdown", (e) => { at = { x: e.clientX, y: e.clientY, t: performance.now() }; }, true); addEventListener("click", tap, true); addEventListener("change", flip, true);
  const $ = (s) => document.querySelector(s), $$ = (s) => document.querySelectorAll(s); let was = {};
  const check = () => { const s = look(), now = { screen: s.screen, sheet: s.sheet, talk: !!$(".pdock .talk,.ndock .talk"), rows: $$(".pa-rvl>*,.talk .rc").length, chat: s.chat, n: $$(".test .msg").length }, old = was; was = now;
    if (now.screen !== old.screen && !s.map) { const E = $$("#app .hm:not([hidden]) .tile,#app .hm:not([hidden]) .newtile"), C = E.length ? E : $$(".board .cd,.board .pm-node,.board .plm-n"); stagger(C, { step: C[0]?.classList.contains("pm-node") ? 22 : 18 }); }
    if (now.sheet && old.sheet && now.sheet !== old.sheet) stagger($$(".sheet .sb>*"), { step: 18, max: 12, duration: 240, kf: [{ opacity: 0, translate: "22px 0" }, { opacity: 1, translate: "0 0" }] });
    if (now.talk && !old.talk) rise($(".pdock .talk,.ndock .talk"));
    if (now.rows && !old.rows) stagger($$(".pa-rvl>*,.talk .rc"), { step: 22, max: 20, duration: 260, delay: 60 });
    if (now.chat === old.chat && old.n && now.n > old.n && now.n - old.n <= 2) for (const m of [...$$(".test .msg")].slice(old.n)) play(m, [{ opacity: 0, scale: 0.9, translate: "0 22px" }, { opacity: 1, scale: 1, translate: "0 0" }], { duration: 340 }); };
  new MutationObserver((list) => { if (calm()) return; const seen = new Set();
    for (const r of list) { if (r.type === "attributes") { const t = r.target; if (r.oldValue === null || t.hidden || seen.has(t) || !t.isConnected) continue; seen.add(t); SHOW.find(([s]) => t.matches(s))?.[1](t); continue; }
      for (const n of r.addedNodes) if (n.nodeType === 1 && n.isConnected && !seen.has(n)) { const hit = NEW.find(([s]) => n.matches(s)); if (hit) { seen.add(n); hit[1](n); } } }
    check(); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"], attributeOldValue: true });
}

// ---- 지도: 자리가 바뀐 노드는 미끄러지고, 새 노드는 튀어나오고, 없어진 노드는 쪼그라든다 ----
const boxOf = (x) => x.parentElement?.closest("[data-key]") ?? null;
// 판 위 자리(확대·이동과 상관없이, 통 튀는 중이어도 가운데 기준이라 맞다). 움직이는 중이면 지금 보이는 자리
export function shot(inner) { const m = new Map(); if (!inner?.isConnected) return m; const b = inner.getBoundingClientRect(), z = b.width / inner.offsetWidth || 1; for (const x of inner.querySelectorAll("[data-key]")) { const r = x.getBoundingClientRect(); m.set(x.dataset.key, { el: x, x: (r.left + r.width / 2 - b.left) / z - x.offsetWidth / 2, y: (r.top + r.height / 2 - b.top) / z - x.offsetHeight / 2, box: x.dataset.box !== undefined, p: boxOf(x)?.dataset.key ?? "" }); } return m; }
// was가 없으면 처음 연 지도(차례로 등장). done = 다 움직인 뒤 선을 다시 긋기
export function settle(inner, was, done) { if (calm() || !inner.isConnected) return; const now = shot(inner), run = [], D = new Map(); let i = 0;
  if (!was?.size) { const N = [...now.values()].filter((q) => !q.box); N.slice(0, 48).forEach((q, n) => run.push(play(q.el, [{ opacity: 0, scale: 0.6, translate: "0 18px" }, { opacity: getComputedStyle(q.el).opacity, scale: 1, translate: "0 0" }], { delay: n * 16, duration: 360 }))); }
  else { if (now.size - [...now.keys()].filter((k) => was.has(k)).length > 60) return;
    for (const [k, q] of now) { const o = was.get(k), p = D.get(q.p) ?? { x: 0, y: 0 };
      if (!o) { D.set(k, { ...p, born: true }); if (!p.born) run.push(play(q.el, [{ opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1 }], { duration: 380, delay: Math.min(i++, 20) * 24 })); continue; }
      const d = { x: o.x - q.x, y: o.y - q.y }; D.set(k, d); const x = d.x - p.x, y = d.y - p.y; if (Math.hypot(x, y) > 3 && !p.born) run.push(play(q.el, [{ translate: `${x}px ${y}px` }, { translate: "0 0" }], { duration: 380, easing: "cubic-bezier(.25,1.2,.4,1)" })); }
    for (const [k, o] of was) if (!now.has(k) && !o.box && run.length < 80) { const g = o.el.cloneNode(true); for (const x of [g, ...g.querySelectorAll("*")]) for (const a of ["data-key", "data-id", "data-person", "data-ref", "role", "aria-label"]) x.removeAttribute(a); g.inert = true; g.setAttribute("aria-hidden", "true"); Object.assign(g.style, { position: "absolute", left: o.x + "px", top: o.y + "px", pointerEvents: "none", zIndex: 1 }); inner.append(g); g.animate([{ opacity: 0.9, scale: 1 }, { opacity: 0, scale: 0.4 }], { duration: 200, easing: "ease-in", fill: "forwards" }).finished.finally(() => g.remove()); } }
  const A = run.filter(Boolean); if (!A.length) return; const svg = inner.querySelector(".wires"); svg?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: was?.size ? 220 : 340, fill: "backwards" });
  Promise.allSettled(A.map((a) => a.finished)).then(() => inner.isConnected && done?.()); }
