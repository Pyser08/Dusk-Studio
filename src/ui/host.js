// Dusk 코드(AI 제작·SDStudio)가 기대하는 risuai API를 엔진 위에 얹는다.
export const E = () => globalThis.duskEngine;
export let secrets = {};
const enc = new TextEncoder(), dec = new TextDecoder();
export async function loadSecrets() { secrets = (await duskHost.loadSecrets()) ?? {}; secrets.local ??= {}; secrets.api ??= {}; }
export const saveSecrets = () => duskHost.saveSecrets(secrets);
const kvGet = async (k) => { const v = await duskHost.get(k); return v ? dec.decode(v) : null; };
// 저장 이름이 파일 이름이 되므로 긴 이름은 줄인다
const ps = async (k) => { const b = enc.encode(k); if (b.length <= 90) return "ps/" + k; const h = new Uint8Array(await crypto.subtle.digest("SHA-256", b)); return "ph/" + [...h].map((x) => x.toString(16).padStart(2, "0")).join(""); };
export async function proxyFetch(url, o = {}) {
  return fetch(url, { ...o, method: o.method ?? (o.body ? "POST" : "GET") });
}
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
    runLLMModel: async (o) => { const r = await E().requestChatDataMain({ formated: o.messages, bias: {}, staticModel: o.staticModel }, o.mode ?? "model"); return r; },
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
