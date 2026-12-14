// 인물 로어북 옆 칸의 '인물 정보' 카드들. 성향 10축은 막대를 끌거나(←→ 키) 직접 움직인다.
import { h } from "./lib.js";
import { AXES, AXIS_LABEL, AXIS_ENDS, FIELDS, OUTFIT_PARTS, ensurePerson, stripBlock, withBlock } from "./person.js";
import { ask, toast, fail } from "./lib.js";
import { peopleAxisBandDescription } from "./axesdef.js";
import { isOutfitNode, outfitOfNode, cmdName } from "./assetkit.js";

export const isPerson = (x) => x?.extentions?.da_kind === "person";
// 프롬프트 칸에는 사람이 쓴 글만 보이고, 저장할 때 자동 글을 붙인다
export const promptView = (x, rv) => ({ get content() { return stripBlock(rv.content); }, set content(t) { rv.content = withBlock(t, x.comment, x.extentions?.da_person); } });

// 성향 막대 하나: axes[a]에 0~100을 넣고(지우기 키면 빼고) onSet()을 부른다. 페르소나 화면도 같이 쓴다
export function axisGauge(axes, a, onSet) {
  const val = () => (Number.isFinite(axes[a]) ? axes[a] : 50);
  const fill = h("i"), dot = h("b"), num = h("small", { class: "pg-n" }), band = h("small", { class: "pg-band mu" });
  const track = h("div", { class: "pg-track", role: "slider", tabIndex: 0, "aria-label": AXIS_LABEL[a], "aria-valuemin": 0, "aria-valuemax": 100 }, h("u"), fill, dot);
  const paint = () => { const v = val(); fill.style.left = Math.min(v, 50) + "%"; fill.style.width = Math.abs(v - 50) + "%"; dot.style.left = v + "%"; num.textContent = Number.isFinite(axes[a]) ? String(v) : "보통"; band.textContent = peopleAxisBandDescription(a, v); track.setAttribute("aria-valuenow", String(v)); track.setAttribute("aria-valuetext", `${v} · ${band.textContent}`); };
  const set = (v) => { axes[a] = Math.max(0, Math.min(100, Math.round(v))); paint(); onSet(); };
  const at = (e) => { const r = track.getBoundingClientRect(); set(((e.clientX - r.left) / r.width) * 100); };
  track.onpointerdown = (e) => { track.setPointerCapture(e.pointerId); track.focus(); at(e); track.onpointermove = at; };
  track.onpointerup = track.onpointercancel = () => { track.onpointermove = null; };
  track.onkeydown = (e) => { const d = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -1, ArrowUp: 1 }[e.key]; if (d) { e.preventDefault(); set(val() + d); } else if (e.key === "Home") set(0); else if (e.key === "End") set(100); else if (e.key === "Delete" || e.key === "Backspace") { delete axes[a]; paint(); onSet(); } };
  paint();
  return h("div", { class: "pgx" }, h("div", { class: "pg-l" }, h("small", { class: "mu" }, AXIS_ENDS[a][0]), h("span", {}, AXIS_LABEL[a], " ", num), h("small", { class: "mu" }, AXIS_ENDS[a][1])), track, band);
}

export function personPanel(x, rv, dirty, opt = {}) {
  const p = ensurePerson(x); p.axes ??= {};
  const sync = () => { (x.extentions ??= {}).da_person = p; rv.content = withBlock(stripBlock(rv.content), x.comment, p); dirty(); opt.onChange?.(); };
  const field = ([k, label, area, hint]) => h("label", { class: "f" }, h("span", {}, label), h(area ? "textarea" : "input", { value: p[k] ?? "", rows: area ? 2 : null, placeholder: hint ?? "", spellcheck: false, "aria-label": label, oninput: (e) => { p[k] = e.target.value; sync(); } }));
  const card = (title, sub, ...k) => h("section", { class: "rp-card" }, h("header", {}, h("b", {}, title), sub ? h("span", { class: "mu small" }, sub) : null), ...k);

  const gauge = (a) => axisGauge(p.axes, a, sync);

  // 옷차림: 부위마다 간단히(AI에게) + 삽화용 상세(그림용). 복장 프리셋으로 저장·갈아입기
  const wrapO = h("div");
  function outfitCard() {
    const o = (p.outfit ??= { parts: {}, acc: "" }); o.parts ??= {}; const pre = (p.outfitPresets ??= []);
    const inp = (obj, k, ph, label) => h("input", { value: obj[k] ?? "", placeholder: ph, spellcheck: false, "aria-label": label, oninput: (e) => { obj[k] = e.target.value; if (!String(obj.s ?? "").trim() && !String(obj.d ?? "").trim() && obj !== o) for (const [pk, v] of Object.entries(o.parts)) if (v === obj) delete o.parts[pk]; sync(); } });
    const row = ([k, l]) => { const v = o.parts[k] ?? {}; const bind = (e) => { o.parts[k] = v; }; const a = inp(v, "s", "간단히 (예: 흰 블라우스)", l + " 간단히"), d = inp(v, "d", "삽화용 상세 (색·소재·모양·상태)", l + " 상세"); a.addEventListener("input", bind, true); d.addEventListener("input", bind, true); return h("div", { class: "of-row" }, h("small", {}, l), a, d); };
    const wear = (x) => { p.outfit = JSON.parse(JSON.stringify(x.outfit)); sync(); paintO(); };
    const body = h("section", { class: "rp-card pg-card" }, h("header", { class: "of-h" }, h("b", {}, "복장"), h("span", { class: "mu small" }, "간단히 적은 것만 AI에게 들어가요. 상세는 삽화용 — ‘SDStudio로 보내기’를 누르면 외모·복장이 영어 태그로 바뀌어 SDStudio 캐릭터 프롬프트에 들어가요"), opt.toSd ? sdBtn() : null, opt.toComfy ? comfyBtn() : null),
      h("label", { class: "f" }, h("span", {}, "복장 이름 (커맨드용, 영어 · 비우면 커맨드에 복장 칸이 빠져요)"), inp(o, "name", "예: casual", "복장 이름")),
      h("div", { class: "of-grid" }, ...OUTFIT_PARTS.map(row), h("div", { class: "of-row" }, h("small", {}, "액세서리"), inp(o, "acc", "예: 은목걸이, 리본 머리끈", "액세서리"))),
      h("div", { class: "rp-line" }, h("span", { class: "mu small" }, "복장 프리셋"), ...pre.map((x, i) => h("span", { class: "of-pre" }, h("button", { type: "button", title: "이 복장으로 갈아입기", onclick: () => wear(x) }, x.name), h("button", { type: "button", class: "x", "aria-label": x.name + " 프리셋 지우기", onclick: () => { pre.splice(i, 1); sync(); paintO(); } }, "×"))),
        h("button", { type: "button", class: "b flat", onclick: async () => { const n = (await ask("복장 프리셋 이름 (예: 교복, 잠옷)"))?.trim(); if (!n) return; pre.push({ name: n.slice(0, 20), outfit: JSON.parse(JSON.stringify(p.outfit)) }); sync(); paintO(); } }, "+ 지금 복장 저장")),
      wearRow());
    return body;
  }
  function sdBtn() { const b = h("button", { type: "button", class: "b flat", onclick: async () => { b.disabled = true; b.textContent = "태그로 바꾸는 중…"; try { const r = await opt.toSd(); dirty(); toast(`SDStudio ${r.created ? "새 캐릭터로" : "캐릭터 프롬프트에"} 넣었어요: ${r.tags.slice(0, 80)}${r.tags.length > 80 ? "…" : ""}`); } catch (e) { fail(e); } finally { b.disabled = false; b.textContent = "SDStudio로 보내기"; } } }, "SDStudio로 보내기"); return b; }
  // 복장 노드 입히기: 지도의 복장 노드를 눌러 넣고 뺀다(이미지 커맨드·SDStudio 복장별 씬에 쓰임)
  function wearRow() {
    const fits = (opt.lore ?? []).filter(isOutfitNode); if (!fits.length) return h("p", { class: "mu small" }, "지도에서 ‘+ 로어북 → 복장’으로 복장 노드를 만들면 여기서 입힐 수 있어요.");
    return h("div", { class: "rp-line" }, h("span", { class: "mu small" }, "복장 노드"), h("div", { class: "sp-chips" }, ...fits.map((n) => { const rid = n.extentions.da_rid, on = (p.wear ?? []).includes(rid);
      return h("button", { type: "button", class: on ? "on" : "", "aria-pressed": String(on), title: cmdName(outfitOfNode(n).name) || "이름 없음", onclick: () => { p.wear = on ? p.wear.filter((r) => r !== rid) : [...(p.wear ?? []), rid]; sync(); paintO(); } }, String(n.comment ?? "").trim() || "복장"); })));
  }
  function comfyBtn() { const n = h("input", { type: "number", min: 1, max: 20, value: 1, class: "cnum", title: "씬(조합)마다 몇 장 그릴까요", "aria-label": "씬마다 장 수" });
    const b = h("button", { type: "button", class: "b flat", title: "복장마다 SD 스튜디오의 씬을 Comfy공방(로컬 ComfyUI)에 맡겨요. 프롬프트·네거티브·시드·크기는 SD 스튜디오 설정을 따라요", onclick: async () => { b.disabled = true; try { const r = await opt.toComfy({ count: Math.max(1, Math.min(20, +n.value || 1)) }); dirty(); toast(`Comfy공방에 ${r.total}장을 맡겼어요${r.capped ? "(너무 많아 앞의 2000장만)" : ""}. 그린 그림은 SD 스튜디오의 씬에 쌓여요. 씬마다 골라서 다 정한 뒤 봇에 넣어요.`); } catch (e) { fail(e); } finally { b.disabled = false; } } }, "로컬로 일괄 생성");
    return h("span", { class: "cbatch" }, b, n, h("small", { class: "mu" }, "장씩")); }
  const paintO = () => wrapO.replaceChildren(outfitCard());

  if (opt.sop) return h("div", { class: "rp person" }, opt.sop, card("신상", null, field(["en", "영어 이름 (이미지 커맨드용)", 0, "예: alice — <img=\"alice.happy.clear\">"])), (paintO(), wrapO), card("{{user}}와의 관계", null, ...FIELDS.rel.map(field)));
  return h("div", { class: "rp person" },
    h("p", { class: "mu small" }, "장기기억 플러그인의 인물 위키 칸이에요. 적은 내용은 프롬프트 끝에 자동으로 붙어 AI에게 들어가요(시험 대화에서 바로 확인돼요). 빈 칸은 넣지 않아요."),
    card("신상", null, field(["en", "영어 이름 (이미지 커맨드용)", 0, "예: alice — <img=\"alice.happy.clear\">"]), ...FIELDS.id.map(field)),
    card("기본 성격", null, ...FIELDS.core.map(field)),
    h("section", { class: "rp-card pg-card" }, h("header", {}, h("b", {}, "성향"), h("span", { class: "mu small" }, "가운데가 보통 · 끝으로 갈수록 뚜렷해요. 끌거나 ←→ 키로 움직여요(지우기 키로 보통). 뚜렷한 성향만 AI에게 들어가요")), h("div", { class: "pg-grid" }, ...AXES.map(gauge))),
    (paintO(), wrapO),
    card("표현 방식", null, ...FIELDS.show.map(field)),
    card("{{user}}와의 관계", null, ...FIELDS.rel.map(field)));
}
