// RisuBard 엔진(vendor/risubard, 원본 그대로)을 화면 없이 한 파일로 묶는다. 바꿔 끼우는 것은 아래 swap 목록뿐.
import { build } from "esbuild"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const root = import.meta.dirname, rb = path.join(root, "vendor/risubard"), mods = path.resolve(process.env.RISU_MODULES ?? path.join(root, "../RisuBard/node_modules"));
const req = createRequire(path.join(mods, "x.js"));
const { compileModule } = await import(pathToFileURL(path.join(mods, "svelte/src/compiler/index.js")).href);
const swap = { [path.join(rb, "src/ts/storage/autoStorage.ts")]: path.join(root, "src/engine/storage.ts") };
const find = (b) => { for (const e of ["", ".ts", ".svelte.ts", ".js", "/index.ts", "/index.svelte.ts"]) if (fs.existsSync(b + e) && fs.statSync(b + e).isFile()) return b + e; return null; };
const { transform } = await import("esbuild");
const plug = { name: "engine", setup(b) {
  b.onResolve({ filter: /\.svelte$/ }, (a) => { const p = find(path.resolve(a.resolveDir, a.path)) ?? (a.path.startsWith("src/") ? find(path.join(rb, a.path)) : null); return p && !p.endsWith(".svelte") ? { path: swap[p] ?? p } : { path: "ui:" + a.path, namespace: "ui" }; });
  b.onLoad({ filter: /.*/, namespace: "ui" }, () => ({ contents: "export default null", loader: "js" }));
  b.onResolve({ filter: /^(node:.*|url|module|fs|path|crypto|worker_threads)$/ }, (a) => ({ path: "ui:" + a.path, namespace: "ui" }));
  // wasmoon은 브라우저에서 wasm을 unpkg에서 받으려 한다 → 앱에 든 파일로(오프라인 동작)
  b.onLoad({ filter: /wasmoon\/dist\/index\.js$/ }, (a) => ({ contents: fs.readFileSync(a.path, "utf8").replace(/`https:\/\/unpkg\.com\/wasmoon@[^`]*`|"https:\/\/unpkg\.com\/wasmoon@[^"]*"|'https:\/\/unpkg\.com\/wasmoon@[^']*'/g, '"/engine/glue.wasm"'), loader: "js", resolveDir: path.dirname(a.path) }));
  b.onResolve({ filter: /\?worker/ }, (a) => ({ path: "ui:" + a.path, namespace: "ui" }));
  b.onResolve({ filter: /^(src\/|\.)/ }, (a) => { if (a.pluginData === 1) return; const [q, mark] = a.path.split("?"), p = find(a.path.startsWith("src/") ? path.join(rb, q) : path.resolve(a.resolveDir, q)); if (!p || !p.startsWith(root)) return; if (mark === "url") return { path: p, namespace: "asset" }; return { path: swap[p] ?? p }; });
  b.onLoad({ filter: /.*/, namespace: "asset" }, (a) => ({ contents: fs.readFileSync(a.path), loader: "file" }));
  // wasm ESM import(tiktoken): 내보낸 이름을 읽어 모듈로 감싼다
  b.onLoad({ filter: /tiktoken_bg\.wasm$/ }, (a) => { const m = new WebAssembly.Module(fs.readFileSync(a.path)), imps = [...new Set(WebAssembly.Module.imports(m).map((i) => i.module))];
    return { resolveDir: path.dirname(a.path), loader: "js", contents: `${imps.map((i, n) => `import * as m${n} from ${JSON.stringify(i)};`).join("")}\nconst r = await fetch("/engine/tiktoken_bg.wasm"); const x = (await WebAssembly.instantiate(await r.arrayBuffer(), {${imps.map((i, n) => `${JSON.stringify(i)}: m${n}`).join(",")}})).instance.exports;\n${WebAssembly.Module.exports(m).map((e) => `export const ${e.name} = x[${JSON.stringify(e.name)}];`).join("\n")}` }; });
  // vite 전용 import.meta.glob(…eager)을 정적 import로 바꾼다
  const glob = (src, dir) => { let i = 0, head = ""; const body = src.replace(/import\.meta\.glob(?:<[^(]*>)?\(\s*(['"])([^'"]+)\1\s*(?:,\s*(\{[^}]*\}))?\s*\)/g, (_m, _q, pat, opt) => {
    const base = path.resolve(dir), eager = /eager:\s*true/.test(opt ?? ""), def = /import:\s*['"]default/.test(opt ?? "");
    const deep = pat.includes("**"), top = path.resolve(dir, pat.slice(0, pat.indexOf("*"))), ext = pat.slice(pat.lastIndexOf("*") + 1);
    const files = fs.readdirSync(top, { recursive: deep }).map(String).filter((f) => f.endsWith(ext)).sort();
    return "({" + files.map((f) => { const rel = "./" + path.relative(base, path.join(top, f)).split(path.sep).join("/"); if (!eager) return `${JSON.stringify(rel)}: () => import(${JSON.stringify(rel)})`; const v = `__g${i++}`; head += `import ${def ? v : "* as " + v} from ${JSON.stringify(rel)};\n`; return `${JSON.stringify(rel)}: ${v}`; }).join(",") + "})"; }); return head + body; };
  b.onLoad({ filter: /vendor\/risubard\/src\/.*[^.]*\.ts$/ }, (a) => { if (a.path.endsWith('.svelte.ts')) return; const s = fs.readFileSync(a.path, "utf8"); return s.includes("import.meta.glob") ? { contents: glob(s, path.dirname(a.path)), loader: "ts", resolveDir: path.dirname(a.path) } : undefined; });
  b.onLoad({ filter: /\.svelte\.(ts|js)$/ }, async (a) => { const js = await transform(fs.readFileSync(a.path, "utf8"), { loader: "ts", target: "esnext", tsconfigRaw: { compilerOptions: { verbatimModuleSyntax: false } } }); return { contents: compileModule(js.code, { filename: a.path, generate: "client", dev: false }).js.code, loader: "js", resolveDir: path.dirname(a.path) }; });
} };
const r = await build({ entryPoints: [path.join(root, "src/engine/entry.ts")], outdir: path.join(root, "out/engine"), entryNames: "engine", publicPath: "/engine/", bundle: true, format: "esm", splitting: true, platform: "browser", target: "esnext", charset: "utf8", logLevel: "silent", metafile: true, plugins: [plug], nodePaths: [mods], conditions: ["svelte", "browser"], mainFields: ["browser", "module", "main"],
  define: { __APP_VERSION__: '"0.9.101"', "import.meta.env.DEV": "false", "import.meta.env.PROD": "true", "import.meta.env.VITE_RISU_LITE": '""', "import.meta.env.MODE": '"production"', global: "globalThis" }, loader: { ".wasm": "file", ".mp3": "file", ".bin": "file", ".json": "json", ".md": "text", ".png": "file", ".css": "empty", ".woff2": "file" } })
  .catch((e) => { for (const x of (e.errors ?? []).slice(0, 25)) console.log(x.text, "@", x.location?.file, x.location?.line); console.log("오류", e.errors?.length, e.errors ? "" : e); process.exit(1); });
const bytes = Object.entries(r.metafile.outputs).reduce((n, [, o]) => n + o.bytes, 0);
console.log("엔진", Object.keys(r.metafile.inputs).filter((f) => f.includes("vendor/risubard/src")).length, "파일 ·", (bytes / 1e6).toFixed(1), "MB");

for (const d of ["lua", "token"]) fs.cpSync(path.join(rb, "public", d), path.join(root, "out", d), { recursive: true });
fs.copyFileSync(path.join(mods, "wasmoon/dist/glue.wasm"), path.join(root, "out/engine/glue.wasm"));
fs.copyFileSync(path.join(mods, "@dqbd/tiktoken/tiktoken_bg.wasm"), path.join(root, "out/engine/tiktoken_bg.wasm"));
fs.copyFileSync(path.join(rb, "public/none.webp"), path.join(root, "out/none.webp"));
