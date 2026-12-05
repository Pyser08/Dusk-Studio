// 복장 노드 옆 패널: 커맨드용 복장 이름 + 부위별 옷(간단히·삽화용 상세) + 입는 인물. AI 프롬프트에는 들어가지 않고,
// 인물에 넣으면 이미지 커맨드(<img="인물.복장.…">)와 SDStudio 복장별 씬 묶음에 쓰인다.
import { h } from "./lib.js";
import { OUTFIT_PARTS, ensurePerson } from "./person.js";
import { outfitOfNode, cmdName } from "./assetkit.js";

export function outfitSheet(x, lore, dirty) {
  const o = outfitOfNode(x); o.parts ??= {};
  const rid = x.extentions.da_rid;
  const inp = (obj, k, ph, label, after) => h("input", { value: obj[k] ?? "", placeholder: ph, spellcheck: false, "aria-label": label, oninput: (e) => { obj[k] = e.target.value; after?.(); dirty(); } });
  const part = ([k, l]) => { const v = (o.parts[k] ??= {}); return h("div", { class: "of-row" }, h("small", {}, l), inp(v, "s", "간단히 (예: 흰 블라우스)", l + " 간단히"), inp(v, "d", "삽화용 상세 (색·소재·모양)", l + " 상세")); };
  const prev = h("small", { class: "mu" });
  const paint = () => { const n = cmdName(o.name); prev.textContent = n ? `커맨드 예: <img="인물.${n}.happy.clear">` : "이름이 없으면 커맨드에 복장 칸이 빠져요: <img=\"인물.happy.clear\">"; };
  paint();
  const people = (lore ?? []).filter((e) => e?.extentions?.da_kind === "person");
  const chip = (e) => { const p = ensurePerson(e), on = (p.wear ?? []).includes(rid);
    return h("button", { type: "button", class: on ? "on" : "", "aria-pressed": String(on), onclick: (ev) => { p.wear = on ? (p.wear ?? []).filter((r) => r !== rid) : [...(p.wear ?? []), rid]; dirty(); ev.currentTarget.replaceWith(chip(e)); } }, String(e.comment ?? "").trim() || "이름 없는 인물"); };
  return [
    h("p", { class: "mu small" }, "복장 노드예요. AI 프롬프트에는 들어가지 않아요. 인물에게 입히면 이미지 커맨드와 SDStudio 복장별 씬 묶음에 쓰여요."),
    h("label", { class: "f" }, h("span", {}, "복장 이름 (커맨드용, 영어)"), inp(o, "name", "예: school", "복장 이름", paint)), prev,
    h("section", { class: "rp-card pg-card" }, h("header", {}, h("b", {}, "부위별 옷")), h("div", { class: "of-grid" }, ...OUTFIT_PARTS.map(part), h("div", { class: "of-row" }, h("small", {}, "액세서리"), inp(o, "acc", "예: 은목걸이", "액세서리")))),
    h("section", { class: "rp-card" }, h("header", {}, h("b", {}, "입는 인물"), h("span", { class: "mu small" }, "누르면 넣고 빼요")), people.length ? h("div", { class: "sp-chips" }, ...people.map(chip)) : h("p", { class: "mu small" }, "인물 노드가 아직 없어요."))
  ];
}
