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
