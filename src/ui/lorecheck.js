// 설정 모순 검사(순수 함수): 노드 글을 모아 AI에게 충돌을 찾게 하고, 숫자로 바로 알 수 있는 것(나이 > 수명)은 앱이 먼저 찾는다.
// 화면은 app.js의 loreCheck()가 맡는다. 결과의 refs는 카드·노드를 여는 데 쓰는 { t, i }다.
import { nodeText } from "./map.js";
import { wnodeName } from "./worlds.js";
import { folderIdOf, parentOf } from "../../vendor/atelier/src/engine/lorerules.js";
import { repairJson } from "../../vendor/atelier/src/dev/aibuild/respfix.js";

const nm = (e) => String(e?.comment ?? "").replace(/^\[(소속|장소)\]\s*/, "").trim() || String(e?.key ?? "").split(",")[0].trim() || "이름 없음";
const cut = (t, n) => (t.length > n ? t.slice(0, n) + " …(뒤 생략)" : t);
const kindOf = (e) => wnodeName(e) ?? ({ person: "인물", place: "장소" }[e.extentions?.da_kind] ?? "설정");

// 검사할 글 모으기: 봇 설명·첫 메시지·로어북 노드(폴더·꺼진 것·블럭 저장소 빼고). 붙은 노드는 어느 인물 것인지 적는다
export function loreDigest(o, k, { kind = "bot", max = 1500, budget = 24000 } = {}) {
  const L = o?.[k.lore] ?? [], items = [], byRid = new Map(), folder = new Map();
  for (const e of L) { const r = e?.extentions?.da_rid; if (r) byRid.set(r, e); const f = folderIdOf(e); if (f) folder.set(f, e); }
  let used = 0, skipped = 0;
  const add = (x) => { if (!x.text) return; if (used + x.text.length > budget) { skipped++; return; } used += x.text.length; items.push(x); };
  if (kind !== "module") {
    add({ ref: "D", t: "intro", i: 0, name: "봇 설명", kind: "설명", text: cut(String(o.desc ?? "").trim(), max * 2) });
    add({ ref: "F", t: "first", i: 0, name: "첫 메시지", kind: "첫 메시지", text: cut(String(o.firstMessage ?? "").trim(), max) });
  }
  L.forEach((e, i) => {
    if (!e || e.mode === "folder" || folderIdOf(e) || e.enabled === false || e.extentions?.da_blocks) return;
    const x = e.extentions ?? {}, owner = x.da_attach ? byRid.get(x.da_attach) : null, g = folder.get(parentOf(e));
    add({ ref: "L" + i, t: "lore", i, name: nm(e), kind: kindOf(e), ...(owner ? { of: nm(owner) } : {}), ...(g ? { group: nm(g) } : {}), person: x.da_kind === "person", rid: x.da_rid, attach: x.da_attach, text: cut(nodeText(e), max) });
  });
  return { items, skipped };
}

// 숫자 하나 읽기: "나이: 900살" · "수명: 약 700년" · "수명: 1,000"
const num = (t, label) => { const m = String(t ?? "").match(new RegExp(`(?:^|\\n|/)\\s*${label}\\s*[:：]\\s*(?:약|대략|평균)?\\s*([\\d,]+)`)); return m ? Number(m[1].replace(/,/g, "")) : null; };
const raceName = (t) => (String(t ?? "").match(/(?:^|\n|\/)\s*종족(?:\s*이름)?\s*[:：]\s*([^\n/,]+)/) ?? [])[1]?.trim() ?? null;

// 앱이 바로 찾는 것: 인물 나이가 그 인물의 종족 수명보다 많다 (종족 = 붙은 노드, 또는 인물 글의 "종족: X"와 이름이 같은 노드)
export function quickCheck(dg) {
  const out = [], all = dg.items.filter((x) => x.t === "lore");
  for (const p of all.filter((x) => x.person)) {
    const age = num(p.text, "나이"); if (age == null) continue;
    const want = raceName(p.text), seen = new Set();
    const races = all.filter((x) => x !== p && (x.attach && x.attach === p.rid || (want && (x.name === want || raceName(x.text) === want))));
    for (const r of races) { const life = num(r.text, "수명"); if (life == null || age <= life || seen.has(r.ref)) continue; seen.add(r.ref);
      out.push({ level: "err", title: `${p.name}의 나이(${age})가 ${r.name}의 수명(${life}년)보다 많아요`, why: `‘${p.name}’에는 나이 ${age}, ‘${r.name}’에는 수명 ${life}년이라고 적혀 있어요.`, fix: "나이를 줄이거나, 수명보다 오래 산 까닭(저주·불사 등)을 인물 글에 적어 주세요.", refs: [p, r].map(refOf), by: "app" }); }
  }
  return out;
}
const refOf = (x) => ({ ref: x.ref, t: x.t, i: x.i, name: x.name });

export function checkMessages(dg) {
  const body = dg.items.map((x) => `## ${x.ref} · ${x.kind} · ${x.name}${x.of ? ` (${x.of}에게 딸린 속성)` : ""}${x.group ? ` [그룹: ${x.group}]` : ""}\n${x.text}`).join("\n\n");
  return [
    { role: "system", content: `너는 캐릭터 봇(RisuAI)의 설정 검수자다. 아래 설정 조각들을 모두 읽고 서로 부딪히는 곳(모순)을 찾는다.
찾을 것: 숫자·나이·수명·연도·시간 순서가 안 맞음, 같은 인물·장소·물건을 다르게 말함(이름·외모·성별·소속·관계·생사), 관계가 양쪽에서 다름, 세계 규칙(기술·마법의 한계)과 어긋나는 능력·사건, 첫 메시지 상황이 설정과 다름.
찾지 말 것: 문체·맞춤법, 빠진 정보, 취향, 한 조각 안에서만 생기는 일. {{#if}} 같은 조건 안의 글은 다른 경우를 위한 것일 수 있으니 서로 다른 조건의 글끼리는 모순으로 보지 마라. {{user}}·{{char}}는 자리표시다. "속성"은 그 인물의 설정이다.
확실한 충돌은 level "err", 읽기에 따라 모순일 수 있으면 "warn". 많아도 20개까지, 중요한 것부터. 없으면 빈 배열.
출력은 JSON 객체 하나만(설명 글·코드 블록 없이):
{"issues":[{"level":"err|warn","title":"한 줄 요약(한국어)","refs":["L3","D"],"why":"어느 조각의 어떤 내용이 어떻게 부딪히는지, 짧게 인용해서","fix":"고치는 방법 한 문장"}]}
refs에는 아래 조각 머리의 표시(D·F·L숫자)만 쓴다.` },
    { role: "user", content: `설정 조각 ${dg.items.length}개${dg.skipped ? ` (길어서 ${dg.skipped}개는 뺐음)` : ""}:\n\n${body}` }
  ];
}

export function readCheckAnswer(raw, dg) {
  const t = String(raw ?? "").replace(/```(?:json)?/gi, "").replace(/[“”]/g, '"').trim(), a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("AI 대답에서 JSON을 찾지 못했어요");
  let j; try { j = JSON.parse(t.slice(a, b + 1)); } catch { const r = repairJson(t.slice(a, b + 1)); try { j = r && JSON.parse(r.text); } catch {} if (!j) throw new Error("AI 대답의 JSON 형식이 맞지 않아요"); }
  const by = new Map(dg.items.map((x) => [x.ref, x]));
  if (!Array.isArray(j.issues)) throw new Error("AI 대답에 issues 목록이 없어요");
  return j.issues.filter((x) => x && (x.title || x.why)).slice(0, 30).map((x) => ({
    level: x.level === "err" ? "err" : "warn", title: String(x.title ?? x.why).trim(), why: String(x.why ?? "").trim(), fix: String(x.fix ?? "").trim(),
    refs: [...new Set((Array.isArray(x.refs) ? x.refs : []).map((r) => String(r).replace(/[^A-Za-z0-9]/g, "").toUpperCase()))].filter((r) => by.has(r)).map((r) => refOf(by.get(r))), by: "ai" }));
}

// 앱이 찾은 것 먼저, AI가 같은 조각 묶음으로 또 낸 것은 뺀다
export function mergeChecks(quick, ai) {
  const key = (x) => x.refs.map((r) => r.ref).sort().join(","), have = new Set(quick.map(key));
  const rest = ai.filter((x) => !(x.refs.length && have.has(key(x))));
  return [...quick, ...rest.filter((x) => x.level === "err"), ...rest.filter((x) => x.level !== "err")];
}
