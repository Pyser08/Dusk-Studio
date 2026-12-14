// 구글 번역(리스와 같은 무료 주소 translate_a/single?client=gtx). 키가 필요 없다. 앱의 fetch가 /proxy2로 돌려 보내서 CORS 문제도 없다.
// CBS({{…}})·HTML 태그는 번역되면 깨지므로 자리표시로 바꿔 보냈다가 되돌린다.
export const isKo = (t) => { const s = String(t ?? ""), ko = (s.match(/[가-힣]/g) ?? []).length, en = (s.match(/[A-Za-z]/g) ?? []).length; return ko >= en * 0.3 && ko > 0; };
const keep = (t) => { const bag = []; const s = String(t).replace(/\{\{[\s\S]*?\}\}|<[^>\n]+>/g, (m) => { bag.push(m); return `⟦${bag.length - 1}⟧`; }); return { s, back: (x) => x.replace(/⟦\s*(\d+)\s*⟧/g, (m, i) => bag[+i] ?? m) }; };
const cache = new Map();
export async function translate(text, to = isKo(text) ? "en" : "ko") {
  const src = String(text ?? ""); if (!src.trim()) return "";
  const key = to + "\n" + src; if (cache.has(key)) return cache.get(key);
  const { s, back } = keep(src), out = [];
  // 긴 글은 문단 단위로 4000자씩 나눠 보낸다(주소 길이 한도)
  const parts = []; let cur = "";
  for (const para of s.split(/(\n)/)) { if ((cur + para).length > 4000 && cur) { parts.push(cur); cur = ""; } cur += para; }
  if (cur) parts.push(cur);
  for (const p of parts) {
    if (!p.trim()) { out.push(p); continue; }
    const r = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=auto&tl=${to}&q=${encodeURIComponent(p)}`);
    if (!r.ok) throw new Error(`번역 실패 (HTTP ${r.status})`);
    const j = await r.json(); out.push((j?.[0] ?? []).map((x) => x?.[0] ?? "").join(""));
  }
  const res = back(out.join("")); cache.set(key, res); if (cache.size > 200) cache.delete(cache.keys().next().value);
  return res;
}
// 자동번역: 칸이 많은 화면(페르소나)용. 잠깐 모아 한 번에 보내고, 한 번 번역한 글은 다시 보내지 않는다. 실패하면 null
const soon = new Map(), wait = new Map(); let timer, line = Promise.resolve();   // line: 한 번에 한 묶음씩만 보낸다
// 무료 주소라 가끔 거절된다(429) → 조금 쉬었다 두 번까지 다시
const patient = async (t, to) => { for (const rest of [1500, 4000, 0]) { try { return await translate(t, to); } catch (e) { if (!rest || !/429/.test(e?.message)) throw e; await new Promise((r) => setTimeout(r, rest)); } } };
export const peekAuto = (text) => soon.get(String(text ?? "").trim());
export function translateAuto(text) {
  const t = String(text ?? "").trim(); if (!t || !/[A-Za-z가-힣]/.test(t)) return Promise.resolve(""); if (soon.has(t)) return Promise.resolve(soon.get(t));
  let w = wait.get(t); if (!w) { let done; const p = new Promise((r) => (done = r)); wait.set(t, (w = { p, done })); clearTimeout(timer); timer = setTimeout(() => { line = line.then(flush, flush); }, 150); } return w.p;
}
async function flush() {
  const jobs = [...wait].filter(([, w]) => !w.sent); for (const [, w] of jobs) w.sent = true;
  for (const to of ["ko", "en"]) {
    const list = jobs.filter(([t]) => (isKo(t) ? "en" : "ko") === to); if (!list.length) continue;
    const end = (t, w, r) => { wait.delete(t); if (r != null) { soon.set(t, r); if (soon.size > 600) soon.delete(soon.keys().next().value); } w.done(r); };
    const one = list.filter(([t]) => !t.includes("\n")), many = list.filter(([t]) => t.includes("\n"));
    // 1500자쯤씩 나눠 온 것부터 보여 준다(긴 초안을 통째로 보내면 늦고, 하나가 막히면 다 안 나온다)
    const packs = []; let size = 1e9; for (const x of one) { if (size + x[0].length > 1500) { packs.push([]); size = 0; } packs.at(-1).push(x); size += x[0].length + 1; }
    for (const pk of packs) try { const r = (await patient(pk.map(([t]) => t).join("\n"), to)).split("\n"); if (r.length === pk.length) pk.forEach(([t, w], i) => end(t, w, r[i].trim())); else many.push(...pk); } catch { for (const [t, w] of pk) end(t, w, null); }
    for (const [t, w] of many) { try { end(t, w, await patient(t, to)); } catch { end(t, w, null); } }   // 여러 줄 글이나 줄 수가 어긋난 묶음은 하나씩
  }
}
// 자동번역 켜기(구글, 보기용)와 짧게 보여 주기
export const TR_KEY = "dusk.persona.translate";
export const trOn = () => globalThis.localStorage?.getItem(TR_KEY) !== "0";
// 짧게 보여 줄 때: 영어면 번역이 있을 때 번역으로. 없으면 원문을 보이고, 오면 then()
export const shown = (text, then) => { const t = String(text ?? "").trim(); if (!trOn() || !t || isKo(t)) return t; const v = peekAuto(t); if (v === undefined) translateAuto(t).then((r) => { if (r) then?.(); }); return v || t; };
