// 무거운 파일을 받는 동안 띄우는 진행 창: 지금 단계 · 퍼센트 막대(엔진이 알려 줄 때) · 지난 시간 · 취소
// 엔진(RisuBard)이 alertStore로 보내는 'wait'·'progress' 알림을 받아 보여 주고, 설치(importSession)가 진행 중이면
// '취소하고 되돌리기'로 엔진의 cancelImport를 부른다. 앱 자신의 단계(저장 등)는 step()으로 바꾼다.
import { h, toast } from "./lib.js";

let cur = null;
export const busy = () => !!cur;
const clock = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

// fn(step) — step(글, 퍼센트?)로 단계를 바꾼다. 이미 받는 중이면 겹쳐 시작하지 않는다.
export async function withProgress(title, fn, { engine = null, delay = 250 } = {}) {
  if (cur) { toast("지금 받는 중인 파일이 있어요. 끝난 뒤 다시 해 주세요", { bad: true }); return undefined; }
  const t0 = Date.now(), msg = h("p", { class: "ldp-msg" }, "준비하는 중…"), fill = h("i"), bar = h("div", { class: "ldp-bar busy", role: "progressbar", "aria-label": "진행" }, fill);
  const pct = h("b", { class: "ldp-pct" }), time = h("small", { class: "mu" }, "0:00 지남");
  const stop = h("button", { class: "b flat", type: "button", hidden: true, onclick: () => { stop.disabled = true; stop.textContent = "되돌리는 중…"; try { engine?.cancelImport?.(); } catch {} } }, "취소하고 되돌리기");
  const box = h("div", { class: "ldp", role: "status", "aria-live": "polite", hidden: true },
    h("div", { class: "ldp-card" }, h("b", { class: "ldp-title" }, title), msg, h("div", { class: "ldp-row" }, bar, pct), h("div", { class: "ldp-row" }, time, h("span", { class: "grow" }), stop),
      h("small", { class: "mu" }, "큰 파일은 몇 분 걸릴 수 있어요. 끝날 때까지 앱을 끄지 말아 주세요.")));
  const set = (text, p) => {
    if (text) msg.textContent = String(text).trim();
    const n = Number(p);
    if (p !== undefined && p !== null && p !== "" && Number.isFinite(n)) { const v = Math.max(0, Math.min(100, n)); bar.classList.remove("busy"); fill.style.width = v + "%"; bar.setAttribute("aria-valuenow", String(Math.round(v))); pct.textContent = Math.round(v) + "%"; }
    else if (p === null) { bar.classList.add("busy"); fill.style.width = ""; bar.removeAttribute("aria-valuenow"); pct.textContent = ""; }
  };
  const subs = [];
  try { if (engine?.alertStore) subs.push(engine.alertStore.subscribe((a) => { if (!a) return; if (a.type === "progress") set(a.msg, a.submsg); else if (a.type === "wait" || a.type === "wait2") set(a.msg, null); })); } catch {}
  try { if (engine?.importSession) subs.push(engine.importSession.subscribe((s) => { stop.hidden = !(s?.phase === "installing" || s?.phase === "rolling-back"); if (s?.phase === "rolling-back") { stop.disabled = true; stop.textContent = "되돌리는 중…"; } })); } catch {}
  const tick = setInterval(() => { time.textContent = clock(Date.now() - t0) + " 지남"; }, 500);
  const show = setTimeout(() => { box.hidden = false; }, delay);
  document.body.append(box);
  cur = { set };
  try { return await fn(set); }
  finally { cur = null; clearTimeout(show); clearInterval(tick); for (const u of subs) { try { u(); } catch {} } box.remove(); }
}
