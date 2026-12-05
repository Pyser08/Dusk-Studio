// 인물 정보 → SDStudio 캐릭터 프롬프트. 외모·복장(삽화용 상세, 없으면 간단히)을 AI(보조 모델)로 영어 태그로 바꿔
// 이 봇의 SDStudio 작업 묶음에서 같은 인물 캐릭터(처음엔 이름으로 찾고, 없으면 새로 만듦)의 '캐릭터 프롬프트'에 넣는다.
import { createSdStudio } from "../../vendor/atelier/src/data/sdstudio.js";
import * as P from "../../vendor/atelier/src/engine/sdstudio/project.js";
import { OUTFIT_PARTS } from "./person.js";
import { readAll } from "./review.js";
import { addDefaultChar } from "./sdseed.js";
import { cmdName } from "./assetkit.js";

const t = (s) => String(s ?? "").trim();
// AI에게 줄 원문(한국어도 됨). 외모와 복장을 따로 만든다(복장마다 씬 묶음이 따로라서)
export function lookSource(p) {
  const lines = [];
  if (t(p.gender)) lines.push(`성별: ${t(p.gender)}`);
  if (t(p.age)) lines.push(`나이: ${t(p.age)}`);
  if (t(p.look)) lines.push(`외모: ${t(p.look)}`);
  return lines.join("\n");
}
export function outfitSource(o) {
  const lines = [];
  for (const [k, l] of OUTFIT_PARTS) { const x = o?.parts?.[k]; const d = t(x?.d) || t(x?.s); if (d) lines.push(`${l}: ${d}`); }
  if (t(o?.acc)) lines.push(`액세서리: ${t(o.acc)}`);
  return lines.join("\n");
}
export const sdSource = (p) => [lookSource(p), outfitSource(p.outfit)].filter(Boolean).join("\n");
export const tagMessages = (src) => [
  { role: "system", content: "Convert the character description into NovelAI/Danbooru-style English tags for an image generator. Output ONE line of comma-separated lowercase tags only — no sentences, no explanations, no character name, no quality/style tags. Order: gender/count (1girl, 1boy) → age look → hair → eyes → body → clothing top to bottom → accessories. Keep colors and materials (e.g. white blouse, black pleated skirt)." },
  { role: "user", content: src }
];
export const readTags = (raw) => t(String(raw ?? "").replace(/^```[^\n]*\n?|```$/g, "").split("\n").find((l) => l.includes(",")) ?? raw).replace(/\.$/, "").replace(/\s*,\s*/g, ", ");

let sd = null;
// 인물 → SDStudio: 캐릭터 프롬프트 = 외모 태그. 복장마다 SD 캐릭터 하나(이름 "인물 · 복장", 커맨드 이름 en = "인물.복장")를 두고
// 처음 만들 때 기본 씬(ALL-IN-ONE)의 <에셋봇 프롬프트조각.clothed>를 그 복장 태그로 바꿔 넣는다. 그림을 에셋으로 넣으면 이름이 "인물.복장.씬"이 된다.
export async function sendToSd({ api, target, name, p, outfits = [] }) {
  const look = lookSource(p), fits = outfits.length ? outfits : [{ name: "", outfit: p.outfit }];
  if (!look && !fits.some((f) => outfitSource(f.outfit))) throw new Error("외모나 복장을 먼저 적어 주세요.");
  const tag = async (src) => (src ? readTags(await readAll(await api.runLLMModel({ messages: tagMessages(src), mode: "submodel" }))) : "");
  const lookTags = await tag(look);
  sd ??= createSdStudio(api);
  let proj = await sd.loadProject(target), made = 0, done = [], detail = [];
  const who = cmdName(p.en) || cmdName(name) || "char";
  const ids = (p.sdChars ??= {}); if (p.sdChar && !ids[""]) ids[""] = p.sdChar;
  for (const f of fits) {
    const key = f.rid ?? (f.name ? "own:" + f.name : ""), outfitTags = await tag(outfitSource(f.outfit));
    const label = f.name ? `${name} · ${f.name}` : name, en = f.name ? `${who}.${f.name}` : who;
    let c = P.charOf(proj, ids[key] ?? "") ?? proj.chars.find((x) => x.name === label);
    if (!c) { const r = addDefaultChar(proj, { name: label, en, prompt: lookTags }, outfitTags); proj = r.project; c = P.charOf(proj, r.id); made++; }
    else proj = P.updateChar(proj, c.id, { prompt: lookTags, en });
    ids[key] = c.id; done.push(label); detail.push({ name: f.name || "default", en, cid: c.id, outfitTags });
  }
  p.sdChar = ids[""] ?? Object.values(ids)[0];
  await sd.saveProject(target, proj);
  return { tags: lookTags || done.join(", "), created: made > 0, chars: done, look: lookTags, fits: detail, who, project: proj };
}
