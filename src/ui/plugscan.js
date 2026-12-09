// 플러그인 코드 구조 읽기(지도용). 실행하지 않고 글자만 훑는다.
//   작은 토큰 분리기(문자열·템플릿·주석·정규식 구분, 괄호 짝 맞추기) 위에서
//   맨 위 함수, 리스 플러그인 API 훅(공급자·보내기 전/받은 뒤·스크립트·버튼…), 설정 인자(//@arg), 자주 쓰는 API 묶음, 함수끼리 부르는 관계를 찾는다.
//   괄호가 안 맞거나 문자열이 안 닫히면 거기까지 읽은 것과 함께 error { line, msg }를 준다.

const KW_RE = new Set(["return", "typeof", "case", "do", "else", "in", "of", "new", "delete", "void", "throw", "yield", "await", "instanceof"]);
const OPEN = { "(": ")", "[": "]", "{": "}" };

export function tokenize(src) {
  const s = String(src ?? ""), n = s.length, toks = [], stack = [];
  let i = 0, line = 1, error = null;
  const fail = (msg, ln = line) => { error ??= { line: ln, msg }; };
  const push = (t, v, ln = line, at = i) => toks.push({ t, v, line: ln, at });
  const regexOk = () => { const p = toks[toks.length - 1]; if (!p) return true; if (p.t === "punc") return !")]}".includes(p.v); if (p.t === "id") return KW_RE.has(p.v); return false; };
  // 템플릿 글자 부분을 읽는다. ${ 를 만나면 true(코드로 돌아감)
  const tpl = (tk) => { const ln = line; while (i < n) { const c = s[i]; if (c === "\\") { if (s[i + 1] === "\n") line++; i += 2; continue; } if (c === "\n") line++; if (c === "`") { i++; return false; } if (c === "$" && s[i + 1] === "{") { i += 2; if (tk && tk.v.length < 200) tk.v += "…"; stack.push({ ch: "${", at: toks.length, line, tk }); return true; } if (tk && tk.v.length < 200) tk.v += c; i++; } fail("템플릿 문자열(`)이 닫히지 않았어요", ln); return false; };
  while (i < n && !error) {
    const c = s[i];
    if (c === "\n") { line++; i++; continue; }
    if (c === " " || c === "\t" || c === "\r" || c === "﻿" || c === " ") { i++; continue; }
    if (c === "/" && s[i + 1] === "/") { while (i < n && s[i] !== "\n") i++; continue; }
    if (c === "/" && s[i + 1] === "*") { const ln = line, e = s.indexOf("*/", i + 2); if (e < 0) { fail("주석(/*)이 닫히지 않았어요", ln); break; } for (let k = i; k < e; k++) if (s[k] === "\n") line++; i = e + 2; continue; }
    if (c === "'" || c === '"') { const ln = line; let j = i + 1, v = ""; for (; j < n && s[j] !== c; j++) { if (s[j] === "\\") { v += s[j + 1] ?? ""; j++; continue; } if (s[j] === "\n") { fail("문자열 따옴표가 닫히지 않았어요", ln); break; } v += s[j]; } if (j >= n) fail("문자열 따옴표가 닫히지 않았어요", ln); push("str", v, ln); i = j + 1; continue; }
    if (c === "`") { const ln = line; i++; push("str", "", ln, i - 1); tpl(toks[toks.length - 1]); continue; }
    if (c === "/" && regexOk()) { const ln = line, at0 = i; let j = i + 1, cls = false; for (; j < n; j++) { const d = s[j]; if (d === "\\") { j++; continue; } if (d === "\n") { fail("정규식(/…/)이 닫히지 않았어요", ln); break; } if (d === "[") cls = true; else if (d === "]") cls = false; else if (d === "/" && !cls) break; } i = j + 1; while (/[a-z]/i.test(s[i] ?? "")) i++; push("re", "", ln, at0); continue; }
    if (/[A-Za-z_$\u0080-￿]/.test(c)) { let j = i + 1; while (j < n && /[\w$\u0080-￿]/.test(s[j])) j++; push("id", s.slice(i, j)); i = j; continue; }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(s[i + 1] ?? ""))) { let j = i + 1; while (j < n && /[\w.]/.test(s[j])) j++; push("num", s.slice(i, j)); i = j; continue; }
    if (c === "=" && s[i + 1] === ">") { push("punc", "=>"); i += 2; continue; }
    if (c === "?" && (s[i + 1] === "." || s[i + 1] === "?")) { push("punc", s[i + 1] === "." && !/[0-9]/.test(s[i + 2] ?? "") ? "." : "?"); i += 2; continue; }
    if (OPEN[c]) { stack.push({ ch: c, at: toks.length, line }); push("punc", c); i++; continue; }
    if (c === ")" || c === "]" || c === "}") {
      const top = stack.pop();
      if (top?.ch === "${" && c === "}") { i++; tpl(top.tk); continue; }
      if (!top || OPEN[top.ch] !== c) { fail(top ? `괄호 짝이 안 맞아요: ${top.line}번째 줄의 ‘${top.ch}’를 ‘${c}’로 닫았어요` : `여는 괄호 없이 ‘${c}’가 있어요`); break; }
      toks[top.at].m = toks.length; push("punc", c); toks[toks.length - 1].m = top.at; i++; continue;
    }
    push("punc", c); i++;
  }
  if (!error && stack.length) { const t = stack[stack.length - 1]; fail(`‘${t.ch}’가 닫히지 않았어요`, t.line); }
  return { toks, error };
}

// 훅 = 리스가 부르는 곳. label(mode)로 화면 이름을 정한다
const HOOK = {
  addProvider: (m) => "AI 공급자" + (m ? ` · ${m}` : ""),
  addRisuReplacer: (m) => m === "beforeRequest" ? "보내기 전 바꾸기" : m === "afterRequest" ? "받은 뒤 바꾸기" : "요청 바꾸기",
  addRisuScriptHandler: (m) => "스크립트 · " + ({ display: "화면", output: "출력", input: "입력", process: "처리" }[m] ?? (m || "?")),
  addRisuChatListener: () => "채팅 지켜보기", registerButton: (m) => "버튼" + (m ? ` · ${m}` : ""), registerSetting: (m) => "설정 화면" + (m ? ` · ${m}` : ""),
  registerBodyIntercepter: () => "요청 본문 가로채기", registerMCP: (m) => "MCP 도구" + (m ? ` · ${m}` : ""), onUnload: () => "끌 때 정리",
  addTTSPreprocessor: () => "TTS 전처리", addTTSPostprocessor: () => "TTS 후처리", addPluginChannelListener: (m) => "채널 듣기" + (m ? ` · ${m}` : ""),
  registerInterop: () => "Dusk 연동 등록", createDuskClient: () => "Dusk 기능 부르기",
};
// 자주 쓰는 API 묶음 → 노드 하나씩
export const API_GROUPS = [
  ["storage", "저장소", ["pluginStorage", "safeLocalStorage", "getLocalPluginStorage", "localStorage"]],
  ["net", "네트워크", ["nativeFetch", "fetch", "risuFetch"]],
  ["data", "리스 데이터", ["getDatabase", "setDatabase", "setDatabaseLite", "getChar", "setChar", "getCharacter", "setCharacter", "getCharacterFromIndex", "setCharacterToIndex", "getChatFromIndex", "setChatToIndex", "getCurrentCharacterIndex", "getCurrentLorebookEntries"]],
  ["ai", "AI 부르기", ["runLLMModel", "sendChat"]],
  ["ui", "화면", ["getRootDocument", "showContainer", "hideContainer", "registerUIPart", "unregisterUIPart", "createInlay"]],
];
const API_OF = new Map(API_GROUPS.flatMap(([k, , names]) => names.map((x) => [x, k])));
const ARG_FN = new Set(["getArg", "getArgument", "setArg", "setArgument"]);

// 결과: { header, args[], funcs[], hooks[], apis[], edges[{from,to,kind}], error }
//   노드 id: "top"(맨 위 코드) · "arg:이름" · "fn:이름" · "hook:번호" · "api:묶음"
export function scanPlugin(src) {
  const text = String(src ?? ""), lines = text.split("\n");
  const head = (k) => new RegExp(`^//@${k}[ \\t]+(.+)$`, "m").exec(text.slice(0, 8192))?.[1]?.trim() ?? "";
  const header = { name: head("name"), displayName: head("display-name"), version: head("version"), api: head("api") };
  const args = []; lines.forEach((l, i) => { const m = /^\s*\/\/@arg\s+(\S+)\s*(\S*)\s*(.*)$/.exec(l); if (m) args.push({ id: "arg:" + m[1], name: m[1], type: m[2] || "string", extra: m[3].trim(), line: i + 1 }); });
  const { toks, error } = tokenize(text);
  // 깊이: 괄호 안이면 1 이상
  const depth = new Array(toks.length); { let d = 0; for (let i = 0; i < toks.length; i++) { const t = toks[i]; if (t.t === "punc" && ")]}".includes(t.v)) d = Math.max(0, d - 1); depth[i] = d; if (t.t === "punc" && OPEN[t.v]) d++; } }
  const skip = (j) => toks[j]?.m != null && toks[j].m > j ? toks[j].m : j; // 여는 괄호면 짝으로 건너뛴다
  // 감싼 코드: (()=>{ … })() 처럼 괄호 하나가 거의 전체를 덮으면 그 안을 '맨 위'로 본다(빌드·압축된 플러그인)
  let base = 0, lo = 0, hi = toks.length;
  for (let guard = 0; guard < 8; guard++) {
    let big = -1; for (let k = lo; k < hi; k = skip(k) + 1) if (depth[k] === base && toks[k].t === "punc" && OPEN[toks[k].v] && skip(k) - k > (hi - lo) * 0.8) { big = k; break; }
    if (big < 0) break; lo = big + 1; hi = skip(big); base++;
  }
  const wrapped = base > 0;
  // 맨 위 문장 끝(대략): ; , 또는 줄이 바뀌면서 새 문장이 시작하는 곳
  const stmtEnd = (j) => { let k = j, last = j; for (; k < toks.length; k = skip(k) + 1) { const t = toks[k]; if (k > j && depth[k] === base && t.t === "punc" && (t.v === ";" || t.v === ",")) return last; if (k > j && depth[k] === base && t.line > toks[last].line && t.t === "id" && /^(const|let|var|function|class|async|export|if|for|while|try|return)$/.test(t.v) && !(toks[last].t === "punc" && /^[=+\-*/%&|^!?:.,(]$/.test(toks[last].v))) return last; last = skip(k); } return toks.length - 1; };
  const funcs = [], fnBy = new Map();
  const addFn = (name, at, end, line) => { if (fnBy.has(name)) return; const f = { id: "fn:" + name, name, line, start: at, end, calls: 0 }; funcs.push(f); fnBy.set(name, f); };
  let decl = false;
  for (let i = lo; i < hi; i++) {
    if (depth[i] !== base) continue; const t = toks[i];
    if (t.t === "punc" && t.v === ";") { decl = false; continue; }
    if (t.t === "id" && /^(const|let|var)$/.test(t.v)) { decl = true; continue; }
    if (t.t === "id" && /^(function|class|if|for|while|return|export|try|switch)$/.test(t.v)) decl = false;
    if (t.t === "id" && t.v === "function") { let j = i + 1; if (toks[j]?.v === "*") j++; const nm = toks[j]; if (nm?.t === "id" && toks[j + 1]?.v === "(") { const b = skip(j + 1) + 1; const end = toks[b]?.v === "{" ? skip(b) : b; addFn(nm.v, i, end, (toks[i - 1]?.v === "async" ? toks[i - 1] : t).line); i = end; } continue; }
    if (t.t === "id" && toks[i + 1]?.v === "=" && (/^(const|let|var)$/.test(toks[i - 1]?.v ?? "") || (decl && toks[i - 1]?.v === ","))) {
      i--; let j = i + 3; if (toks[j]?.v === "async") j++;
      const a = toks[j], fnLike = a && ((a.t === "id" && a.v === "function") || (a.v === "(" && (toks[skip(j) + 1]?.v === "=>" || /^(\(|function|async)$/.test(toks[j + 1]?.v ?? ""))) || (a.t === "id" && toks[j + 1]?.v === "=>"));
      if (fnLike) {
        // 끝: 함수 몸통의 닫는 괄호(즉시 실행이면 뒤의 호출 괄호까지), 몸통이 식이면 문장 끝
        let end;
        if (a.v === "(" && /^(\(|function|async)$/.test(toks[j + 1]?.v ?? "") && toks[skip(j) + 1]?.v !== "=>") { end = skip(j); if (toks[end + 1]?.v === "(") end = skip(end + 1); }
        else if (a.v === "function") { let k = j + 1; if (toks[k]?.v === "*") k++; if (toks[k]?.t === "id") k++; const b = skip(k) + 1; end = toks[b]?.v === "{" ? skip(b) : stmtEnd(i + 3); }
        else { const ar = a.v === "(" ? skip(j) + 1 : j + 1, body = ar + 1; end = toks[body]?.v === "{" ? skip(body) : stmtEnd(i + 3); }
        addFn(toks[i + 1].v, i, end, t.line); i = end;
      } else i++;
    }
  }
  // 함수마다: 받는 값(매개변수 이름)과 바로 위 주석(사람이 적은 설명)
  const paramsAt = (j) => { // j = 여는 괄호 또는 이름 하나(화살표)
    if (toks[j]?.t === "id") return [toks[j].v];
    if (toks[j]?.v !== "(") return [];
    const out = [], e = skip(j); let d = 0, want = true;
    for (let k = j + 1; k < e; k++) { const t = toks[k]; if (t.t === "punc" && OPEN[t.v]) { if (want && d === 0) out.push(t.v === "{" ? "{…}" : "[…]"); d++; want = false; continue; } if (t.t === "punc" && ")]}".includes(t.v)) { d--; continue; } if (d) continue; if (t.v === ",") { want = true; continue; } if (want && t.t === "id") { out.push(t.v); want = false; } if (want && t.v === ".") { const nx = toks[k + 3]; if (nx?.t === "id") { out.push("..." + nx.v); k += 3; want = false; } } }
    return out;
  };
  for (const f of funcs) {
    let j = f.start + 1;
    if (toks[f.start].v === "function") { if (toks[j]?.v === "*") j++; j++; }
    else { j = f.start + 3; if (toks[j]?.v === "async") j++; if (toks[j]?.v === "function") { j++; if (toks[j]?.v === "*") j++; if (toks[j]?.t === "id") j++; } }
    f.params = (toks[j]?.v === "(" && (toks[skip(j) + 1]?.v === "=>" || toks[skip(j) + 1]?.v === "{" || toks[f.start].v === "function" || toks[j - 1]?.v === "function" || toks[j - 1]?.t === "id")) || toks[j + 1]?.v === "=>" ? paramsAt(j) : [];
    f.async = toks[f.start - 1]?.v === "async" || toks[f.start + 3]?.v === "async";
    f.endLine = toks[f.end]?.line ?? f.line;
    const doc = []; for (let k = f.line - 2; k >= 0 && doc.length < 12; k--) { const l = lines[k].trim(); if (/^\/\/@/.test(l)) break; if (/^(\/\/|\/\*+|\*)/.test(l)) { const c = l.replace(/^\/\/+\s?|^\/\*+\s?|^\*\/?\s?|\*\/$/g, "").trim(); if (c && !/^@(param|returns?)\b/.test(c)) doc.unshift(c); else if (c) doc.unshift(c); continue; } break; }
    f.doc = doc.join(" ").slice(0, 400);
  }
  const owner = (k) => { for (const f of funcs) if (k >= f.start && k <= f.end) return f.id; return "top"; };
  const hooks = [], apis = new Map(), edges = new Map();
  const edge = (from, to, kind) => { if (from === to) return; const key = from + ">" + to; const e = edges.get(key); if (e) e.n++; else edges.set(key, { from, to, kind, n: 1 }); };
  const ranges = []; // 훅 인자 안쪽 → 그 훅이 주인
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]; if (t.t !== "id" || toks[i + 1]?.v !== "(" || toks[i - 1]?.v === "function") continue;
    const dot = toks[i - 1]?.v === ".";
    if (Object.hasOwn(HOOK, t.v) && !(t.v === "registerInterop" && toks[i - 1]?.v === "function") && !(t.v === "createDuskClient" && !dot && toks[i - 2]?.v === "const")) {
      const a = i + 1, b = skip(a); if (b === a && t.v !== "onUnload") continue;
      let mode = ""; const first = toks[a + 1]; if (first?.t === "str") mode = first.v; else for (let k = a + 1; k < b; k++) if (toks[k].t === "id" && /^(name|id|title|label)$/.test(toks[k].v) && toks[k + 1]?.v === ":" && toks[k + 2]?.t === "str") { mode = toks[k + 2].v; break; }
      const h = { id: "hook:" + hooks.length, api: t.v, mode, endLine: toks[b]?.line ?? t.line, label: HOOK[t.v](mode.length > 24 ? mode.slice(0, 23) + "…" : mode), line: t.line, start: a, end: b };
      hooks.push(h); ranges.push(h); edge(owner(i), h.id, "reg"); if (fnBy.has(t.v)) edge(h.id, "fn:" + t.v, "call"); i = a; continue;
    }
  }
  // 가려진 이름: 함수 매개변수·안쪽 선언(const/let/var/catch)은 같은 이름의 바깥 함수를 가린다(압축 코드는 t·n·e를 계속 다시 씀)
  const scopes = [];
  const idsIn = (a, b) => { const out = []; let want = true; for (let k = a + 1; k < b; k++) { const x = toks[k]; if (x.t === "punc" && OPEN[x.v]) { if (x.v !== "(") { /* 구조 분해 */ for (let q = k + 1; q < skip(k); q++) if (toks[q].t === "id" && /^[,{[]$/.test(toks[q - 1].v) && /^[,}\]=]$/.test(toks[q + 1]?.v ?? "")) out.push(toks[q].v); } k = skip(k); want = false; continue; } if (x.v === ",") { want = true; continue; } if (want && x.t === "id") out.push(x.v); want = false; } return out; };
  const exprEnd = (k) => { const d = depth[k]; for (let q = k + 1; q < toks.length; q = skip(q) + 1) { const x = toks[q]; if (depth[q] < d || (depth[q] === d && x.t === "punc" && /^[,;)\]}]$/.test(x.v))) return q - 1; } return toks.length - 1; };
  for (let k = 0; k < toks.length; k++) {
    const x = toks[k];
    if (x.t === "punc" && x.v === "=>") { const p = toks[k - 1], names = p?.v === ")" && p.m != null ? idsIn(p.m, k - 1) : p?.t === "id" ? [p.v] : []; const st = p?.v === ")" ? p.m : k - 1, end = toks[k + 1]?.v === "{" ? skip(k + 1) : exprEnd(k); scopes.push({ start: st, end, names: new Set(names), fn: true }); }
    else if (x.t === "id" && x.v === "function") { let j = k + 1; if (toks[j]?.v === "*") j++; const nm = toks[j]?.t === "id" ? toks[j].v : null; if (nm) j++; if (toks[j]?.v !== "(") continue; const e = skip(j), body = e + 1, end = toks[body]?.v === "{" ? skip(body) : e; const names = new Set(idsIn(j, e)); if (nm && depth[k] !== base) names.add(nm); names.add("arguments"); scopes.push({ start: j, end, names, fn: true }); }
    else if (x.t === "id" && x.v === "catch" && toks[k + 1]?.v === "(") { const e = skip(k + 1), end = toks[e + 1]?.v === "{" ? skip(e + 1) : e; scopes.push({ start: k + 1, end, names: new Set(idsIn(k + 1, e)) }); }
  }
  scopes.sort((a, b) => a.start - b.start || b.end - a.end);
  // 안쪽 선언은 그것을 감싼 가장 안쪽 함수 범위에 넣는다
  { const st = []; let si = 0; for (let k = 0; k < toks.length; k++) { while (st.length && st[st.length - 1].end < k) st.pop(); while (si < scopes.length && scopes[si].start <= k) { if (scopes[si].end >= k) st.push(scopes[si]); si++; } const x = toks[k]; if (!st.length || x.t !== "id") continue; const prev = toks[k - 1]; if (toks[k + 1]?.v !== "=" && toks[k + 1]?.v !== "," && toks[k + 1]?.v !== ";" && !(prev?.t === "id" && /^(function|class)$/.test(prev.v))) { if (!(prev?.t === "id" && /^(const|let|var)$/.test(prev.v))) continue; } if ((prev?.t === "id" && /^(const|let|var|class)$/.test(prev.v)) || (prev?.v === "function" && depth[k - 1] > base) || (prev?.v === "," && st.some(() => false))) { for (let q = st.length - 1; q >= 0; q--) if (st[q].fn) { st[q].names.add(x.v); break; } } } }
  const shadowAt = new Uint8Array(toks.length);
  { const st = []; let si = 0; for (let k = 0; k < toks.length; k++) { while (st.length && st[st.length - 1].end < k) st.pop(); while (si < scopes.length && scopes[si].start <= k) { if (scopes[si].end >= k) st.push(scopes[si]); si++; } const x = toks[k]; if (x.t === "id" && fnBy.has(x.v) && st.some((sc) => sc.names.has(x.v))) shadowAt[k] = 1; } }
  const who = (k) => { let best = null; for (const r of ranges) if (k > r.start && k < r.end && (!best || r.start > best.start)) best = r; return best ? best.id : owner(k); };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]; if (t.t !== "id") continue; const prev = toks[i - 1]?.v;
    const g = API_OF.get(t.v); if (g && (prev === "." || toks[i + 1]?.v === "(" || toks[i + 1]?.v === ".")) { const id = "api:" + g, a = apis.get(id) ?? { id, group: g, label: API_GROUPS.find((x) => x[0] === g)[1], uses: [] }; a.uses.push({ name: t.v, line: t.line }); apis.set(id, a); edge(who(i), id, "api"); continue; }
    if (ARG_FN.has(t.v) && toks[i + 1]?.v === "(" && toks[i + 2]?.t === "str") { const k = toks[i + 2].v.split("::").pop(), ar = args.find((x) => x.name === k); if (ar) edge(ar.id, who(i), t.v.startsWith("set") ? "argw" : "arg"); continue; }
    if (Object.hasOwn(HOOK, t.v) && toks[i + 1]?.v === "(") continue;
    const f = fnBy.get(t.v); if (!f || shadowAt[i] || prev === "." || (toks[i + 1]?.v === ":" && depth[i] > 0 && /^[{,]$/.test(prev ?? ""))) continue;
    if (i === f.start + 1 || prev === "function" || (prev === "*" && toks[i - 2]?.v === "function")) continue; // 선언 이름 자신
    const from = who(i); if (from === f.id) continue; f.calls++; edge(from, f.id, "call");
  }
  // 단서: 함수(훅) 안의 글자(오류 문구·주소·저장 키 등). 압축돼 이름이 지워진 코드에서 무슨 일을 하는지 알려 준다
  const clue = (v) => { const t = v.trim(); if (t.length < 3 || t.length > 160 || !/[A-Za-z가-힣]/.test(t)) return 0; if (/^https?:\/\//.test(t)) return 5; if (/[가-힣]/.test(t)) return 4; if (/\s/.test(t) && t.split(/\s+/).length >= 3) return 3; if (/^[a-z]+(-[a-z]+)+$|^[\w.-]+\/[\w./-]+$|[.:]v\d/.test(t)) return 2; if (/^(use strict|function|object|string|number|boolean|undefined|default|length|prototype|constructor|Symbol\..*)$/.test(t) || t.length < 5) return 0; return 1; };
  const cluesIn = (a, b) => { const m = new Map(); for (let k = a; k <= b && k < toks.length; k++) { const x = toks[k]; if (x.t !== "str" || m.has(x.v)) continue; const sc = clue(x.v); if (sc) m.set(x.v, sc); } return [...m].sort((p, q) => q[1] - p[1]).slice(0, 12).map(([v]) => v); };
  for (const f of funcs) f.strs = cluesIn(f.start, f.end);
  for (const x of hooks) x.strs = cluesIn(x.start, x.end);
  const minified = funcs.length >= 20 && funcs.filter((f) => f.name.length <= 2).length > funcs.length * 0.5;
  for (const f of funcs) { const k0 = toks[f.start - 1]?.v === "async" ? f.start - 1 : f.start; f.declAt = toks[k0]?.at ?? 0; f.from = toks[f.start + 1]?.at ?? 0; f.to = (toks[f.end]?.at ?? f.from) + 1; }
  for (const x of hooks) { x.from = toks[x.start - 1]?.at ?? 0; x.to = (toks[x.end]?.at ?? x.from) + 1; }
  return { wrapped, minified, header, args, funcs, hooks, apis: [...apis.values()], edges: [...edges.values()], error, lines: lines.length };
}

// 압축된 코드 조각을 읽기 좋게 펼친다: { ; 뒤와 } 앞에서 줄을 바꾸고 들여쓴다(괄호 ( [ 안은 그대로). 글자·정규식·템플릿은 건드리지 않는다.
export function prettify(src, max = 400000) {
  const text = String(src ?? "").slice(0, max), { toks } = tokenize(text);
  if (!toks.length) return text;
  let out = "", ind = 0, paren = 0;
  const nl = () => { out = out.replace(/[ \t]+$/, ""); if (!out.endsWith("\n")) out += "\n"; out += "  ".repeat(Math.max(0, ind)); };
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k], next = toks[k + 1], piece = text.slice(t.at, next ? next.at : text.length);
    const body = piece.replace(/\s+$/, ""), gap = piece.length > body.length ? " " : "";
    if (t.t === "punc" && (t.v === "(" || t.v === "[")) paren++;
    if (t.t === "punc" && (t.v === ")" || t.v === "]")) paren = Math.max(0, paren - 1);
    if (t.t === "punc" && t.v === "}" && !paren) { ind--; nl(); out += body; if (next && !/^[,;)\].(]$/.test(next.v) && !(next.t === "id" && /^(else|catch|finally|while)$/.test(next.v))) nl(); else out += gap; continue; }
    out += body;
    if (t.t === "punc" && t.v === "{" && !paren && next?.v !== "}") { ind++; nl(); continue; }
    if (t.t === "punc" && t.v === ";" && !paren && next && next.v !== "}") { nl(); continue; }
    out += gap;
  }
  return out.replace(/[ \t]+$/gm, "");
}
