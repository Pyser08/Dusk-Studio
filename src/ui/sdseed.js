// 기본 SDStudio 프리셋 적용: 새 캐릭터는 ALL-IN-ONE 씬으로 시작하고 조각 모음이 작업 묶음에 들어간다.
// 복장별 묶음은 씬의 <에셋봇 프롬프트조각.clothed> 자리를 그 복장 태그로 바꾼다.
import * as P from "../../vendor/atelier/src/engine/sdstudio/project.js";
import { applyTemplate } from "../../vendor/atelier/src/engine/sdstudio/template.js";
import { SD_DEFAULT } from "./sddefault.js";

export const CLOTHED = "<에셋봇 프롬프트조각.clothed>";
export function templateFor(outfitTags = "") {
  const t = String(outfitTags ?? "").trim();
  if (!t) return SD_DEFAULT;
  return { ...SD_DEFAULT, scenes: SD_DEFAULT.scenes.map((s) => ({ ...s, slots: s.slots.map((sl) => sl.map((x) => ({ ...x, prompt: x.prompt.split(CLOTHED).join(t) }))) })) };
}
// → { project, id }
export function addDefaultChar(proj, opts, outfitTags = "") {
  const next = P.addChar(proj, opts), id = next.chars.at(-1).id;
  return { project: applyTemplate(next, [id], templateFor(outfitTags)).project, id };
}
// 그림을 에셋으로 넣을 때 이름: 캐릭터에 커맨드 이름(en)이 있으면 "en.씬", 없으면 씬 이름
export const assetNameFor = (c, sc) => (String(c?.en ?? "").trim() ? `${c.en.trim()}.${sc.name}` : sc.name);
