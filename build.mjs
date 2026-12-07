import { build } from "esbuild"; import fs from "node:fs"; import path from "node:path";
const root = import.meta.dirname, at = path.join(root, "vendor/atelier"), out = path.join(root, "out");
fs.mkdirSync(out, { recursive: true });
// 앱 용어 사전(docs/APP-TERMS.md)을 AI 조각으로 쓰게 JS로 옮긴다(테스트도 이 파일을 읽는다)
fs.writeFileSync(path.join(root, "src/ui/appterms.gen.js"), "// 자동 생성: npm run build (docs/APP-TERMS.md). 손으로 고치지 말 것.\nexport default " + JSON.stringify(fs.readFileSync(path.join(root, "docs/APP-TERMS.md"), "utf8")) + ";\n");
// 판 이름(ו-1 같은 히브리 글자)은 화면에서 1-ו로 뒤집히지 않게 오른쪽→왼쪽 글자 뒤에 LRM(U+200E)을 넣어 둔다
await build({ entryPoints: [path.join(root, "src/ui/app.js")], outdir: out, entryNames: "app", chunkNames: "ui-[hash]", bundle: true, splitting: true, format: "esm", platform: "browser", charset: "utf8", logLevel: "error", define: { __STUDIO__: JSON.stringify(String(JSON.parse(fs.readFileSync(path.join(root, "package.json"))).studioVersion ?? "").replace(/([\u0590-\u05FF])/g, "$1\u200E")), __VERSION__: JSON.stringify(JSON.parse(fs.readFileSync(path.join(at, "package.json"))).version), __CHANGELOG__: '""' }, alias: { fflate: path.join(at, "src/vendor/fflate.js") }, loader: { ".json": "json" } });
// 지금 빌드 표시(자동 업데이트가 최신 릴리스의 latest.json과 비교한다)
{ let sha = process.env.GITHUB_SHA || ""; if (!sha) try { sha = (await import("node:child_process")).execSync("git rev-parse HEAD", { cwd: root }).toString().trim(); } catch {} fs.writeFileSync(path.join(out, "build.json"), JSON.stringify({ sha, date: new Date().toISOString() })); }
for (const f of ["index.html", "app.css"]) fs.copyFileSync(path.join(root, "src/ui", f), path.join(out, f));
