// 인물 정보 → SDStudio 캐릭터 프롬프트. 외모·복장(삽화용 상세, 없으면 간단히)을 AI(보조 모델)로 영어 태그로 바꿔
// 이 봇의 SDStudio 작업 묶음에서 같은 인물 캐릭터(처음엔 이름으로 찾고, 없으면 새로 만듦)의 '캐릭터 프롬프트'에 넣는다.
import { createSdStudio } from "../../vendor/atelier/src/data/sdstudio.js";
import * as P from "../../vendor/atelier/src/engine/sdstudio/project.js";
import { OUTFIT_PARTS } from "./person.js";
import { readAll } from "./review.js";

const t = (s) => String(s ?? "").trim();
// AI에게 줄 원문(한국어도 됨)
export function sdSource(p) {
  const lines = [];
  if (t(p.gender)) lines.push(`성별: ${t(p.gender)}`);
  if (t(p.age)) lines.push(`나이: ${t(p.age)}`);
  if (t(p.look)) lines.push(`외모: ${t(p.look)}`);
  const o = p.outfit ?? {};
  for (const [k, l] of OUTFIT_PARTS) { const x = o.parts?.[k]; const d = t(x?.d) || t(x?.s); if (d) lines.push(`${l}: ${d}`); }
  if (t(o.acc)) lines.push(`액세서리: ${t(o.acc)}`);
  return lines.join("\n");
}
export const tagMessages = (src) => [
  { role: "system", content: "Convert the character description into NovelAI/Danbooru-style English tags for an image generator. Output ONE line of comma-separated lowercase tags only — no sentences, no explanations, no character name, no quality/style tags. Order: gender/count (1girl, 1boy) → age look → hair → eyes → body → clothing top to bottom → accessories. Keep colors and materials (e.g. white blouse, black pleated skirt)." },
  { role: "user", content: src }
];
export const readTags = (raw) => t(String(raw ?? "").replace(/^```[^\n]*\n?|```$/g, "").split("\n").find((l) => l.includes(",")) ?? raw).replace(/\.$/, "").replace(/\s*,\s*/g, ", ");

let sd = null;
export async function sendToSd({ api, target, name, p }) {
  const src = sdSource(p); if (!src) throw new Error("외모나 복장을 먼저 적어 주세요.");
  const tags = readTags(await readAll(await api.runLLMModel({ messages: tagMessages(src), mode: "submodel" })));
  if (!tags) throw new Error("AI가 태그를 주지 않았어요.");
  sd ??= createSdStudio(api);
  let proj = await sd.loadProject(target), c = P.charOf(proj, p.sdChar ?? "") ?? proj.chars.find((x) => x.name === name), created = !c;
  if (!c) { proj = P.addChar(proj, { name, prompt: tags }); c = proj.chars.at(-1); }
  else proj = P.updateChar(proj, c.id, { prompt: tags });
  p.sdChar = c.id;
  await sd.saveProject(target, proj);
  return { tags, created };
}
