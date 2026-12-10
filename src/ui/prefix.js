// 맨 앞 지침: 사용자가 쓴 지침을 모든 AI 작업 요청(AI 제작·부분 수정·블럭·설정 검사·수정안 설명 등)의 맨 앞에 넣는다.
// host.js callLLM(= api.runLLMModel) 한 곳에서 넣으므로 메인·보조 모델 모두에 들어간다. 시험 대화(롤플레이)는 이 길을 타지 않아 안 들어간다.
// 맨 앞이 이미 시스템 메시지면 그 앞에 붙여 하나로 합친다(공급자마다 시스템 메시지 여러 개를 다르게 다루므로).
const LS = "dusk.prefixPrompt";
export function readPrefix() {
  try { const v = JSON.parse(globalThis.localStorage?.getItem(LS) ?? "null"); return { on: !!v?.on, text: typeof v?.text === "string" ? v.text : "" }; }
  catch { return { on: false, text: "" }; }
}
export function savePrefix(p) { try { globalThis.localStorage?.setItem(LS, JSON.stringify({ on: !!p.on, text: String(p.text ?? "") })); return true; } catch { return false; } }
export function withPrefix(messages, p = readPrefix()) {
  const t = p?.on ? String(p.text ?? "").trim() : "";
  if (!t || !Array.isArray(messages)) return messages;
  const [first, ...rest] = messages;
  if (first?.role === "system" && typeof first.content === "string") return [{ ...first, content: t + "\n\n" + first.content }, ...rest];
  return [{ role: "system", content: t }, ...messages];
}
