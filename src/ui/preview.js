// 미리보기 창 (오른쪽 아래): 고치는 즉시 결과가 어떻게 보이는지
//   화면 — 예문(없으면 마지막 시험 답변·첫 장면)을 화면 정규식·CBS·마크다운까지 거쳐 그리고, 배경 HTML을 깐다.
//          그림자 DOM 안에 그려 봇 CSS가 앱 화면을 건드리지 않는다. 스크립트는 돌지 않는다(리스와 같음).
//   흐름 — 같은 예문이 단계마다(입력 → 요청 / 출력 → 화면) 어떻게 바뀌는지, 그 단계에서 걸린 정규식 이름까지
//   변수 — 마지막 시험 대화 직전과 지금의 채팅 변수(Lua·CBS가 바꾼 값)를 나란히
import { h, ic } from "./lib.js";

const STAGES = { in: [["editinput", "입력 정규식", "내가 보낼 때"], ["editprocess", "요청 정규식", "모델에 전할 때"]], out: [["editoutput", "출력 정규식", "답변이 왔을 때"], ["editdisplay", "화면 정규식", "화면에 보일 때"]] };
const BASE = `:host{all:initial;display:block;color:#222;font:14px/1.6 system-ui,"Apple SD Gothic Neo","Malgun Gothic",sans-serif}
.bg{position:absolute;inset:0;overflow:hidden;z-index:0}.msg{position:relative;z-index:1;padding:14px 16px;overflow-wrap:anywhere}.msg img{max-width:100%}.msg p{margin:0 0 .6em}`;

// 바뀐 부분만 표시: 앞뒤로 같은 글자를 걷어 내고 가운데를 강조한다
export function mid(a, b) { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++; return [b.slice(0, i), b.slice(i, b.length - j), b.slice(b.length - j), a.slice(i, a.length - j)]; }
const marked = (a, b) => { if (a === b) return h("span", {}, b); const [x, y, z, gone] = mid(a, b); return h("span", {}, x, gone ? h("del", {}, gone) : null, y ? h("ins", {}, y) : null, z); };
// 그 단계에서 걸리는 정규식 (같은 모드, 꺼지지 않은 것, 찾기 식이 맞는 것)
export function hits(scripts, mode, text) { return (scripts ?? []).map((x, i) => ({ x, i })).filter(({ x }) => { if (x.type !== mode || !x.in) return false; try { return new RegExp(x.in, (x.ableFlag ? x.flag || "g" : "g").replace(/[^dgimsuvy]/g, "")).test(text); } catch { return false; } }); }

// ctx: { E, bot, chat, kind, regexKey, sample, setSample, tab, setTab, prev, open(t,i), big, setBig, close }
export async function previewEl(ctx) {
  const c = ctx.bot(), E = ctx.E;
  const tabs = h("div", { class: "seg" }, [["view", "화면", "eye"], ["flow", "흐름", "flow"], ["vars", "변수", "var"]].map(([k, t]) => h("button", { class: ctx.tab === k ? "on" : "", "aria-pressed": String(ctx.tab === k), onclick: () => ctx.setTab(k) }, t)));
  const head = h("div", { class: "pvh" }, h("b", {}, "미리보기"), tabs, ctx.prop ? h("span", { class: "mk m-chg" }, "수정안 적용 시") : null, h("span", { class: "grow" }), h("button", { class: "i", title: ctx.big ? "작게" : "크게", "aria-label": ctx.big ? "작게" : "크게", onclick: ctx.setBig }, ic(ctx.big ? "min" : "max")), h("button", { class: "i", title: "닫기", "aria-label": "미리보기 닫기", onclick: ctx.close }, ic("x")));
  if (!c) return [head, h("p", { class: "mu pad" }, ctx.kind === "module" ? "모듈은 봇에 켜서 그 봇의 미리보기로 확인해요." : "봇을 고르면 보여요.")];
  const t = ctx.chat(), msgs = t?.message ?? [], last = [...msgs].reverse().find((m) => m.role === "char")?.data;
  const auto = last ?? (t?.fmIndex >= 0 ? c.alternateGreetings?.[t.fmIndex] : c.firstMessage) ?? "";
  const text = ctx.sample || auto;
  const sample = h("textarea", { class: "code", rows: 2, value: ctx.sample, placeholder: auto ? "예문 — 비워 두면 " + (last ? "마지막 시험 답변" : "첫 메시지") + "으로 보여요" : "예문을 적어 보세요 (예: [상태])", "aria-label": "미리보기 예문", oninput: (e) => ctx.setSample(e.target.value) });
  let body;
  if (ctx.tab === "view") {
    const host = h("div", { class: "pvview" }), root = host.attachShadow({ mode: "open" });
    const bgHtml = c.backgroundHTML ? await E.ParseMarkdown(E.risuChatParser(c.backgroundHTML, { chara: c, chatID: -1, rmVar: true }), c, "back") : ""; // 리스처럼 클래스 이름을 바꿔 적용
    const html = await E.ParseMarkdown(E.risuChatParser(text, { chara: c, chatID: -1, rmVar: true }), c, "normal", -1, { chatRole: "char" });
    root.innerHTML = `<style>${BASE}</style>${bgHtml ? `<div class="bg">${bgHtml}</div>` : ""}<div class="msg chattext">${html}</div>`;
    body = [sample, host];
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
