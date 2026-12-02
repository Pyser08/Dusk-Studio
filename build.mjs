import { build } from "esbuild"; import fs from "node:fs"; import path from "node:path";
const root = import.meta.dirname, at = path.join(root, "vendor/atelier"), out = path.join(root, "out");
fs.mkdirSync(out, { recursive: true });
await build({ entryPoints: [path.join(root, "src/ui/app.js")], outdir: out, entryNames: "app", chunkNames: "ui-[hash]", bundle: true, splitting: true, format: "esm", platform: "browser", charset: "utf8", logLevel: "error", define: { __VERSION__: JSON.stringify(JSON.parse(fs.readFileSync(path.join(at, "package.json"))).version), __CHANGELOG__: '""' }, alias: { fflate: path.join(at, "src/vendor/fflate.js") }, loader: { ".json": "json" } });
for (const f of ["index.html", "app.css"]) fs.copyFileSync(path.join(root, "src/ui", f), path.join(out, f));
