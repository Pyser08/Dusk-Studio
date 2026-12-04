// 수정안 검토: 무엇이 어떻게 바뀌는지 한눈에 + AI의 변경 설명
//   changeItems — 수정안(before/after)을 항목 단위로 쪼갠다(로어북·꾸미기는 카드 하나하나, 나머지는 칸 하나하나)
//   lineDiff    — 줄 단위 차이(LCS). 짝이 맞는 지운 줄·넣은 줄은 글자 단위로 다시 강조한다
//   explainMessages / readExplain — 실제 전후 차이를 같은 AI에 보내 항목마다 '무엇을·어떻게·왜'를 받는다
import { h } from "./lib.js";
import { ruleOf, bodyOf } from "../../vendor/atelier/src/engine/lorerules.js";
import { isLoreTrigger } from "../../vendor/atelier/src/engine/lorelua.js";
import { mid } from "./preview.js";
import { isBlockTrigger } from "../../vendor/atelier/src/engine/blockslua.js";
import { blockText, blockTitle } from "./blockedit.js";
const isStore = (x) => !!x?.extentions?.da_blocks;
const TK = { check: "켜기/끄기", select: "고르기", text: "글 입력" };
const toggleText = (t) => (t ? `${t.name} · ${TK[t.kind] ?? t.kind}${t.kind === "select" ? " · " + (t.opts ?? []).join("/") : ""} · 기본 ${t.kind === "select" ? t.opts?.[Number(t.def)] ?? t.def : t.kind === "check" ? (String(t.def) === "1" ? "켜짐" : "꺼짐") : t.def ?? ""}` : "");
// 블럭은 JSON 대신 문장으로 비교한다 ("턴수에 1 더하기" → "턴수에 2 더하기")
function blockItems(b0, a0) {
  const out = [], B = b0 ?? {}, A = a0 ?? {}, cb = { blocks: B.blocks ?? [], toggles: B.toggles ?? [] }, ca = { blocks: A.blocks ?? [], toggles: A.toggles ?? [] };
  const bm = new Map(cb.blocks.map((x) => [x.id, x])), am = new Map(ca.blocks.map((x) => [x.id, x]));
  for (const [id, x] of am) { const y = bm.get(id), ta = blockText(x, ca); if (!y) out.push({ group: "block", name: blockTitle(x), mark: "new", before: "", after: ta }); else { const tb = blockText(y, cb); if (tb !== ta || blockTitle(x) !== blockTitle(y)) out.push({ group: "block", name: blockTitle(x), mark: "chg", before: (blockTitle(x) !== blockTitle(y) ? `(이름 ${blockTitle(y)})\n` : "") + tb, after: ta }); } }
  for (const [id, y] of bm) if (!am.has(id)) out.push({ group: "block", name: blockTitle(y), mark: "del", before: blockText(y, cb), after: "" });
  const tb = new Map(cb.toggles.map((t) => [t.key, t])), ta = new Map(ca.toggles.map((t) => [t.key, t]));
  for (const [k, t] of ta) { const u = tb.get(k); if (!u) out.push({ group: "toggle", name: "토글 " + t.name, mark: "new", before: "", after: toggleText(t) }); else if (toggleText(u) !== toggleText(t)) out.push({ group: "toggle", name: "토글 " + t.name, mark: "chg", before: toggleText(u), after: toggleText(t) }); }
  for (const [k, u] of tb) if (!ta.has(k)) out.push({ group: "toggle", name: "토글 " + u.name, mark: "del", before: toggleText(u), after: "" });
  return out;
}

const LABEL = { name: "이름", desc: "설명", description: "설명", personality: "성격", scenario: "시나리오", firstMessage: "첫 메시지", alternateGreetings: "추가 첫 메시지", defaultVariables: "기본 변수", backgroundHTML: "백그라운드 임베딩", backgroundEmbedding: "백그라운드 임베딩", systemPrompt: "시스템 프롬프트", postHistoryInstructions: "기록 뒤 지시", exampleMessage: "예시 대화", customModuleToggle: "커스텀 토글" };
const keyOf = (x) => x?.comment || x?.key || "";
const loreText = (x) => (x ? [x.key ? `활성화 키: ${x.key}` : "", (ruleOf(x) ? bodyOf(x.content) : x.content) ?? ""].filter(Boolean).join("\n") : "");
const regexText = (x) => (x ? `찾기: ${x.in ?? ""}\n바꾸기: ${x.out ?? ""}\n언제: ${x.type ?? ""}` : "");
const userLuaCode = (t) => (Array.isArray(t) ? t.filter((x) => !isLoreTrigger(x) && !isBlockTrigger(x)).flatMap((x) => (x.effect ?? []).filter((e) => e.type === "triggerlua").map((e) => e.code ?? "")).join("\n\n-- ----\n\n") : "");
const asText = (v) => (typeof v === "string" ? v : v == null ? "" : JSON.stringify(v, null, 1));

export function changeItems(d) {
  const out = [];
  for (const k of [...new Set(d.changed ?? [])]) {
    const b = d.before?.[k], a = d.after?.[k];
    if (["globalLore", "lorebook", "customscript", "regex"].includes(k) && (Array.isArray(a) || Array.isArray(b))) {
      const lore = k === "globalLore" || k === "lorebook", txt = lore ? loreText : regexText, B = new Map((b ?? []).filter((x) => !isStore(x)).map((x) => [keyOf(x), x])), A = new Map((a ?? []).filter((x) => !isStore(x)).map((x) => [keyOf(x), x]));
      if (lore) { const sb = (b ?? []).find(isStore), sa = (a ?? []).find(isStore); if (sb || sa) out.push(...blockItems(sb?.extentions?.da_blocks, sa?.extentions?.da_blocks)); }
      for (const [n, x] of A) { if (lore && x.mode === "folder" && !B.has(n)) { out.push({ group: lore ? "lore" : "regex", name: n, mark: "new", before: "", after: "(폴더)" }); continue; } const y = B.get(n); if (!y) out.push({ group: lore ? "lore" : "regex", name: n, mark: "new", before: "", after: txt(x) }); else if (JSON.stringify(x) !== JSON.stringify(y)) { const tb = txt(y), ta = txt(x); out.push({ group: lore ? "lore" : "regex", name: n, mark: "chg", before: tb, after: ta === tb ? ta + "\n(설정 값이 바뀜)" : ta }); } }
      for (const [n, y] of B) if (!A.has(n)) out.push({ group: lore ? "lore" : "regex", name: n, mark: "del", before: txt(y), after: "" });
    } else if (k === "triggerscript" || k === "trigger") {
      const tb = userLuaCode(b), ta = userLuaCode(a); if (tb !== ta) out.push({ group: "lua", name: "Lua", mark: tb ? "chg" : "new", before: tb, after: ta, code: 1 });
    } else out.push({ group: "field", name: LABEL[k] ?? k, mark: b == null || b === "" ? "new" : a == null || a === "" ? "del" : "chg", before: asText(b), after: asText(a), code: /HTML|Embedding/.test(k) ? 1 : 0 });
  }
  return out;
}

// 줄 단위 차이: [{ t: "=", s } | { t: "-", s } | { t: "+", s }]
export function lineDiff(a, b) {
  const A = a ? String(a).split("\n") : [], B = b ? String(b).split("\n") : [], n = A.length, m = B.length; // 빈 글은 줄 0개 (새로 생김·삭제에 빈 줄이 안 끼게)
  if (n * m > 4e6) return [...A.map((s) => ({ t: "-", s })), ...B.map((s) => ({ t: "+", s }))];
  const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n && j < m) { if (A[i] === B[j]) { out.push({ t: "=", s: A[i] }); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) out.push({ t: "-", s: A[i++] }); else out.push({ t: "+", s: B[j++] }); }
  while (i < n) out.push({ t: "-", s: A[i++] }); while (j < m) out.push({ t: "+", s: B[j++] });
  return out;
}
// 차이 그리기: 안 바뀐 줄은 앞뒤 2줄만 남기고 접는다. 바로 이어지는 지운 줄·넣은 줄은 바뀐 글자만 진하게
export function diffView(before, after, { code } = {}) {
  const ops = lineDiff(before, after), keep = new Set();
  ops.forEach((o, i) => { if (o.t !== "=") for (let k = i - 2; k <= i + 2; k++) keep.add(k); });
  const rows = []; let skipped = 0;
  const flush = () => { if (skipped) { rows.push(h("div", { class: "dl skip" }, `… 같은 줄 ${skipped}개`)); skipped = 0; } };
  for (let i = 0; i < ops.length; i++) {
    const o = ops[i]; if (o.t === "=" && !keep.has(i)) { skipped++; continue; } flush();
    if (o.t === "-" && ops[i + 1]?.t === "+") { const [x, y, z, gone] = mid(o.s, ops[i + 1].s); rows.push(h("div", { class: "dl del" }, h("i", {}, "−"), h("span", {}, x, h("mark", {}, gone), z))); rows.push(h("div", { class: "dl add" }, h("i", {}, "+"), h("span", {}, x, h("mark", {}, y), z))); i++; continue; }
    rows.push(h("div", { class: "dl " + (o.t === "+" ? "add" : o.t === "-" ? "del" : "same") }, h("i", {}, o.t === "=" ? " " : o.t === "+" ? "+" : "−"), h("span", {}, o.s || " ")));
  }
  flush();
  return h("div", { class: "dv" + (code ? " code" : "") }, rows);
}

// ---- AI 변경 설명 ----
const SYS = `너는 캐릭터 봇 제작 앱에서 'AI가 제안한 수정'을 사용자에게 설명하는 담당이다.
주어진 수정 전/후 원문만 근거로, 항목마다 무엇이 어떻게 바뀌었는지와 그 변경이 사용자 요청과 어떻게 연결되는지(또는 주의할 점)를 한국어로 짧게 설명한다.
전후에 실제로 없는 내용은 말하지 마라. 일반론이나 칭찬은 쓰지 마라.
출력은 JSON 객체 하나만: {"summary":"전체 변경을 한 문장으로","items":[{"name":"[항목: …]의 이름 그대로","what":"무엇이 어떻게 바뀌었나 1~2문장, 구체적으로","why":"요청과의 연결이나 주의할 점 1문장"}]}`;
const cut = (s, n) => (s.length > n ? s.slice(0, n) + `\n…(${s.length - n}자 생략)` : s);
export function explainMessages(request, items) {
  let body = "", room = 24000;
  for (const it of items) { const t = `[항목: ${it.name} · ${{ new: "새로 생김", chg: "수정", del: "삭제" }[it.mark]}]\n--- 전\n${cut(it.before || "(없음)", 2000)}\n--- 후\n${cut(it.after || "(없음)", 2000)}\n\n`; if (t.length > room) { body += `(나머지 ${items.length - items.indexOf(it)}개 항목은 길이 때문에 생략)\n`; break; } body += t; room -= t.length; }
  return [{ role: "system", content: SYS }, { role: "user", content: `[사용자 요청]\n${request || "(요청 기록 없음)"}\n\n[바뀐 항목 ${items.length}개]\n${body}` }];
}
export function readExplain(raw) {
  const t = String(raw ?? ""), a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) { try { const j = JSON.parse(t.slice(a, b + 1)); return { summary: String(j.summary ?? ""), items: new Map((Array.isArray(j.items) ? j.items : []).map((x) => [String(x.name ?? "").replace(/^\[항목:\s*|\s*·.*$|\]$/g, "").trim(), { what: String(x.what ?? ""), why: String(x.why ?? "") }])) }; } catch {} }
  return { summary: t.trim().slice(0, 600), items: new Map() };
}
// 스트림이든 글자든 끝까지 읽기
export async function readAll(r) {
  if (typeof r === "string") return r; if (r?.type === "fail") throw new Error(String(r.result ?? "모델 요청 실패")); if (typeof r?.result === "string") return r.result;
  const s = r?.result?.getReader ? r.result : null; if (!s) throw new Error("모델 응답이 없어요");
  const rd = s.getReader(), dec = new TextDecoder(); let t = "";
  for (;;) { const { value, done } = await rd.read(); if (done) break; if (typeof value === "string") t += value; else if (value instanceof Uint8Array) t += dec.decode(value, { stream: true }); else if (value && typeof value["0"] === "string") t = value["0"]; }
  return t;
}
