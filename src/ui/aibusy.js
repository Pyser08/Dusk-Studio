// AI 작업 중 표시 — 앱의 모든 AI 요청을 한곳에서 센다(host.js runLLMModel이 부른다. 시험 대화만 app.js go()가 직접).
//   화면 위쪽 작은 막대: 무슨 일 · 모델 · 받은 글자 · 지난 시간 · 멈추기. 이미 그 자리에서 '쓰는 중'이 보이면(inline) 막대는 숨긴다.
//   새 AI 기능: api.runLLMModel({ messages, mode, label: "무슨 일", inline?: () => 보이나, onText?, signal? })만 쓰면 표시·멈추기가 따라온다.
import { h, ic } from "./lib.js";
import { liveTail } from "./live.js";

export const STOPPED = "멈췄어요. 내용은 그대로예요.";
const jobs = new Set(); let bar = null, timer = null, modelOf = () => "";
export const setModelName = (f) => { modelOf = f; };
export const busyJobs = () => [...jobs];

// → { text(받은 글), end(), stop() }. onStop: 멈추기를 눌렀을 때 요청을 끊는 일
export function startJob({ label = "AI 작업", mode = "model", inline, onStop } = {}) {
  const j = { label, model: modelOf(mode), n: 0, tail: "", at: Date.now(), inline, stopped: false,
    text: (t) => { j.n = t.length; j.raw = t; }, end: () => { jobs.delete(j); paint(); }, stop: () => { if (j.stopped) return; j.stopped = true; onStop?.(); j.end(); } };
  jobs.add(j); timer ??= setInterval(paint, 250); paint(); return j;
}
const seen = (j) => { try { return !!j.inline?.(); } catch { return false; } };
const secs = (ms) => { const s = Math.floor(ms / 1000); return s < 60 ? `${s}초` : `${Math.floor(s / 60)}분 ${s % 60}초`; };
function paint() {
  if (!jobs.size) { clearInterval(timer); timer = null; }
  const list = [...jobs].filter((j) => !seen(j)), j = list.at(-1);
  if (!j) { bar?.remove(); bar = null; return; }
  if (!bar) { const t = h("span", { class: "aj-t" }), m = h("small", { class: "mu" }), p = h("small", { class: "aj-p" });
    bar = h("div", { class: "aijob", role: "status", "aria-label": "AI 작업 중" }, h("span", { class: "pulse" }), h("div", { class: "aj-b" }, h("div", { class: "aj-h" }, t, m), p), h("button", { type: "button", class: "b flat", "aria-label": "AI 작업 멈추기", onclick: () => bar.job?.stop() }, ic("stop"), "멈추기")); Object.assign(bar, { t, m, p }); }
  // 창(dialog)이 떠 있으면 그 안에 둬야 보이고 눌린다
  const home = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body; if (bar.parentElement !== home) home.append(bar);
  const body = j.raw ? liveTail(j.raw).body || (/^\s*[{[<]/.test(j.raw) ? "" : j.raw) : "";
  bar.job = j; bar.t.textContent = j.label + (list.length > 1 ? ` 외 ${list.length - 1}개` : ""); bar.m.textContent = [j.model, j.n ? j.n.toLocaleString() + "자" : "생각하는 중", secs(Date.now() - j.at)].filter(Boolean).join(" · ");
  bar.p.textContent = body.replace(/\s+/g, " ").slice(-90); bar.p.hidden = !body.trim();
}
