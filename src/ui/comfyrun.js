// 인물 → Dusk Comfy 일괄 생성: SDStudio로 보내기(외모·복장 태그, 복장별 SD 캐릭터와 씬)를 먼저 하고,
// SD 스튜디오와 같은 규칙으로 그릴 목록을 펼쳐(planComfy) 한 번에 맡긴다. 지켜보기·결과 붙이기·봇에 넣기는 comfyjobs.js.
import { sendToSd } from "./sdlink.js";
import { comfyStatus, startBatch, planComfy } from "./comfylink.js";
import { addComfyJob } from "./comfyjobs.js";

// env: { api, target, name, p, outfits, progress(text) }, opt: { count: 씬마다 몇 장(조합마다), put: 끝나면 봇에 넣기 }
export async function comfyBatch(env, opt = {}) {
  const s = await comfyStatus();
  if (!s.running) throw new Error("Dusk Comfy가 켜져 있지 않아요. 설정 › 로컬 그림에서 설치·실행해 주세요.");
  env.progress?.("외모·복장을 태그로 바꾸는 중…");
  const r = await sendToSd(env);
  const { items, capped } = planComfy(r.project, r.fits, { count: opt.count ?? 1 });
  if (!items.length) throw new Error("SDStudio 캐릭터에 그릴 씬이 없어요.");
  // 외모 태그는 SD 캐릭터 프롬프트로 이미 장마다 들어가니(SD 스튜디오에서 고친 것까지) 외모 프리셋으로 또 보내지 않는다
  const b = await startBatch({ character: r.who, items, meta: { target: env.target } });
  env.p.comfyBatch = { id: b.id, who: r.who, at: Date.now() };
  addComfyJob({ id: b.id, who: r.who, name: env.name, target: env.target, total: b.total, put: opt.put !== false });
  env.progress?.(`Dusk Comfy에 ${b.total}장을 맡겼어요`);
  return { id: b.id, total: b.total, who: r.who, capped };
}
