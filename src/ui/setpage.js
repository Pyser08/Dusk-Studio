// 설정 화면(따로 한 화면): 왼쪽 메뉴 · 오른쪽 내용. AI 연결 / 메인·보조 모델 / 참고 자료 / 맨 앞 지침 / 페르소나
import { h, B, I, ic, toast, fail, sure, menu } from "./lib.js";
import { comfyPane } from "./comfyui.js";
import { USABLE, newConn, connOf, listModels, CLI, isCli, isVertex, isCopilot, vertexKey, normalizeRisu64, DEFAULT_MAX_CONTEXT, DEFAULT_MAX_RESPONSE } from "./aisettings.js";
import { kindOf } from "../../vendor/atelier/src/engine/provider/catalog.js";
import { readPrefix, savePrefix, newPreset, newItem, activePreset, prefixText, moveItem, exportPresets, parsePresets, addPresets } from "./prefix.js";
import { listFragments, getFragment, addFragments, removeFragments, setDisabled } from "../../vendor/atelier/src/dev/aibuild/fragments/index.js";

const TABS = [["conn", "AI 연결"], ["model", "메인·보조 모델"], ["risu64", "Risu64 후킹"], ["refs", "참고 자료"], ["prefix", "맨 앞 지침"], ["me", "페르소나"], ["comfy", "로컬 그림"]];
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
    const shown = (x) => { st0.textContent = x?.found ? `찾음 · ${x.version || x.path}` + (x.app ? ` (${x.app}에 든 것을 써요)` : "") : "이 컴퓨터에서 찾지 못했어요."; st0.classList.toggle("bad", !x?.found); inst.hidden = !!x?.found; };
    // 없으면 공식 설치 스크립트로 깐다. 설치 뒤에는 터미널에서 한 번 로그인해야 한다
    const instOut = h("small", { class: "mu" }), instB = B("설치하기", async () => { const b = instB; b.disabled = true; instOut.textContent = "설치 중… (1~2분 걸릴 수 있어요)"; try { const x = await globalThis.duskCli.install(c.kind, (l) => { instOut.textContent = "설치 중 · " + l.slice(0, 120); }); shown(x); instOut.textContent = `설치했어요. 터미널에서 ${info.bin}를 한 번 실행해 로그인해 주세요.`; } catch (err) { instOut.textContent = ""; fail(err); } finally { b.disabled = false; } }, "pri", "down"), inst = h("div", { class: "row tight", hidden: true }, instB, instOut);
    globalThis.duskCli?.state().then((r) => shown(r[c.kind === "claude-cli" ? "claude" : "codex"])).catch((e) => { st0.textContent = String(e.message ?? e); });
    return card(null,
      h("div", { class: "sp-ct" }, h("b", {}, c.name), h("small", { class: "mu" }, "구독 · 키 없음"), h("span", { class: "grow" }), I("trash", "연결 지우기", async () => { if (!(await sure(`‘${c.name}’ 연결을 지울까요?`))) return; a.conns = a.conns.filter((x) => x !== c); for (const w of ["main", "sub"]) if (a[w].conn === c.id) a[w] = { conn: "", model: "" }; save(); paint(); })),
      h("p", { class: "mu small" }, info.hint + " 요청마다 CLI를 실행하므로 API보다 첫 답이 몇 초 느려요."), st0, inst,
      h("div", { class: "row tight" }, B("연결 시험", async () => { out.textContent = "시험 중… (처음엔 10초쯤 걸려요)"; try { const t = await globalThis.duskCli.test(c.kind, a.main.conn === c.id ? a.main.model : ""); out.textContent = "답: " + String(t).trim().slice(0, 80); } catch (e) { out.textContent = ""; fail(e); } }, "flat", "check"), out));
  };
  // Vertex AI: 서비스 계정 JSON(키 대신)과 지역. JSON은 붙여 넣는 즉시 키 칸 값으로 바꿔 보안 저장소에만 둔다
  const vertexFields = (c) => {
    const msg = h("small", { class: c.key ? "mu" : "mu bad" }, c.key ? "서비스 계정 저장됨 — 바꾸려면 새 JSON을 붙여 넣어요" : "서비스 계정 JSON이 필요해요");
    const ta = h("textarea", { rows: 3, placeholder: '{ "type": "service_account", "project_id": … }', "aria-label": "서비스 계정 JSON", onchange: (e) => { const v = e.target.value.trim(); if (!v) return; try { c.key = vertexKey(v); e.target.value = ""; msg.textContent = "서비스 계정 저장됨"; msg.classList.remove("bad"); save(); } catch (err) { fail(err); } } });
    return [h("div", { class: "row" }, fld("이름", inp(c, "name")), fld("지역", inp(c, "region", { ph: "global", label: "지역" }), "예: global, us-central1, asia-northeast3")),
      fld("서비스 계정 JSON", ta, "Google Cloud 콘솔 › IAM › 서비스 계정 › 키 만들기(JSON). Vertex AI 사용자 권한이 있어야 해요"), msg];
  };
  // GitHub Copilot: 키 대신 GitHub 기기 로그인(코드를 github.com/login/device에 입력). 받은 GitHub 토큰은 보안 저장소에만 둔다
  const copilotFields = (c) => {
    const msg = h("small", { class: c.key ? "mu" : "mu bad" }, c.key ? "GitHub 로그인됨" : "GitHub 로그인이 필요해요 (Copilot 구독 계정)");
    const login = async () => {
      const r = await globalThis.duskCli.copilotLogin(); let wait = r.interval * 1000; const end = Date.now() + r.expiresIn * 1000;
      msg.classList.remove("bad"); msg.replaceChildren("브라우저에서 ", h("b", {}, r.userCode), " 를 입력하고 승인해 주세요 (github.com/login/device)");
      navigator.clipboard?.writeText(r.userCode).then(() => toast(`코드 ${r.userCode}를 복사했어요`)).catch(() => {});
      while (Date.now() < end) { await new Promise((ok) => setTimeout(ok, wait)); const x = await globalThis.duskCli.copilotPoll(r.deviceCode); if (x.token) { c.key = x.token; save(); toast("GitHub에 로그인했어요"); paint(); return; } if (x.slow) wait += 5000; }
      throw new Error("시간이 지나 인증 코드가 만료됐어요. 다시 눌러 주세요.");
    };
    return [h("div", { class: "row" }, fld("이름", inp(c, "name")), fld("API 주소", h("input", { value: kindOf(c.kind).baseUrl, readonly: true, "aria-label": "API 주소" }), "계정이 기업·조직용이면 그 주소를 자동으로 써요")),
      h("div", { class: "row tight" }, B(c.key ? "다시 로그인" : "GitHub로 로그인", login, c.key ? "flat" : "pri"), c.key ? B("로그아웃", () => { c.key = ""; save(); paint(); }, "flat") : null, msg),
      h("p", { class: "mu small" }, "GitHub Copilot 구독(무료 포함)이 있는 계정이어야 해요. 모델마다 Copilot의 월 사용량이 차감돼요.")];
  };
  const connCard = (c) => {
    if (isCli(c)) return cliCard(c);
    const k = kindOf(c.kind), models = st.models[c.id] ?? [], out = h("small", { class: "mu" }, models.length ? `모델 ${models.length}개 불러옴` : "");
    return card(null,
      h("div", { class: "sp-ct" }, h("b", {}, c.name), h("small", { class: "mu" }, `${k.label} · ${c.format}`), h("span", { class: "grow" }), I("trash", "연결 지우기", async () => { if (!(await sure(`‘${c.name}’ 연결을 지울까요? 저장한 키도 지워져요.`))) return; a.conns = a.conns.filter((x) => x !== c); for (const w of ["main", "sub"]) if (a[w].conn === c.id) a[w] = { conn: "", model: "" }; save(); paint(); })),
      isVertex(c) ? vertexFields(c) : isCopilot(c) ? copilotFields(c) : h("div", { class: "row" }, fld("이름", inp(c, "name")), fld(k.keyOptional ? "API 키 (없어도 돼요)" : "API 키", inp(c, "key", { type: "password", ph: "붙여 넣기", label: "API 키" }))),
      !isVertex(c) && !isCopilot(c) && (!k.baseUrl || c.kind === "custom" || c.fullUrl) ? fld("주소", inp(c, "baseUrl", { ph: k.baseUrl || "https://…/v1", label: "주소" }), c.fullUrl ? "전체 요청 주소(예전 설정)" : "OpenAI 호환은 …/v1 까지") : null,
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
        card("Gemini/Vertex Base64 전송", h("p", { class: "mu small" }, "켜면 Gemini·Vertex로 보내는 앱의 LLM 요청 텍스트를 Base64로 감싸 전달하고 응답을 복원해요. 구독 CLI 에이전트로 보낼 때는 적용하지 않아요."),
          h("label", { class: "ck" }, h("input", { type: "checkbox", checked: !!a.geminiBase64, onchange: (e) => { a.geminiBase64 = e.target.checked; save(); } }), "모든 Gemini/Vertex 요청에 적용")),
        card("길이", h("p", { class: "mu small" }, "비워 두면 입력 128,000 · 출력 16,000토큰을 써요. 생각하는 모델(Gemini·추론 모델)은 생각도 출력 한도 안에서 쓰니, 답이 비거나 잘리면 출력 한도를 늘려 주세요."), h("div", { class: "row" }, fld("최대 컨텍스트 (입력 한도)", inp(a, "maxContext", { type: "number", ph: String(DEFAULT_MAX_CONTEXT), label: "최대 컨텍스트" })), fld("최대 응답 (출력 한도)", inp(a, "maxResponse", { type: "number", ph: String(DEFAULT_MAX_RESPONSE), label: "최대 응답" }))))];
    },
    risu64: () => {
      const r = a.risu64, f = r.filters, chars = env.db().characters ?? [];
      const langs = [["korean", "한국어"], ["english", "영어"], ["japanese", "일본어"], ["chinese", "중국어"], ["other", "기타"]];
      const char = chars.find((c) => c.chaId === st.risu64CharId) ?? env.selectedCharacter?.() ?? chars[0];
      if (char && !st.risu64CharId) st.risu64CharId = char.chaId;
      const meta = char ? (f.characterMeta[char.chaId] ??= { enabled: true, activeBlocks: [], groups: {} }) : null;
      const scope = st.filterScope === "character" && char ? "character" : "global";
      const groups = scope === "character" ? meta.groups : f.globalBlocks;
      const groupList = Object.values(groups);
      const selectedId = groupList.some((g) => g.id === st.filterGroupId) ? st.filterGroupId : groupList[0]?.id;
      const group = groups[selectedId];
      const parseLines = (value) => value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
      const check = (label, object, key, then) => h("label", { class: "ck" }, h("input", { type: "checkbox", checked: !!object[key], onchange: (e) => { object[key] = e.target.checked; save(); then?.(); } }), label);
      const select = (label, object, key, options, then) => fld(label, h("select", { onchange: (e) => { object[key] = e.target.value; save(); then?.(); } }, options.map(([v, t]) => h("option", { value: v, selected: object[key] === v }, t))));
      const textList = (label, values, onChange, hint, rows = 6) => fld(label, h("textarea", { rows, value: (values ?? []).join("\n"), placeholder: "한 줄에 하나씩", spellcheck: false, oninput: (e) => { onChange(parseLines(e.target.value)); save(); } }), hint);
      const charOptions = chars.map((c) => [c.chaId, c.name || "이름 없는 캐릭터"]);
      const langName = (v) => langs.find(([k]) => k === v)?.[1] ?? "기타";
      const makeGroup = (name, folder = "other") => ({ id: globalThis.crypto.randomUUID(), name, folder, enabled: true, desc: "", tokens: [], offTokens: [] });
      const safeName = (s) => String(s ?? "").trim() || "가져온 그룹";
      const download = (name, data, mime) => { const a0 = h("a", { href: URL.createObjectURL(new Blob([data], { type: mime })), download: name }); document.body.append(a0); a0.click(); setTimeout(() => { URL.revokeObjectURL(a0.href); a0.remove(); }, 1000); };
      const dictionaryText = () => Object.values(f.globalBlocks).filter((g) => g.tokens?.length).map((g) => `[${g.name}:${g.folder}]\n${g.tokens.join("\n")}`).join("\n---\n");
      const parseDictionary = (text) => {
        const out = [], leading = []; let cur = null;
        for (const raw of String(text).replace(/^\uFEFF/, "").split(/\r?\n/)) {
          const line = raw.trim(); if (!line || line === "---" || /^[#;]/.test(line) || line.startsWith("//")) continue;
          const head = line.match(/^\[([^\]]+)\]$/);
          if (head) {
            let label = head[1].trim(), folder = "other";
            const colon = label.match(/^(.*?):\s*(ko|kr|한국어|en|영어|ja|일본어|zh|중국어|other|기타)$/i);
            const space = !colon && label.match(/^(.*?)\s+(ko|kr|한국어|en|영어|ja|일본어|zh|중국어|other|기타)$/i);
            const m = colon || space;
            if (m) { label = m[1].trim(); const code = m[2].toLowerCase(); folder = ({ ko:"korean", kr:"korean", "한국어":"korean", en:"english", "영어":"english", ja:"japanese", "일본어":"japanese", zh:"chinese", "중국어":"chinese", other:"other", "기타":"other" })[code] ?? "other"; }
            cur = { name: safeName(label), folder, tokens: [] }; out.push(cur); continue;
          }
          (cur ? cur.tokens : leading).push(line);
        }
        return { groups: out.filter((g) => g.tokens.length), leading };
      };
      const importDictionary = (file) => new Promise((resolve, reject) => {
        const input = h("input", { type: "file", accept: ".txt,.md,application/json,text/plain", style: "display:none", onchange: async (e) => {
          try {
            const file0 = e.target.files?.[0]; if (!file0) return;
            const raw = await file0.text();
            if (/\.json$/i.test(file0.name) || raw.trimStart().startsWith("{")) {
              const data = JSON.parse(raw), preset = data.presets ?? data;
              const imported = preset.globalBlocks ?? preset.blocks ?? preset;
              const pairs = Array.isArray(imported) ? imported.map((g) => [g.id ?? globalThis.crypto.randomUUID(), g]) : Object.entries(imported).filter(([,g]) => g && typeof g === "object" && Array.isArray(g.tokens));
              if (!pairs.length) throw new Error("Risu64 필터 사전을 찾지 못했어요.");
              const replace = await box("필터 사전 가져오기", "기존 전역 그룹을 바꾸거나, 같은 이름 그룹을 합칠 수 있어요.", [["합치기", false], ["바꾸기", true]]);
              if (replace === undefined) return resolve();
              if (replace) for (const id of Object.keys(f.globalBlocks)) if (!id.startsWith("default_group_")) delete f.globalBlocks[id];
              for (const [id0, src] of pairs) {
                const folder = langs.some(([k]) => k === src.folder) ? src.folder : "other", name = safeName(src.name);
                let dst = Object.values(f.globalBlocks).find((g) => g.name === name && g.folder === folder);
                if (!dst) { const id = String(id0).startsWith("default_group_") ? globalThis.crypto.randomUUID() : String(id0); dst = f.globalBlocks[id] = { ...makeGroup(name, folder), ...src, id, folder, name, tokens: [], offTokens: [] }; }
                dst.tokens = [...new Set([...(dst.tokens ?? []), ...(Array.isArray(src.tokens) ? src.tokens.map(String) : [])])];
                dst.offTokens = [...new Set([...(dst.offTokens ?? []), ...(Array.isArray(src.offTokens) ? src.offTokens : [])])];
              }
            } else {
              const parsed = parseDictionary(raw);
              if (!parsed.groups.length && !parsed.leading.length) throw new Error("가져올 단어를 찾지 못했어요.");
              const replace = await box("단어 묶음 가져오기", "기존 사용자 그룹을 바꾸거나, 같은 이름의 그룹에 단어를 합칠 수 있어요.", [["합치기", false], ["바꾸기", true]]);
              if (replace === undefined) return resolve();
              if (replace) {
                for (const id of Object.keys(f.globalBlocks)) {
                  if (id.startsWith("default_group_")) { f.globalBlocks[id].tokens = []; f.globalBlocks[id].offTokens = []; }
                  else delete f.globalBlocks[id];
                }
              }
              for (const src of parsed.groups) {
                let dst = Object.values(f.globalBlocks).find((g) => g.name === src.name && g.folder === src.folder);
                if (!dst) { dst = makeGroup(src.name, src.folder); f.globalBlocks[dst.id] = dst; }
                dst.tokens = [...new Set([...(dst.tokens ?? []), ...src.tokens])];
              }
              if (parsed.leading.length) {
                const dst = f.globalBlocks[`default_group_${langs.some(([k]) => k === st.importLanguage) ? st.importLanguage : "other"}`];
                dst.tokens = [...new Set([...(dst.tokens ?? []), ...parsed.leading])];
              }
            }
            f.selectedBlockId = Object.keys(f.globalBlocks)[0] ?? ""; save(); toast("필터 사전을 가져왔어요."); paint(); resolve();
          } catch (err) { fail(err); reject(err); }
        } }); document.body.append(input); input.oncancel = () => input.remove(); input.click();
      });
      const exportBackup = () => {
        const config = { globalObfuscationEnabled: r.enabled, fullTextObfuscationEnabled: r.fullText, cipherMode: r.mode, base64Rounds: r.base64Rounds, multiRoundEnabled: r.mode === "pipeline", cipherPipeline: r.pipeline.map((mode) => ({ mode })), insertionType: r.insertionType, customInsertion: r.customInsertion, unifyLanguages: r.unifyLanguages, autoLanguageDetect: r.autoLanguageDetect, languageProfiles: r.languageProfiles, transformScope: r.scope, preserveSyntax: r.preserveSyntax, keepPlainText: r.keepPlainText, directiveEnabled: r.directiveEnabled, directivePlacement: r.directivePlacement, customDecryptionDirective: r.customDirective, prequelEnabled: r.prequelEnabled, prequelText: r.prequelText, restructureEnabled: r.restructureEnabled, restructureTemplate: r.restructureTemplate };
        download("risu64-full-backup.json", JSON.stringify({ type: "risu64-full-backup", version: "Dusk Studio", exportedAt: new Date().toISOString(), secretsExcluded: true, config, presets: f }, null, 2), "application/json");
      };
      const exportDictionary = () => download("risu64_dictionary.txt", dictionaryText(), "text/plain;charset=utf-8");
      const importBackup = async (file) => {
        try {
          const data = JSON.parse(await file.text()), c = data.config ?? data.settings ?? {}, preset = data.presets ?? data.filters ?? {};
          if (data.type && data.type !== "risu64-full-backup") throw new Error("Risu64 전체 백업 파일이 아니에요.");
          const confirm = await box("Risu64 전체 백업", "현재 Risu64 변환 설정과 사전 그룹을 백업 파일 내용으로 바꿉니다.", [["가져오기", true], ["취소", false]]);
          if (!confirm) return;
          const fromPipeline = Array.isArray(c.cipherPipeline) ? c.cipherPipeline.map((x) => typeof x === "string" ? x : x.mode).filter((x) => ["base64", "hex", "jamo", "insert"].includes(x)) : [];
          Object.assign(r, { enabled: c.globalObfuscationEnabled ?? c.enabled ?? r.enabled, fullText: c.fullTextObfuscationEnabled ?? c.fullText ?? r.fullText, mode: c.cipherMode ?? c.mode ?? r.mode, base64Rounds: c.base64Rounds ?? r.base64Rounds, insertionType: c.insertionType ?? r.insertionType, customInsertion: c.customInsertion ?? r.customInsertion, unifyLanguages: c.unifyLanguages ?? r.unifyLanguages, autoLanguageDetect: c.autoLanguageDetect ?? r.autoLanguageDetect, languageProfiles: { ...r.languageProfiles, ...(c.languageProfiles ?? {}) }, scope: { ...r.scope, ...(c.transformScope ?? c.scope ?? {}) }, preserveSyntax: c.preserveSyntax ?? r.preserveSyntax, keepPlainText: c.keepPlainText ?? r.keepPlainText, directiveEnabled: c.directiveEnabled ?? r.directiveEnabled, directivePlacement: c.directivePlacement ?? r.directivePlacement, customDirective: c.customDecryptionDirective ?? c.customDirective ?? r.customDirective, prequelEnabled: c.prequelEnabled ?? r.prequelEnabled, prequelText: c.prequelText ?? r.prequelText, restructureEnabled: c.restructureEnabled ?? r.restructureEnabled, restructureTemplate: c.restructureTemplate ?? r.restructureTemplate, pipeline: fromPipeline.length ? fromPipeline : r.pipeline });
          const srcGroups = preset.globalBlocks ?? preset.blocks ?? (preset.characters || preset.characterMeta ? null : preset);
          if (srcGroups) {
            const entries = Array.isArray(srcGroups) ? srcGroups.map((g) => [g.id, g]) : Object.entries(srcGroups);
            const next = {};
            for (const [id, src] of entries) if (src && typeof src === "object" && Array.isArray(src.tokens)) next[id || globalThis.crypto.randomUUID()] = { ...src, id: id || src.id || globalThis.crypto.randomUUID(), folder: langs.some(([k]) => k === src.folder) ? src.folder : "other", tokens: src.tokens.map(String), offTokens: Array.isArray(src.offTokens) ? src.offTokens : [] };
            if (Object.keys(next).length) {
              const defaults = Object.fromEntries(Object.entries(f.globalBlocks).filter(([id]) => id.startsWith("default_group_")));
              f.globalBlocks = { ...defaults, ...next };
            }
            if (preset.characters) f.characters = { ...preset.characters };
            if (preset.characterMeta) f.characterMeta = { ...preset.characterMeta };
          }
          save(); toast("Risu64 백업을 가져왔어요."); paint();
        } catch (err) { fail(err); }
      };
      const scopeOptions = [["global", "공용 사전"], ...(char ? [["character", `${char.name || "캐릭터"} 전용 사전`]] : [])];
      const folderTabs = [["all", "모든 언어"], ...langs].map(([id, title]) => h("button", { type: "button", class: `sp-filter-item${(st.filterLanguage ?? "all") === id ? " on" : ""}`, onclick: () => { st.filterLanguage = id; if (id !== "all") st.filterGroupId = groupList.find((g) => g.folder === id)?.id ?? ""; paint(); } }, title));
      const groupNodes = groupList.filter((g) => (st.filterLanguage ?? "all") === "all" || g.folder === st.filterLanguage).map((g) => h("button", { type: "button", class: `sp-filter-item${g.id === selectedId ? " on" : ""}`, onclick: () => { st.filterGroupId = g.id; paint(); } }, h("span", { class: "grow ell" }, g.name), h("small", { class: "mu" }, `${g.tokens?.length ?? 0}개`)));
      const wordRows = (group?.tokens ?? []).map((word) => h("div", { class: "sp-word" }, h("label", { class: "ck grow" }, h("input", { type: "checkbox", checked: !(group.offTokens ?? []).includes(word), "aria-label": `${word} 켜기`, onchange: (e) => { const off = new Set(group.offTokens ?? []); e.target.checked ? off.delete(word) : off.add(word); group.offTokens = [...off]; save(); } }), h("code", {}, word)), I("trash", "단어 삭제", () => { group.tokens = group.tokens.filter((x) => x !== word); group.offTokens = (group.offTokens ?? []).filter((x) => x !== word); save(); paint(); })));
      return [
        card("Risu64 후킹", h("p", { class: "mu small" }, "Risu64 변환과 응답 복원은 앱에서 API로 나가는 LLM 요청에 공통 적용됩니다. 구독 CLI 에이전트(Claude Code·Codex)로 보낼 때는 적용하지 않아요."), check("사용", r, "enabled")),
        card("변환 방식", h("div", { class: "row" }, select("모드", r, "mode", [["base64", "Base64"], ["hex", "HEX"], ["jamo", "한글 자모"], ["insert", "제로폭 삽입"], ["pipeline", "다중 변환 파이프라인"], ["auto", "언어별 자동"]]), fld("Base64 반복", inp(r, "base64Rounds", { type: "number", label: "Base64 반복 횟수", then: () => { r.base64Rounds = Math.max(1, Math.min(4, Number(r.base64Rounds) || 1)); save(); } }), "1~4회")),
          check("전체 텍스트 변환", r, "fullText"), h("small", { class: "mu" }, "끄면 아래 단어 묶음에 등록한 항목만 변환합니다."),
          r.mode === "pipeline" ? fld("파이프라인 순서", h("input", { value: r.pipeline.join(", "), placeholder: "jamo, base64, hex", "aria-label": "파이프라인 순서", oninput: (e) => { r.pipeline = e.target.value.split(",").map((x) => x.trim()).filter((x) => ["jamo", "base64", "hex", "insert"].includes(x)).slice(0, 4); save(); } }), "jamo, base64, hex, insert 중 최대 4개") : null,
          select("삽입 문자", r, "insertionType", [["zwsp", "제로폭 공백"], ["filler", "한글 채움 문자"], ["numbers", "숫자 123"], ["custom", "직접 지정"]]), r.insertionType === "custom" ? fld("직접 지정 문자", inp(r, "customInsertion")) : null,
          h("div", { class: "row tight" }, check("언어별 변환 프로필", { get v() { return !r.unifyLanguages; }, set v(x) { r.unifyLanguages = !x; } }, "v", paint), check("언어 자동 감지", r, "autoLanguageDetect")),
          !r.unifyLanguages ? h("div", { class: "row" }, ...[["korean", "한국어"], ["english", "영어"], ["japanese", "일본어"], ["chinese", "중국어"]].map(([k, t]) => select(t, r.languageProfiles, k, [["base64", "Base64"], ["hex", "HEX"], ["jamo", "한글 자모"], ["insert", "제로폭 삽입"]]))) : null),
        card("필터 묶음과 단어", h("p", { class: "mu small" }, "언어별 공용 그룹과 캐릭터 전용 그룹을 관리합니다. 그룹별 단어를 켜고 끌 수 있고, Risu64 텍스트 사전과 전체 백업을 가져오거나 내보낼 수 있어요."),
          h("div", { class: "row tight" }, chars.length ? select("캐릭터", { get value() { return st.risu64CharId; }, set value(v) { st.risu64CharId = v; st.filterGroupId = ""; } }, "value", charOptions, paint) : null, select("사전", { get value() { return scope; }, set value(v) { st.filterScope = v; st.filterGroupId = ""; } }, "value", scopeOptions, paint), scope === "character" && char ? check("캐릭터 전용 단어 그룹 켜기", { get enabled() { return meta.enabled !== false; }, set enabled(v) { meta.enabled = v; } }, "enabled") : null),
          scope === "character" && char ? h("div", { class: "sp-filter-list" }, ...Object.values(f.globalBlocks).map((g) => check(`${g.name} · ${langName(g.folder)}`, { get enabled() { return meta.activeBlocks.includes(g.id); }, set enabled(v) { const at = meta.activeBlocks.indexOf(g.id); if (v && at < 0) meta.activeBlocks.push(g.id); if (!v && at >= 0) meta.activeBlocks.splice(at, 1); } }, "enabled"))) : null,
          h("div", { class: "sp-filter-list sp-language-tabs" }, ...folderTabs),
          h("div", { class: "sp-filter-layout" }, h("div", { class: "sp-filter-list" }, ...groupNodes, h("div", { class: "row tight" }, B("그룹 추가", () => { const g = makeGroup(`새 필터 ${groupList.length + 1}`); groups[g.id] = g; st.filterGroupId = g.id; save(); paint(); }, "flat", "plus"), group ? B("그룹 복사", () => { const g = { ...structuredClone(group), id: globalThis.crypto.randomUUID(), name: `${group.name} 복사`, tokens: [...group.tokens], offTokens: [...(group.offTokens ?? [])] }; groups[g.id] = g; st.filterGroupId = g.id; save(); paint(); }, "flat", "copy") : null)),
            group ? h("div", { class: "sp-filter-edit" }, h("div", { class: "row tight" }, fld("그룹 이름", inp(group, "name", { ph: "예: 인물명", label: "그룹 이름" })), select("언어 묶음", group, "folder", langs), check("그룹 켜기", group, "enabled"), !String(group.id).startsWith("default_group_") ? I("trash", "그룹 삭제", async () => { if (!(await sure(`‘${group.name}’ 그룹을 삭제할까요?`))) return; delete groups[group.id]; save(); paint(); }) : null),
              fld("설명", inp(group, "desc", { ph: "이 그룹의 용도", label: "그룹 설명" })),
              textList("단어 목록", group.tokens ?? [], (v) => { group.tokens = [...new Set(v)]; group.offTokens = (group.offTokens ?? []).filter((x) => group.tokens.includes(x)); }, "한 줄에 단어 또는 /정규식/gi 형식으로 입력해요."),
              h("div", { class: "row tight" }, B("모든 단어 켜기", () => { group.offTokens = []; save(); paint(); }, "flat", "check"), B("모든 단어 끄기", () => { group.offTokens = [...group.tokens]; save(); paint(); }, "flat")),
              h("div", { class: "sp-word-list" }, ...wordRows)) : h("small", { class: "mu" }, "그룹을 추가하거나 선택해 주세요."))),
          h("div", { class: "row tight" }, B("사전 가져오기 (.txt/.md/.json)", () => importDictionary(), "flat", "upload"), B("사전 내보내기 (.txt)", exportDictionary, "flat", "download"), B("전체 백업 내보내기", exportBackup, "flat", "download"), B("전체 백업 가져오기", () => { const i = h("input", { type: "file", accept: ".json,application/json", style: "display:none", onchange: (e) => { const file = e.target.files?.[0]; if (file) importBackup(file); i.remove(); } }); document.body.append(i); i.oncancel = () => i.remove(); i.click(); }, "flat", "upload")),
        card("변환 범위와 예외", h("div", { class: "row tight" }, ...[["characterDesc", "캐릭터 설정"], ["context", "대화 기록"], ["userInput", "현재 입력"], ["prequel", "선행 대화"], ["restructure", "재구성 입력"]].map(([k, t]) => check(t, r.scope, k))), check("코드·템플릿·URL·대괄호 구문 보호", r, "preserveSyntax"), textList("그대로 보낼 예외 문구", r.keepPlainText, (v) => { r.keepPlainText = v; }, "대상 단어와 겹쳐도 변환하지 않아요.", 3)),
        card("지침과 프롬프트 훅", check("디코딩 지침 추가", r, "directiveEnabled"), select("지침 위치", r, "directivePlacement", [["merge_system", "시스템 지침에 합치기"], ["top", "시스템 메시지 맨 앞"], ["bottom_user", "마지막 사용자 메시지 뒤"], ["none", "추가하지 않음"]]), fld("직접 작성한 지침", h("textarea", { rows: 4, value: r.customDirective, placeholder: "비우면 자동 디코딩 지침을 사용해요", oninput: (e) => { r.customDirective = e.target.value; save(); } })), check("선행 대화 삽입", r, "prequelEnabled"), fld("선행 대화 내용", h("textarea", { rows: 4, value: r.prequelText, placeholder: "{{history}} · {{user_input}} 사용 가능", oninput: (e) => { r.prequelText = e.target.value; save(); } }), "최근 대화 최대 8개를 {{history}}에 넣어요."), check("현재 입력 재구성", r, "restructureEnabled"), fld("재구성 템플릿", h("textarea", { rows: 4, value: r.restructureTemplate, placeholder: "요청: {{user_input}}", oninput: (e) => { r.restructureTemplate = e.target.value; save(); } }), "{{user_input}} 자리에 현재 사용자 입력이 들어갑니다.")),
      ];
    },
    // 맨 앞 지침: 모든 AI 작업 요청의 맨 앞에 넣는 내 지침 (prefix.js · host.js callLLM)
    // 프리셋을 골라 통째로 넣었다 빼고, 프리셋 안의 칸은 추가·켜고 끄기·순서 바꾸기
    prefix: () => {
      const P = readPrefix(), stat = h("small", { class: "mu" });
      const put = () => { savePrefix(P); const t = prefixText(P); stat.textContent = t ? `지금 넣는 글 ${t.length.toLocaleString("ko-KR")}자` : P.active ? "켠 칸에 내용이 없어서 넣지 않아요" : "꺼 둠 — 아무것도 넣지 않아요"; };
      const redo = () => { put(); paint(); };
      const cur = activePreset(P);
      const pick = h("select", { "aria-label": "쓸 프리셋", onchange: (e) => { P.active = e.target.value; redo(); } },
        h("option", { value: "", selected: !P.active }, "끔 (넣지 않음)"), ...P.presets.map((p) => h("option", { value: p.id, selected: p.id === P.active }, p.name || "이름 없는 프리셋")));
      const fileName = (n) => (String(n || "프리셋").replace(/[\\/:*?"<>|]+/g, "_").trim() || "프리셋") + ".dusk-prefix.json";
      const saveOut = (list, n) => { try { env.download(fileName(n), new TextEncoder().encode(exportPresets(list))); toast(`프리셋 ${list.length}개를 내보냈어요`); } catch (e) { fail("내보내지 못했어요: " + (e?.message ?? e)); } };
      const importFile = async () => { const [file] = await env.pick(".json,.txt,.md,application/json,text/plain"); if (!file) return;
        try { const list = parsePresets(await file.text(), file.name.replace(/\.(dusk-prefix\.)?(json|txt|md)$/i, "") || "가져온 프리셋"); addPresets(P, list); P.active = list[0].id; redo(); toast(`프리셋 ${list.length}개를 가져왔어요`); }
        catch (e) { fail("가져오지 못했어요: " + (e?.message ?? e)); } };
      const addPreset = (from) => { const p = from ? { ...structuredClone(from), id: newPreset().id, name: (from.name || "프리셋") + " 복사" } : newPreset("새 프리셋"); if (from) p.items = p.items.map((x) => ({ ...x, id: newItem().id })); P.presets.push(p); P.active = p.id; redo(); };
      const nameRow = cur ? h("div", { class: "sp-pf-h" }, h("small", { class: "mu" }, "이름"), h("input", { type: "text", value: cur.name, "aria-label": "프리셋 이름", oninput: (e) => { cur.name = e.target.value; put(); const o = [...pick.options].find((x) => x.value === cur.id); if (o) o.textContent = cur.name || "이름 없는 프리셋"; } }), I("trash", "프리셋 지우기", async () => { if (!(await sure(`‘${cur.name || "이 프리셋"}’ 프리셋을 지울까요?`))) return; P.presets = P.presets.filter((p) => p !== cur); P.active = ""; redo(); })) : null;
      const head = card("프리셋",
        h("div", { class: "sp-pf-h" }, pick, B("새 프리셋", () => addPreset(null), "", "plus"), cur ? B("복제", () => addPreset(cur), "", "copy") : null,
          I("more", "가져오기·내보내기", (e) => menu(e.currentTarget, [
            { t: "파일에서 가져오기", icon: "in", on: importFile },
            ...(cur ? [{ t: `‘${cur.name || "이 프리셋"}’ 내보내기`, icon: "out", on: () => saveOut([cur], cur.name) }] : []),
            ...(P.presets.length > 1 ? [{ t: `프리셋 모두 내보내기 (${P.presets.length}개)`, icon: "out", on: () => saveOut(P.presets, "맨 앞 지침 프리셋") }] : [])]))),
        nameRow, stat);
      if (!cur) { put(); return [h("p", { class: "mu" }, "여기 쓴 지침을 AI에게 일을 시킬 때마다 요청의 맨 앞(다른 모든 지침보다 먼저)에 넣어요. AI 제작·부분 수정·블럭·설정 검사·수정안 설명 등 모든 AI 작업에, 메인·보조 모델 모두 들어가요. 시험 대화(롤플레이)에는 들어가지 않아요."), head, P.presets.length ? null : h("p", { class: "mu small" }, "‘새 프리셋’으로 지침 묶음을 만들어 보세요. 프리셋을 여러 개 두고 골라 쓰거나, ‘끔’으로 통째로 뺄 수 있어요.")]; }
      const items = cur.items;
      const row = (x, i) => h("section", { class: "sp-card sp-pf" + (x.on ? "" : " off") },
        h("div", { class: "sp-pf-h" },
          h("label", { class: "ck" }, h("input", { type: "checkbox", checked: x.on, "aria-label": (x.name || `칸 ${i + 1}`) + " 넣기", onchange: (e) => { x.on = e.target.checked; redo(); } }), h("small", { class: "mu" }, `${i + 1}`)),
          h("input", { type: "text", value: x.name, placeholder: `칸 ${i + 1} 이름 (예: 말투, 금지 사항)`, "aria-label": `칸 ${i + 1} 이름`, oninput: (e) => { x.name = e.target.value; put(); } }),
          I("up", "위로", () => { if (moveItem(items, i, -1)) redo(); }), I("down", "아래로", () => { if (moveItem(items, i, 1)) redo(); }),
          I("trash", "칸 지우기", async () => { if (x.text.trim() && !(await sure(`‘${x.name || `칸 ${i + 1}`}’ 칸을 지울까요?`))) return; items.splice(i, 1); redo(); })),
        h("textarea", { rows: 5, value: x.text, spellcheck: false, placeholder: "AI에게 맨 앞에 알려 줄 지침", "aria-label": `칸 ${i + 1} 내용`, oninput: (e) => { x.text = e.target.value; put(); } }));
      put();
      return [h("p", { class: "mu" }, "고른 프리셋에서 켠 칸을 위에서부터 차례로 이어 붙여, AI 작업 요청의 맨 앞(다른 모든 지침보다 먼저)에 넣어요. 메인·보조 모델 모두 들어가고, 시험 대화(롤플레이)에는 들어가지 않아요."),
        head,
        ...items.map(row),
        h("div", { class: "row tight" }, B("칸 추가", () => { items.push(newItem()); redo(); }, "", "plus")),
        h("p", { class: "mu small" }, "앱이 붙이는 작업 지침보다 먼저 읽혀요. 답 형식(JSON 등)을 바꾸라는 지침은 앱이 답을 못 읽게 만들 수 있어요.")];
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
    // 페르소나: 시험 대화에서 내가 될 페르소나를 카드로 골라요(작품 목록의 페르소나와 같은 것)
    me: () => {
      const D = env.db(), list = (D.personas ??= []), sel = () => D.selectedPersona ?? 0;
      const choose = (i) => { D.selectedPersona = i; env.per(); env.dirty(); env.drawTest(); paint(); };
      const hue = (t) => env.hueOf(t);
      const tile = (p, i) => h("button", { class: "tile per" + (i === sel() ? " on" : ""), type: "button", "aria-pressed": String(i === sel()), title: (p.name || "(이름 없음)") + (i === sel() ? " · 시험에 쓰는 중" : " · 눌러서 시험에 쓰기"), onclick: () => choose(i) },
        h("span", { class: "cover", style: `--h1:${hue(p.name)};--h2:${(hue(p.name) + 60) % 360}` }, p.icon ? env.img(p.icon) : h("span", { class: "ph" }, ic("user")), i === sel() ? h("span", { class: "kindtag" }, "사용 중") : null),
        h("b", { class: "ell" }, p.name || "(이름 없음)"), h("span", { class: "stats ell" }, String(p.personaPrompt ?? "").replace(/\s+/g, " ").trim().slice(0, 40) || "설명 없음"));
      const add = h("button", { class: "newtile", type: "button", onclick: () => { list.push({ name: "새 페르소나", icon: "", personaPrompt: "", id: globalThis.crypto.randomUUID() }); choose(list.length - 1); } }, h("span", { class: "cover" }, ic("plus"), h("b", {}, "새 페르소나")));
      const cur = list[sel()];
      const edit = cur ? card(null,
        h("div", { class: "sp-ct" }, h("b", {}, cur.name || "(이름 없음)"), h("small", { class: "mu" }, "시험에 쓰는 중"), h("span", { class: "grow" }), env.openPersona ? B("페르소나 화면에서 자세히", () => { close(); env.openPersona(sel()); }, "flat", "edit") : null),
        env.f("이름", cur, "name", { then: () => { env.per(); for (const b of document.querySelectorAll(".sp-per .tile.on b, .setpage .sp-ct b")) b.textContent = cur.name || "(이름 없음)"; } }), env.f("설명", cur, "personaPrompt", { area: 1, then: env.per })) : null;
      return [h("p", { class: "mu" }, "시험 대화에서 내가 될 페르소나를 골라요. 카드를 누르면 바로 바뀌어요. 작품 목록의 페르소나와 같은 것이에요."),
        h("div", { class: "tiles sp-per" }, ...list.map(tile), add), edit];
    }
  };
  paint(); document.body.append(page); addEventListener("keydown", esc);
  return Promise.resolve();
}
