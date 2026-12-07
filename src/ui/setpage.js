// 설정 화면(따로 한 화면): 왼쪽 메뉴 · 오른쪽 내용. AI 연결 / 메인·보조 모델 / 참고 자료 / 시험할 때의 나
import { h, B, I, toast, fail, sure, menu } from "./lib.js";
import { comfyPane } from "./comfyui.js";
import { USABLE, newConn, connOf, listModels, CLI, isCli, isVertex, vertexKey, normalizeRisu64 } from "./aisettings.js";
import { kindOf } from "../../vendor/atelier/src/engine/provider/catalog.js";
import { listFragments, getFragment, addFragments, removeFragments, setDisabled } from "../../vendor/atelier/src/dev/aibuild/fragments/index.js";

const TABS = [["conn", "AI 연결"], ["model", "메인·보조 모델"], ["risu64", "Risu64 후킹"], ["refs", "참고 자료"], ["me", "시험할 때의 나"], ["comfy", "로컬 그림"]];
const LS_OFF = "dusk.fragOff", LS_REFS = "dusk.userRefs";
const readJson = (k, d) => { try { return JSON.parse(localStorage.getItem(k) ?? "") ?? d; } catch { return d; } };

// 참고 자료: 꺼 둔 조각과 내가 만든 참고 자료를 조각 목록에 반영 (앱 시작·바꿀 때)
export function applyRefs() {
  const mine = readJson(LS_REFS, []);
  removeFragments(listFragments().filter((x) => x.user).map((x) => x.id));
  addFragments(mine.filter((r) => r.text?.trim()).map((r) => { const words = String(r.keys ?? "").split(",").map((w) => w.trim()).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")); return { id: r.id, title: r.title || "내 참고 자료", user: true, always: !!r.always, hit: words.length ? new RegExp(words.join("|"), "i") : undefined, text: `[참고 — ${r.title || "내 참고 자료"}]\n${r.text.trim()}` }; }));
  setDisabled(readJson(LS_OFF, []));
}

export function openSettings(env, tab = "conn") {
  document.querySelector(".setpage")?.remove();
  const a = env.secrets.api, st = { tab, models: a.models, risu64CharId: env.selectedCharacter?.()?.chaId ?? env.db().characters?.[0]?.chaId ?? "" };
  a.risu64 = normalizeRisu64(a.risu64 ?? { enabled: a.risu64Enabled, fullText: a.risu64Enabled, mode: a.risu64Mode });
  const save = () => { env.applyApi(); env.saveSecrets().then((ok) => { if (!ok) toast("이 컴퓨터에선 암호화 저장을 쓸 수 없어 앱을 닫으면 키가 사라져요.", { bad: true }); }); globalThis.duskComfy?.setLlmBase64?.(!!a.geminiBase64).catch(() => {}); globalThis.duskComfy?.setLlmRisu64?.(a.risu64).catch(() => {}); };
  const body = h("div", { class: "sp-body" }), nav = h("nav", { class: "sp-nav" });
  const close = () => { page.remove(); removeEventListener("keydown", esc); env.draw(); };
  const esc = (e) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) close(); };
  const page = h("div", { class: "setpage", role: "dialog", "aria-label": "설정" }, h("div", { class: "sp-head" }, h("b", {}, "설정"), h("small", { class: "mu" }, "Dusk Studio " + __STUDIO__), I("x", "닫기", close)), h("div", { class: "sp-main" }, nav, body));
  const inp = (o, k, p = {}) => h("input", { type: p.type ?? "text", value: o[k] ?? "", placeholder: p.ph ?? "", spellcheck: false, autocomplete: "off", "aria-label": p.label ?? k, oninput: (e) => { o[k] = p.type === "number" ? (e.target.value === "" ? undefined : +e.target.value) : e.target.value; save(); p.then?.(); } });
  const fld = (t, el, hint) => h("label", { class: "f" }, h("span", {}, t), el, hint ? h("small", { class: "mu" }, hint) : null);
  const card = (title, ...k) => h("section", { class: "sp-card" }, title ? h("h4", {}, title) : null, ...k);
  const paint = () => {
    nav.replaceChildren(...TABS.map(([k, t]) => h("button", { class: st.tab === k ? "on" : "", onclick: () => { st.tab = k; paint(); } }, t)));
    body.replaceChildren(...(PANES[st.tab]?.() ?? []));
  };

  // ── AI 연결: 공급자마다 하나. 키는 운영체제 보안 저장소에 ──
  // 구독 CLI 연결: 키 없음. 설치·버전을 보여 주고 한 번 시험해 볼 수 있다
  const cliCard = (c) => {
    const info = CLI[c.kind], st0 = h("small", { class: "mu" }, "확인 중…"), out = h("small", { class: "mu" });
    globalThis.duskCli?.state().then((r) => { const x = r[c.kind === "claude-cli" ? "claude" : "codex"]; st0.textContent = x?.found ? `찾음 · ${x.version || x.path}` : "이 컴퓨터에서 찾지 못했어요 — 설치한 뒤 앱을 다시 켜 주세요."; st0.classList.toggle("bad", !x?.found); }).catch((e) => { st0.textContent = String(e.message ?? e); });
    return card(null,
      h("div", { class: "sp-ct" }, h("b", {}, c.name), h("small", { class: "mu" }, "구독 · 키 없음"), h("span", { class: "grow" }), I("trash", "연결 지우기", async () => { if (!(await sure(`‘${c.name}’ 연결을 지울까요?`))) return; a.conns = a.conns.filter((x) => x !== c); for (const w of ["main", "sub"]) if (a[w].conn === c.id) a[w] = { conn: "", model: "" }; save(); paint(); })),
      h("p", { class: "mu small" }, info.hint + " 요청마다 CLI를 실행하므로 API보다 첫 답이 몇 초 느려요."), st0,
      h("div", { class: "row tight" }, B("연결 시험", async () => { out.textContent = "시험 중… (처음엔 10초쯤 걸려요)"; try { const t = await globalThis.duskCli.test(c.kind, a.main.conn === c.id ? a.main.model : ""); out.textContent = "답: " + String(t).trim().slice(0, 80); } catch (e) { out.textContent = ""; fail(e); } }, "flat", "check"), out));
  };
  // Vertex AI: 서비스 계정 JSON(키 대신)과 지역. JSON은 붙여 넣는 즉시 키 칸 값으로 바꿔 보안 저장소에만 둔다
  const vertexFields = (c) => {
    const msg = h("small", { class: c.key ? "mu" : "mu bad" }, c.key ? "서비스 계정 저장됨 — 바꾸려면 새 JSON을 붙여 넣어요" : "서비스 계정 JSON이 필요해요");
    const ta = h("textarea", { rows: 3, placeholder: '{ "type": "service_account", "project_id": … }', "aria-label": "서비스 계정 JSON", onchange: (e) => { const v = e.target.value.trim(); if (!v) return; try { c.key = vertexKey(v); e.target.value = ""; msg.textContent = "서비스 계정 저장됨"; msg.classList.remove("bad"); save(); } catch (err) { fail(err); } } });
    return [h("div", { class: "row" }, fld("이름", inp(c, "name")), fld("지역", inp(c, "region", { ph: "global", label: "지역" }), "예: global, us-central1, asia-northeast3")),
      fld("서비스 계정 JSON", ta, "Google Cloud 콘솔 › IAM › 서비스 계정 › 키 만들기(JSON). Vertex AI 사용자 권한이 있어야 해요"), msg];
  };
  const connCard = (c) => {
    if (isCli(c)) return cliCard(c);
    const k = kindOf(c.kind), models = st.models[c.id] ?? [], out = h("small", { class: "mu" }, models.length ? `모델 ${models.length}개 불러옴` : "");
    return card(null,
      h("div", { class: "sp-ct" }, h("b", {}, c.name), h("small", { class: "mu" }, `${k.label} · ${c.format}`), h("span", { class: "grow" }), I("trash", "연결 지우기", async () => { if (!(await sure(`‘${c.name}’ 연결을 지울까요? 저장한 키도 지워져요.`))) return; a.conns = a.conns.filter((x) => x !== c); for (const w of ["main", "sub"]) if (a[w].conn === c.id) a[w] = { conn: "", model: "" }; save(); paint(); })),
      isVertex(c) ? vertexFields(c) : h("div", { class: "row" }, fld("이름", inp(c, "name")), fld(k.keyOptional ? "API 키 (없어도 돼요)" : "API 키", inp(c, "key", { type: "password", ph: "붙여 넣기", label: "API 키" }))),
      !isVertex(c) && (!k.baseUrl || c.kind === "custom" || c.fullUrl) ? fld("주소", inp(c, "baseUrl", { ph: k.baseUrl || "https://…/v1", label: "주소" }), c.fullUrl ? "전체 요청 주소(예전 설정)" : "OpenAI 호환은 …/v1 까지") : null,
      c.kind === "custom" ? fld("요청 형식", h("select", { onchange: (e) => { c.format = e.target.value; save(); paint(); } }, [["openai", "OpenAI 호환"], ["anthropic", "Anthropic"], ["gemini", "Gemini"]].map(([v, t]) => h("option", { value: v, selected: c.format === v }, t)))) : null,
      h("div", { class: "row tight" }, B(models.length ? "모델 다시 불러오기" : "모델 불러오기", async () => { out.textContent = "불러오는 중…"; try { st.models[c.id] = await listModels(c); save(); paint(); } catch (e) { out.textContent = ""; fail(e); } }, "flat", "undo"), out));
  };
  const PANES = {
    comfy: () => comfyPane(),
    conn: () => [h("p", { class: "mu" }, "Claude·ChatGPT 구독이 있으면 Claude Code·Codex 연결로 키 없이 쓸 수 있어요. API를 쓰려면 공급자를 추가하고 키를 넣어요. 키는 운영체제 보안 저장소로 암호화해 이 컴퓨터에만 둬요. 모델은 ‘메인·보조 모델’에서 골라요."),
      ...a.conns.map(connCard),
      h("div", { class: "row tight" }, h("button", { class: "b pri", type: "button", onclick: (e) => menu(e.currentTarget, USABLE.map(([k, v]) => ({ t: v.label, on: () => { const c = newConn(k); a.conns.push(c); if (!a.main.conn) a.main.conn = c.id; save(); paint(); } }))) }, "+ 연결 추가"))],
    model: () => {
      const pickRow = (w, title, sub) => {
        const s = a[w], c = connOf(a, s.conn), models = st.models[s.conn] ?? (isCli(c) ? CLI[c.kind].models : []);
        const sel = h("select", { "aria-label": title + " 연결", onchange: (e) => { s.conn = e.target.value; save(); paint(); } }, h("option", { value: "" }, w === "sub" ? "메인과 같게" : "연결 고르기"), a.conns.map((x) => h("option", { value: x.id, selected: x.id === s.conn }, x.name)));
        const m = inp(s, "model", { ph: isCli(c) ? "비우면 CLI 기본 모델" : w === "sub" ? "비우면 메인 모델" : "예: gemini-2.5-flash", label: title + " 모델" });
        const chips = h("div", { class: "sp-chips" }), q = h("input", { type: "search", placeholder: "모델 찾기 (예: flash, claude)", "aria-label": title + " 모델 찾기" });
        const draw = () => { const ws = q.value.toLowerCase().split(/\s+/).filter(Boolean), list = models.filter((x) => ws.every((y) => x.toLowerCase().includes(y))).slice(0, 120); chips.replaceChildren(...list.map((x) => h("button", { type: "button", class: x === s.model ? "on" : "", onclick: () => { s.model = x; save(); paint(); } }, x))); };
        q.oninput = draw; draw();
        return card(title, h("p", { class: "mu small" }, sub), h("div", { class: "row" }, fld("연결", sel), fld("모델", m)), c && models.length ? [q, chips] : c ? h("small", { class: "mu" }, "‘AI 연결’에서 모델을 불러오면 여기서 눌러 고를 수 있어요.") : null);
      };
      return [pickRow("main", "메인 모델", "봇 만들기·고치기, 시험 대화에 써요."),
        pickRow("sub", "보조 모델", "수정안 설명(무엇을·왜) 같은 가벼운 일에 써요. 비워 두면 메인 모델을 써요."),
        card("Gemini/Vertex Base64 전송", h("p", { class: "mu small" }, "켜면 Gemini·Vertex로 보내는 앱의 LLM 요청 텍스트를 Base64로 감싸 전달하고 응답을 복원해요."),
          h("label", { class: "ck" }, h("input", { type: "checkbox", checked: !!a.geminiBase64, onchange: (e) => { a.geminiBase64 = e.target.checked; save(); } }), "모든 Gemini/Vertex 요청에 적용")),
        card("길이", h("div", { class: "row" }, fld("최대 컨텍스트", inp(a, "maxContext", { type: "number" })), fld("최대 응답", inp(a, "maxResponse", { type: "number" }))))];
    },
    risu64: () => {
      const r = a.risu64, chars = env.db().characters ?? [], selectedChar = chars.find((c) => c.chaId === st.risu64CharId) ?? env.selectedCharacter?.() ?? chars[0];
      if (selectedChar && !st.risu64CharId) st.risu64CharId = selectedChar.chaId;
      const parseLines = (value) => value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
      const check = (label, object, key, then) => h("label", { class: "ck" }, h("input", { type: "checkbox", checked: !!object[key], onchange: (e) => { object[key] = e.target.checked; save(); then?.(); } }), label);
      const select = (label, object, key, options, then) => fld(label, h("select", { onchange: (e) => { object[key] = e.target.value; save(); then?.(); } }, options.map(([v, t]) => h("option", { value: v, selected: object[key] === v }, t))));
      const textList = (label, values, onChange, hint, rows = 6) => fld(label, h("textarea", { rows, value: values.join("\n"), placeholder: "한 줄에 하나씩", spellcheck: false, oninput: (e) => { onChange(parseLines(e.target.value)); save(); } }), hint);
      const charOptions = chars.map((c) => [c.chaId, c.name || "이름 없는 캐릭터"]);
      const chatOptions = selectedChar?.chats?.map((c, i) => [c.id, c.name || `채팅 ${i + 1}`]) ?? [];
      const chatId = st.risu64ChatId || chatOptions[0]?.[0] || "";
      if (!st.risu64ChatId && chatId) st.risu64ChatId = chatId;
      const childTargets = selectedChar ? (r.characterTargets[selectedChar.chaId] ?? []) : [];
      const currentChatOff = chatId && r.chatOverrides[chatId] === false;
      const filterCards = r.targetPresets.map((preset, i) => h("div", { class: "sp-mine" },
        h("div", { class: "row tight" }, inp(preset, "name", { ph: `필터 ${i + 1}`, label: "필터 이름" }), check("전역 적용", preset, "enabled"), I("trash", "필터 삭제", async () => { if (!(await sure(`‘${preset.name || "필터"}’을(를) 삭제할까요?`))) return; r.targetPresets.splice(i, 1); for (const ids of Object.values(r.characterPresetIds)) { const at = ids.indexOf(preset.id); if (at >= 0) ids.splice(at, 1); } save(); paint(); })),
        h("textarea", { rows: 3, value: preset.tokens.join("\n"), placeholder: "단어 또는 /정규식/gi를 한 줄씩", oninput: (e) => { preset.tokens = parseLines(e.target.value); save(); } })));
      const charPresetChecks = selectedChar ? r.targetPresets.map((preset) => {
        const ids = r.characterPresetIds[selectedChar.chaId] ??= [];
        const active = ids.includes(preset.id);
        return h("label", { class: "ck" }, h("input", { type: "checkbox", checked: active, onchange: (e) => { const list = r.characterPresetIds[selectedChar.chaId] ??= []; const at = list.indexOf(preset.id); if (e.target.checked && at < 0) list.push(preset.id); else if (!e.target.checked && at >= 0) list.splice(at, 1); save(); } }), `${preset.name || "필터"} 캐릭터 적용`);
      }) : [];
      return [
        card("Risu64 요청 후킹", h("p", { class: "mu small" }, "요청 직전에 지정한 프롬프트 텍스트를 변환하고, 응답을 받은 뒤 태그를 복원합니다. 스트리밍 중에도 태그가 완성되면 복원된 텍스트를 보여 줍니다."),
          check("사용", r, "enabled"),
          h("div", { class: "row tight" }, check("메인 요청", r, "applyToMain"), check("보조 요청", r, "applyToAuxiliary")),
          h("div", { class: "row tight" }, ...[["memory", "기억"], ["translate", "번역"], ["emotion", "감정"], ["otherAx", "기타 보조"]].map(([k, t]) => check(t, r.auxRoles, k))),
          h("small", { class: "mu" }, "요청 후킹은 앱의 공통 LLM 경로에 적용돼요. 메인·보조 요청 종류별로 끌 수 있습니다.")),
        card("변환 방식", h("div", { class: "row" }, select("모드", r, "mode", [["base64", "Base64"], ["hex", "HEX"], ["jamo", "한글 자모"], ["insert", "제로폭 삽입"], ["pipeline", "다중 변환 파이프라인"], ["auto", "언어별 자동"]]),
            fld("Base64 반복", inp(r, "base64Rounds", { type: "number", label: "Base64 반복 횟수", then: () => { r.base64Rounds = Math.max(1, Math.min(4, Number(r.base64Rounds) || 1)); save(); } }), "1~4회")),
          check("전체 텍스트 변환", r, "fullText"),
          h("small", { class: "mu" }, "전체 변환은 입력 토큰이 크게 늘 수 있어요. 끄면 아래 대상 단어만 변환합니다."),
          r.mode === "pipeline" ? fld("파이프라인 순서", h("input", { value: r.pipeline.join(", "), placeholder: "jamo, base64, hex", oninput: (e) => { r.pipeline = e.target.value.split(",").map((x) => x.trim()).filter((x) => ["base64", "hex", "jamo", "insert"].includes(x)).slice(0, 4); save(); } }), "jamo, base64, hex, insert 중 최대 4개") : null,
          select("삽입 문자", r, "insertionType", [["zwsp", "제로폭 공백"], ["filler", "한글 채움 문자"], ["numbers", "숫자 123"], ["custom", "직접 지정"]]),
          r.insertionType === "custom" ? fld("직접 지정 문자", inp(r, "customInsertion")) : null,
          h("div", { class: "row tight" }, check("언어별 변환", { get auto() { return !r.unifyLanguages; }, set auto(v) { r.unifyLanguages = !v; } }, "auto", paint), check("언어 자동 감지", r, "autoLanguageDetect")),
          !r.unifyLanguages ? h("div", { class: "row" }, ...[["korean", "한국어"], ["english", "영어"], ["japanese", "일본어"], ["chinese", "중국어"]].map(([k, t]) => select(t, r.languageProfiles, k, [["base64", "Base64"], ["hex", "HEX"], ["jamo", "한글 자모"], ["insert", "제로폭 삽입"]]))) : null),
        card("대상 단어와 범위",
          textList("전역 대상 단어", r.targets, (v) => { r.targets = v; }, "일반 단어 또는 /정규식/gi를 한 줄씩 입력해요."),
          h("h4", {}, "필터 묶음"), h("p", { class: "mu small" }, "묶음은 전역 적용하거나 캐릭터별로 켤 수 있어요."), ...filterCards,
          h("div", { class: "row tight" }, B("필터 묶음 추가", () => { r.targetPresets.push({ id: globalThis.crypto.randomUUID(), name: `필터 ${r.targetPresets.length + 1}`, tokens: [], enabled: false }); save(); paint(); }, "flat", "plus")),
          h("div", { class: "row" }, select("캐릭터별 대상", { get id() { return st.risu64CharId; }, set id(v) { st.risu64CharId = v; st.risu64ChatId = ""; } }, "id", charOptions, paint),
            selectedChar ? textList(`${selectedChar.name} 대상 단어`, childTargets, (v) => { r.characterTargets[selectedChar.chaId] = v; }, "전역 대상과 합쳐 적용돼요.", 4) : h("small", { class: "mu" }, "먼저 캐릭터를 만들면 캐릭터별 단어를 설정할 수 있어요.")),
          selectedChar ? check("이 캐릭터의 단어 필터 켜기", { get enabled() { return r.characterEnabled[selectedChar.chaId] !== false; }, set enabled(v) { r.characterEnabled[selectedChar.chaId] = v; } }, "enabled") : null,
          ...charPresetChecks,
          h("div", { class: "row tight" }, ...[["characterDesc", "캐릭터 설정"], ["context", "대화 기록"], ["userInput", "현재 입력"], ["prequel", "선행 대화"], ["restructure", "재구성 입력"]].map(([k, t]) => check(t, r.scope, k))),
          check("코드·템플릿·URL·대괄호 구문 보호", r, "preserveSyntax"),
          textList("그대로 보낼 예외 문구", r.keepPlainText, (v) => { r.keepPlainText = v; }, "대상 단어와 겹쳐도 변환하지 않아요.", 3)),
        card("지침과 프롬프트 훅", check("디코딩 지침 추가", r, "directiveEnabled"),
          select("지침 위치", r, "directivePlacement", [["merge_system", "시스템 지침에 합치기"], ["top", "시스템 메시지 맨 앞"], ["bottom_user", "마지막 사용자 메시지 뒤"], ["none", "추가하지 않음"]]),
          fld("직접 작성한 지침", h("textarea", { rows: 4, value: r.customDirective, placeholder: "비우면 자동 디코딩 지침을 사용해요", oninput: (e) => { r.customDirective = e.target.value; save(); } })),
          check("선행 대화 삽입", r, "prequelEnabled"),
          fld("선행 대화 내용", h("textarea", { rows: 4, value: r.prequelText, placeholder: "{{history}} · {{user_input}} 사용 가능", oninput: (e) => { r.prequelText = e.target.value; save(); } }), "최근 대화 최대 8개를 {{history}}에 넣어요."),
          check("현재 입력 재구성", r, "restructureEnabled"),
          fld("재구성 템플릿", h("textarea", { rows: 4, value: r.restructureTemplate, placeholder: "요청: {{user_input}}", oninput: (e) => { r.restructureTemplate = e.target.value; save(); } }), "{{user_input}} 자리에 현재 사용자 입력이 들어갑니다.")),
        selectedChar && chatOptions.length ? card("현재 채팅 예외", select("채팅", { get id() { return st.risu64ChatId; }, set id(v) { st.risu64ChatId = v; } }, "id", chatOptions), check("이 채팅에서 Risu64 끄기", { get off() { return currentChatOff; }, set off(v) { if (v) r.chatOverrides[chatId] = false; else delete r.chatOverrides[chatId]; } }, "off")) : null,
      ];
    },
    refs: () => {
      const off = new Set(readJson(LS_OFF, [])), mine = readJson(LS_REFS, []);
      const setOff = (id, v) => { v ? off.add(id) : off.delete(id); localStorage.setItem(LS_OFF, JSON.stringify([...off])); applyRefs(); };
      const saveMine = () => { localStorage.setItem(LS_REFS, JSON.stringify(mine)); applyRefs(); };
      const list = listFragments().filter((x) => !x.user);
      const row = (x) => h("details", { class: "sp-ref" }, h("summary", {}, h("input", { type: "checkbox", checked: !off.has(x.id), "aria-label": x.title + " 켜기", onclick: (e) => e.stopPropagation(), onchange: (e) => setOff(x.id, !e.target.checked) }), h("span", { class: "grow" }, x.title), h("small", { class: "mu" }, (x.always ? "늘 · " : "") + x.size.toLocaleString() + "자")), h("pre", {}, getFragment(x.id)));
      return [h("p", { class: "mu" }, "AI에게 일을 시킬 때 작업과 원고에 맞는 참고 자료만 골라 붙여요(필요한 것만 붙여 토큰을 아껴요). 끄면 자동으로 붙지 않아요."),
        card("내 참고 자료", h("p", { class: "mu small" }, "직접 쓴 안내를 붙여요. 키워드가 요청·원고에 나오면 붙고, ‘늘 붙이기’면 매번 붙어요."),
          ...mine.map((r, i) => h("div", { class: "sp-mine" }, h("div", { class: "row tight" }, inp(r, "title", { ph: "제목", label: "참고 자료 제목", then: saveMine }), inp(r, "keys", { ph: "키워드1, 키워드2", label: "키워드", then: saveMine }), h("label", { class: "ck" }, h("input", { type: "checkbox", checked: !!r.always, onchange: (e) => { r.always = e.target.checked; saveMine(); } }), "늘 붙이기"), I("trash", "지우기", () => { mine.splice(i, 1); saveMine(); paint(); })),
            h("textarea", { rows: 4, value: r.text ?? "", placeholder: "AI에게 알려 줄 내용", "aria-label": "참고 자료 내용", oninput: (e) => { r.text = e.target.value; saveMine(); } }))),
          h("div", { class: "row tight" }, B("참고 자료 추가", () => { mine.push({ id: "user." + Math.random().toString(36).slice(2, 8), title: "", keys: "", text: "" }); saveMine(); paint(); }, "flat", "plus"))),
        card("기본 참고 자료 " + list.length + "개", ...list.map(row))];
    },
    me: () => { const people = h("div"); const pp = () => people.replaceChildren(...(env.db().personas ??= []).map((p, i) => h("details", { class: "opt", open: i === env.db().selectedPersona }, h("summary", {}, p.name + (i === env.db().selectedPersona ? " · 사용 중" : "")), env.ck("이 페르소나로 시험", env.two(() => env.db().selectedPersona === i, (x) => { if (x) env.db().selectedPersona = i; env.per(); }), "v", () => { pp(); env.drawTest(); }), env.f("이름", p, "name", { then: env.per }), env.f("설명", p, "personaPrompt", { area: 1, then: env.per }))));
      pp(); return [card("시험할 때의 나", people, B("페르소나 추가", () => { env.db().personas.push({ name: "새 페르소나", icon: "", personaPrompt: "", id: globalThis.crypto.randomUUID() }); env.dirty(); pp(); }, "flat", "plus"))]; }
  };
  paint(); document.body.append(page); addEventListener("keydown", esc);
  return Promise.resolve();
}
