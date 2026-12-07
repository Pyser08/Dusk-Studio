// 앱 안 ComfyUI 화면: 설정 › 로컬 그림 카드(설치·실행·끄기·모델·그림 설정·로그)와, 오른쪽 Comfy 탭이 여는 진행 창.
// ComfyUI 자체 웹 화면은 쓰지 않는다. 앱이 ComfyUI를 직접 켜고 끄며 그림을 맡긴다.
import { h, B, I, toast, fail } from "./lib.js";
import { comfyStatus, loadOpts, saveOpts, SAMPLERS, SCHEDULERS } from "./comfylink.js";
import { run, onRun, cancelRun } from "./comfyrun.js";
const D = () => globalThis.duskComfy;

function progressCard() {
  const bar = h("i"), txt = h("span"), stop = B("멈추기", () => { cancelRun(); toast("지금 그리는 장까지만 하고 멈춰요"); }, "flat");
  const el = h("section", { class: "sp-card cw-run" }, h("h4", {}, "지금 그리는 것"), h("div", { class: "cw-bar" }, bar), h("p", { class: "small" }, txt), stop);
  const paint = () => { const p = run.total ? Math.round((run.done / run.total) * 100) : 0; bar.style.width = p + "%"; stop.hidden = !run.busy;
    txt.textContent = run.total ? `${run.who} · ${run.done}/${run.total}${run.failed ? ` · 실패 ${run.failed}` : ""}${run.busy ? ` · ${run.last}` : " · 끝"}${run.failed && run.err ? ` (마지막 오류: ${run.err})` : ""}` : "아직 맡긴 일이 없어요. 인물 로어북 › 복장 카드의 ‘로컬로 일괄 생성’으로 시작해요."; };
  const off = onRun(() => { if (!el.isConnected) return off(); paint(); }); paint();
  return el;
}
function optsCard(s) {
  const o = loadOpts(), save = () => { saveOpts(o); };
  const num = (k, label, step = 1, min = 1, max = 4096) => h("label", { class: "f" }, h("span", {}, label), h("input", { type: "number", value: o[k], step, min, max, oninput: (e) => { o[k] = Number(e.target.value); save(); } }));
  const sel = (k, label, list, empty) => h("label", { class: "f" }, h("span", {}, label), h("select", { onchange: (e) => { o[k] = e.target.value; save(); } }, ...(empty ? [h("option", { value: "" }, empty)] : []), ...list.map((v) => h("option", { value: v, selected: o[k] === v }, v))));
  const area = (k, label) => h("label", { class: "f" }, h("span", {}, label), h("textarea", { rows: 2, value: o[k], spellcheck: false, oninput: (e) => { o[k] = e.target.value; save(); } }));
  if (!o.ckpt && s.checkpoints.length) { o.ckpt = s.checkpoints[0]; save(); }
  return h("section", { class: "sp-card" }, h("h4", {}, "그림 설정"),
    s.checkpoints.length ? sel("ckpt", "체크포인트", s.checkpoints) : h("p", { class: "mu small" }, "모델 폴더에 체크포인트(.safetensors)가 없어요. 아래 ‘모델 폴더 열기’로 넣은 뒤 ‘다시 확인’을 눌러 주세요. 애니풍 에셋이면 Illustrious·NoobAI 계열 SDXL 모델이 잘 맞아요."),
    h("div", { class: "row tight" }, B("모델 폴더 열기", () => D().openFolder("ckpt"), "flat"), B("LoRA 폴더 열기", () => D().openFolder("lora"), "flat")),
    h("div", { class: "row tight" }, num("steps", "스텝", 1, 1, 150), num("cfg", "CFG", 0.5, 1, 30), num("width", "기본 너비", 64, 256, 2048), num("height", "기본 높이", 64, 256, 2048)),
    h("div", { class: "row tight" }, sel("sampler", "샘플러", SAMPLERS), sel("scheduler", "스케줄러", SCHEDULERS), sel("lora", "LoRA (선택)", s.loras, "안 씀"), num("loraStrength", "LoRA 세기", 0.05, 0, 2)),
    area("quality", "앞에 붙는 품질 태그"), area("negative", "네거티브"),
    h("p", { class: "mu small" }, "씬마다 크기가 정해져 있으면(세로·가로·정사각) 그 크기로, 아니면 기본 크기로 그려요."));
}
export function comfyPane() {
  const box = h("div");
  const paint = async () => {
    let s; try { s = await comfyStatus(); } catch (e) { box.replaceChildren(h("p", { class: "mu" }, String(e.message))); return; }
    const log = h("pre", { class: "cw-log" });
    const refreshLog = async () => { log.textContent = (await D().tail(40)) || "(아직 로그가 없어요)"; };
    const act = (label, fn, cls = "") => B(label, async (ev) => { const b = ev?.currentTarget; if (b) b.disabled = true; try { await fn(); } catch (e) { fail(e); } finally { if (b) b.disabled = false; paint(); } }, cls);
    const state = s.running ? `켜짐${s.device ? " · " + s.device : ""}` : s.starting ? "켜는 중…" : s.installed ? "설치됨 · 꺼짐" : "설치 안 됨";
    box.replaceChildren(
      h("section", { class: "sp-card" }, h("h4", {}, "로컬 그림 (ComfyUI)"),
        h("p", { class: "mu small" }, `이 컴퓨터에서 ComfyUI ${s.version}로 에셋 그림을 만들어요. 앱이 직접 설치하고 켜고 끄며, 이 컴퓨터 안(127.0.0.1)에서만 이야기해요. 앱을 끄면 같이 꺼져요. 처음 설치는 Python·PyTorch(수 GB)를 받느라 오래 걸려요.`),
        h("p", {}, "상태: ", h("b", {}, state)), h("p", { class: "mu small" }, "설치 위치: " + s.dir),
        !s.git && !s.installed ? h("p", { class: "mu small" }, s.platform === "darwin" ? "Git이 필요해요: 터미널에서 xcode-select --install" : "Git이 필요해요: https://git-scm.com") : null,
        h("div", { class: "row tight" },
          !s.installed ? act("설치", async () => { D().onLog((m) => { log.textContent = (log.textContent + "\n" + m).split("\n").slice(-40).join("\n"); }); box.append(h("section", { class: "sp-card" }, h("h4", {}, "설치 기록"), log)); await D().install(); toast("설치했어요. 체크포인트를 넣고 실행해 주세요."); }, "pri") : null,
          s.installed && !s.running && !s.starting ? act("실행", async () => { await D().start(); toast("켜는 중이에요. 준비되면 상태가 ‘켜짐’으로 바뀌어요."); setTimeout(paint, 4000); }, "pri") : null,
          s.running || s.starting ? act("끄기", async () => { if (run.busy) cancelRun(); await D().stop(); }, "flat") : null,
          act("다시 확인", async () => {}, "flat"))),
      s.installed ? optsCard(s) : null,
      progressCard(),
      s.installed ? h("section", { class: "sp-card" }, h("h4", {}, "실행 로그"), log, B("로그 새로고침", refreshLog, "flat")) : null);
    if (s.installed) refreshLog();
    if (s.starting) setTimeout(() => box.isConnected && paint(), 3000);
  };
  paint();
  return [box];
}
// 오른쪽 Comfy 탭: 앱 안 창(진행·설정). 따로 뜨는 웹 화면은 없다
export async function openComfyUi() {
  document.querySelector(".comfywin")?.remove();
  const close = () => { w.remove(); removeEventListener("keydown", esc, true); };
  const esc = (e) => { if (e.key === "Escape" && !e.target.closest?.("input,textarea,select")) close(); };
  const w = h("div", { class: "comfywin", role: "dialog", "aria-label": "로컬 그림" },
    h("div", { class: "cw-head" }, h("b", {}, "로컬 그림"), h("small", { class: "mu" }, "앱 안 ComfyUI"), h("span", { class: "grow" }), I("x", "닫기", close)),
    h("div", { class: "cw-body" }, ...comfyPane()));
  document.body.append(w); addEventListener("keydown", esc, true);
}
