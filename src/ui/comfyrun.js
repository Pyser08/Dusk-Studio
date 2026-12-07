// 인물 → 앱 안 ComfyUI 일괄 생성: SDStudio로 보내기(외모·복장 태그, 복장별 SD 캐릭터와 씬)를 먼저 하고,
// 그 씬들을 ComfyUI 문법으로 바꿔 한 장씩 직접 맡긴다. 한 장이 끝날 때마다 봇의 추가 에셋에 "인물.복장.씬"으로 넣는다.
import * as P from "../../vendor/atelier/src/engine/sdstudio/project.js";
import { sendToSd } from "./sdlink.js";
import { comfyStatus, scenesOf, assetName, planJobs, drawOne, loadOpts } from "./comfylink.js";

// 지금 돌고 있는 일괄 생성(앱 전체에 하나). Comfy 탭이 진행을 보여 주고 취소할 수 있다
export const run = { busy: false, done: 0, total: 0, failed: 0, who: "", last: "", ctl: null, listeners: new Set() };
const emit = () => { for (const f of run.listeners) try { f(run); } catch (e) { console.error(e); } };
export const onRun = (f) => { run.listeners.add(f); return () => run.listeners.delete(f); };
export const cancelRun = () => run.ctl?.abort();

// env: { api, target, name, p, outfits, o, saveAsset(bytes,name)→path, change(msg, fn), progress(text), done(result) }
export async function comfyBatch(env, deps = {}) {
  if (run.busy) throw new Error("이미 그리는 중이에요. Comfy 탭에서 진행을 볼 수 있어요.");
  const s = await (deps.status ?? comfyStatus)();
  if (!s.running) throw new Error("ComfyUI가 켜져 있지 않아요. 설정 › 로컬 그림에서 설치·실행해 주세요.");
  const opts = { ...loadOpts(), ...(deps.opts ?? {}) };
  if (!opts.ckpt) throw new Error("체크포인트를 골라 주세요 (설정 › 로컬 그림)");
  env.progress?.("외모·복장을 태그로 바꾸는 중…");
  const r = await (deps.sendToSd ?? sendToSd)(env);
  const first = P.charOf(r.project, r.fits[0]?.cid);
  const scenes = scenesOf(r.project, first);
  if (!scenes.length) throw new Error("SDStudio 캐릭터에 씬이 없어요.");
  const jobs = planJobs({ character: r.who, appearance: r.look, outfits: r.fits.map((f) => ({ name: f.name, tags: f.outfitTags })), scenes, opts });
  Object.assign(run, { busy: true, done: 0, total: jobs.length, failed: 0, who: r.who, last: "", ctl: new AbortController() }); emit();
  (async () => {
    let added = 0, stopped = false;
    for (const j of jobs) {
      if (run.ctl.signal.aborted) { stopped = true; break; }
      run.last = `${j.outfit} · ${j.scene}`; emit(); env.progress?.(`ComfyUI 생성 ${run.done + 1}/${run.total} · ${run.last}`);
      try {
        const g = await (deps.drawOne ?? drawOne)(j, opts, { signal: run.ctl.signal });
        const name = assetName(r.who, j), path = await env.saveAsset(g.bytes, `${name}.${g.ext}`);
        env.change(null, () => { const list = (env.o.additionalAssets ??= []); const i = list.findIndex((a) => a[0] === name); const item = [name, path, g.ext]; if (i >= 0) list[i] = item; else list.push(item); });
        added++;
      } catch (e) { if (run.ctl.signal.aborted) { stopped = true; break; } run.failed++; console.error(e); run.err = String(e?.message ?? e); }
      run.done++; emit();
    }
    Object.assign(run, { busy: false, ctl: null }); emit();
    env.done?.({ added, failed: run.failed, state: stopped ? "cancelled" : "done" });
  })();
  return { total: jobs.length, who: r.who };
}
