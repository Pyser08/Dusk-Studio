// 사이드 패널 가로 크기 조절: 패널 안쪽 가장자리(edge)를 끌면 폭이 바뀌고, 폭은 localStorage에 남는다.
// 손잡이 요소를 따로 두지 않고 패널 자체에서 가장자리 근처 포인터를 잡는다 → 패널 내용을 통째로 다시 그려도 유지된다.
const ZONE = 7;
const LS = (k) => "dusk.w." + k;

// opts: key(저장 이름), edge("left"|"right": 끄는 쪽), min, max(px 또는 함수), apply(w)(폭 적용), when()(지금 조절 가능한지)
export function sizable(el, { key, edge = "left", min = 240, max = () => innerWidth - 200, apply, when = () => true }) {
  const lim = (w) => Math.round(Math.max(min, Math.min(typeof max === "function" ? max() : max, w)));
  const set = apply ?? ((w) => { el.style.width = w + "px"; });
  const saved = +localStorage.getItem(LS(key));
  if (saved) set(lim(saved));
  const near = (e) => {
    if (!when()) return false;
    const r = el.getBoundingClientRect();
    return edge === "left" ? e.clientX - r.left <= ZONE && e.clientX >= r.left - 2 : r.right - e.clientX <= ZONE && e.clientX <= r.right + 2;
  };
  el.addEventListener("pointermove", (e) => { if (!document.body.classList.contains("wsizing")) el.classList.toggle("wedge", near(e)); });
  el.addEventListener("pointerleave", () => el.classList.remove("wedge"));
  el.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !near(e)) return;
    e.preventDefault(); e.stopPropagation();
    const r = el.getBoundingClientRect(), x0 = e.clientX, w0 = r.width;
    let w = w0;
    document.body.classList.add("wsizing");
    const mv = (ev) => { w = lim(edge === "left" ? w0 + (x0 - ev.clientX) : w0 + (ev.clientX - x0)); set(w); };
    const up = () => { removeEventListener("pointermove", mv, true); removeEventListener("pointerup", up, true); document.body.classList.remove("wsizing"); el.classList.remove("wedge"); localStorage.setItem(LS(key), String(w)); dispatchEvent(new Event("resize")); };
    addEventListener("pointermove", mv, true); addEventListener("pointerup", up, true);
  }, true);
  el.addEventListener("dblclick", (e) => { if (near(e)) { localStorage.removeItem(LS(key)); el.style.width = ""; if (apply) apply(null); } }, true);
  return el;
}
