// stdio ↔ HTTP 중계: Claude 데스크톱 앱·Codex처럼 stdio로 MCP 서버를 띄우는 곳에서 쓴다.
// 실행: ELECTRON_RUN_AS_NODE=1 <Dusk Atelier 실행 파일> bridge.cjs  (환경 변수 DUSK_MCP_URL, DUSK_MCP_TOKEN)
const url = process.env.DUSK_MCP_URL, token = process.env.DUSK_MCP_TOKEN; let session = null, buf = "";
const out = (o) => process.stdout.write(JSON.stringify(o) + "\n");
async function post(msg) {
  try {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: "Bearer " + token, ...(session ? { "mcp-session-id": session } : {}) }, body: JSON.stringify(msg) });
    const s = r.headers.get("mcp-session-id"); if (s) session = s;
    if (r.status === 202) return; const t = await r.text(); if (!t) return;
    if (!r.ok && msg.id !== undefined) return out({ jsonrpc: "2.0", id: msg.id, error: { code: -32000, message: `Dusk Atelier 응답 ${r.status}: ${t.slice(0, 200)}` } });
    const j = JSON.parse(t); for (const x of Array.isArray(j) ? j : [j]) out(x);
  } catch (e) { if (msg.id !== undefined) out({ jsonrpc: "2.0", id: msg.id, error: { code: -32000, message: "Dusk Atelier 앱에 연결하지 못했어요. 앱을 켜고 설정 > 외부 에이전트 연결을 켜 주세요. (" + (e?.message ?? e) + ")" } }); }
}
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) { let m; try { m = JSON.parse(line); } catch { continue; } post(m); } } });
process.stdin.on("end", () => process.exit(0));
