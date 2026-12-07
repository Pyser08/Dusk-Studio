// 앱 자동 업데이트: GitHub 최신 릴리스의 latest.json(빌드 커밋·날짜·설치 파일 이름)을 보고, 지금 빌드(out/build.json)와 다르면 알린다.
// 같은 태그(예: ו‎-1)를 덮어써 다시 올려도 커밋이 바뀌므로 알아챈다. 설치:
//  - Windows: 설치 파일(.exe)을 받아 조용히(/S) 실행 → 앱이 꺼지고 같은 자리에 새로 깔린다
//  - macOS: zip을 받아 풀고, 앱이 꺼지면 .app을 바꿔 넣고 다시 켠다(서명 없는 앱이라 격리 속성도 지운다)
//  - Linux AppImage: 그 파일을 바꿔 넣고 다시 켠다. 그 밖(tar.gz 등)은 릴리스 페이지를 연다
const { app, net, shell } = require("electron");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), { spawn, execFile } = require("node:child_process"), { Readable } = require("node:stream"), { pipeline } = require("node:stream/promises");

const REPO = process.env.DUSK_UPDATE_REPO || "Pyser08/Dusk-Studio";
const BASE = process.env.DUSK_UPDATE_URL || `https://github.com/${REPO}/releases/latest/download/`;
const PAGE = `https://github.com/${REPO}/releases/latest`;

function current() {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, "..", "out", "build.json"), "utf8")); } catch { return { sha: "", date: "" }; }
}
async function latest() {
  const r = await net.fetch(BASE + "latest.json", { cache: "no-store" });
  if (!r.ok) throw new Error(`업데이트 정보를 받지 못했어요 (${r.status})`);
  return r.json();
}
async function check() {
  const cur = current(), l = await latest();
  const available = !!l.sha && l.sha !== cur.sha && (!cur.date || !l.date || l.date > cur.date);
  return { available, current: cur, latest: l, packaged: app.isPackaged };
}
function assetFor(l) {
  const a = l.assets ?? {};
  if (process.platform === "win32") return a.win;
  if (process.platform === "darwin") return process.arch === "arm64" ? a.macArm : a.macX64;
  if (process.platform === "linux" && process.env.APPIMAGE) return a.appimage;
  return null;
}
async function download(name, to, progress) {
  const r = await net.fetch(BASE + encodeURIComponent(name));
  if (!r.ok || !r.body) throw new Error(`설치 파일을 받지 못했어요 (${r.status})`);
  const total = Number(r.headers.get("content-length")) || 0; let got = 0, last = 0;
  const src = Readable.fromWeb(r.body);
  src.on("data", (c) => { got += c.length; const now = Date.now(); if (now - last > 250) { last = now; progress?.({ got, total }); } });
  await pipeline(src, fs.createWriteStream(to));
  progress?.({ got, total, done: true });
}
const run = (cmd, args) => new Promise((res, rej) => execFile(cmd, args, (e, out, err) => (e ? rej(new Error(String(err || e.message))) : res(out))));

async function install(progress) {
  const l = await latest(), name = assetFor(l);
  if (!name) { await shell.openExternal(PAGE); return { manual: true }; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dusk-update-")), file = path.join(dir, name);
  await download(name, file, progress);
  if (process.platform === "win32") {
    spawn(file, ["/S", "--updated"], { detached: true, stdio: "ignore" }).unref();
    setTimeout(() => app.quit(), 500);
    return { restarting: true };
  }
  if (process.platform === "darwin") {
    const bundle = path.resolve(process.execPath, "../../.."); // …/Dusk Studio.app/Contents/MacOS/Dusk Studio → …/Dusk Studio.app
    if (!bundle.endsWith(".app")) throw new Error("앱 위치를 찾지 못했어요: " + bundle);
    const ex = path.join(dir, "x"); fs.mkdirSync(ex);
    await run("/usr/bin/ditto", ["-x", "-k", file, ex]);
    const fresh = fs.readdirSync(ex).find((f) => f.endsWith(".app"));
    if (!fresh) throw new Error("받은 파일에 앱이 없어요");
    const sh = `while kill -0 ${process.pid} 2>/dev/null; do sleep 0.3; done
rm -rf "${bundle}.old" && mv "${bundle}" "${bundle}.old" && mv "${path.join(ex, fresh)}" "${bundle}" && xattr -cr "${bundle}" && rm -rf "${bundle}.old" "${dir}"
open "${bundle}"`;
    spawn("/bin/sh", ["-c", sh], { detached: true, stdio: "ignore" }).unref();
    setTimeout(() => app.quit(), 300);
    return { restarting: true };
  }
  const target = process.env.APPIMAGE;
  fs.chmodSync(file, 0o755);
  const sh = `while kill -0 ${process.pid} 2>/dev/null; do sleep 0.3; done
mv -f "${file}" "${target}" && chmod +x "${target}" && rm -rf "${dir}"
"${target}" >/dev/null 2>&1 &`;
  spawn("/bin/sh", ["-c", sh], { detached: true, stdio: "ignore" }).unref();
  setTimeout(() => app.quit(), 300);
  return { restarting: true };
}
module.exports = { current, check, install, PAGE };
