import { build } from "esbuild"; import fs from "node:fs"; import path from "node:path";
const root = import.meta.dirname, at = path.join(root, "vendor/atelier"), out = path.join(root, "out");
fs.mkdirSync(out, { recursive: true });
// 앱 용어 사전(docs/APP-TERMS.md)을 AI 조각으로 쓰게 JS로 옮긴다(테스트도 이 파일을 읽는다)
fs.writeFileSync(path.join(root, "src/ui/appterms.gen.js"), "// 자동 생성: npm run build (docs/APP-TERMS.md). 손으로 고치지 말 것.\nexport default " + JSON.stringify(fs.readFileSync(path.join(root, "docs/APP-TERMS.md"), "utf8")) + ";\n");
await build({ entryPoints: [path.join(root, "src/ui/app.js")], outdir: out, entryNames: "app", chunkNames: "ui-[hash]", bundle: true, splitting: true, format: "esm", platform: "browser", charset: "utf8", logLevel: "error", define: { __STUDIO__: JSON.stringify(JSON.parse(fs.readFileSync(path.join(root, "package.json"))).studioVersion ?? ""), __VERSION__: JSON.stringify(JSON.parse(fs.readFileSync(path.join(at, "package.json"))).version), __CHANGELOG__: '""' }, alias: { fflate: path.join(at, "src/vendor/fflate.js") }, loader: { ".json": "json" } });
for (const f of ["index.html", "app.css"]) fs.copyFileSync(path.join(root, "src/ui", f), path.join(out, f));
