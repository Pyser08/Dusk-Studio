// 에셋 이미지 기본 묶음: 지침 로어북(항상 켜짐) + 표시 정규식 + 복장.
// 커맨드는 <img="[인물].[복장].[태그].[태그]"> (복장 이름이 없으면 <img="[인물].[태그].[태그]">). 인물·복장 이름이 바뀌면
// 지침 끝의 자동 글(인물·복장 목록)이 저장할 때 다시 쓰인다. 지침 본문·정규식(테두리 디자인)은 사람이든 AI든 자유롭게 고쳐도 된다.
import { newId } from "../../vendor/atelier/src/engine/util.js";
import { ruledView } from "./map.js";
import { SD_DEFAULT } from "./sddefault.js";

// 기본 씬 이름(지침 본문이 이미 설명하는 것). 이 밖의 이름으로 들어온 에셋은 지침 끝에 "추가 커맨드"로 따로 적는다
const BUILTIN = new Set(SD_DEFAULT.scenes.map((s) => s.name));

export const GUIDE_NAME = "[에셋] 이미지 지침", REGEX_NAME = "에셋 이미지";
const t = (s) => String(s ?? "").trim();

export const GUIDE_TEXT = `## {{char}} Image Asset Guidelines
Use '<img="COMMAND">' before a character's dialogue, based on context.
One image command per response. Ex: '<img="[Character].[Outfit].angry.clear">'
Every COMMAND starts with '[Character].[Outfit].' from the Character Command list below (characters without an outfit name use only '[Character].').

## Emotion Asset COMMAND
Format: '<img="[Character].[Outfit].[Emotion].[Level]">'  (Ex: '<img="[Character].[Outfit].shy.overflowing">')
[Level] - how visible/contained the emotion is:
- .subtle (barely noticeable; the character tries to hide it, but it leaks through)
- .clear (plainly noticeable; the emotion is distinct)
- .overflowing (obvious even from afar; the character cannot hide it or stop it)
[Emotion] Families (all support the three levels):
happy, laugh, shy, angry, sad, surprise, fear, nervous, contempt, smug,
lust, love, pout, evil, tired, confused, thinking, endure, excited,
proud, suspicious, determined, jealous
- endure: suppressing emotion behind a mask (forced smile -> gritting teeth -> breaking down)
- contempt: sneer -> cold disdain, looking down on someone -> physical revulsion
[Single] Commands (no level): cozy

## Interaction Asset COMMAND
Command output when {{user}} and the character engage in physical contact. Emotion is the character's.
Format: '<img="[Character].[Outfit].[Action].[Feeling]">'  (Ex: '<img="[Character].[Outfit].hug.love">')
[Action] {{user}} to character: hug, received headpat, received cheek pinching,
received cheek poking, received cheek sqush
[Action] character to {{user}}: arm hug, holding hands, sleeve grab
[Feeling]: .happy, .love, .shy, .annoyed, .pouting, .tears, .Indifferent
No-suffix commands: kiss, french kiss

## NSFW Asset COMMAND
Command output when {{user}} and the character engage in sexual activity.
Format: '<img="[Character].[Outfit].[Action].[Stage]">'  (Ex: '<img="[Character].[Outfit].cowgirl.hard">')
[Action]: cowgirl, doggystyle, fellatio, fingering, footjob, handholding cowgirl,
handholding missionary, handjob, masturbation, mating press, missionary,
paizuri, standing, upright straddle
[Stage] (Select ONE based on the scene's current progress):
- .imminent (teasing, imminent penetration, starting phase)
- .soft (ongoing act, slow/gentle pace)
- .hard (ongoing act, fast/rough pace)
- .orgasm (the character overwhelmed by pleasure - euphoric, hearts, melting)
- .climax (partner's ejaculation, finishing)
- .after (afterglow, resting)`;

export const REGEX_OUT = `<style>
.image-container {
    width: 100%;
    max-width: 350px;
    aspect-ratio: 1 / 1;
    margin: auto;
    background-size: 140%;
    background-position: center 20%;
    background-repeat: no-repeat;
    border-radius: 20px;
    border: none;
    cursor: pointer;
    transition: all 0.8s ease;
}
.image-container:hover {
    aspect-ratio: 1 / 1.6;
    background-size: cover;
    background-position: center center;
    background-repeat: no-repeat;
    outline: none;
}
</style>
{{#if {{greater_equal::{{chat_index}}::{{? {{lastmessageid}}-5}}}}}}
<div class="image-container" style="background-image: url('{{raw::$1}}');" tabindex="0"></div>
{{/if}}`;
export const assetRegex = () => ({ comment: REGEX_NAME, in: '<img="([^"]+?)">', out: REGEX_OUT, type: "editdisplay", flag: "g", ableFlag: true });

// ---- 복장 ----
export const isOutfitNode = (e) => e?.extentions?.da_kind === "outfit";
export const outfitOfNode = (e) => (e.extentions.da_outfit ??= { name: "", parts: {}, acc: "" });
const hasParts = (o) => !!o && (Object.values(o.parts ?? {}).some((v) => t(v?.s) || t(v?.d)) || !!t(o.acc));
// 커맨드용 이름: 공백·점·따옴표·꺾쇠를 정리(공백은 그대로 둔다 — "received headpat"처럼)
export const cmdName = (s) => t(s).replace(/[."<>]/g, "").replace(/\s+/g, " ");
// 인물의 커맨드 이름: 인물 정보의 영어 이름 → 없으면 로어북 이름
export const personCmd = (e) => cmdName(e.extentions?.da_person?.en) || cmdName(e.comment) || "char";
// 인물이 입는 복장 목록 [{ name, outfit, rid? }]: 인물 노드 안 복장(있으면) + 넣은 복장 노드
export function outfitsOf(lore, e) {
  const p = e.extentions?.da_person ?? {}, out = [];
  if (hasParts(p.outfit) || t(p.outfit?.name)) out.push({ name: cmdName(p.outfit?.name), outfit: p.outfit });
  for (const rid of p.wear ?? []) { const n = (lore ?? []).find((x) => isOutfitNode(x) && x.extentions.da_rid === rid); if (n) out.push({ name: cmdName(outfitOfNode(n).name || n.comment), outfit: outfitOfNode(n), rid }); }
  return out;
}
export function newOutfitNode(lore, name = "새 복장") {
  const e = { key: "", secondkey: "", insertorder: 100, content: "", mode: "normal", alwaysActive: false, selective: false, useRegex: false, comment: name, extentions: { da_kind: "outfit", da_rid: newId(), da_outfit: { name: "", parts: {}, acc: "" } } };
  lore.push(e); return lore.length - 1;
}

// ---- 지침 자동 글 ----
const OPEN = "{{// dusk-assets}}", CLOSE = "{{// /dusk-assets}}";
const BLOCK = /\n*\{\{\/\/ dusk-assets\}\}[\s\S]*?\{\{\/\/ \/dusk-assets\}\}\n*/g;
export const stripAssets = (s) => String(s ?? "").replace(BLOCK, "\n").replace(/^\n+|\n+$/g, "");
// 봇에 실제로 들어 있는 에셋 이름(SDStudio·Dusk Comfy·직접 넣기 어느 쪽이든)에서 인물 커맨드 뒤의 씬 이름을 모은다
const assetNames = (assets) => (assets ?? []).map((a) => t(Array.isArray(a) ? a[0] : a?.name)).filter(Boolean);
export function extraScenes(names, prefixes) {
  const out = new Set();
  for (const n of names) for (const pre of prefixes) if (n.startsWith(pre)) { const rest = n.slice(pre.length); if (rest && !BUILTIN.has(rest) && !prefixes.some((q) => q !== pre && q.startsWith(pre) && n.startsWith(q))) out.add(rest); }
  return [...out].sort();
}
export function commandList(lore, assets) {
  const names = assetNames(assets);
  const people = (lore ?? []).filter((e) => e?.extentions?.da_kind === "person" && e.enabled !== false);
  if (!people.length) return "";
  const lines = people.map((e) => {
    const c = personCmd(e), fits = outfitsOf(lore, e), named = fits.filter((f) => f.name), plain = fits.length === 0 || fits.some((f) => !f.name);
    const forms = [...named.map((f) => `'${c}.${f.name}.'`), ...(plain ? [`'${c}.'`] : [])];
    const extra = extraScenes(names, forms.map((f) => f.slice(1, -1)));
    return `- ${t(e.comment) || c}: ${forms.join(" / ")}${extra.length ? `\n  extra commands (only for this character): ${extra.join(", ")}` : ""}`;
  });
  return `${OPEN}\n## Character Command list (replace '[Character].[Outfit].' with one of these, matching who is shown and what they wear)\n${lines.join("\n")}\n${CLOSE}`;
}
const guideOf = (lore) => (lore ?? []).find((e) => e?.extentions?.da_assetguide);
// 저장할 때: 지침 항목이 있으면 끝의 자동 글을 지금 인물·복장으로 맞춘다. 바뀌었으면 true
export function syncAssets(o, k) {
  const lore = o[k.lore], g = guideOf(lore); if (!g) return false;
  const v = ruledView(g), body = stripAssets(v.content), list = commandList(lore, o.additionalAssets ?? o.assets), next = list ? body + "\n\n" + list : body;
  if (v.content === next) return false;
  v.content = next; return true;
}
// 새 봇 기본: 지침 로어북 + 정규식(이미 있으면 안 넣음)
export function ensureAssetKit(o, k) {
  const lore = (o[k.lore] ??= []), rx = (o[k.regex] ??= []);
  if (!guideOf(lore)) lore.push({ key: "", secondkey: "", insertorder: 900, content: GUIDE_TEXT, mode: "normal", alwaysActive: true, selective: false, useRegex: false, comment: GUIDE_NAME, extentions: { da_assetguide: true } });
  if (!rx.some((r) => r?.comment === REGEX_NAME)) rx.push(assetRegex());
  syncAssets(o, k);
}
