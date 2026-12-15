// 데스크톱 앱에 든 CLI 찾기(맥): ChatGPT.app의 codex, Claude.app이 받아 둔 claude-code 중 가장 높은 판
import test from "node:test"; import assert from "node:assert/strict";
import { createRequire } from "node:module"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const { inApp, fromApp } = createRequire(import.meta.url)("../src/cli.cjs");
const exe = (p) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, "#!/bin/sh\n"); fs.chmodSync(p, 0o755); return p; };
test("Claude 앱: 가장 높은 판(2.1.10 > 2.1.9)을, 실행 파일 없는 판은 건너뛴다", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-cliapp-")), root = path.join(home, "Library/Application Support/Claude/claude-code");
  exe(path.join(root, "2.1.9/aaa/claude.app/Contents/MacOS/claude"));
  const want = exe(path.join(root, "2.1.10/bbb/claude.app/Contents/MacOS/claude"));
  fs.mkdirSync(path.join(root, "2.2.0/ccc"), { recursive: true }); fs.mkdirSync(path.join(root, "notes"));
  assert.equal(inApp("claude-cli", home, "darwin"), want);
  assert.equal(fromApp(want), "Claude 앱");
});
test("Codex: 사용자 Applications의 ChatGPT 앱도 본다", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-cliapp-")), p = exe(path.join(home, "Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex"));
  if (fs.existsSync("/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex")) return; // 이 기기엔 진짜 앱이 먼저 잡힌다
  assert.equal(inApp("codex-cli", home, "darwin"), p); assert.equal(fromApp(p), "ChatGPT 앱");
});
test("맥이 아니거나 없으면 undefined, 따로 깐 CLI는 앱 표시 없음", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-cliapp-"));
  assert.equal(inApp("claude-cli", home, "win32"), undefined); assert.equal(inApp("claude-cli", home, "darwin"), undefined);
  assert.equal(fromApp("/Users/x/.local/bin/claude"), null);
});
test("설치: 스크립트가 끝나면 다시 찾아 상태를 돌려주고, 실패하면 끝부분 출력을 알린다", async () => {
  const { install, installCommand } = createRequire(import.meta.url)("../src/cli.cjs");
  assert.match(installCommand("claude-cli", "win32").args.at(-1), /claude\.ai\/install\.ps1/);
  assert.match(installCommand("codex-cli", "darwin").args.at(-1), /chatgpt\.com\/codex\/install\.sh/);
  if (process.platform === "win32") return;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-inst-")), bin = path.join(dir, "codex"); process.env.DUSK_CODEX_BIN = bin;
  const lines = [];
  const st = await install("codex-cli", (l) => lines.push(l), { bin: "/bin/sh", args: ["-c", `echo 받는 중; printf '#!/bin/sh\\necho codex-cli 1.2.3\\n' > "${bin}"; chmod +x "${bin}"`] });
  assert.equal(st.found, true); assert.equal(st.version, "codex-cli 1.2.3"); assert.deepEqual(lines, ["받는 중"]);
  await assert.rejects(install("claude-cli", () => {}, { bin: "/bin/sh", args: ["-c", "echo 네트워크 오류 >&2; exit 7"] }), /코드 7[\s\S]*네트워크 오류/);
  delete process.env.DUSK_CODEX_BIN;
});
