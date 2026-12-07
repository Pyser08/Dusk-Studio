// Dusk Comfy 화면: 설정 탭 카드(설치·실행·상태·로그)와 개조판 화면을 이 앱 창 안에 띄우는 겹창.
import { h, B, I, toast, fail } from "./lib.js";
import { comfyStatus } from "./comfylink.js";

// 개조판 화면(127.0.0.1)을 창 안에 크게
export async function openComfyUi() {
  const s = await comfyStatus();
  if (!s.running) throw new Error("Dusk Comfy가 켜져 있지 않아요. 설정 › 로컬 그림에서 실행해 주세요.");
  document.querySelector(".comfywin")?.remove();
  const close = () => { w.remove(); removeEventListener("keydown", esc, true); };
  const esc = (e) => { if (e.key === "Escape" && e.target === document.body) close(); };
  const w = h("div", { class: "comfywin", role: "dialog", "aria-label": "Dusk Comfy" },
    h("div", { class: "cw-head" }, h("b", {}, "Dusk Comfy"), h("small", { class: "mu" }, "로컬 ComfyUI 에셋 생성 · soya님 Comfy공방 개조판 (CC BY-NC-SA 4.0)"), h("span", { class: "grow" }), I("x", "닫기", close)),
    h("iframe", { src: s.ui, title: "Dusk Comfy 화면" }));
  document.body.append(w); addEventListener("keydown", esc, true);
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
        h("p", { class: "mu small" }, "ComfyUI로 이 컴퓨터에서 에셋 그림을 만들어요. soya님의 Comfy공방을 개조한 별도 프로그램(CC BY-NC-SA 4.0, 비상업)이라 따로 설치되고, 이 앱과는 이 컴퓨터 안 주소로만 이야기해요. 처음 실행은 Python·ComfyUI·모델(수 GB)을 받느라 오래 걸려요."),
        h("p", {}, "상태: ", h("b", {}, s.running ? "켜짐" : s.installed ? "설치됨 · 꺼짐" : "설치 안 됨"), h("small", { class: "mu" }, "  " + s.url)),
        h("p", { class: "mu small" }, "설치 위치: " + s.dir + (s.dev ? " (소스에서 실행 중이라 저장소 폴더를 그대로 써요)" : "")),
        h("p", { class: "mu small" }, "앱이 뒤에서 켜고 끄며, 앱을 끄면 같이 꺼져요. 비밀번호 없이 이 컴퓨터(127.0.0.1)에서만 열리고, 화면은 오른쪽 Comfy 탭이나 ‘화면 열기’로 앱 안에 떠요."),
        !s.git && !s.installed ? h("p", { class: "mu small" }, s.platform === "darwin" ? "Git이 필요해요: 터미널에서 xcode-select --install" : "Git이 필요해요: https://git-scm.com") : null,
        h("div", { class: "row tight" },
          !s.installed ? act("설치", async () => { globalThis.duskComfy.onLog((m) => toast(m)); await globalThis.duskComfy.install(); toast("설치했어요. 이제 실행해 주세요."); }, "pri") : null,
          s.installed && !s.running ? act("실행", async () => { await globalThis.duskComfy.start(); toast("실행했어요. 처음엔 준비가 오래 걸려요 — 아래 로그를 보세요."); }, "pri") : null,
          s.running ? act("화면 열기", () => openComfyUi(), "pri") : null,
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
