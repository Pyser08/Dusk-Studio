// Dusk Comfy 화면: 설정 탭 카드(설치·실행·상태·로그)와 개조판 화면을 SD 스튜디오처럼 오른쪽에 여는 패널.
import { h, B, I, toast, fail, box } from "./lib.js";
import { comfyStatus } from "./comfylink.js";

// 개조판 화면(127.0.0.1)을 SD 스튜디오처럼 오른쪽 패널로. 패널과 iframe은 한 번 만들면 남겨 두고 숨기기만 해서,
// 다시 누르면 바로 보인다. 서버가 준비되면(앱이 켜질 때 뒤에서 켬) iframe을 숨긴 채 미리 불러 둔다.
let P = null;
const win = () => globalThis.duskComfy;
function panel() {
  if (P) return P;
  const say = h("p", { class: "cw-say" }, "Dusk Comfy를 켜는 중이에요…"), log = h("pre", { class: "cw-log" }), wait = h("div", { class: "cw-wait" }, h("div", { class: "pulse" }), say, log);
  const body = h("div", { class: "cw-body" }, wait);
  const root = h("div", { class: "comfyroot", role: "dialog", "aria-label": "Dusk Comfy", "aria-hidden": "true" },
    h("div", { class: "cw-win" },
      h("div", { class: "cw-head" }, h("b", {}, "Dusk Comfy"), h("small", { class: "mu" }, "로컬 ComfyUI 에셋 생성 · soya님 Comfy공방 개조판"), h("span", { class: "grow" }),
        I("redo", "화면 새로고침", () => { if (P.frame) { P.loaded = false; P.frame.src = P.url; paintWait("화면을 다시 불러오는 중이에요…"); } }), I("x", "닫기", () => closeComfyUi())),
      body));
  document.body.append(root);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && isComfyOpen() && (e.target === document.body || e.target.closest?.(".comfyroot,.stabs"))) closeComfyUi(); }, true);
  P = { root, body, wait, say, log, frame: null, loaded: false, url: "", polling: null };
  return P;
}
function paintWait(t) { const p = panel(); p.say.textContent = t; p.wait.hidden = !!(p.frame && p.loaded); if (p.frame) p.frame.classList.toggle("ready", p.loaded); }
// 서버가 켜져 있을 때 iframe을 (숨긴 채) 만든다. 이미 있으면 그대로
export function preloadComfy(url) {
  const p = panel(); if (p.frame && p.url === url) return p.frame;
  p.frame?.remove(); p.url = url; p.loaded = false;
  p.frame = h("iframe", { src: url, title: "Dusk Comfy 화면" });
  p.frame.addEventListener("load", () => { p.loaded = true; paintWait(""); });
  p.body.append(p.frame); paintWait("화면을 불러오는 중이에요…");
  return p.frame;
}
export const isComfyOpen = () => !!P?.root.classList.contains("open");
export function closeComfyUi() {
  if (!P) return; P.root.classList.remove("open"); P.root.setAttribute("aria-hidden", "true"); document.body.classList.remove("comfyopen");
  if (!document.body.classList.contains("sd")) document.body.classList.remove("drawer");
  P.root.dispatchEvent(new Event("comfyclose"));
}
// 준비될 때까지 기다렸다가 iframe을 미리 만든다. onState(st): 탭 표시용
export function warmComfy(onState) {
  const p = panel(); if (p.polling) return p.polling;
  p.polling = (async () => {
    try {
      for (let t = 0; ; t++) {
        const st = await win().status(); onState?.(st);
        if (!st.installed) return st;
        if (st.running) { preloadComfy(st.ui); return st; }
        if (!st.starting) { if (isComfyOpen()) paintWait("Dusk Comfy가 꺼져 있어요. 아래 로그를 확인하거나 설정 › 로컬 그림에서 실행해 주세요."); return st; }
        if (isComfyOpen()) { paintWait(st.mode === "full" ? "Dusk Comfy를 준비하는 중이에요(패키지·모델 확인). 처음엔 오래 걸려요…" : "Dusk Comfy를 켜는 중이에요…"); p.log.textContent = (await win().tail(12)) || ""; }
        await new Promise((r) => setTimeout(r, t < 20 ? 400 : 1500));
      }
    } finally { p.polling = null; }
  })();
  return p.polling;
}
// 패널을 바로 연다. 서버가 아직이면 안에 진행 상태를 보여 주고, 켜지면 iframe으로 바꾼다
export async function openComfyUi(onState) {
  const p = panel();
  document.body.classList.add("drawer", "comfyopen"); p.root.classList.add("open"); p.root.setAttribute("aria-hidden", "false");
  if (p.frame && p.loaded) {
    // 미리 불러 둔 화면을 그대로 보여 주고, 서버가 그새 꺼졌는지는 뒤에서만 확인
    win().status().then((st) => { onState?.(st); if (!st.running) { p.frame.remove(); p.frame = null; p.loaded = false; paintWait("Dusk Comfy가 꺼졌어요. 다시 켜는 중이에요…"); return win().start().then(() => warmComfy(onState)); } }).catch(() => {});
    return;
  }
  paintWait(p.frame ? "화면을 불러오는 중이에요…" : "Dusk Comfy를 켜는 중이에요…");
  const st = await win().status(); onState?.(st);
  if (!st.installed) { closeComfyUi(); throw new Error("Dusk Comfy가 설치돼 있지 않아요. 설정 › 로컬 그림에서 설치해 주세요."); }
  if (st.running) { preloadComfy(st.ui); return; }
  if (!st.starting) await win().start();
  return warmComfy(onState);
}

// 설치 위치 바꾸기: 고른 폴더를 검사해 경고를 보여 주고, 지금 설치를 옮길지·새로 설치할지 묻는다
let logHooked = false; const hookLog = () => { if (logHooked) return; logHooked = true; win().onLog?.((m) => toast(m)); };   // 설치·옮기기 진행 알림(한 번만 연결)
const GB = (n) => (n / 1024 ** 3).toFixed(1) + "GB";
async function changeDir(s, toDefault) {
  const c = toDefault ? await win().checkDir(s.defaultDir) : await win().pickDir(); if (!c) return;
  if (!c.ok) throw new Error(c.error);
  if (c.dir === s.dir) { toast("지금 쓰는 위치와 같아요."); return; }
  const lines = [`새 위치: ${c.dir}`, c.free != null ? `남은 자리: ${GB(c.free)}` + (c.size ? ` · 옮길 크기: ${GB(c.size)}` : "") : null, ...c.warns.map((w) => "⚠ " + w),
    c.exists ? "그 폴더에 이미 Dusk Comfy가 있어요. 그걸 그대로 써요(모델·설정 포함)." : c.installed ? "‘옮기기’는 모델·설정·만든 그림까지 통째로 옮기고, Python 환경만 다음 실행 때 다시 만들어요(몇 분)." : "",
    s.running || s.starting ? "바꾸는 동안 Dusk Comfy를 잠깐 껐다가 다시 켜요." : ""].filter(Boolean).join("\n");
  const how = await box("Dusk Comfy 설치 위치", lines, c.exists ? [["그 설치 쓰기", "use"], ["취소", null]] : c.installed ? [["옮기기", "move"], ["새로 설치(지금 폴더는 그대로)", "fresh"], ["취소", null]] : [["여기로 정하기", "fresh"], ["취소", null]]);
  if (!how) return;
  hookLog();
  const r = await win().setDir(toDefault ? null : c.dir, how);
  toast(r.moved ? `옮겼어요: ${r.dir}` : `설치 위치를 바꿨어요: ${r.dir}` + (how === "fresh" && c.installed ? " · 예전 폴더는 그대로 남아 있어요(필요 없으면 지워도 돼요)." : ""), { ms: 7000 });
}
export function comfyPane() {
  const box = h("div");
  const paint = async () => {
    let s; try { s = await comfyStatus(); } catch (e) { box.replaceChildren(h("p", { class: "mu" }, String(e.message))); return; }
    const log = h("pre", { class: "cw-log" });
    const refreshLog = async () => { log.textContent = (await globalThis.duskComfy.tail(40)) || "(아직 로그가 없어요)"; };
    const act = (label, fn, cls = "") => B(label, async (ev) => { const b = ev?.currentTarget; if (b) b.disabled = true; try { await fn(); } catch (e) { fail(e); } finally { if (b) b.disabled = false; paint(); } }, cls);
    box.replaceChildren(
      h("section", { class: "sp-card" }, h("h4", {}, "로컬 그림 (Dusk Comfy)"),
        h("p", { class: "mu small" }, "ComfyUI로 이 컴퓨터에서 에셋 그림을 만들어요. soya님의 Comfy공방을 개조해 앱 안에 넣었어요(AGPL-3.0). 이 컴퓨터 안에서만 열려요. 처음 실행은 Python·ComfyUI·모델(수 GB)을 받느라 오래 걸리고, Git이 있어야 해요(macOS: xcode-select --install)."),
        h("p", {}, "상태: ", h("b", {}, s.running ? "켜짐" : s.installed ? "설치됨 · 꺼짐" : "설치 안 됨"), h("small", { class: "mu" }, "  " + s.url)),
        h("p", { class: "mu small" }, "설치 위치: " + s.dir + (s.dev ? " (소스에서 실행 중이라 저장소 폴더를 그대로 써요)" : s.custom ? " (직접 고른 폴더)" : " (기본)")),
        s.fixed || !globalThis.duskComfy.pickDir ? null : h("div", { class: "row tight" },
          act("위치 바꾸기…", () => changeDir(s), "flat small"),
          s.custom ? act("기본 위치로", () => changeDir(s, true), "flat small") : null),
        h("p", { class: "mu small" }, "앱이 뒤에서 켜고 끄며, 앱을 끄면 같이 꺼져요. 비밀번호 없이 이 컴퓨터(127.0.0.1)에서만 열리고, 화면은 오른쪽 Comfy 탭이나 ‘화면 열기’로 앱 안에 떠요."),
        h("div", { class: "row tight" },
          !s.installed ? act("설치", async () => { hookLog(); await globalThis.duskComfy.install(); toast("설치했어요. 이제 실행해 주세요."); }, "pri") : null,
          s.installed && !s.running ? act("실행", async () => { await globalThis.duskComfy.start(); toast("실행했어요. 처음엔 준비가 오래 걸려요 — 아래 로그를 보세요."); }, "pri") : null,
          s.running ? act("화면 열기", () => { document.querySelector(".setpage .sp-head .i")?.click(); return openComfyUi(); }, "pri") : null,
          s.running || s.starting ? act("끄기", async () => { await globalThis.duskComfy.stop(); toast("껐어요"); }, "flat") : null,
          act("다시 확인", async () => {}, "flat"))),
      s.installed ? h("section", { class: "sp-card" }, h("h4", {}, "실행 로그"), log, B("로그 새로고침", refreshLog, "flat")) : null,
      h("section", { class: "sp-card" }, h("h4", {}, "쓰는 법"),
        h("p", { class: "mu small" }, "인물 로어북의 ‘프롬프트·인물 정보’ 탭 › 복장 카드의 ‘로컬로 일괄 생성’을 누르면, 복장마다 기본 씬(ALL-IN-ONE 241개)을 Dusk Comfy에 맡겨요. 그림은 Dusk Comfy의 asset/인물/복장/씬 폴더에 쌓이고, 다 되면 이 봇의 추가 에셋에 ‘인물.복장.씬’ 이름으로 들어가요. 그림체·모델·워크플로우는 Dusk Comfy 화면에서 골라요.")));
    if (s.installed) refreshLog();
  };
  paint();
  return [box];
}
