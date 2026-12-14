#!/usr/bin/env node
// 가짜 Claude Code: claude -p 처럼 stdin을 받아 JSON 하나를 낸다. 받은 인자·입력은 DUSK_FAKE_LOG에 남긴다.
import fs from "node:fs";
const args = process.argv.slice(2);
if (args[0] === "--version") { console.log("9.9.9 (Claude Code)"); process.exit(0); }
let input = ""; process.stdin.on("data", (d) => (input += d)); process.stdin.on("end", () => {
  if (process.env.DUSK_FAKE_LOG) fs.appendFileSync(process.env.DUSK_FAKE_LOG, JSON.stringify({ args, input }) + "\n");
  const sys = args[args.indexOf("--system-prompt") + 1] ?? "";
  let result = "안녕하세요, 시험 응답이에요.";
  if (input.includes("길게")) result = "길게 말할게요. ".repeat(30);
  if (input.includes("연결 시험")) result = "연결됨";
  else if ((sys + input).includes('"schemaVersion"') && (sys + input).includes("lorebook")) result = JSON.stringify({ schemaVersion: 1, task: "lorebook", data: { upsert: [{ ref: "l0", entry: { comment: "성당", key: "성당", content: "고친 성당 CLI" } }], remove: [] }, say: "CLI가 성당을 고쳤어요." });
  if (sys.includes("You write user persona sheets")) result = input.includes("느리게") ? "### Basic Information\n- Name: Slow\n" + "- Lifestyle: walks\n".repeat(200) : "### Basic Information\n- Name: Han Mira\n- Age / Gender: 27 | female\n\n### Core Identity\n- Core Premise: Mira delivers words.\n\n### Tendencies\n- warmth: 75\n- expressionDirectness: 25";
  if (input.includes("Change request") && input.includes("장난스럽게")) result = "### Tendencies\n- playfulness: 85\n- warmth: (remove)";
  if (input.includes("Change request") && input.includes("모두 길게")) result = "### Core Identity\n" + ["Core Premise", "Root Mechanism", "Internal Drive", "Core Contradiction", "Beliefs", "Untouchable", "Mask / Leak System"].map((f, i) => `- ${f}: ` + `changed line ${i} with many plain words `.repeat(14)).join("\n");
  // 인물 노드 SOP(tests/nodesop.mjs): 설계 → 시트 → 1차 → 2차
  const who = /Name: ([^\n"|]+)/.exec(input)?.[1]?.trim() ?? "?", sheet = (x) => `### Basic Information\n- Name: ${who}\n- Age / Gender: 30 | female\n\n### Core Identity\n- Core Premise: ${who} is, above all else, ${x}.\n- Beliefs: long belief`;
  if (sys.includes("You write character sheets")) result = input.includes("Revise the SOP sheet above") ? sheet("revised") : input.includes("Change request") ? "### Core Identity\n- Core Premise: changed by words." : (input.includes("느리게") ? sheet("slow") + "\n- Untouchable: " + "x ".repeat(3000) : sheet("drafted") + "\n\n### Tendencies\n- warmth: 80");
  if (sys.includes("You audit character sheets")) result = "## CUT\n1. Beliefs — 길어요 → 줄이기\n## KEEP\n2. Core Premise — 필요\n\n가장 영향 큰 항목: 1";
  if (input.includes("인물 둘 만들어")) result = JSON.stringify({ schemaVersion: 1, task: "workshop", data: { reply: "둘 만들었어요", changes: [{ task: "lorebook", data: { design: { entries: ["리아", "노엘"].map((name) => ({ ref: null, kind: "person", name, keys: name, content: name + "은 마을 사람.", person: { sop: "30살 여성 대장장이" } })) } } }] } });
  if (!input.includes("느리게")) { const want = [...input.matchAll(/^- ([a-zA-Z]+): <<WRITE: one integer/gm)].map((m) => m[1]), rest = want.filter((g) => !result.includes(`- ${g}: `) && (want.length === 1 || g !== "playfulness")); if (want.length) result = (want.length === 1 ? "" : result) + (result.includes("### Tendencies") && want.length > 1 ? "" : "\n\n### Tendencies") + rest.map((g) => `\n- ${g}: 50`).join(""); }
  // 진짜처럼 조각으로: 생각 → 글 조각들 → result 한 줄
  const ev = (event) => console.log(JSON.stringify({ type: "stream_event", event, parent_tool_use_id: null })); ev({ type: "message_start" });
  const parts = result.match(/[\s\S]{1,12}/g) ?? []; let i = 0; process.on("SIGTERM", () => { if (process.env.DUSK_FAKE_LOG) fs.appendFileSync(process.env.DUSK_FAKE_LOG, JSON.stringify({ killed: true, args: [], input: "" }) + "\n"); process.exit(1); });
  const t = setInterval(() => { if (i < parts.length) return ev({ type: "content_block_delta", delta: { type: "text_delta", text: parts[i++] } }); clearInterval(t); console.log(JSON.stringify({ type: "result", is_error: false, result, usage: {} })); }, 60);
});
