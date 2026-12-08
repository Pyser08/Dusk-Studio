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
  const push = (t, v, ln = line) => toks.push({ t, v, line: ln });
  const regexOk = () => { const p = toks[toks.length - 1]; if (!p) return true; if (p.t === "punc") return !")]}".includes(p.v); if (p.t === "id") return KW_RE.has(p.v); return false; };
  // 템플릿 글자 부분을 읽는다. ${ 를 만나면 true(코드로 돌아감)
  const tpl = () => { const ln = line; while (i < n) { const c = s[i]; if (c === "\\") { if (s[i + 1] === "\n") line++; i += 2; continue; } if (c === "\n") line++; if (c === "`") { i++; return false; } if (c === "$" && s[i + 1] === "{") { i += 2; stack.push({ ch: "${", at: toks.length, line }); return true; } i++; } fail("템플릿 문자열(`)이 닫히지 않았어요", ln); return false; };
  while (i < n && !error) {
    const c = s[i];
    if (c === "\n") { line++; i++; continue; }
    if (c === " " || c === "\t" || c === "\r" || c === "﻿" || c === " ") { i++; continue; }
    if (c === "/" && s[i + 1] === "/") { while (i < n && s[i] !== "\n") i++; continue; }
    if (c === "/" && s[i + 1] === "*") { const ln = line, e = s.indexOf("*/", i + 2); if (e < 0) { fail("주석(/*)이 닫히지 않았어요", ln); break; } for (let k = i; k < e; k++) if (s[k] === "\n") line++; i = e + 2; continue; }
    if (c === "'" || c === '"') { const ln = line; let j = i + 1, v = ""; for (; j < n && s[j] !== c; j++) { if (s[j] === "\\") { v += s[j + 1] ?? ""; j++; continue; } if (s[j] === "\n") { fail("문자열 따옴표가 닫히지 않았어요", ln); break; } v += s[j]; } if (j >= n) fail("문자열 따옴표가 닫히지 않았어요", ln); push("str", v, ln); i = j + 1; continue; }
    if (c === "`") { const ln = line; i++; push("str", "", ln); tpl(); continue; }
    if (c === "/" && regexOk()) { const ln = line; let j = i + 1, cls = false; for (; j < n; j++) { const d = s[j]; if (d === "\\") { j++; continue; } if (d === "\n") { fail("정규식(/…/)이 닫히지 않았어요", ln); break; } if (d === "[") cls = true; else if (d === "]") cls = false; else if (d === "/" && !cls) break; } i = j + 1; while (/[a-z]/i.test(s[i] ?? "")) i++; push("re", "", ln); continue; }
    if (/[A-Za-z_$\u0080-￿]/.test(c)) { let j = i + 1; while (j < n && /[\w$\u0080-￿]/.test(s[j])) j++; push("id", s.slice(i, j)); i = j; continue; }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(s[i + 1] ?? ""))) { let j = i + 1; while (j < n && /[\w.]/.test(s[j])) j++; push("num", s.slice(i, j)); i = j; continue; }
    if (c === "=" && s[i + 1] === ">") { push("punc", "=>"); i += 2; continue; }
    if (c === "?" && (s[i + 1] === "." || s[i + 1] === "?")) { push("punc", s[i + 1] === "." && !/[0-9]/.test(s[i + 2] ?? "") ? "." : "?"); i += 2; continue; }
    if (OPEN[c]) { stack.push({ ch: c, at: toks.length, line }); push("punc", c); i++; continue; }
    if (c === ")" || c === "]" || c === "}") {
      const top = stack.pop();
      if (top?.ch === "${" && c === "}") { i++; tpl(); continue; }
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
  // 맨 위 문장 끝(대략): ; , 또는 줄이 바뀌면서 새 문장이 시작하는 곳
  const stmtEnd = (j) => { let k = j, last = j; for (; k < toks.length; k = skip(k) + 1) { const t = toks[k]; if (k > j && depth[k] === 0 && t.t === "punc" && (t.v === ";" || t.v === ",")) return last; if (k > j && depth[k] === 0 && t.line > toks[last].line && t.t === "id" && /^(const|let|var|function|class|async|export|if|for|while|try|return)$/.test(t.v) && !(toks[last].t === "punc" && /^[=+\-*/%&|^!?:.,(]$/.test(toks[last].v))) return last; last = skip(k); } return toks.length - 1; };
  const funcs = [], fnBy = new Map();
  const addFn = (name, at, end, line) => { if (fnBy.has(name)) return; const f = { id: "fn:" + name, name, line, start: at, end, calls: 0 }; funcs.push(f); fnBy.set(name, f); };
  for (let i = 0; i < toks.length; i++) {
    if (depth[i] !== 0) continue; const t = toks[i];
    if (t.t === "id" && t.v === "function") { let j = i + 1; if (toks[j]?.v === "*") j++; const nm = toks[j]; if (nm?.t === "id" && toks[j + 1]?.v === "(") { const b = skip(j + 1) + 1; const end = toks[b]?.v === "{" ? skip(b) : b; addFn(nm.v, i, end, (toks[i - 1]?.v === "async" ? toks[i - 1] : t).line); i = end; } continue; }
    if (t.t === "id" && /^(const|let|var)$/.test(t.v) && toks[i + 1]?.t === "id" && toks[i + 2]?.v === "=") {
      let j = i + 3; if (toks[j]?.v === "async") j++;
      const a = toks[j], fnLike = a && ((a.t === "id" && a.v === "function") || (a.v === "(" && (toks[skip(j) + 1]?.v === "=>" || /^(\(|function|async)$/.test(toks[j + 1]?.v ?? ""))) || (a.t === "id" && toks[j + 1]?.v === "=>"));
      if (fnLike) {
        // 끝: 함수 몸통의 닫는 괄호(즉시 실행이면 뒤의 호출 괄호까지), 몸통이 식이면 문장 끝
        let end;
        if (a.v === "(" && /^(\(|function|async)$/.test(toks[j + 1]?.v ?? "") && toks[skip(j) + 1]?.v !== "=>") { end = skip(j); if (toks[end + 1]?.v === "(") end = skip(end + 1); }
        else if (a.v === "function") { let k = j + 1; if (toks[k]?.v === "*") k++; if (toks[k]?.t === "id") k++; const b = skip(k) + 1; end = toks[b]?.v === "{" ? skip(b) : stmtEnd(i + 3); }
        else { const ar = a.v === "(" ? skip(j) + 1 : j + 1, body = ar + 1; end = toks[body]?.v === "{" ? skip(body) : stmtEnd(i + 3); }
        addFn(toks[i + 1].v, i, end, t.line); i = end;
      }
    }
  }
  const owner = (k) => { for (const f of funcs) if (k >= f.start && k <= f.end) return f.id; return "top"; };
  const hooks = [], apis = new Map(), edges = new Map();
  const edge = (from, to, kind) => { if (from === to) return; const key = from + ">" + to; const e = edges.get(key); if (e) e.n++; else edges.set(key, { from, to, kind, n: 1 }); };
  const ranges = []; // 훅 인자 안쪽 → 그 훅이 주인
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]; if (t.t !== "id" || toks[i + 1]?.v !== "(" || toks[i - 1]?.v === "function") continue;
    const dot = toks[i - 1]?.v === ".";
    if (HOOK[t.v] && !(t.v === "registerInterop" && toks[i - 1]?.v === "function") && !(t.v === "createDuskClient" && !dot && toks[i - 2]?.v === "const")) {
      const a = i + 1, b = skip(a); if (b === a && t.v !== "onUnload") continue;
      let mode = ""; const first = toks[a + 1]; if (first?.t === "str") mode = first.v; else for (let k = a + 1; k < b; k++) if (toks[k].t === "id" && /^(name|id|title|label)$/.test(toks[k].v) && toks[k + 1]?.v === ":" && toks[k + 2]?.t === "str") { mode = toks[k + 2].v; break; }
      const h = { id: "hook:" + hooks.length, api: t.v, mode, label: HOOK[t.v](mode.length > 24 ? mode.slice(0, 23) + "…" : mode), line: t.line, start: a, end: b };
      hooks.push(h); ranges.push(h); edge(owner(i), h.id, "reg"); if (fnBy.has(t.v)) edge(h.id, "fn:" + t.v, "call"); i = a; continue;
    }
  }
  const who = (k) => { let best = null; for (const r of ranges) if (k > r.start && k < r.end && (!best || r.start > best.start)) best = r; return best ? best.id : owner(k); };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]; if (t.t !== "id") continue; const prev = toks[i - 1]?.v;
    const g = API_OF.get(t.v); if (g && (prev === "." || toks[i + 1]?.v === "(" || toks[i + 1]?.v === ".")) { const id = "api:" + g, a = apis.get(id) ?? { id, group: g, label: API_GROUPS.find((x) => x[0] === g)[1], uses: [] }; a.uses.push({ name: t.v, line: t.line }); apis.set(id, a); edge(who(i), id, "api"); continue; }
    if (ARG_FN.has(t.v) && toks[i + 1]?.v === "(" && toks[i + 2]?.t === "str") { const k = toks[i + 2].v.split("::").pop(), ar = args.find((x) => x.name === k); if (ar) edge(ar.id, who(i), t.v.startsWith("set") ? "argw" : "arg"); continue; }
    if (HOOK[t.v] && toks[i + 1]?.v === "(") continue;
    const f = fnBy.get(t.v); if (!f || prev === "." || (toks[i + 1]?.v === ":" && depth[i] > 0 && /^[{,]$/.test(prev ?? ""))) continue;
    if (i === f.start + 1 || prev === "function" || (prev === "*" && toks[i - 2]?.v === "function")) continue; // 선언 이름 자신
    const from = who(i); if (from === f.id) continue; f.calls++; edge(from, f.id, "call");
  }
  return { header, args, funcs, hooks, apis: [...apis.values()], edges: [...edges.values()], error, lines: lines.length };
}
