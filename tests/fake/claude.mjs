#!/usr/bin/env node
// 가짜 Claude Code: claude -p 처럼 stdin을 받아 JSON 하나를 낸다. 받은 인자·입력은 DUSK_FAKE_LOG에 남긴다.
import fs from "node:fs";
const args = process.argv.slice(2);
if (args[0] === "--version") { console.log("9.9.9 (Claude Code)"); process.exit(0); }
let input = ""; process.stdin.on("data", (d) => (input += d)); process.stdin.on("end", () => {
  if (process.env.DUSK_FAKE_LOG) fs.appendFileSync(process.env.DUSK_FAKE_LOG, JSON.stringify({ args, input }) + "\n");
  const sys = args[args.indexOf("--system-prompt") + 1] ?? "";
  let result = "안녕하세요, 시험 응답이에요.";
  if (input.includes("연결 시험")) result = "연결됨";
  else if ((sys + input).includes('"schemaVersion"') && (sys + input).includes("lorebook")) result = JSON.stringify({ schemaVersion: 1, task: "lorebook", data: { upsert: [{ ref: "l0", entry: { comment: "성당", key: "성당", content: "고친 성당 CLI" } }], remove: [] }, say: "CLI가 성당을 고쳤어요." });
  console.log(JSON.stringify({ type: "result", is_error: false, result, usage: {} }));
});
