// 옆 패널의 '세부 조건' — Dusk 규칙 방식(원본 Dusk Atelier 편집기의 규칙 칸과 같은 구성).
//   언제 켜질까(조건 목록) · 얼마나 자주(확률·반복·유지·중복 금지 그룹) · 같이 켜기(연쇄) · 켜질 때 변수 · 어디에 넣을까
// 규칙을 고치면 내용 머리(@@activate·@@depth·@@role·{{#if}})를 다시 맞추고, 꺼 둔 항목이면 @@dont_activate도 다시 붙인다.
// 기믹(게이지·덱·판정 등)은 지도 우클릭에서 정한다 — 여기서는 안내만.
import { h, B, I, sure } from "./lib.js";
import { COND_TYPES, VAR_OPS, VAR_OP_LABEL, SET_OPS, ruleOf, ridOf, folderIdOf, nativeContent, plainContent, gateVar, checkExpr } from "../../vendor/atelier/src/engine/lorerules.js";
import { newId } from "../../vendor/atelier/src/engine/util.js";
import { ensureRule, syncOff } from "./map.js";

const NAME = (x) => String(x?.comment || x?.key || "(이름 없음)").replace(/^\[(소속|장소)\]\s*/, "");

export function rulePanel(e, lore, dirty) {
  const r = ruleOf(e);
  if (!r) return h("div", { class: "rp" }, h("p", { class: "mu small" }, "Dusk 규칙이 꺼진 항목이에요. 리스 방식(활성화 키·언제나 활성화)으로만 켜져요."), B("Dusk 규칙 켜기", () => { ensureRule(e); syncOff([e]); dirty(); redraw(); }, "flat"));
  const wrap = h("div", { class: "rp" });
  const redraw = () => { const n = rulePanel(e, lore, dirty); wrap.replaceWith(n); };
  const touch = (re = false) => { e.content = nativeContent(e.content, r, ridOf(e)); syncOff([e]); dirty(); if (re) redraw(); };
  const others = lore.filter((x) => x !== e && !folderIdOf(x));
  const pick = (obj, key, empty = "항목 고르기", forChain = false) => h("select", { "aria-label": empty, onchange: (ev) => { const t = others[Number(ev.target.value)]; if (!t) obj[key] = ""; else { if (forChain) ensureRule(t); else (t.extentions ??= {}).da_rid ||= newId(); obj[key] = t.extentions.da_rid; } touch(); } }, h("option", { value: "" }, empty), others.map((x, i) => h("option", { value: String(i), selected: !!obj[key] && ridOf(x) === obj[key] }, NAME(x) + (ruleOf(x) ? "" : " (규칙 꺼짐)"))));
  const num = (obj, key, { min = 0, max, w = 64, re = false } = {}) => h("input", { type: "number", min, max, value: obj[key] ?? "", style: `width:${w}px`, oninput: (ev) => { obj[key] = ev.target.value === "" ? undefined : Number(ev.target.value); touch(re); } });
  const txt = (obj, key, ph = "") => h("input", { type: "text", value: obj[key] ?? "", placeholder: ph, spellcheck: false, oninput: (ev) => { obj[key] = ev.target.value; touch(); } });
  const choose = (obj, key, opts, re = true) => h("select", { onchange: (ev) => { obj[key] = ev.target.value; touch(re); } }, opts.map(([v, t]) => h("option", { value: v, selected: (obj[key] ?? opts[0][0]) === v }, t)));
  const chk = (obj, key, label) => h("label", { class: "ck" }, h("input", { type: "checkbox", checked: !!obj[key], onchange: (ev) => { obj[key] = ev.target.checked; touch(); } }), label);
  const note = (t) => h("span", { class: "mu small" }, t);
  const line = (...k) => h("div", { class: "rp-line" }, ...k);
  const del = (arr, i, label) => I("x", label, () => { arr.splice(i, 1); touch(true); });
  const card = (title, sub, ...k) => h("section", { class: "rp-card" }, h("header", {}, h("b", {}, title), sub ? note(sub) : null), ...k);

  // 1) 언제 켜질까
  const conds = (r.cond ??= []).map((c, ci) => {
    const type = h("select", { "aria-label": "조건 종류", onchange: (ev) => { for (const k of Object.keys(c)) delete c[k]; c.t = ev.target.value; touch(true); } }, COND_TYPES.map(([t, l]) => h("option", { value: t, selected: c.t === t }, l)));
    let p = [];
    if (c.t === "keys") p = [note(String(e.key ?? "").trim() ? `활성화 키: ${e.key}` : "활성화 키 칸이 비어 있어요")];
    else if (c.t === "text" || c.t === "notext") p = [txt(c, "keys", "단어1, 단어2"), choose(c, "in", [["any", "누구 말이든"], ["user", "사용자 말"], ["input", "방금 입력"], ["char", "봇 말"]], false), chk(c, "all", "모두 있어야"), chk(c, "regex", "정규식")];
    else if (c.t === "var") p = [txt(c, "name", "변수 이름"), choose(c, "op", VAR_OPS.map((o) => [o, VAR_OP_LABEL[o] ?? o])), c.op === "있음" || c.op === "없음" ? null : txt(c, "val", "값")];
    else if (c.t === "turn") p = [num(c, "min"), note("턴부터"), num(c, "max"), note("턴까지")];
    else if (c.t === "count") p = [txt(c, "keys", "단어1, 단어2"), choose(c, "in", [["any", "누구 말이든"], ["user", "사용자 말"], ["char", "봇 말"]], false), num(c, "min"), note("번 이상"), chk(c, "regex", "정규식")];
    else if (c.t === "times") p = [pick(c, "rid", "이 항목 자신"), num(c, "min"), note("번 이상 켜짐")];
    else if (c.t === "with" || c.t === "without") p = [pick(c, "rid")];
    return h("div", { class: "rp-row" }, h("span", { class: "rp-n" }, String(ci + 1)), h("div", { class: "rp-p" }, type, ...p.filter(Boolean)), del(r.cond, ci, "조건 지우기"));
  });
  const addCond = h("select", { "aria-label": "조건 추가", onchange: (ev) => { if (!ev.target.value) return; r.cond.push({ t: ev.target.value }); touch(true); } }, h("option", { value: "" }, "+ 조건 추가"), COND_TYPES.map(([t, l]) => h("option", { value: t }, l)));
  const when = card("언제 켜질까", "조건이 없으면 매 턴 켜질 후보가 돼요",
    r.cond.length > 1 ? line(note("조건을"), choose(r, "mode", [["all", "모두 만족"], ["any", "하나라도 만족"]], false)) : null,
    ...(conds.length ? conds : [note("조건 없음 — 확률과 반복 설정만 적용돼요")]),
    line(addCond),
    line(note("찾는 범위: 최근"), num(r, "scan", { min: 1 }), note("개 메시지")),
    line(chk(r, "whole", "이름 경계"), note("'김민'이 '김민수'엔 안 걸리고 '김민이'엔 걸려요")));

  // 2) 얼마나 자주
  const often = card("얼마나 자주", null,
    line(note("발동 확률"), num(r, "prob", { min: 0, max: 100 }), note("%")),
    line(note("반복"), choose(r, "once", [["none", "제한 없음"], ["chat", "채팅에서 한 번"], ["cooldown", "쉬었다가"]])),
    r.once === "cooldown" ? line(note("켜진 뒤"), num(r, "cool", { min: 1 }), note("턴 쉬기")) : null,
    line(note("유지"), num(r, "hold"), note("턴 동안 계속 켜 둬요 (0·1이면 그 턴만)")),
    line(note("중복 금지 그룹"), txt(r, "group", "예) 날씨 — 같은 그룹은 한 턴에 하나만")));

  // 3) 같이 켜기
  const chain = card("같이 켜기", "이 항목이 켜지면 다른 항목도 확률로 켜요",
    ...(r.chain ??= []).map((c, ci) => h("div", { class: "rp-row" }, h("span", { class: "rp-n" }, "→"), h("div", { class: "rp-p" }, pick(c, "rid", "항목 고르기", true), typeof c.prob === "string" ? txt(c, "prob", "확률 수식") : num(c, "prob", { min: 0, max: 100 }), note("% 확률")), del(r.chain, ci, "연쇄 지우기"))),
    line(B("연쇄 추가", () => { r.chain.push({ rid: "", prob: 100 }); touch(true); }, "flat", "plus")));

  // 4) 켜질 때 변수
  const sets = card("켜질 때 변수", "새로 켜질 때 채팅 변수를 바꿔요. 다른 규칙의 '채팅 변수' 조건이나 본문의 {{getvar::이름}}과 이어져요",
    ...(r.set ??= []).map((x, xi) => { const err = x.op === "expr" ? checkExpr(x.val) : null; return h("div", { class: "rp-row" }, h("span", { class: "rp-n" }, String(xi + 1)), h("div", { class: "rp-p" }, txt(x, "name", "변수 이름"), choose(x, "op", SET_OPS), txt(x, "val", x.op === "expr" ? "예) love*2 + hp/10" : x.op === "=" ? "값" : "숫자"), err ? h("span", { class: "bad small" }, "수식 오류 — " + err) : null), del(r.set, xi, "변수 지우기")); }),
    line(B("변수 추가", () => { r.set.push({ name: "", op: "=", val: "" }); touch(true); }, "flat", "plus")));

  // 5) 어디에 넣을까
  const place = card("어디에 넣을까", null,
    line(note("위치"), choose(r, "at", [["top", "로어북 자리"], ["depth", "대화 사이"], ["bottom", "대화 맨 끝"]])),
    r.at === "depth" ? line(note("끝에서"), num(r, "depth"), note("개 메시지 위")) : null,
    line(note("역할"), choose(r, "role", [["system", "system"], ["user", "user"], ["assistant", "assistant"]], false)));

  wrap.append(when, often, chain, sets, place,
    h("p", { class: "mu small" }, `게이지·덱·판정·시계 같은 기믹은 지도에서 노드를 우클릭해 정해요. 변수 ${gateVar(ridOf(e))} · 내용 머리(@@activate·{{#if}})는 저장할 때 자동으로 맞춰져요.`),
    h("div", { class: "row tight" }, B("Dusk 규칙 끄기", async () => { if (!(await sure("Dusk 규칙을 끌까요? 조건·연쇄·변수 설정이 지워지고 리스 방식(활성화 키)으로만 켜져요."))) return; delete e.extentions.da_rule; e.content = plainContent(e.content); syncOff([e]); dirty(); redraw(); }, "flat bad")));
  return wrap;
}
