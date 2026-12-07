// 외부 에이전트(MCP) 도구를 앱 안에서 실행한다. 메인 프로세스가 mcp:call로 보내면 여기서 처리해 mcp:reply로 돌려준다.
// 수정은 buildProposal로 '수정안'만 만들고, 적용은 사용자가 검토 화면에서 누른다.
import { wnodeName } from "./worlds.js";
import { ruleOf, ridOf, folderIdOf, parentOf, bodyOf } from "../../vendor/atelier/src/engine/lorerules.js";
import { setParent, syncRules, userLua, ruledView } from "./map.js";
import { newNode, newGroup, applyKind, rename, removeItems, kindOf } from "./mapedit.js";
import { changeItems } from "./review.js";
import { applyBlockChanges, blockSummary } from "./blockai.js";

const plain = (e) => String(e?.comment || e?.key || "").replace(/^\[(소속|장소)\]\s*/, "");
const FIELDS = { bot: ["desc", "personality", "scenario", "firstMessage", "alternateGreetings", "backgroundHTML", "defaultVariables", "systemPrompt", "postHistoryInstructions", "exampleMessage"], module: ["description", "backgroundEmbedding", "customModuleToggle"] };
const LABEL = { desc: "설명", description: "설명", personality: "성격", scenario: "시나리오", firstMessage: "첫 메시지", alternateGreetings: "추가 첫 메시지", defaultVariables: "기본 변수", backgroundHTML: "백그라운드 임베딩", backgroundEmbedding: "백그라운드 임베딩", systemPrompt: "시스템 프롬프트", postHistoryInstructions: "기록 뒤 지시", exampleMessage: "예시 대화", customModuleToggle: "커스텀 토글" };
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const luaCode = (t) => (userLua(t) ? t[0].effect[0].code ?? "" : "");

// 고칠 수 있는 부분만 떼어 낸 복사본 (채팅·그림 같은 무거운 것은 빼고)
export function slice(o, k, kind) { const m = { [k.lore]: clone(o[k.lore] ?? []), [k.regex]: clone(o[k.regex] ?? []), [k.trig]: clone(o[k.trig] ?? []) }; for (const f of FIELDS[kind]) if (f in o) m[f] = clone(o[f]); return m; }

// 작품 구조 요약 (본문은 빼고 길이만)
export function summarize(o, k, kind) {
  const lore = o[k.lore] ?? [], folders = new Map(lore.filter(folderIdOf).map((e) => [folderIdOf(e), e])), byRid = new Map(lore.map((e) => [ridOf(e), e]));
  const path = (e) => { const out = []; let p = folders.get(parentOf(e)), n = 0; while (p && n++ < 20) { out.unshift(plain(p)); p = folders.get(parentOf(p)); } return out.join(" / "); };
  return {
    kind, name: o.name, fields: Object.fromEntries(FIELDS[kind].filter((f) => (Array.isArray(o[f]) ? o[f].length : o[f])).map((f) => [f, Array.isArray(o[f]) ? `${o[f].length}개` : `${String(o[f]).length}자`])),
    groups: [...folders.values()].map((e) => ({ name: plain(e), kind: e.extentions?.da_folder?.kind || (e.extentions?.da_folder?.aff ? "aff" : "group"), world: wnodeName(e) || undefined, path: path(e) })),
    lorebook: lore.filter((e) => !folderIdOf(e) && !e.extentions?.da_blocks).map((e) => { const r = ruleOf(e); return { name: plain(e), kind: kindOf(e) || undefined, keys: e.key || undefined, group: path(e) || undefined, on: e.enabled === false ? false : undefined, always: e.extentions?.da_attach ? undefined : e.alwaysActive || (r && !(r.cond ?? []).some((c) => c.t === "keys")) || undefined, world: wnodeName(e) || undefined, attribute_of: e.extentions?.da_attach ? plain(byRid.get(e.extentions.da_attach)) || undefined : undefined, attributes: e.extentions?.da_kind === "person" && e.extentions?.da_rid ? lore.filter((y) => y.extentions?.da_attach === e.extentions.da_rid).map(plain).filter(Boolean) : undefined, chain: (r?.chain ?? []).filter((c) => !c.auto).map((c) => `${plain(byRid.get(c.rid))}${c.prob != null && c.prob !== 100 ? " " + c.prob + "%" : ""}`).filter(Boolean), chars: String(r ? bodyOf(e.content) : e.content ?? "").length }; }).map((x) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)))),
    regex: (o[k.regex] ?? []).map((x) => ({ name: x.comment || "(이름 없음)", when: x.type, in: String(x.in ?? "").slice(0, 80) })),
    lua: [...luaCode(o[k.trig]).matchAll(/function\s+([\w.:]+)\s*\(/g)].map((m) => m[1]),
    variables: String(o.defaultVariables ?? "").split("\n").filter((l) => l.includes("=")),
    flow: blockSummary(o, k),
  };
}
export function readItems(o, k, kind, { names = [], fields = [] }) {
  const lore = o[k.lore] ?? [], out = { items: [], fields: {} };
  for (const n of names) { const e = lore.find((x) => !folderIdOf(x) && plain(x) === n); if (e) { out.items.push({ type: "lore", name: n, kind: kindOf(e) || undefined, keys: e.key, content: ruleOf(e) ? bodyOf(e.content) : e.content }); continue; } const r = (o[k.regex] ?? []).find((x) => x.comment === n); out.items.push(r ? { type: "regex", name: n, in: r.in, out: r.out, when: r.type } : { name: n, error: "없는 항목" }); }
  for (const f of fields) out.fields[f] = f === "lua" ? luaCode(o[k.trig]) : FIELDS[kind].includes(f) ? o[f] ?? "" : "(없는 칸)";
  return out;
}

// 수정안 만들기 (순수): 복사본에 변경을 적용하고 전후 항목·설명을 만든다
export function buildProposal(o, k, kind, { summary = "", changes = [] }) {
  if (!Array.isArray(changes) || !changes.length) throw new Error("changes가 비었어요");
  const m = slice(o, k, kind), why = new Map(), changed = new Set(), lore = () => m[k.lore], find = (n) => lore().findIndex((x) => !folderIdOf(x) && plain(x) === n), blockCh = [];
  for (const c of changes) {
    if (c.type === "block" || c.type === "toggle") { blockCh.push(c); continue; }
    const note = (name) => { if (c.why) why.set(name, { what: c.why, why: "" }); };
    if (c.type === "lore") { changed.add(k.lore); if (!c.name) throw new Error("lore 변경에 name이 없어요");
      if (c.op === "remove") { const i = find(c.name); if (i < 0) throw new Error(`없는 로어북 항목: ${c.name}`); removeItems(m, k, [i]); note(c.name); continue; }
      let i = find(c.name); if (i < 0) i = newNode(m, k, ["person", "setting", "place", "system"].includes(c.kind) ? c.kind : "setting", { name: c.name });
      else if (c.kind && c.kind !== kindOf(lore()[i])) applyKind(lore()[i], c.kind);
      if (c.new_name) rename(m, k, i, c.new_name); const e = lore()[i];
      if (c.keys != null) e.key = String(c.keys); if (c.content != null) ruledView(e).content = String(c.content); if (c.enabled != null) e.enabled = !!c.enabled;
      if (c.group != null) { let fid = null; if (c.group) { const g = lore().find((x) => folderIdOf(x) && plain(x) === c.group); fid = g ? folderIdOf(g) : newGroup(m, k, ["aff", "region", "setting", "system"].includes(c.group_kind) ? c.group_kind : "group", { name: c.group }); } setParent(m, k, lore().indexOf(e), fid); }
      note(c.new_name || c.name);
    } else if (c.type === "regex") { changed.add(k.regex); const L = m[k.regex], i = L.findIndex((x) => x.comment === c.name);
      if (c.op === "remove") { if (i < 0) throw new Error(`없는 정규식: ${c.name}`); L.splice(i, 1); note(c.name); continue; }
      const x = i >= 0 ? L[i] : (L.push({ comment: c.name, in: "", out: "", type: "editdisplay", ableFlag: false }), L.at(-1)); if (c.in != null) x.in = String(c.in); if (c.out != null) x.out = String(c.out); if (c.when) x.type = c.when; note(c.name);
    } else if (c.type === "field") { if (!FIELDS[kind].includes(c.field)) throw new Error(`고칠 수 없는 칸: ${c.field}`); m[c.field] = c.value; changed.add(c.field); note(LABEL[c.field] ?? c.field);
    } else if (c.type === "lua") { const t = m[k.trig]; if (userLua(t)) t[0].effect[0].code = String(c.code ?? ""); else t.unshift({ comment: "Lua", type: "start", conditions: [], effect: [{ type: "triggerlua", code: String(c.code ?? "") }] }); changed.add(k.trig); note("Lua");
    } else throw new Error(`모르는 변경 종류: ${c.type}`);
  }
  if (blockCh.length) { applyBlockChanges(m, k, blockCh, (name, w) => { if (w) why.set(name, { what: w, why: "" }); }); changed.add(k.lore); }
  syncRules(m, k); if ((m[k.trig] ?? []).length !== (o[k.trig] ?? []).length || JSON.stringify(m[k.trig]) !== JSON.stringify(o[k.trig] ?? [])) changed.add(k.trig);
  const keys = [...changed], before = Object.fromEntries(keys.map((f) => [f, o[f]])), after = Object.fromEntries(keys.map((f) => [f, m[f]]));
  const items = changeItems({ changed: keys, before, after }); if (!items.length) throw new Error("바뀌는 것이 없어요");
  return { summary, items, ex: { summary, items: why }, after, base: JSON.stringify(before) };
}
