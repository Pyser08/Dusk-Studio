// 작업 중계 (순수 함수): AI가 보내는 중인 글(덜 끝난 JSON)에서 지금 무엇을 쓰는지 읽어 낸다.

// 덜 끝난 JSON 문자열 풀기: 끝에 잘린 \ 나 \u12 는 버린다
function unescape(s) {
  return s.replace(/\\(u[0-9a-fA-F]{0,4}|.?)/g, (m, e) => {
    if (!e) return ""; if (e[0] === "u") return e.length === 5 ? String.fromCharCode(parseInt(e.slice(1), 16)) : "";
    return { n: "\n", t: "\t", r: "", b: "", f: "", '"': '"', "\\": "\\", "/": "/" }[e] ?? e;
  });
}
// 지금 쓰고 있는 칸: { key, body, open } — open이면 아직 그 문자열을 쓰는 중
// 응답 끝의 <<<이름>>> 원문 블록(새 응답 형식)도 같이 본다
export function liveTail(text) {
  const t = String(text ?? ""), blk = [...t.matchAll(/<<<\s*([^\s/>][^>]*?)\s*>>>/g)].at(-1);
  if (blk && !t.slice(blk.index).includes("<<</")) return { key: blk[1], body: t.slice(blk.index + blk[0].length).replace(/^\n/, ""), open: true };
  let inStr = false, esc = false, start = -1, lastStr = null, key = null, lastKeyStr = null;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (inStr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') { inStr = false; lastStr = t.slice(start, i); } continue; }
    if (ch === '"') { inStr = true; start = i + 1; }
    else if (ch === ":" && lastStr != null) { lastKeyStr = lastStr; lastStr = null; }
    else if (ch === "," || ch === "{" || ch === "[") { if (lastKeyStr != null && lastStr != null) key = lastKeyStr; lastStr = null; }
  }
  // 키 이름을 쓰는 중이면(짧은 영문 낱말) 보여 줄 본문이 아니다
  if (inStr) { const b = unescape(t.slice(start)); return /^[A-Za-z_]{0,24}$/.test(b) && (lastStr == null || lastKeyStr == null) ? { key: lastKeyStr, body: "", open: true } : { key: lastKeyStr, body: b, open: true }; }
  return { key: key ?? lastKeyStr, body: lastStr != null ? unescape(lastStr) : "", open: false };
}
// 응답에 이름이 나온 항목 (comment·name·title 값으로 적힌 것)
export function liveTargets(text, names) {
  const t = String(text ?? ""), hit = new Set();
  for (const m of t.matchAll(/"(?:comment|name|title|target|ref)"\s*:\s*"((?:[^"\\]|\\.)*)"/g)) { const v = unescape(m[1]); if (names.has(v)) hit.add(v); }
  return hit;
}
// 수정안이 로어북·꾸미기의 어느 항목을 바꾸나: 이름 기준 { 이름: "chg"|"new"|"del" }
export function proposalMarks(before = [], after = []) {
  const key = (x) => x?.comment || x?.key || "", B = new Map(before.map((x) => [key(x), x])), A = new Map(after.map((x) => [key(x), x])), out = {};
  for (const [k, x] of A) { if (!B.has(k)) out[k] = "new"; else if (JSON.stringify(x) !== JSON.stringify(B.get(k))) out[k] = "chg"; }
  for (const k of B.keys()) if (!A.has(k)) out[k] = "del";
  return out;
}
