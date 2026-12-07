// AI 연결 설정: Dusk 프로바이더(간단 모드)처럼 연결(공급자·키)을 여러 개 두고, 메인·보조 모델을 따로 고른다.
// 요청은 RisuBard 엔진이 보낸다: 메인 설정을 db에 넣어 두고, 보조(submodel) 요청 때만 잠깐 보조 설정으로 바꿨다가 돌려놓는다.
import { KINDS, kindOf, baseUrlOf } from "../../vendor/atelier/src/engine/provider/catalog.js";

// 이 앱(RisuBard 요청기)이 보낼 수 있는 형식만
// Vertex AI는 메인 프로세스 중계(서비스 계정 → 토큰)를 거쳐 OpenAI 호환으로 보낸다. 목록에선 Gemini Studio 바로 밑
export const USABLE_API = Object.entries(KINDS).filter(([k, v]) => (["openai", "anthropic", "gemini"].includes(v.format) || k === "vertex") && k !== "copilot");
export const isVertex = (c) => c?.kind === "vertex";
// 서비스 계정 JSON → 키 칸 값(메인 중계가 풀어 쓴다). 브라우저·노드 둘 다
const b64u = (s) => { const b = new TextEncoder().encode(s); let x = ""; for (const c of b) x += String.fromCharCode(c); return btoa(x).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
export function vertexKey(json) {
  let j; try { j = JSON.parse(String(json ?? "")); } catch { throw new Error("서비스 계정 JSON을 그대로 붙여 넣어 주세요"); }
  if (!j.client_email || !j.private_key || !j.project_id) throw new Error("서비스 계정 JSON에 client_email·private_key·project_id가 있어야 해요");
  return "dvx." + b64u(JSON.stringify({ client_email: j.client_email, private_key: j.private_key, project_id: j.project_id, token_uri: j.token_uri }));
}
const vertexBase = (c) => (cliRt.url ?? "http://127.0.0.1:9/v1").replace(/\/v1$/, "") + "/vertex/" + (String(c.region || "").trim() || "global");
// 구독 CLI: 메인 프로세스가 연 이 컴퓨터 안 OpenAI 호환 주소로 보낸다(키 대신 실행마다 바뀌는 토큰)
export const CLI = {
  "claude-cli": { label: "Claude Code (구독)", models: ["sonnet", "opus", "haiku"], efforts: ["low", "medium", "high", "xhigh", "max"], hint: "Claude Pro·Max 구독으로 써요. 터미널에서 claude를 실행해 한 번 로그인해 두세요." },
  "codex-cli": { label: "Codex (구독)", models: ["gpt-5-codex", "gpt-5"], efforts: ["low", "medium", "high"], hint: "ChatGPT 구독으로 써요. 터미널에서 codex를 실행해 한 번 로그인해 두세요." },
};
export const isCli = (c) => !!CLI[c?.kind];
let cliRt = { url: null, token: "" };
export const setCliRuntime = (r) => { cliRt = { url: r?.url ?? null, token: r?.token ?? "" }; };
const uid = () => Math.random().toString(36).slice(2, 10);

const DEFAULT_RISU64 = {
  enabled: false, applyToMain: true, applyToAuxiliary: true,
  auxRoles: { memory: true, translate: true, emotion: true, otherAx: true },
  fullText: false, mode: "base64", base64Rounds: 1, pipeline: ["jamo", "base64", "hex"],
  insertionType: "zwsp", customInsertion: ".", unifyLanguages: true, autoLanguageDetect: true,
  languageProfiles: { korean: "jamo", english: "insert", japanese: "insert", chinese: "insert" },
  targets: [], targetPresets: [], characterTargets: {}, characterPresetIds: {}, characterEnabled: {},
  scope: { characterDesc: true, context: true, userInput: true, directive: false, prequel: true, restructure: false },
  keepPlainText: [], preserveSyntax: true, directiveEnabled: true, directivePlacement: "merge_system", customDirective: "",
  prequelEnabled: false, prequelText: "", restructureEnabled: false, restructureTemplate: "", chatOverrides: {},
};
export function normalizeRisu64(r = {}) {
  return { ...DEFAULT_RISU64, ...r,
    auxRoles: { ...DEFAULT_RISU64.auxRoles, ...(r.auxRoles ?? {}) },
    languageProfiles: { ...DEFAULT_RISU64.languageProfiles, ...(r.languageProfiles ?? {}) },
    characterTargets: { ...(r.characterTargets ?? {}) },
    characterPresetIds: { ...(r.characterPresetIds ?? {}) },
    characterEnabled: { ...(r.characterEnabled ?? {}) },
    targets: Array.isArray(r.targets) ? r.targets : [],
    targetPresets: Array.isArray(r.targetPresets) ? r.targetPresets : [],
    keepPlainText: Array.isArray(r.keepPlainText) ? r.keepPlainText : [],
    pipeline: Array.isArray(r.pipeline) ? r.pipeline : [...DEFAULT_RISU64.pipeline],
    scope: { ...DEFAULT_RISU64.scope, ...(r.scope ?? {}) },
    chatOverrides: { ...(r.chatOverrides ?? {}) },
  };
}

// 예전 설정({format,url,model,key})을 새 모양으로
export function normalizeAi(a = {}) {
  if (!a.conns) {
    const old = a.url ? [{ id: uid(), kind: "custom", name: "기존 연결", format: a.format === "google" ? "gemini" : a.format || "openai", baseUrl: a.url, key: a.key ?? "", fullUrl: true }] : [];
    a = { conns: old, main: { conn: old[0]?.id ?? "", model: a.model ?? "" }, sub: { conn: "", model: "" }, maxContext: a.maxContext, maxResponse: a.maxResponse, geminiBase64: !!a.geminiBase64, risu64Enabled: !!a.risu64Enabled, risu64Mode: a.risu64Mode ?? "base64", risu64: a.risu64 };
  }
  a.conns ??= []; a.main ??= { conn: "", model: "" }; a.sub ??= { conn: "", model: "" }; a.models ??= {}; a.geminiBase64 ??= false; a.risu64Enabled ??= false; a.risu64Mode ??= "base64";
  a.risu64 = normalizeRisu64(a.risu64 ?? { enabled: a.risu64Enabled, fullText: a.risu64Enabled, mode: a.risu64Mode });
  return a;
}
export const newConn = (kind) => { if (CLI[kind]) return { id: uid(), kind, name: CLI[kind].label, format: "openai", baseUrl: "", key: "" }; const k = kindOf(kind); if (kind === "vertex") return { id: uid(), kind, name: k.label, format: "openai", baseUrl: "", key: "", region: "global" }; return { id: uid(), kind, name: k.label, format: k.format, baseUrl: "", key: "" }; };
export const connOf = (a, id) => a.conns.find((c) => c.id === id);
export const ready = (a) => { const c = connOf(a, a.main.conn); return !!(c && (a.main.model || isCli(c))); };
const nameOf = (a, s) => s.model || (isCli(connOf(a, s.conn)) ? CLI[connOf(a, s.conn).kind].label.replace(/ \(구독\)$/, "") : "");
export const label = (a) => (ready(a) ? nameOf(a, a.main) + (a.sub.conn && nameOf(a, a.sub) ? " · 보조 " + nameOf(a, a.sub) : "") : "");

// 요청 주소: OpenAI 호환은 …/chat/completions, Anthropic은 …/messages, Gemini는 …/models
export function requestUrl(c) {
  if (isCli(c)) return (cliRt.url ?? "http://127.0.0.1:9/v1") + "/chat/completions";
  if (isVertex(c)) return vertexBase(c) + "/chat/completions";
  if (c.fullUrl) return c.baseUrl;
  const base = String(baseUrlOf(c)).replace(/\/+$/, "");
  return base + (c.format === "anthropic" ? "/messages" : c.format === "gemini" ? "/models" : "/chat/completions");
}
// 한 쪽(main/sub) 설정을 RisuBard db 칸으로
export function dbFields(a, which, F) {
  const s = which === "sub" && connOf(a, a.sub.conn) && (a.sub.model || isCli(connOf(a, a.sub.conn))) ? a.sub : a.main, c = connOf(a, s.conn);
  if (!c) return null;
  if (isCli(c)) return { aiModel: "reverse_proxy", subModel: "reverse_proxy", forceReplaceUrl: requestUrl(c), proxyRequestModel: "custom", customProxyRequestModel: `${c.kind}|${s.model ?? ""}|${s.effort ?? ""}`, proxyKey: cliRt.token, autofillRequestUrl: true, usePlainFetch: false, customAPIFormat: F.OpenAICompatible };
  return { aiModel: "reverse_proxy", subModel: "reverse_proxy", forceReplaceUrl: requestUrl(c), proxyRequestModel: "custom", customProxyRequestModel: s.model ?? "", proxyKey: c.key ?? "", autofillRequestUrl: true, usePlainFetch: false,
    customAPIFormat: { openai: F.OpenAICompatible, anthropic: F.Anthropic, gemini: F.GoogleCloud }[c.format] ?? F.OpenAICompatible };
}
// 모델 목록 불러오기 (Dusk 프로바이더 models.js와 같은 규칙)
export async function listModels(c) {
  if (isCli(c)) return CLI[c.kind].models;
  if (isVertex(c)) { const r = await fetch(vertexBase(c) + "/models", { headers: { authorization: "Bearer " + c.key } }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j?.error?.message || `모델 목록을 못 불러왔어요 (HTTP ${r.status})`); return (j.data ?? []).map((m) => m.id).sort(); }
  const k = kindOf(c.kind); if (!k.models && c.kind !== "custom") throw new Error("이 공급자는 모델 목록을 불러올 수 없어요");
  const base = c.fullUrl ? String(c.baseUrl).replace(/\/(chat\/completions|messages|models)\/?$/, "") : String(baseUrlOf(c)).replace(/\/+$/, "");
  const headers = !c.key ? {} : c.format === "anthropic" ? { "x-api-key": c.key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" } : c.format === "gemini" ? { "x-goog-api-key": c.key } : { authorization: `Bearer ${c.key}` };
  const r = await fetch(base + "/models" + (c.format === "gemini" ? "?pageSize=200" : ""), { headers });
  if (!r.ok) throw new Error(`모델 목록을 못 불러왔어요 (HTTP ${r.status})`);
  const j = await r.json();
  return [...new Set((j?.data ?? j?.models ?? []).map((m) => String(m.id ?? m.name ?? "").replace(/^models\//, "")).filter(Boolean))].sort();
}

// 연결 추가 메뉴: 구독 CLI를 먼저
export const USABLE = [...Object.entries(CLI), ...USABLE_API];
