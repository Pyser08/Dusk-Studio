// 미리보기 창 (오른쪽 아래): 고치는 즉시 결과가 어떻게 보이는지
//   화면 — 예문(없으면 마지막 시험 답변·첫 장면)을 화면 정규식·CBS·Lua(editDisplay)·마크다운까지 거쳐 리스 채팅 화면 그대로 그린다
//          (리스 기본 다크 테마·아바타·이름·배경 HTML·모듈 배경). 그림자 DOM 안이라 봇 CSS가 앱 화면을 건드리지 않는다. 스크립트는 돌지 않는다(리스와 같음).
//   AI가 받는 글 — 이번 턴에 보낼 말을 적으면 모델을 부르지 않고 리스가 실제로 조립하는 요청 글을 그대로 보여 준다(켜지는 설정은 색으로 표시).
//   흐름 — 같은 예문이 단계마다(입력 → 요청 / 출력 → 화면) 어떻게 바뀌는지, 그 단계에서 걸린 정규식 이름까지
//   변수 — 마지막 시험 대화 직전과 지금의 채팅 변수(Lua·CBS가 바꾼 값)를 나란히
import { h, ic } from "./lib.js";
import { risuCss, risuMsgHtml, risuBody, risuBack, risuButton } from "./risuscreen.js";

const STAGES = { in: [["editinput", "입력 정규식", "내가 보낼 때"], ["editprocess", "요청 정규식", "모델에 전할 때"]], out: [["editoutput", "출력 정규식", "답변이 왔을 때"], ["editdisplay", "화면 정규식", "화면에 보일 때"]] };
const BASE = `:host{all:initial;display:block}.risu-screen{min-height:100%;padding:6px 0 10px}.pvnote{position:sticky;bottom:6px;margin:0 12px;padding:6px 10px;border-radius:8px;background:#000c;color:#fff;font:12px/1.4 system-ui,sans-serif}` + risuCss(".risu-screen");

// 바뀐 부분만 표시: 앞뒤로 같은 글자를 걷어 내고 가운데를 강조한다
export function mid(a, b) { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++; return [b.slice(0, i), b.slice(i, b.length - j), b.slice(b.length - j), a.slice(i, a.length - j)]; }
const marked = (a, b) => { if (a === b) return h("span", {}, b); const [x, y, z, gone] = mid(a, b); return h("span", {}, x, gone ? h("del", {}, gone) : null, y ? h("ins", {}, y) : null, z); };
// 그 단계에서 걸리는 정규식 (같은 모드, 꺼지지 않은 것, 찾기 식이 맞는 것)
export function hits(scripts, mode, text) { return (scripts ?? []).map((x, i) => ({ x, i })).filter(({ x }) => { if (x.type !== mode || !x.in) return false; try { return new RegExp(x.in, (x.ableFlag ? x.flag || "g" : "g").replace(/[^dgimsuvy]/g, "")).test(text); } catch { return false; } }); }

// 글 안에서 켜진 설정의 글이 있는 자리를 찾아 조각으로 나눈다: segs = [{ text, n }] → [[글, n 또는 -1], …]
//   설정 글이 통째로 없으면 첫 줄(8자 이상)로라도 자리를 찾는다(CBS로 일부가 바뀐 경우)
export function markSegs(text, segs) {
  const hits = [];
  for (const sg of segs) { const full = String(sg.text ?? "").trim(); if (!full) continue; let at = text.indexOf(full), len = full.length; if (at < 0) { const first = full.split("\n").map((l) => l.trim()).find((l) => l.length >= 8); if (first) { at = text.indexOf(first); len = first.length; } } if (at >= 0 && !hits.some((x) => at < x.at + x.len && x.at < at + len)) hits.push({ at, len, n: sg.n }); }
  hits.sort((a, b) => a.at - b.at); const out = []; let p = 0;
  for (const x of hits) { if (x.at > p) out.push([text.slice(p, x.at), -1]); out.push([text.slice(x.at, x.at + x.len), x.n]); p = x.at + x.len; }
  if (p < text.length || !out.length) out.push([text.slice(p), -1]); return out;
}
const ROLE = { system: "시스템", user: "사용자", assistant: "AI(봇)", function: "함수" };

// ctx: { E, bot, chat, kind, regexKey, sample, setSample, tab, setTab, prev, open(t,i), big, setBig, close, avatar, aiText, setAiText, askAI(text) → { formatted, actives, note } | { error } }
export async function previewEl(ctx) {
  const c = ctx.bot(), E = ctx.E;
  const tabs = h("div", { class: "seg" }, [["view", "화면", "eye"], ["ai", "AI가 받는 글", "book"], ["flow", "흐름", "flow"], ["vars", "변수", "var"]].map(([k, t]) => h("button", { class: ctx.tab === k ? "on" : "", "aria-pressed": String(ctx.tab === k), onclick: () => ctx.setTab(k) }, t)));
  const head = h("div", { class: "pvh" }, h("b", {}, "미리보기"), tabs, ctx.prop ? h("span", { class: "mk m-chg" }, "수정안 적용 시") : null, h("span", { class: "grow" }), h("button", { class: "i", title: ctx.big ? "작게" : "크게", "aria-label": ctx.big ? "작게" : "크게", onclick: ctx.setBig }, ic(ctx.big ? "min" : "max")), h("button", { class: "i", title: "닫기", "aria-label": "미리보기 닫기", onclick: ctx.close }, ic("x")));
  if (!c) return [head, h("div", { class: "pad" }, h("p", { class: "mu" }, ctx.kind === "module" ? "이 모듈을 시험 봇에 켜면 그 봇으로 보여요." : "봇을 고르면 보여요."), ctx.kind === "module" && ctx.enableModule ? h("button", { class: "b pri", onclick: ctx.enableModule }, "모든 봇에서 켜기") : null)];
  const t = ctx.chat(), msgs = t?.message ?? [], last = [...msgs].reverse().find((m) => m.role === "char")?.data;
  const auto = last ?? (t?.fmIndex >= 0 ? c.alternateGreetings?.[t.fmIndex] : c.firstMessage) ?? "";
  const text = ctx.sample || auto;
  const sample = h("textarea", { class: "code", rows: 2, value: ctx.sample, placeholder: auto ? "예문 — 비워 두면 " + (last ? "마지막 시험 답변" : "첫 메시지") + "으로 보여요" : "예문을 적어 보세요 (예: [상태])", "aria-label": "미리보기 예문", oninput: (e) => ctx.setSample(e.target.value) });
  let body;
  if (ctx.tab === "view") {
    // 리스 화면 그대로: 배경(봇+모듈) 위에 메시지 한 개를 리스 표준 테마로. 버튼은 시험 창에서 눌러 본다
    const host = h("div", { class: "pvview" }), root = host.attachShadow({ mode: "open" });
    const back = await risuBack(E, c), role = "char", li = msgs.map((m) => m.role).lastIndexOf("char"), i = ctx.sample ? msgs.length : li >= 0 ? li : -1;
    const html = await risuBody(E, c, text, i, role);
    root.innerHTML = `<style>${BASE}</style><div class="risu-screen">${back ? `<div class="risu-bg">${back}</div>` : ""}${text ? risuMsgHtml({ name: c.name || "봇", avatar: ctx.avatar, html, role, i }) : `<div class="risu-empty">첫 메시지가 비어 있어요.</div>`}</div>`;
    root.addEventListener("click", (e) => { if (!risuButton(e.target)) return; e.preventDefault(); let n = root.querySelector(".pvnote"); if (!n) { n = document.createElement("div"); n.className = "pvnote"; root.querySelector(".risu-screen").append(n); } n.textContent = "버튼(Lua·트리거)은 시험 창에서 눌러 볼 수 있어요."; clearTimeout(n.t); n.t = setTimeout(() => n.remove(), 2200); });
    body = [sample, host];
  } else if (ctx.tab === "ai") {
    // AI가 받는 글: 리스의 '프롬프트 미리보기'로 실제 요청을 조립(모델 안 부름, 원본 대화·변수는 되돌림)
    const ask = h("textarea", { class: "code", rows: 2, value: ctx.aiText ?? "", placeholder: "이번 턴에 내가 보낼 말 — 비워 두면 지금 대화 그대로", "aria-label": "AI가 받는 글 문장", oninput: (e) => ctx.setAiText(e.target.value) });
    let r; try { r = await ctx.askAI(ctx.aiText ?? ""); } catch (e) { r = { error: String(e?.message ?? e) }; }
    if (r?.error) body = [ask, h("p", { class: "mu pad0 bad" }, r.error)];
    else {
      const acts = r.actives ?? [], total = r.formatted.reduce((n, m) => n + String(m.content ?? "").length, 0);
      const chips = acts.map((a, n) => h("button", { class: "chip seg" + (n % 6), title: (a.attrs ? "인물 속성이 합쳐져 있어요. " : "") + (a.region ? "지역 정보가 붙어 있어요. " : "") + "누르면 이 설정을 열어요", onclick: () => (a.i >= 0 ? ctx.open("lore", a.i) : null) }, a.name, a.attrs ? h("small", {}, " +속성") : null, a.region ? h("small", {}, " +지역") : null));
      const segs = acts.map((a, n) => ({ text: a.rendered, n })), raw = acts.map((a, n) => ({ text: a.text, n }));
      const one = (m) => { const t = String(m.content ?? ""), parts = markSegs(t, segs).flatMap(([x, n]) => (n >= 0 ? [[x, n]] : markSegs(x, raw))); return h("details", { class: "aim", open: m.role !== "assistant" || undefined }, h("summary", {}, h("b", {}, ROLE[m.role] ?? m.role), m.name ? h("small", { class: "mu" }, " " + m.name) : null, h("small", { class: "mu" }, ` ${t.length.toLocaleString()}자`)), h("pre", {}, parts.map(([x, n]) => (n >= 0 ? h("mark", { class: "seg" + (n % 6), title: acts[n].name }, x) : x)))); };
      body = [ask, h("p", { class: "mu small pad0" }, `메시지 ${r.formatted.length}개 · 약 ${total.toLocaleString()}자 · 켜진 설정 ${acts.length}개`, r.note ? h("span", {}, " · " + r.note) : null), acts.length ? h("div", { class: "aichips" }, chips) : null, h("div", { class: "aiflow" }, r.formatted.map(one))];
    }
  } else if (ctx.tab === "flow") {
    const run = async (list, start) => { let cur = start; const rows = []; for (const [mode, name, when] of list) { const next = await E.processScript(c, cur, mode), hit = hits(c[ctx.regexKey], mode, cur); rows.push(h("div", { class: "st" + (next !== cur ? " ch" : "") }, h("div", { class: "sth" }, h("b", {}, name), h("small", { class: "mu" }, when), h("span", { class: "grow" }), hit.map(({ x, i }) => h("button", { class: "chip", onclick: () => ctx.open("regex", i) }, x.comment || "(이름 없음)")), next === cur ? h("small", { class: "mu" }, "그대로") : null), next !== cur ? h("pre", {}, marked(cur, next)) : null)); cur = next; } return { rows, end: cur }; };
    const a = await run(STAGES.in, text), b = await run(STAGES.out, text);
    body = [sample, h("div", { class: "flow" }, h("h4", {}, "내가 이 글을 보내면"), h("pre", { class: "src" }, text || " "), a.rows, h("h4", {}, "모델이 이 글로 답하면"), b.rows)];
  } else {
    const now = t?.scriptstate ?? {}, prev = ctx.prev ?? {}, init = Object.fromEntries(String(c.defaultVariables ?? "").split("\n").map((l) => l.match(/^\s*([^=\s]+)\s*=(.*)$/)).filter(Boolean).map((m) => ["$" + m[1], m[2].trim()]));
    const keys = [...new Set([...Object.keys(init), ...Object.keys(prev), ...Object.keys(now)])].filter((k) => !/^\$?da_/.test(k)).sort();
    body = keys.length ? [h("p", { class: "mu small pad0" }, ctx.prev ? "마지막 시험 대화 직전 → 지금. 바뀐 줄에 표시해요." : "시험 대화를 보내면 직전 값과 비교해 보여 줘요."), h("table", { class: "vt" }, h("thead", {}, h("tr", {}, h("th", {}, "변수"), h("th", {}, "처음"), h("th", {}, "직전"), h("th", {}, "지금"))), h("tbody", {}, keys.map((k) => { const p = prev[k] ?? init[k], n = now[k] ?? init[k], ch = ctx.prev && String(p ?? "") !== String(n ?? ""); return h("tr", { class: ch ? "ch" : "" }, h("td", {}, k.replace(/^\$/, "")), h("td", { class: "mu" }, init[k] ?? ""), h("td", {}, p ?? ""), h("td", {}, ch ? h("b", {}, String(n ?? "")) : String(n ?? ""))); })))] : [h("p", { class: "mu pad" }, "쓰는 변수가 없어요. Lua의 setChatVar나 {{setvar::}}로 만들면 여기에 보여요.")];
  }
  return [head, h("div", { class: "pvb" }, body)];
}
