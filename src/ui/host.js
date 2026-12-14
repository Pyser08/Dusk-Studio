// Dusk 코드(AI 제작·SDStudio)가 기대하는 risuai API를 엔진 위에 얹는다.
export const E = () => globalThis.duskEngine;
import { normalizeAi, dbFields } from "./aisettings.js";
import { withPrefix } from "./prefix.js";
import { startJob, STOPPED } from "./aibusy.js";
export let secrets = {};
const enc = new TextEncoder(), dec = new TextDecoder();
export async function loadSecrets() { secrets = (await duskHost.loadSecrets()) ?? {}; secrets.local ??= {}; secrets.api = normalizeAi(secrets.api ?? {}); }
export const saveSecrets = () => duskHost.saveSecrets(secrets);
const kvGet = async (k) => { const v = await duskHost.get(k); return v ? dec.decode(v) : null; };
// 저장 이름이 파일 이름이 되므로 긴 이름은 줄인다
const ps = async (k) => { const b = enc.encode(k); if (b.length <= 90) return "ps/" + k; const h = new Uint8Array(await crypto.subtle.digest("SHA-256", b)); return "ph/" + [...h].map((x) => x.toString(16).padStart(2, "0")).join(""); };
export async function proxyFetch(url, o = {}) {
  return fetch(url, { ...o, method: o.method ?? (o.body ? "POST" : "GET") });
}
// 작업 중계: globalThis.__duskLive(지금까지 받은 글, 끝났나)
const tell = (t, done) => { try { globalThis.__duskLive?.(t, done); } catch (e) { console.warn(e); } };
// again: 스트림이 글 하나 없이 끝나면(스트리밍을 안 받는 중계 서버 등) 일반 요청으로 한 번 더 받아 이어 준다
// 스트리밍을 요청했는데 서버가 일반 JSON 응답을 통째로 준 경우: 본문만 꺼낸다 (OpenAI·Anthropic·Google 모양)
export function bodyOfPlain(t) { if (!/^\s*\{/.test(t)) return null; try { const j = JSON.parse(t), v = j?.choices?.[0]?.message?.content ?? j?.content?.find?.((x) => x.type === "text")?.text ?? j?.candidates?.[0]?.content?.parts?.map((x) => x.text ?? "").join(""); return typeof v === "string" ? v : null; } catch { return null; } }
// 실패인데 이유가 비었으면(서버가 빈 404를 주는 등 — 예전 제미나이 주소 오류) "null"·빈 칸 대신 알아볼 수 있는 이유를 단다
const EMPTY_FAIL = "모델 서버가 이유 없이 요청을 거절했어요. 연결 주소·모델 이름·API 키를 확인해 주세요.";
export const failText = (v) => { const t = typeof v === "string" ? v : v == null ? "" : v instanceof Error ? v.message : JSON.stringify(v); return !t || /^\s*(""|null|undefined)?\s*(\(status: \d+\))?\s*$/.test(t) ? EMPTY_FAIL + (/status: (\d+)/.exec(t ?? "")?.[1] ? ` (HTTP ${/status: (\d+)/.exec(t)[1]})` : "") : t; };
export function relay(r, again, live = tell) {
  if (r?.type === "fail") r = { ...r, result: failText(r.result) };
  const src = r?.result?.getReader ? r.result : null;
  if (!src) {
    // 스트림을 기대한 엔진이 일반 JSON 응답을 실패로 넘긴 경우: 그 안의 본문을 그대로 쓴다
    if (r?.type === "fail" && typeof r.result === "string") { const plain = bodyOfPlain(r.result); if (plain != null) { live(plain, true); return { type: "success", result: plain }; } }
    if (typeof r?.result === "string") live(r.result, true); return r;
  }
  // 조각은 화면에만 실시간으로 알리고, 받는 쪽(AI 제작)에는 다 받은 뒤 완성된 글 하나로 넘긴다
  // → 서버가 스트림 대신 일반 JSON을 줬을 때도 본문으로 바꿔 넘길 수 있다
  const rd = src.getReader(), dec = new TextDecoder(); let text = "";
  const out = new ReadableStream({
    async pull(ctl) {
      for (;;) { const { value, done } = await rd.read(); if (done) break;
        if (typeof value === "string") text += value; else if (value instanceof Uint8Array) text += dec.decode(value, { stream: true }); else if (value && typeof value["0"] === "string") text = value["0"];
        live(text, false); }
      const plain = bodyOfPlain(text); if (plain != null) text = plain;
      if (!text && again) { const r2 = await again(); if (r2?.type === "fail") { live("", true); ctl.error(new Error(failText(r2.result))); return; } text = typeof r2?.result === "string" ? r2.result : typeof r2 === "string" ? r2 : ""; }
      live(text, true); if (text) ctl.enqueue(text); ctl.close();
    },
    cancel(why) { live(text, true); return rd.cancel(why); }
  });
  return { ...r, result: out };
}
// 보조 모델 요청: 보조 설정을 잠깐 db에 넣었다가 메인으로 돌려놓는다(요청은 한 번에 하나씩 줄 세움)
let subQ = Promise.resolve();
function withSub(fn) {
  const run = async () => { const d = E().DBState.db, F = E().LLMFormat, sub = dbFields(secrets.api, "sub", F), main = dbFields(secrets.api, "main", F); if (!sub || !main) return fn(); Object.assign(d, sub); try { return await fn(); } finally { Object.assign(d, main); } };
  const p = subQ.then(run, run); subQ = p.catch(() => {}); return p;
}
// 모든 AI 요청에 '작업 중' 표시와 멈추기를 붙인다(aibusy.js). 글이 다 오거나, 실패하거나, 멈추면 끝난 것으로 센다
export async function tracked(o, run) {
  const ac = new AbortController(); let halt; const halted = new Promise((_, no) => { halt = () => { ac.abort(); no(new Error(STOPPED)); }; }); halted.catch(() => {});
  const j = startJob({ label: o.label, mode: o.mode, inline: o.inline, onStop: halt }), out = o.onText ?? tell; if (o.signal) { if (o.signal.aborted) j.stop(); else o.signal.addEventListener("abort", () => j.stop(), { once: true }); }
  let r; try { r = await Promise.race([run({ ...o, abort: ac.signal, onText: (t, done) => { j.text(t); out(t, done); } }), halted]); } catch (e) { j.end(); throw e; }
  const src = r?.result?.getReader ? r.result : null; if (!src) { j.end(); return r; }
  const rd = src.getReader();
  return { ...r, result: new ReadableStream({
    async pull(ctl) { try { const { value, done } = await Promise.race([rd.read(), halted]); if (done) { j.end(); ctl.close(); } else ctl.enqueue(value); } catch (e) { j.end(); rd.cancel().catch(() => {}); ctl.error(e); } },
    cancel(why) { j.end(); ac.abort(); return rd.cancel(why); } }) };
}
const callLLM = async (o) => { const formated = withPrefix(o.messages); const r = await E().requestChatDataMain({ formated, bias: {}, staticModel: o.staticModel, forceStreaming: true }, o.mode ?? "model", o.abort ?? null); return relay(r, () => E().requestChatDataMain({ formated, bias: {}, staticModel: o.staticModel }, o.mode ?? "model", o.abort ?? null), o.onText); };   // onText(지금까지 받은 글, 끝났나): 주면 작업 중계 대신 여기로
export function makeApi(changed) {
  const snap = (x) => E().snap(x), db = () => E().DBState.db;
  const noop = async () => {};
  return {
    pluginStorage: { getItem: async (k) => kvGet(await ps(k)), setItem: async (k, v) => duskHost.set(await ps(k), enc.encode(typeof v === "string" ? v : JSON.stringify(v))), removeItem: async (k) => duskHost.del(await ps(k)), keys: async () => (await duskHost.keys("ps/")).map((k) => k.slice(3)) },
    getLocalPluginStorage: async () => ({ getItem: async (k) => secrets.local[k] ?? null, setItem: async (k, v) => { secrets.local[k] = v; await saveSecrets(); }, removeItem: async (k) => { delete secrets.local[k]; await saveSecrets(); } }),
    getDatabase: async (only = "all") => { const d = snap(db()); delete d.proxyKey; return only === "all" ? d : Object.fromEntries(only.map((k) => [k, d[k]])); },
    setDatabaseLite: async (p) => { for (const [k, v] of Object.entries(snap(p))) if (k !== "proxyKey") db()[k] = v; changed(); },
    getCharacterFromIndex: async (i) => snap(db().characters[i]), setCharacterToIndex: async (i, c) => { db().characters[i] = snap(c); changed(); },
    getCurrentCharacterIndex: async () => E().get(E().selectedCharID), getCurrentChatIndex: async () => db().characters[E().get(E().selectedCharID)]?.chatPage ?? 0,
    getChatFromIndex: async (c, t) => snap(db().characters[c]?.chats?.[t]), setChatToIndex: async (c, t, v) => { db().characters[c].chats[t] = snap(v); changed(); },
    readImage: (p) => E().readImage(p), saveAsset: (d, id, name) => E().saveAsset(d, id ?? "", name ?? ""),
    // AI 제작 요청은 스트리밍으로 받고, 조각이 올 때마다 화면(작업 중계)에 알린다. 받은 조각은 그대로 넘긴다.
    runLLMModel: (o) => tracked(o, (x) => (x.mode === "submodel" ? withSub(() => callLLM(x)) : callLLM(x))),
    nativeFetch: proxyFetch, getColorScheme: async () => ({ scheme: { type: "dark" } }), getRuntimeInfo: async () => ({ platform: "dusk-desktop" }),
    showContainer: noop, hideContainer: noop, getRootDocument: async () => null, checkCharOrder: async () => E().checkCharOrder(), addRisuReplacer: noop, removeRisuReplacer: noop, addRisuScriptHandler: noop, removeRisuScriptHandler: noop, requestPluginPermission: async () => false,
  };
}
// SDStudio: 플러그인 화면 전체 없이 에셋 제작 화면만 연다(sdhost.js). 앱이 한가할 때 미리 불러 둔다
const loadSd = () => import("./sdhost.js");
export const preloadStudio = () => { const go = () => loadSd().catch(() => {}); (globalThis.requestIdleCallback ?? setTimeout)(go, { timeout: 4000 }); };
export async function openStudio(api, target) { const { openSdOnly } = await loadSd(); return openSdOnly(api, target); }
