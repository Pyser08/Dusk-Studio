// AI 연결 설정: Dusk 프로바이더(간단 모드)처럼 연결(공급자·키)을 여러 개 두고, 메인·보조 모델을 따로 고른다.
// 요청은 RisuBard 엔진이 보낸다: 메인 설정을 db에 넣어 두고, 보조(submodel) 요청 때만 잠깐 보조 설정으로 바꿨다가 돌려놓는다.
import { KINDS, kindOf, baseUrlOf } from "../../vendor/atelier/src/engine/provider/catalog.js";

// 이 앱(RisuBard 요청기)이 보낼 수 있는 형식만
export const USABLE = Object.entries(KINDS).filter(([k, v]) => ["openai", "anthropic", "gemini"].includes(v.format) && !["copilot", "vertex"].includes(k));
const uid = () => Math.random().toString(36).slice(2, 10);

// 예전 설정({format,url,model,key})을 새 모양으로
export function normalizeAi(a = {}) {
  if (!a.conns) {
    const old = a.url ? [{ id: uid(), kind: "custom", name: "기존 연결", format: a.format === "google" ? "gemini" : a.format || "openai", baseUrl: a.url, key: a.key ?? "", fullUrl: true }] : [];
    a = { conns: old, main: { conn: old[0]?.id ?? "", model: a.model ?? "" }, sub: { conn: "", model: "" }, maxContext: a.maxContext, maxResponse: a.maxResponse };
  }
  a.conns ??= []; a.main ??= { conn: "", model: "" }; a.sub ??= { conn: "", model: "" }; a.models ??= {};
  return a;
}
export const newConn = (kind) => { const k = kindOf(kind); return { id: uid(), kind, name: k.label, format: k.format, baseUrl: "", key: "" }; };
export const connOf = (a, id) => a.conns.find((c) => c.id === id);
export const ready = (a) => !!(connOf(a, a.main.conn) && a.main.model);
export const label = (a) => (ready(a) ? a.main.model + (a.sub.model ? " · 보조 " + a.sub.model : "") : "");

// 요청 주소: OpenAI 호환은 …/chat/completions, Anthropic은 …/messages, Gemini는 …/models
export function requestUrl(c) {
  if (c.fullUrl) return c.baseUrl;
  const base = String(baseUrlOf(c)).replace(/\/+$/, "");
  return base + (c.format === "anthropic" ? "/messages" : c.format === "gemini" ? "/models" : "/chat/completions");
}
// 한 쪽(main/sub) 설정을 RisuBard db 칸으로
export function dbFields(a, which, F) {
  const s = which === "sub" && connOf(a, a.sub.conn) && a.sub.model ? a.sub : a.main, c = connOf(a, s.conn);
  if (!c) return null;
  return { aiModel: "reverse_proxy", subModel: "reverse_proxy", forceReplaceUrl: requestUrl(c), proxyRequestModel: "custom", customProxyRequestModel: s.model ?? "", proxyKey: c.key ?? "", autofillRequestUrl: true, usePlainFetch: false,
    customAPIFormat: { openai: F.OpenAICompatible, anthropic: F.Anthropic, gemini: F.GoogleCloud }[c.format] ?? F.OpenAICompatible };
}
// 모델 목록 불러오기 (Dusk 프로바이더 models.js와 같은 규칙)
export async function listModels(c) {
  const k = kindOf(c.kind); if (!k.models && c.kind !== "custom") throw new Error("이 공급자는 모델 목록을 불러올 수 없어요");
  const base = c.fullUrl ? String(c.baseUrl).replace(/\/(chat\/completions|messages|models)\/?$/, "") : String(baseUrlOf(c)).replace(/\/+$/, "");
  const headers = !c.key ? {} : c.format === "anthropic" ? { "x-api-key": c.key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" } : c.format === "gemini" ? { "x-goog-api-key": c.key } : { authorization: `Bearer ${c.key}` };
  const r = await fetch(base + "/models" + (c.format === "gemini" ? "?pageSize=200" : ""), { headers });
  if (!r.ok) throw new Error(`모델 목록을 못 불러왔어요 (HTTP ${r.status})`);
  const j = await r.json();
  return [...new Set((j?.data ?? j?.models ?? []).map((m) => String(m.id ?? m.name ?? "").replace(/^models\//, "")).filter(Boolean))].sort();
}
