// Dusk 코드(AI 제작·SDStudio)가 기대하는 risuai API를 엔진 위에 얹는다.
export const E = () => globalThis.duskEngine;
import { normalizeAi, dbFields } from "./aisettings.js";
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
const live = (t, done) => { try { globalThis.__duskLive?.(t, done); } catch (e) { console.warn(e); } };
// again: 스트림이 글 하나 없이 끝나면(스트리밍을 안 받는 중계 서버 등) 일반 요청으로 한 번 더 받아 이어 준다
// 스트리밍을 요청했는데 서버가 일반 JSON 응답을 통째로 준 경우: 본문만 꺼낸다 (OpenAI·Anthropic·Google 모양)
export function bodyOfPlain(t) { if (!/^\s*\{/.test(t)) return null; try { const j = JSON.parse(t), v = j?.choices?.[0]?.message?.content ?? j?.content?.find?.((x) => x.type === "text")?.text ?? j?.candidates?.[0]?.content?.parts?.map((x) => x.text ?? "").join(""); return typeof v === "string" ? v : null; } catch { return null; } }
export function relay(r, again) {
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
      if (!text && again) { const r2 = await again(); if (r2?.type === "fail") { live("", true); ctl.error(new Error(String(r2.result ?? "모델 요청 실패"))); return; } text = typeof r2?.result === "string" ? r2.result : typeof r2 === "string" ? r2 : ""; }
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
const callLLM = async (o) => { const r = await E().requestChatDataMain({ formated: o.messages, bias: {}, staticModel: o.staticModel, forceStreaming: true }, o.mode ?? "model"); return relay(r, () => E().requestChatDataMain({ formated: o.messages, bias: {}, staticModel: o.staticModel }, o.mode ?? "model")); };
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
    runLLMModel: async (o) => { if (o.mode === "submodel") return withSub(() => callLLM(o)); return callLLM(o); },
    nativeFetch: proxyFetch, getColorScheme: async () => ({ scheme: { type: "dark" } }), getRuntimeInfo: async () => ({ platform: "dusk-desktop" }),
    showContainer: noop, hideContainer: noop, getRootDocument: async () => null, checkCharOrder: async () => E().checkCharOrder(), addRisuReplacer: noop, removeRisuReplacer: noop, addRisuScriptHandler: noop, removeRisuScriptHandler: noop, requestPluginPermission: async () => false,
  };
}
// SDStudio는 원래 화면 그대로: Dusk 화면 틀을 하나 만들어 그 안에서 전체 화면으로 연다
let sd = null;
export async function openStudio(api, target) {
  if (!sd) {
    const [{ createApp }, { createSdStudio }, { openAssetStudio }] = await Promise.all([import("../../vendor/atelier/src/ui/app.js"), import("../../vendor/atelier/src/data/sdstudio.js"), import("../../vendor/atelier/src/ui/screens/sdstudio.js")]);
    const ui = JSON.parse((await api.pluginStorage.getItem("rbm:ui:v1")) || "{}");
    await api.pluginStorage.setItem("rbm:ui:v1", JSON.stringify({ ...ui, onboardDone: true, onboardVer: 99, promptIntroDone: true, tourDone: true, tourVer: 99 })); await api.pluginStorage.setItem("rbm:seenVersion:v1", "9.9.9");
    const app = createApp(api, { legacy: { open() {}, busy: false, startWithFiles() {} }, version: __VERSION__, onPersonaChanged() {} });
    sd = { app, studio: createSdStudio(api), open: openAssetStudio };
  }
  await sd.app.open(); await sd.open(sd.app.ctx, target, sd.studio);
  return sd.app;
}
