// 점검·근거(순수 함수): 화면과 떨어져 있어 따로 시험할 수 있다.
const fields = (kind) => (kind === "module" ? ["lorebook", "regex", "trigger"] : ["globalLore", "customscript", "triggerscript"]);
export function lint(o, kind, db) {
  const [L, R] = fields(kind), out = [], add = (text, t, i = 0) => out.push({ text, t, i }), seen = new Map();
  if (kind !== "module") { if (!o.desc?.trim()) add("설명이 비어 있어요", "intro"); if (!o.firstMessage?.trim()) add("첫 메시지가 비어 있어요", "first"); }
  (o[L] ?? []).forEach((x, i) => { if (x.mode === "folder" || x.extentions?.da_blocks) return; const n = x.comment || x.key || "이름 없는 설정"; if (!x.alwaysActive && !x.key?.trim() && !/@@(activate|force)/.test(x.content ?? "")) add(`‘${n}’: 활성화 키가 없어 켜지지 않아요`, "lore", i); if (!x.content?.trim()) add(`‘${n}’: 프롬프트가 비어 있어요`, "lore", i); for (const k of x.useRegex ? [] : (x.key ?? "").split(",").map((y) => y.trim()).filter(Boolean)) if ([...k].length === 1 && !x.alwaysActive) add(`‘${n}’: 활성화 키 ‘${k}’가 한 글자라 아무 데서나 켜질 수 있어요`, "lore", i); const id = (x.comment ?? "").trim(); if (id) { if (seen.has(id)) add(`‘${id}’: 이름이 같은 설정이 또 있어요`, "lore", i); seen.set(id, i); } });
  (o[R] ?? []).forEach((x, i) => { if (x.type === "disabled" || /\{\{/.test(x.in ?? "")) return; const n = x.comment || "이름 없는 정규식"; if (!x.in) return add(`‘${n}’: 찾을 글이 비어 있어요`, "regex", i); try { new RegExp(x.in, (x.ableFlag ? x.flag ?? "" : "g").replace(/[^dgimsuvy]/g, "")); } catch { add(`‘${n}’: 찾을 글이 올바른 정규식이 아니에요`, "regex", i); } });
  return out;
}
// 나간 글에 어떤 설정이 들어갔나: 내용에서 CBS(겹친 것까지)·장식 줄을 벗긴 토막이 실제 요청에 있는지 본다.
// 조건문 안의 토막은 꺼져 있을 수 있어서 하나라도 있으면 쓰인 것으로 본다. 너무 짧은 토막은 우연히 맞으니 뺀다.
export function pieces(content) { let t = String(content ?? "").replace(/^@@.*$/gm, "\n"), p; do { p = t; t = t.replace(/\{\{[^{}]*\}\}/g, "\n"); } while (t !== p); const l = t.split("\n").map((x) => x.trim()).filter((x) => x.length >= 2).sort((a, b) => b.length - a.length); return l.filter((x, i) => i === 0 || x.length >= 6); }
export function usedLore(bot, db, text) {
  const out = [], mods = (db.modules ?? []).filter((m) => db.enabledModules?.includes(m.id) || bot.modules?.includes(m.id));
  const scan = (list, kind, id) => (list ?? []).forEach((x, i) => { if (x.mode === "folder" || x.enabled === false || x.extentions?.da_blocks) return; if (pieces(x.content).some((l) => text.includes(l))) out.push({ kind, id, i, title: x.comment || x.key || "이름 없음" }); });
  scan(bot.globalLore, "bot", bot.chaId); for (const m of mods) scan(m.lorebook, "module", m.id); return out;
}
