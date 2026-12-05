// AI가 블럭·토글을 만들고 고치게: 규약 설명(앱 안 AI 프롬프트와 MCP 도구 설명이 같이 쓴다), 수정안 적용, 앱 안 '블럭' 작업.
// 리스(RisuAI)를 모르는 AI도 판단할 수 있게 적는다: 언제 도는지, 무엇을 쓰면 안 되는지와 이유까지.
import { blocksOf, setBlocks } from "./blockstore.js";
import { normBlock, normToggle } from "../../vendor/atelier/src/engine/blocks.js";
import { blockTitle, blockText, blockIssues } from "./blockedit.js";
import { newId } from "../../vendor/atelier/src/engine/util.js";

import BLOCKDOC from "../mcp/blockdoc.cjs"; // MCP 도구 설명(메인 프로세스)과 같은 글을 쓴다
export const { BLOCK_SCHEMA, BLOCK_CHANGE_DOC } = BLOCKDOC;
import { pickFragments, renderFragments } from "./fragments.js";

// 수정안에 블럭·토글 변경 적용 (m은 복사본). 틀린 블럭이면 오류를 던져 AI가 고치게
export function applyBlockChanges(m, k, changes, note) {
  const d = blocksOf(m, k), data = { blocks: JSON.parse(JSON.stringify(d.blocks)), toggles: JSON.parse(JSON.stringify(d.toggles)), ui: JSON.parse(JSON.stringify(d.ui ?? {})) };
  for (const c of changes) {
    if (c.type === "toggle") {
      const i = data.toggles.findIndex((t) => (c.key && t.key === c.key) || (!c.key && c.name && t.name === c.name));
      if (c.op === "remove") { if (i < 0) throw new Error(`없는 토글: ${c.key ?? c.name}`); data.toggles.splice(i, 1); note(`토글 ${c.name ?? c.key}`, c.why); continue; }
      const used = new Set(data.toggles.map((t) => t.key)), key = i >= 0 ? data.toggles[i].key : (c.key && /^[A-Za-z0-9_]+$/.test(c.key) && !used.has(c.key) ? c.key : uniqKey(used));
      const t = normToggle({ ...(i >= 0 ? data.toggles[i] : {}), ...c, key });
      if (!t) throw new Error("토글에 name/key가 없어요");
      if (i >= 0) data.toggles[i] = t; else data.toggles.push(t); note(`토글 ${t.name}`, c.why); continue;
    }
    const i = data.blocks.findIndex((b) => (c.id && b.id === c.id) || (!c.id && c.name && (b.name === c.name || blockTitle(b) === c.name)));
    if (c.op === "remove") { if (i < 0) throw new Error(`없는 블럭: ${c.id ?? c.name}`); const gone = data.blocks.splice(i, 1)[0]; note(blockTitle(gone), c.why); continue; }
    const src = c.block ?? c, id = i >= 0 ? data.blocks[i].id : c.id || newId();
    const b = normBlock({ id, name: c.name ?? src.name ?? (i >= 0 ? data.blocks[i].name : ""), on: src.on, when: src.when ?? (i >= 0 ? data.blocks[i].when : undefined), if: src.if ?? (i >= 0 ? data.blocks[i].if : undefined), do: src.do ?? (i >= 0 ? data.blocks[i].do : undefined) });
    if (!b) throw new Error("블럭 형식이 맞지 않아요");
    if (src.when?.t === "tag") b.when.name = String(src.when.name ?? "").trim();
    if (i >= 0 && data.blocks[i].pack) { b.pack = data.blocks[i].pack; if (data.blocks[i].packCfg) b.packCfg = data.blocks[i].packCfg; } // 꾸러미 표시는 지키기
    if (i >= 0) data.blocks[i] = b; else data.blocks.push(b); note(blockTitle(b), c.why);
  }
  const errs = blockIssues(data.blocks, data.toggles).filter((x) => x.level === "err");
  if (errs.length) throw new Error("블럭에 고칠 곳이 있어요: " + errs.map((x) => x.msg).join(" / "));
  setBlocks(m, k, data);
}
function uniqKey(used) { let n = used.size + 1, k; do k = "dusk_t" + n++; while (used.has(k)); return k; }

// get_work·앱 안 AI에 보여 줄 블럭 요약
export function blockSummary(o, k) {
  const d = blocksOf(o, k), ctx = { blocks: d.blocks, toggles: d.toggles };
  return { blocks: d.blocks.map((b) => ({ id: b.id, name: blockTitle(b), on: b.on !== false, text: blockText(b, ctx), json: { when: b.when, if: b.if, do: b.do } })), toggles: d.toggles };
}

// 앱 안 '블럭' 작업: 모델에 보낼 메시지
export function blockAiMessages(request, summary, vars) {
  const frag = renderFragments(pickFragments({ task: "block", text: request, budget: 6000, include: ["core.pipeline", "core.vars"] }).filter((p) => p.id !== "block.schema"));
  return [
    { role: "system", content: `너는 캐릭터 봇 제작 앱의 '블럭' 담당이다. 사용자의 요청대로 블럭과 토글을 만들거나 고치는 수정안을 낸다. 사용자는 앱의 말(노드·블럭·언제/만약/하기·꾸러미·토글)로 말할 수 있다.\n\n${BLOCK_SCHEMA}\n\n출력은 JSON 객체 하나만(설명 글·코드 블록 없이):\n{"summary":"전체 변경을 한 문장으로","changes":[변경...]}\n변경 종류:\n${BLOCK_CHANGE_DOC}\n고칠 때는 바꿀 블럭만 넣고, 기존 블럭은 id로 가리켜라. why에는 무엇을 왜 바꿨는지 한 문장.` },
    ...(frag ? [{ role: "system", content: frag }] : []),
    { role: "user", content: `지금 블럭과 토글:\n${JSON.stringify(summary, null, 1)}\n\n봇에서 쓰는 변수: ${vars.join(", ") || "(없음)"}\n\n요청: ${request}` }
  ];
}
export function readBlockAnswer(raw) {
  const t = String(raw ?? "").replace(/^```(?:json)?\s*|\s*```$/g, "").trim(), a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("AI 대답에서 JSON을 찾지 못했어요");
  const j = JSON.parse(t.slice(a, b + 1));
  if (!Array.isArray(j.changes) || !j.changes.length) throw new Error("AI가 바꿀 것을 내지 않았어요");
  for (const c of j.changes) if (c.type !== "block" && c.type !== "toggle") throw new Error(`블럭 작업에서 쓸 수 없는 변경: ${c.type}`);
  return j;
}
