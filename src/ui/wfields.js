// 세계관 노드 칸: 노드 틀의 "이름:" 줄을 칸으로 나눠 따로 적게 한다.
// 값은 항목의 extentions.da_wfields = { 칸 이름: 값 } 에 두고, 프롬프트 끝에 {{// dusk-fields}} … {{// /dusk-fields}} 글로 자동으로 넣는다(빈 칸은 안 넣음).
// 예전 방식(본문에 "직업 이름:\n하루 일과:" 줄을 적어 둔 노드)은 처음 열 때 값을 칸으로 옮긴다.
import { h } from "./lib.js";
import { templateOf } from "./worlds.js";

const OVERVIEW = ["세계 이름", "한 줄 소개", "분위기·톤", "주인공이 놓인 상황", "이 세계에서 중요한 것"];
// 이 항목의 칸 목록 (세계관 노드가 아니거나 칸이 없으면 [])
export function fieldsOf(e) {
  const ref = String(e?.extentions?.da_wnode ?? ""); if (!ref) return [];
  if (ref.endsWith(".overview")) return OVERVIEW;
  const t = templateOf(ref); if (!t) return [];
  return String(t.body ?? "").split("\n").map((l) => l.trim()).filter((l) => /:$/.test(l)).map((l) => l.slice(0, -1).trim());
}
export const hasFields = (e) => fieldsOf(e).length > 0;
export const titleOf = (e) => { const ref = String(e?.extentions?.da_wnode ?? ""); return ref.endsWith(".overview") ? "세계관 개요" : templateOf(ref)?.name ?? ""; };

const OPEN = "{{// dusk-fields}}", CLOSE = "{{// /dusk-fields}}";
const RE = /\n*\{\{\/\/ dusk-fields\}\}[\s\S]*?\{\{\/\/ \/dusk-fields\}\}\n*/g;
export const stripFields = (t) => String(t ?? "").replace(RE, "\n").replace(/^\n+|\n+$/g, "");
const v = (s) => String(s ?? "").trim();
export function fieldsBlock(title, name, fields, vals) {
  const lines = fields.filter((f) => v(vals?.[f])).map((f) => `${f}: ${v(vals[f]).replace(/\n+/g, " / ")}`);
  if (!lines.length) return "";
  return `${OPEN}\n[${title}${name ? " — " + name : ""}]\n${lines.join("\n")}\n${CLOSE}`;
}
export const withFields = (text, title, name, fields, vals) => { const b = fieldsBlock(title, name, fields, vals), t = stripFields(text); return b ? (t ? t + "\n\n" + b : b) : t; };

// 예전 본문 → 칸: "칸 이름: 값" 줄(그 아래 이어지는 줄 포함)을 칸 값으로 옮기고, 나머지 글은 그대로 둔다
export function splitLegacy(text, fields) {
  const set = new Set(fields), vals = {}, rest = []; let cur = null;
  for (const line of String(text ?? "").split("\n")) {
    const m = /^\s*([^:\n]{1,40}?)\s*:\s*(.*)$/.exec(line);
    if (m && set.has(m[1].trim())) { cur = m[1].trim(); vals[cur] = m[2]; continue; }
    if (cur && line.trim() && !/^\s*\[/.test(line)) { vals[cur] = (vals[cur] ? vals[cur] + "\n" : "") + line; continue; }
    cur = null; rest.push(line);
  }
  for (const k of Object.keys(vals)) vals[k] = vals[k].trim();
  return { vals, rest: rest.join("\n").replace(/^\n+|\n+$/g, "") };
}
// 칸 값이 아직 없으면 본문에서 옮긴다 → 바뀌었으면 true. view: { content } (사람이 쓴 글이 보이는 쪽)
export function migrateFields(e, view, name) {
  const fields = fieldsOf(e); if (!fields.length || e.extentions.da_wfields) return false;
  const own = stripFields(view.content), { vals, rest } = splitLegacy(own, fields);
  e.extentions.da_wfields = Object.fromEntries(Object.entries(vals).filter(([, x]) => x));
  view.content = withFields(rest, titleOf(e), name, fields, e.extentions.da_wfields);
  return true;
}
// 프롬프트 칸에는 사람이 쓴 글만, 저장할 때 칸 글을 붙인다
export const fieldsPromptView = (e, view, nameOf) => ({ get content() { return stripFields(view.content); }, set content(t) { view.content = withFields(t, titleOf(e), nameOf(), fieldsOf(e), e.extentions?.da_wfields); } });

export function fieldsPanel(e, view, dirty, { nameOf = () => "", onChange } = {}) {
  const fields = fieldsOf(e), vals = (e.extentions.da_wfields ??= {}), title = titleOf(e);
  const sync = () => { view.content = withFields(stripFields(view.content), title, nameOf(), fields, vals); dirty(); onChange?.(); };
  const short = (f) => /이름|등급|언제|어디|누구|규모|크기|수명|위험도|시대|모델|종류/.test(f) && !/·.*·/.test(f);
  const field = (f) => h("label", { class: "f" }, h("span", {}, f), h(short(f) ? "input" : "textarea", { value: vals[f] ?? "", rows: short(f) ? null : 2, spellcheck: false, "aria-label": f, oninput: (ev) => { if (ev.target.value.trim()) vals[f] = ev.target.value; else delete vals[f]; sync(); } }));
  return h("section", { class: "rp-card wfields" }, h("header", {}, h("b", {}, title), h("span", { class: "mu small" }, "칸마다 따로 적어요. 적은 칸만 프롬프트 끝에 자동으로 붙어 AI에게 들어가요")), ...fields.map(field));
}
