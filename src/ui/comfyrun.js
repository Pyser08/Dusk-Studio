// 인물 → Dusk Comfy 일괄 생성: SDStudio로 보내기(외모·복장 태그, 복장별 SD 캐릭터와 씬)를 먼저 하고,
// 그 씬들을 ComfyUI 문법으로 바꿔 한 번에 맡긴다. 진행을 지켜보다 끝나면 그림을 봇의 추가 에셋에 "인물.복장.씬"으로 넣는다.
import * as P from "../../vendor/atelier/src/engine/sdstudio/project.js";
import { sendToSd } from "./sdlink.js";
import { comfyStatus, startBatch, batchStatus, scenesOf, assetName, fetchImage } from "./comfylink.js";

// env: { api, target, name, p, outfits, o, saveAsset(bytes,name)→path, change(msg, fn), progress(text) }
export async function comfyBatch(env) {
  const s = await comfyStatus();
  if (!s.running) throw new Error("Dusk Comfy가 켜져 있지 않아요. 설정 › 로컬 그림에서 설치·실행해 주세요.");
  env.progress?.("외모·복장을 태그로 바꾸는 중…");
  const r = await sendToSd(env);
  const first = P.charOf(r.project, r.fits[0]?.cid);
  const scenes = scenesOf(r.project, first);
  if (!scenes.length) throw new Error("SDStudio 캐릭터에 씬이 없어요.");
  const b = await startBatch({ character: r.who, appearance: r.look, outfits: r.fits.map((f) => ({ name: f.name, tags: f.outfitTags })), scenes });
  env.p.comfyBatch = { id: b.id, who: r.who, at: Date.now() };
  env.progress?.(`Dusk Comfy에 ${b.total}장을 맡겼어요`);
  watch(b.id, r.who, env);
  return { id: b.id, total: b.total, who: r.who };
}
const live = new Map();
export function watch(id, who, env) {
  if (live.has(id)) return;
  live.set(id, true);
  const tick = async () => {
    let st; try { st = await batchStatus(id); } catch (e) { env.progress?.("Dusk Comfy 응답 없음 — 다시 시도 중"); return setTimeout(tick, 15000); }
    env.progress?.(`Dusk Comfy 생성 ${st.done}/${st.total}${st.state === "running" ? "" : " · " + st.state}`);
    if (st.state === "queued" || st.state === "running") return setTimeout(tick, 5000);
    live.delete(id);
    const ok = (st.items ?? []).filter((j) => j.state === "done" && j.file);
    let n = 0;
    for (const j of ok) {
      try {
        const bytes = await fetchImage(who, j), name = assetName(who, j);
        const path = await env.saveAsset(bytes, name + "." + (j.file.split(".").pop() || "webp"));
        env.change(null, () => { const list = (env.o.additionalAssets ??= []); const i = list.findIndex((a) => a[0] === name); const item = [name, path, j.file.split(".").pop() || "webp"]; if (i >= 0) list[i] = item; else list.push(item); });
        n++;
      } catch (e) { console.error(e); }
    }
    env.done?.({ added: n, failed: (st.items ?? []).filter((j) => j.state === "error").length, state: st.state });
  };
  tick();
}
