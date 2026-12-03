// 공통 이름 검사기: 봇·모듈에 넣을 Lua가 리스·포켓리스·리스바드 세 앱 모두에 있는 이름만 부르는지 본다.
// 이름 목록은 데스크톱 앱 docs/RISU-API-LIST.md(세 앱 소스에서 자동 생성, 2026-11 기준)의 'Lua 함수'·'래퍼'·'콜백'에서 옮겼다.
// 한 앱에만 있는 이름(예: setGlobalVar는 리스바드만)을 부르면 다른 두 앱에서 오류가 난다 → 저장 전에 막는다.
// 검사 방식: `이름(`·`이름 "`·`이름 {` 꼴로 불리는 전역 이름을 모아, Lua 기본 이름·세 앱 공통 API·이 코드 안에서 정의한 이름(지역 변수·함수·매개변수) 밖이면 문제로 본다.
export const RISU_LUA_COMMON = ["addChat", "alertConfirm", "alertError", "alertInput", "alertNormal", "alertSelect", "axLLMMain", "cbs", "cutChat", "generateImage", "getAuthorsNote", "getBackgroundEmbedding", "getCharacterFirstMessage", "getCharacterImageMain", "getCharacterLastMessage", "getChatData", "getChatLength", "getChatMain", "getChatRole", "getChatVar", "getDescription", "getFullChatMain", "getGlobalVar", "getLoreBooksMain", "getName", "getPersonaDescription", "getPersonaImageMain", "getPersonaName", "getRecentChatsMain", "getTokens", "getUserLastMessage", "hash", "insertChat", "LLMMain", "loadLoreBooksMain", "logMain", "reloadChat", "reloadDisplay", "removeChat", "request", "setBackgroundEmbedding", "setCharacterFirstMessage", "setChat", "setChatRole", "setChatVar", "setChatVarChanged", "setDescription", "setFullChatMain", "setName", "similarity", "simpleLLM", "sleep", "stopChat", "upsertLocalLoreBook",
  "async", "axLLM", "callListenMain", "checkresult", "getCharacterImage", "getChat", "getFullChat", "getLoreBooks", "getPersonaImage", "getRecentChats", "getState", "listenEdit", "LLM", "loadLoreBooks", "log", "setFullChat", "setState", "setStateChanged"];
export const RISU_LUA_ONLY = { setGlobalVar: "리스바드에만 있어요(리스·포켓리스에서 오류)" };
const LUA_BASE = ["assert", "collectgarbage", "error", "getmetatable", "ipairs", "next", "pairs", "pcall", "print", "rawequal", "rawget", "rawlen", "rawset", "require", "select", "setmetatable", "tonumber", "tostring", "type", "xpcall", "DUSK_RNG"];
const KEYWORDS = new Set(["and", "break", "do", "else", "elseif", "end", "false", "for", "function", "goto", "if", "in", "local", "nil", "not", "or", "repeat", "return", "then", "true", "until", "while"]);

// 주석·글자열을 지운 코드
function bare(code) {
  return String(code ?? "")
    .replace(/--\[(=*)\[[\s\S]*?\]\1\]/g, " ")
    .replace(/\[(=*)\[[\s\S]*?\]\1\]/g, '""')
    .replace(/--[^\n]*/g, " ")
    .replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, '""');
}
const ID = "[A-Za-z_][A-Za-z0-9_]*";
// 돌려줌: [{ name, msg }] — 비어 있으면 통과
export function checkLuaNames(code) {
  const src = bare(code), defined = new Set(LUA_BASE);
  for (const m of src.matchAll(new RegExp(`\\blocal\\s+function\\s+(${ID})`, "g"))) defined.add(m[1]);
  for (const m of src.matchAll(new RegExp(`\\bfunction\\s+(${ID})\\s*\\(`, "g"))) defined.add(m[1]);
  for (const m of src.matchAll(new RegExp(`\\blocal\\s+(${ID}(?:\\s*,\\s*${ID})*)`, "g"))) for (const n of m[1].split(",")) defined.add(n.trim());
  for (const m of src.matchAll(new RegExp(`\\bfunction\\s*(?:${ID}(?:[.:]${ID})*)?\\s*\\(([^)]*)\\)`, "g"))) for (const n of m[1].split(",")) if (n.trim() && n.trim() !== "...") defined.add(n.trim());
  for (const m of src.matchAll(new RegExp(`\\bfor\\s+(${ID}(?:\\s*,\\s*${ID})*)\\s+(?:in|=)`, "g"))) for (const n of m[1].split(",")) defined.add(n.trim());
  for (const m of src.matchAll(new RegExp(`(?:^|[\\s;])(${ID})\\s*=[^=]`, "gm"))) defined.add(m[1]);  // 전역 대입(예: callListenMain = …)
  const common = new Set(RISU_LUA_COMMON), out = [], seen = new Set();
  for (const m of src.matchAll(new RegExp(`(^|[^.:A-Za-z0-9_])(${ID})\\s*(?:\\(|"|\\{)`, "g"))) {
    const n = m[2];
    if (KEYWORDS.has(n) || seen.has(n)) continue;
    seen.add(n);
    if (RISU_LUA_ONLY[n] && !defined.has(n)) { out.push({ name: n, msg: `${n}: ${RISU_LUA_ONLY[n]}` }); continue; }
    if (defined.has(n) || common.has(n)) continue;
    out.push({ name: n, msg: `${n}: 세 앱 공통 API에도, 이 코드 안에도 없는 이름이에요` });
  }
  return out;
}
