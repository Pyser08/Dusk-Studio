// 플러그인 지도의 '쉬운 설명': JS를 몰라도 노드(설정·훅·함수·API)가 무엇을 하는지 읽게 한다.
//   규칙으로 바로 만드는 설명(이름·주석·쓰는 API·누가 부르는지) + 원하면 AI가 그 부분 코드만 보고 풀어 쓴 설명.
//   scanPlugin 결과(R)와 코드 글만 쓴다. 실행하지 않는다.

// 리스가 훅을 부르는 때와 넘겨주는 것
export const HOOK_INFO = {
  addProvider: { when: "리스에서 이 플러그인을 AI 모델로 골라 대화를 보낼 때", what: "AI 대신 답을 만들어 돌려주는 '모델' 역할을 해요. 다른 AI 서비스에 연결하는 플러그인이 주로 써요.", gets: "보낼 대화 목록과 설정" },
  addRisuReplacer: { when: "AI에 대화를 보내기 직전(beforeRequest) 또는 답을 받은 직후(afterRequest)", what: "보내는 대화나 받은 답을 중간에서 고쳐요. 예: 특정 문장 넣기·빼기, 답 다듬기.", gets: "대화 목록(보내기 전) 또는 받은 답 글(받은 뒤)" },
  addRisuScriptHandler: { when: "채팅 글이 처리될 때(화면에 보일 때·AI 출력·사용자 입력·처리 단계)", what: "채팅 글을 바꿔서 돌려줘요. 리스의 정규식 스크립트와 같은 자리에서 일해요.", gets: "바꿀 채팅 글" },
  addRisuChatListener: { when: "채팅에 새 글이 생기거나 바뀔 때", what: "채팅 변화를 지켜보다가 무언가를 해요.", gets: "채팅 정보" },
  registerButton: { when: "사용자가 리스 화면에 생긴 이 단추를 누를 때", what: "리스 화면에 단추를 하나 만들고, 누르면 할 일을 정해요." },
  registerSetting: { when: "사용자가 리스 설정에서 이 플러그인 설정 화면을 열 때", what: "플러그인 전용 설정 화면을 만들어요." },
  registerBodyIntercepter: { when: "AI에 요청을 보내기 직전, 실제로 나가는 요청 본문이 만들어진 뒤", what: "서버로 나가는 요청 내용(모델 이름·값 등)을 직접 고쳐요.", gets: "요청 본문" },
  registerMCP: { when: "AI가 도구(MCP)를 쓰려고 할 때", what: "AI가 부를 수 있는 도구를 하나 등록해요." },
  onUnload: { when: "플러그인을 끄거나 지울 때", what: "켜 둔 것(타이머·단추 등)을 정리해요." },
  addTTSPreprocessor: { when: "글을 소리로 읽기(TTS) 직전", what: "읽을 글을 미리 다듬어요." },
  addTTSPostprocessor: { when: "글을 소리로 읽은(TTS) 뒤", what: "만들어진 소리 결과를 다듬어요." },
  addPluginChannelListener: { when: "다른 플러그인이 이 채널로 메시지를 보낼 때", what: "다른 플러그인과 말을 주고받아요." },
  registerInterop: { when: "플러그인이 켜질 때", what: "Dusk 앱과 연동하도록 이 플러그인을 알려요." },
  createDuskClient: { when: "이 코드가 실행될 때", what: "Dusk 기능을 불러 쓸 준비를 해요." },
};

// 자주 쓰는 리스 API 이름별 쉬운 말
export const API_INFO = {
  pluginStorage: "플러그인 전용 저장 칸에 값을 넣거나 꺼내요(봇 데이터와 같이 저장돼요)",
  safeLocalStorage: "이 기기(브라우저)에만 값을 저장하거나 꺼내요",
  getLocalPluginStorage: "이 기기에만 남는 플러그인 저장 칸을 가져와요",
  localStorage: "이 기기(브라우저)에 값을 저장하거나 꺼내요",
  nativeFetch: "인터넷 주소로 요청을 보내고 답을 받아요(리스를 거쳐서)",
  fetch: "인터넷 주소로 요청을 보내고 답을 받아요",
  risuFetch: "인터넷 주소로 요청을 보내고 답을 받아요(리스 방식)",
  getDatabase: "리스 전체 데이터(봇·설정 등)를 읽어요",
  setDatabase: "리스 전체 데이터를 고쳐서 저장해요",
  setDatabaseLite: "리스 데이터 일부를 고쳐서 저장해요",
  getChar: "지금 대화 중인 봇 정보를 읽어요", setChar: "지금 대화 중인 봇 정보를 고쳐요",
  getCharacter: "봇 정보를 읽어요", setCharacter: "봇 정보를 고쳐요",
  getCharacterFromIndex: "몇 번째 봇의 정보를 읽어요", setCharacterToIndex: "몇 번째 봇의 정보를 고쳐요",
  getChatFromIndex: "몇 번째 채팅방 내용을 읽어요", setChatToIndex: "몇 번째 채팅방 내용을 고쳐요",
  getCurrentCharacterIndex: "지금 고른 봇이 몇 번째인지 알아내요",
  getCurrentLorebookEntries: "지금 켜진 로어북 항목들을 읽어요",
  runLLMModel: "AI에게 글을 보내고 답을 받아요", sendChat: "채팅에 글을 보내요",
  getRootDocument: "리스 화면 전체를 손대려고 가져와요", showContainer: "플러그인 화면을 띄워요", hideContainer: "플러그인 화면을 숨겨요",
  registerUIPart: "리스 화면에 플러그인 조각을 붙여요", unregisterUIPart: "붙였던 화면 조각을 떼요", createInlay: "채팅 안에 그림·내용을 끼워 넣어요",
};
const GROUP_DO = { storage: "값을 저장하거나 꺼내", net: "인터넷에 요청을 보내", data: "리스의 봇·채팅 데이터를 읽거나 고쳐", ai: "AI에게 글을 보내", ui: "화면에 무언가를 보여 주" };
const doJoin = (gs) => { const v = gs.map((g) => GROUP_DO[g]).filter(Boolean); return v.length ? v.join("고, ") + (v.at(-1).endsWith("주") ? "어요" : "요") : ""; };
const GROUP_VERB = { storage: "값을 저장하거나 꺼내요", net: "인터넷에 요청을 보내요", data: "리스의 봇·채팅 데이터를 읽거나 고쳐요", ai: "AI에게 글을 보내요", ui: "화면에 무언가를 보여 줘요" };

// 함수 이름(영어)을 대략 우리말로: getUserName → "사용자 이름 가져오기"
const VERB = { get: "가져오기", set: "정하기", load: "불러오기", save: "저장하기", store: "저장하기", read: "읽기", write: "쓰기", fetch: "받아오기", send: "보내기", post: "보내기", request: "요청하기", call: "부르기", run: "실행하기", exec: "실행하기", start: "시작하기", stop: "멈추기", init: "준비하기", setup: "준비하기", reset: "되돌리기", clear: "비우기", update: "고치기", refresh: "새로 고치기", sync: "맞추기", apply: "적용하기", add: "더하기", push: "더하기", insert: "넣기", append: "붙이기", remove: "지우기", delete: "지우기", del: "지우기", drop: "버리기", create: "만들기", make: "만들기", build: "만들기", new: "새로 만들기", render: "그리기", draw: "그리기", paint: "그리기", show: "보여 주기", open: "열기", close: "닫기", hide: "숨기기", toggle: "켜고 끄기", enable: "켜기", disable: "끄기", check: "확인하기", validate: "검사하기", verify: "확인하기", is: "인지 확인", has: "가 있는지 확인", can: "할 수 있는지 확인", parse: "풀어 읽기", format: "모양 맞추기", convert: "바꾸기", to: "로 바꾸기", replace: "바꿔 넣기", fix: "고치기", clean: "정리하기", trim: "다듬기", find: "찾기", search: "찾기", filter: "골라내기", sort: "정렬하기", count: "세기", calc: "계산하기", compute: "계산하기", merge: "합치기", split: "나누기", copy: "복사하기", clone: "복사하기", handle: "처리하기", process: "처리하기", on: "할 때", wait: "기다리기", sleep: "기다리기", log: "기록하기", translate: "번역하기", encode: "바꾸기(인코딩)", decode: "풀기(디코딩)", hash: "지문 만들기", escape: "안전하게 바꾸기", select: "고르기", pick: "고르기", choose: "고르기", register: "등록하기", listen: "듣기", emit: "알리기", notify: "알리기", wrap: "감싸기", inject: "끼워 넣기", strip: "걷어내기", extract: "뽑아내기", collect: "모으기", generate: "만들어 내기", main: "본체" };
const NOUN = { user: "사용자", char: "캐릭터", character: "캐릭터", bot: "봇", chat: "채팅", message: "메시지", msg: "메시지", messages: "메시지들", prompt: "프롬프트", text: "글", str: "글", string: "글", html: "화면 코드", css: "꾸밈", style: "꾸밈", button: "단추", btn: "단추", setting: "설정", settings: "설정", config: "설정", option: "옵션", options: "옵션", data: "데이터", db: "데이터", database: "데이터", key: "키", api: "API", url: "주소", request: "요청", response: "응답", res: "응답", req: "요청", body: "본문", header: "머리", headers: "머리", token: "토큰", model: "모델", name: "이름", list: "목록", item: "항목", items: "항목들", lore: "로어북", lorebook: "로어북", memory: "기억", image: "그림", img: "그림", audio: "소리", voice: "목소리", tts: "음성", time: "시간", date: "날짜", count: "개수", index: "번호", id: "아이디", value: "값", values: "값들", state: "상태", cache: "임시 저장", storage: "저장소", ui: "화면", panel: "패널", modal: "창", popup: "창", menu: "메뉴", input: "입력", output: "출력", result: "결과", error: "오류", err: "오류", event: "이벤트", file: "파일", json: "JSON", regex: "정규식", script: "스크립트", plugin: "플러그인", provider: "공급자", weather: "날씨", translation: "번역", summary: "요약", history: "기록", log: "기록", stats: "통계", status: "상태", var: "변수", vars: "변수", variable: "변수", variables: "변수", param: "인자", params: "인자", arg: "인자", args: "인자", container: "화면 상자", element: "화면 요소", el: "화면 요소", node: "노드", click: "누름", press: "누름", change: "바뀜", submit: "제출", key: "키", unload: "끔", ready: "준비" };
export function nameHint(name) {
  const w = String(name).replace(/^_+/, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").split(/[\s_$-]+/).filter(Boolean).map((x) => x.toLowerCase());
  if (!w.length || String(name).length <= 2) return "";
  const known = w.filter((x) => VERB[x] || NOUN[x]).length;
  if (known * 2 < w.length) return ""; // 대부분 모르는 낱말이면 짐작하지 않는다
  const [v, ...rest] = w;
  if (VERB[v] && v !== "on") { const n = rest.map((x) => NOUN[x] ?? x).join(" "); return n ? `${n} ${VERB[v]}`.replace(" 인지", "인지").replace(" 가 ", "가 ") : VERB[v]; }
  if (v === "on" && rest.length) return `${rest.map((x) => NOUN[x] ?? VERB[x] ?? x).join(" ")} 이벤트 처리`;
  return w.map((x) => NOUN[x] ?? VERB[x] ?? x).join(" ");
}

// 훅 모드에 맞춘 '언제'
const whenOf = (x) => {
  if (x.api === "addRisuReplacer") return x.mode === "beforeRequest" ? "AI에 대화를 보내기 직전" : x.mode === "afterRequest" ? "AI 답을 받은 직후" : HOOK_INFO.addRisuReplacer.when;
  if (x.api === "addRisuScriptHandler") return ({ display: "채팅 글이 화면에 보일 때", output: "AI 답 글이 처리될 때", input: "사용자가 보낸 글이 처리될 때", process: "AI에 보낼 글이 처리될 때" })[x.mode] ?? HOOK_INFO.addRisuScriptHandler.when;
  return HOOK_INFO[x.api]?.when ?? x.label;
};
export { whenOf };
const kindOf = (id) => id === "top" ? "top" : id.split(":")[0];
const ARG_TYPE = { string: "글", int: "숫자", number: "숫자", boolean: "켜기/끄기" };

// 이어서 하는 일: 이 칸에서 부르는 함수를 3단계까지 따라가며 쓰는 기능·글 단서를 모은다
function reach(R, id, byId) {
  const seen = new Set([id]), q = [[id, 0]], groups = new Set(), strs = [];
  while (q.length && seen.size < 400) { const [cur, d] = q.shift(); for (const e of R.edges) { if (e.from !== cur) continue; if (e.kind === "api") groups.add(byId.get(e.to)?.group); if (e.kind === "call" && !seen.has(e.to) && d < 3) { seen.add(e.to); q.push([e.to, d + 1]); for (const t of byId.get(e.to)?.strs ?? []) if (strs.length < 8 && !strs.includes(t)) strs.push(t); } } }
  return { n: seen.size - 1, groups: [...groups].filter(Boolean), strs };
}
const quote = (xs, n = 3) => xs.slice(0, n).map((x) => `“${x.length > 50 ? x.slice(0, 49) + "…" : x}”`).join(", ");
// 결과: { kind, title, lead, sections:[{h, items:[{t, ref?, line?}]}], from, to }  (from~to: 이 부분 코드 줄)
export function explainNode(R, id) {
  const k = kindOf(id), byId = new Map([...R.funcs, ...R.hooks, ...R.args, ...R.apis].map((x) => [x.id, x]));
  const label = (nid) => nid === "top" ? "맨 위 코드(켜질 때 바로 실행)" : (() => { const x = byId.get(nid); if (!x) return nid; const kk = kindOf(nid); return kk === "hook" ? `훅 「${x.label}」` : kk === "fn" ? `함수 ${x.name}` : kk === "arg" ? `설정 ${x.name}` : `API 「${x.label}」`; })();
  const inE = R.edges.filter((e) => e.to === id), outE = R.edges.filter((e) => e.from === id);
  const sec = (h, items) => (items.length ? { h, items } : null);
  if (k === "fn") {
    const f = byId.get(id); if (!f) return null;
    const hint = nameHint(f.name);
    const used = outE.filter((e) => e.kind === "api").map((e) => byId.get(e.to)).filter(Boolean);
    const verbs = used.map((a) => a.group).filter(Boolean);
    const r = reach(R, id, byId), mini = f.name.length <= 2;
    const lead = f.doc ? `코드에 적힌 설명: “${f.doc}”` : mini ? `압축돼서 원래 이름이 지워진 함수예요.${f.strs?.length ? ` 안에 적힌 글 ${quote(f.strs)}로 보면 이 일과 관련돼 있어요.` : ""}${verbs.length ? ` 이 함수는 ${doJoin(verbs)}.` : ""}${!f.strs?.length && !verbs.length ? (r.strs.length ? ` 직접 적힌 글은 없지만, 부르는 함수들에 ${quote(r.strs, 2)} 같은 글이 있어요.` : " 단서가 적어서 ‘AI로 쉽게 설명’을 눌러 보는 게 좋아요.") : ""}` : verbs.length ? `이 함수는 ${doJoin(verbs)}.` : hint ? `이름으로 보면 ‘${hint}’ 함수 같아요.` : "작은 계산이나 정리를 하는 함수예요. 아래에서 누가 부르는지 보면 쓰임을 알 수 있어요.";
    const callers = inE.filter((e) => e.kind === "call" || e.kind === "reg").map((e) => {
      const hk = R.hooks.find((x) => x.id === e.from); if (hk) return { t: `${whenOf(hk)} — 리스가 「${hk.label}」 훅으로 이 함수를 불러요`, ref: hk.id };
      const a = R.args.find((x) => x.id === e.from); if (a) return null;
      return { t: `${label(e.from)}에서 불러요${e.n > 1 ? ` (${e.n}번)` : ""}`, ref: e.from };
    }).filter(Boolean);
    const params = (f.params ?? []).map((p) => ({ t: p.startsWith("{") ? "여러 값을 묶은 꾸러미 하나" : p.startsWith("[") ? "여러 값의 목록 하나" : p.startsWith("...") ? `${p.slice(3)} — 나머지 값 전부` : `${p}${nameHint(p) && nameHint(p) !== p ? ` (${nameHint(p)})` : ""}` }));
    const uses = [
      ...used.flatMap((a) => [...new Set(a.uses.filter((u) => u.line >= f.line && u.line <= f.endLine).map((u) => u.name))].map((n) => ({ t: `${n} — ${API_INFO[n] ?? a.label}`, ref: a.id }))),
      ...(() => { const cs = outE.filter((e) => e.kind === "call").map((e) => byId.get(e.to)).filter(Boolean).sort((a, b) => (b.strs?.length ?? 0) - (a.strs?.length ?? 0)); const tip = (g) => g.doc || nameHint(g.name) || (g.strs?.[0] ? `“${g.strs[0].slice(0, 40)}”` : "");
        const out = cs.slice(0, 8).map((g) => ({ t: `함수 ${g.name} 부름${tip(g) ? ` — ${tip(g)}` : ""}`, ref: g.id })); if (cs.length > 8) out.push({ t: `그 밖에 함수 ${cs.length - 8}개 더 부름` }); return out; })(),
      ...inE.filter((e) => e.kind === "arg" || e.kind === "argw").map((e) => ({ t: `${label(e.from)} 값을 ${e.kind === "arg" ? "읽어요" : "바꿔요"}`, ref: e.from })),
    ];
    return { kind: "함수", title: f.name, sub: hint && !f.doc ? `‘${hint}’` : "", lead, from: f.line, to: f.endLine, at: [f.declAt ?? f.from, f.to],
      sections: [
        sec("언제 실행되나요", callers.length ? callers : [{ t: "이 코드 안에서 이 함수를 부르는 곳을 찾지 못했어요. 쓰지 않는 코드이거나, 다른 방식(이름을 글로 넘김 등)으로 불릴 수 있어요." }]),
        sec("받는 값", params),
        sec("하는 일", uses),
        sec("코드 속 단서(적힌 글)", (f.strs ?? []).slice(0, 6).map((t) => ({ t: `“${t}”` }))),
        r.n ? sec("이어서 하는 일", [{ t: `부르는 함수를 따라가면 ${r.n}개 함수가 이어져요${r.groups.length ? ` · 그 안에서 ${doJoin(r.groups)}` : ""}` }, ...r.strs.slice(0, 4).map((t) => ({ t: `“${t}”` }))]) : null,
        f.async ? sec("참고", [{ t: "‘async’ 함수예요 — 인터넷·저장처럼 시간이 걸리는 일을 끝날 때까지 기다리며 진행해요." }]) : null,
      ].filter(Boolean) };
  }
  if (k === "hook") {
    const x = byId.get(id); if (!x) return null; const info = HOOK_INFO[x.api] ?? {};
    const targets = outE.filter((e) => e.kind === "call").map((e) => ({ t: `${label(e.to)}${nameHint(byId.get(e.to)?.name ?? "") ? ` — ‘${nameHint(byId.get(e.to).name)}’` : ""}`, ref: e.to }));
    const apis = outE.filter((e) => e.kind === "api").map((e) => ({ t: `${byId.get(e.to)?.label} — ${GROUP_VERB[byId.get(e.to)?.group] ?? ""}`, ref: e.to }));
    return { kind: "훅", title: x.label, sub: x.api, lead: info.what ?? "리스가 정해진 때에 이 플러그인의 코드를 부르도록 등록하는 곳이에요.", from: x.line, to: x.endLine ?? x.line, at: [x.from, x.to],
      sections: [
        sec("언제 실행되나요", [{ t: whenOf(x) }]),
        info.gets ? sec("리스가 넘겨주는 것", [{ t: x.api === "addRisuReplacer" && x.mode === "beforeRequest" ? "보낼 대화 목록" : x.api === "addRisuReplacer" && x.mode === "afterRequest" ? "받은 답 글" : info.gets }]) : null,
        sec("그때 하는 일", [...targets, ...apis].length ? [...targets, ...apis] : [{ t: "등록할 때 바로 적은 코드(이름 없는 함수)가 실행돼요. 오른쪽 코드에서 이 줄 아래를 보세요." }]),
        sec("등록하는 곳", inE.filter((e) => e.kind === "reg").map((e) => ({ t: label(e.from), ref: e.from }))),
        sec("코드 속 단서(적힌 글)", (x.strs ?? []).slice(0, 6).map((t) => ({ t: `“${t}”` }))),
        (() => { const r = reach(R, id, byId); return r.n ? sec("이어서 하는 일", [{ t: `여기서 시작해 ${r.n}개 함수가 이어져요${r.groups.length ? ` · ${doJoin(r.groups)}` : ""}` }, ...r.strs.slice(0, 4).map((t) => ({ t: `“${t}”` }))]) : null; })(),
      ].filter(Boolean) };
  }
  if (k === "arg") {
    const a = byId.get(id); if (!a) return null;
    const readers = outE.map((e) => ({ t: `${label(e.to)}에서 ${e.kind === "argw" ? "바꿔요" : "읽어요"}`, ref: e.to }));
    return { kind: "설정", title: a.name, sub: ARG_TYPE[a.type] ?? a.type, lead: `플러그인 설정 칸이에요. 사용자가 리스 설정 > 플러그인에서 ${ARG_TYPE[a.type] ?? ""} 값을 넣으면 코드가 그 값을 꺼내 써요.${a.extra ? ` (덧붙인 말: ${a.extra})` : ""}`, from: a.line, to: a.line,
      sections: [sec("쓰는 곳", readers.length ? readers : [{ t: "코드에서 이 설정을 읽는 곳(getArg)을 찾지 못했어요." }])].filter(Boolean) };
  }
  if (k === "api") {
    const a = byId.get(id); if (!a) return null;
    const names = [...new Set(a.uses.map((u) => u.name))];
    return { kind: "API", title: a.label, sub: `${a.uses.length}곳`, lead: `리스가 플러그인에게 빌려주는 기능이에요. 이 플러그인은 이걸로 ${GROUP_VERB[a.group] ?? "일을 해요"}.`, from: a.uses[0]?.line ?? 1, to: a.uses[0]?.line ?? 1,
      sections: [
        sec("쓰는 기능", names.map((n) => ({ t: `${n} — ${API_INFO[n] ?? ""}` }))),
        sec("쓰는 곳", inE.map((e) => ({ t: `${label(e.from)}${e.n > 1 ? ` (${e.n}번)` : ""}`, ref: e.from }))),
      ].filter(Boolean) };
  }
  // 맨 위
  const regs = outE.filter((e) => e.kind === "reg").map((e) => byId.get(e.to)).filter(Boolean);
  const name = R.header.displayName || R.header.name || "이 플러그인";
  return { kind: "시작", title: name, sub: R.header.version ? "v" + R.header.version : "", from: 1, to: 1,
    lead: `${name}을(를) 켜면 맨 위 코드가 한 번 실행되면서 ${R.hooks.length ? `리스에 할 일 ${R.hooks.length}가지를 등록해요` : "준비를 해요"}. 그 뒤로는 등록한 때가 오면 리스가 해당 코드를 불러요.`,
    sections: [
      sec("이 플러그인이 일하는 때", (() => { const m = new Map(); for (const h of R.hooks) { const k = whenOf(h) + "|" + h.label; if (m.has(k)) m.get(k).n++; else m.set(k, { h, n: 1 }); } return [...m.values()].map(({ h, n }) => ({ t: `${whenOf(h)} → 「${h.label}」${n > 1 ? ` ×${n}` : ""}`, ref: h.id })); })()),
      sec("한눈에", [{ t: `설정 칸 ${R.args.length}개 · 함수 ${R.funcs.length}개 · 쓰는 리스 기능 ${R.apis.length}묶음` }, ...R.apis.map((a) => ({ t: `${a.label}: ${GROUP_VERB[a.group] ?? ""}`, ref: a.id }))]),
      R.minified ? sec("압축된 플러그인", [{ t: `빌드·압축 과정에서 함수 이름이 한두 글자로 바뀌어 있어요(함수 ${R.funcs.length}개). 그래서 이름 대신 코드에 남은 글(오류 문구·주소 등)과 연결 관계로 설명해요. 정확한 설명이 필요한 칸은 ‘AI로 쉽게 설명’을 눌러 주세요.` }]) : null,
      sec("읽는 법", [{ t: "왼쪽 지도에서 칸을 누르면 여기에 쉬운 설명이, 아래 코드 칸에는 그 줄이 나와요. 선은 ‘부른다·등록한다·쓴다’는 뜻이에요." }]),
    ].filter(Boolean) };
}

// AI 설명용 메시지: 그 부분 코드와 규칙 설명만 보낸다
export function explainMessages(info, snippet) {
  return [
    { role: "system", content: "너는 자바스크립트를 전혀 모르는 사람에게 RisuAI 플러그인 코드를 설명하는 도우미다. 전문 용어(변수·배열·객체·콜백·프로미스 등)를 쓰지 말고, 쓰게 되면 바로 괄호로 쉬운 말을 붙여라. 한국어 존댓말(해요체)로, 3~6문장. 형식: 첫 문장에 '무엇을 하는지' 한 줄 요약, 이어서 '언제 실행되는지', '무엇을 받아서 무엇을 돌려주거나 바꾸는지', 조심할 점(있으면)을 순서대로. 코드를 그대로 옮기지 마라. 마크다운 제목·코드 블록 없이 평문." },
    { role: "user", content: `[칸 종류] ${info.kind} · ${info.title}\n[앱이 미리 파악한 것]\n${info.lead}\n${info.sections.map((s) => s.h + ": " + s.items.map((x) => x.t).join(" / ")).join("\n")}\n\n[코드]\n${snippet}` },
  ];
}
export function snippetOf(code, info, max = 6000) {
  if (info.at && info.at[1] > info.at[0]) { const t = String(code).slice(info.at[0], info.at[1]); return t.length > max ? t.slice(0, max) + "\n…(길어서 생략)" : t; }
  const ls = String(code).split("\n"), a = Math.max(1, info.from), b = Math.max(a, Math.min(ls.length, info.to || a));
  const s = ls.slice(a - 1, b).join("\n");
  return s.length > max ? s.slice(0, max) + "\n…(길어서 생략)" : s;
}
export const hashText = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
