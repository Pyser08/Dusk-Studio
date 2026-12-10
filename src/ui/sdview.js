// '그림' 보기: NovelAI로 봇·모듈에 쓸 그림(감정 이미지·추가 에셋)을 만든다. 이 앱 화면으로 새로 짰다.
// 그림 만드는 규칙(요청 본문·프롬프트 문법·작업 묶음 구조)은 vendor 아틀리에 엔진(engine/sdstudio/*)을 그대로 쓰고,
// 작업 묶음 저장소도 아틀리에 SD 스튜디오와 같은 곳(pluginStorage dusk.sdstudio.*)이라 예전에 만든 씬·그림이 그대로 보인다.
//   왼쪽: 캐릭터 목록 · 가운데: 고른 캐릭터의 씬 카드(대표 그림·예약 수) · 오른쪽 1/3 패널: 씬/캐릭터/그림 설정 편집
//   위 줄: 예약 합계, 생성/멈춤, 진행
// 원본 SD 스튜디오의 폴더·세트·비교·동시편집·가져오기·백업·Cellar 대신 그리기는 아직 없다(HANDOFF 남은 일).
import { h, B, I, ic, toast, fail, sure, ask } from "./lib.js";
import * as P from "../../vendor/atelier/src/engine/sdstudio/project.js";
import { buildPrompt, buildNegative, combinationCount } from "../../vendor/atelier/src/engine/sdstudio/prompt.js";
import { buildGenerateBody, MODELS, RESOLUTIONS, SAMPLER_KO, QUALITY_KO, UC_KO, ucPresetsFor, withAsset, uniqueAssetName } from "../../vendor/atelier/src/engine/sdstudio/nai.js";
import { createSdStudio } from "../../vendor/atelier/src/data/sdstudio.js";
import { addDefaultChar, assetNameFor } from "./sdseed.js";
import { isStopError } from "../../vendor/atelier/src/engine/aistop.js";
import * as BK from "./sdbulk.js";

const EMOTIONS = [["default", ""], ["smile", "smile"], ["happy", "happy, smile, open mouth"], ["laughing", "laughing, closed eyes"], ["angry", "angry, v-shaped eyebrows"], ["sad", "sad, frown"], ["crying", "crying, tears"], ["surprised", "surprised, open mouth, wide-eyed"], ["shy", "shy, blush, looking away"], ["embarrassed", "embarrassed, blush, sweat"], ["confused", "confused, head tilt"], ["thinking", "thinking, hand on own chin"], ["sleepy", "sleepy, half-closed eyes"], ["smug", "smug, smirk"], ["scared", "scared, trembling"], ["disgusted", "disgusted"], ["determined", "determined, clenched hand"], ["bored", "bored, half-closed eyes"], ["excited", "excited, sparkle"], ["love", "heart-shaped pupils, blush"]];

// 대상(봇·모듈)마다 하나: { key, target, proj, cid, q }
const S = { sd: null, api: null, cur: null, urls: new Map(), loading: null, off: new Set(), find: "" }; // off: '씬 한번에'에서 뺀 캐릭터 id
const targetOf = (env) => (env.kind === "module" ? { kind: "module", id: env.o.id } : { kind: "character", id: env.o.chaId, index: env.index });
const keyOf = (t) => `${t.kind}:${t.id}`;

async function ready(env) {
  S.api = env.api; S.sd ??= createSdStudio(env.api);
  const t = targetOf(env), key = keyOf(t);
  if (S.cur?.key === key) return S.cur;
  if (S.loading?.key === key) return S.loading.p;
  const p = (async () => {
    let proj = await S.sd.loadProject(t);
    if (!proj.chars.length) proj = addDefaultChar(proj, { name: env.o.name || "캐릭터" }).project;
    S.cur = { key, target: t, proj, cid: proj.chars[0]?.id ?? null, q: null };
    return S.cur;
  })().finally(() => { S.loading = null; });
  S.loading = { key, p };
  return p;
}
// 고칠 때마다 저장(저장은 data 층이 한 줄로 모아서 한다)
function set(cur, next, env, redraw = true) { cur.proj = next; S.sd.saveProject(cur.target, next).catch(fail); if (redraw) { env.redraw(); env.resheet(); } }

async function thumb(path) {
  if (S.urls.has(path)) return S.urls.get(path);
  const u = (async () => { const d = await S.api.readImage(path); if (!d) throw new Error("그림을 읽지 못했어요"); return URL.createObjectURL(new Blob([d], { type: "image/png" })); })();
  S.urls.set(path, u); u.catch(() => S.urls.delete(path));
  return u;
}
const img = (path, alt = "") => { const el = h("img", { alt, loading: "lazy", draggable: false }); if (path) thumb(path).then((u) => { el.src = u; }).catch(() => el.classList.add("broken")); return el; };

// ---- 가운데 판 ----
export async function drawSd(env) {
  const cur = await ready(env), { proj } = cur, c = P.charOf(proj, cur.cid) ?? proj.chars[0];
  if (c && cur.cid !== c.id) cur.cid = c.id;
  const sum = P.reserveSummary(proj), q = cur.q;
  const chars = h("nav", { class: "sdl" }, h("b", { class: "mu small" }, "캐릭터"),
    proj.chars.map((x) => h("button", { class: "sdc" + (x.id === cur.cid ? " on" : ""), onclick: () => { cur.cid = x.id; env.redraw(); }, ondblclick: () => env.open("sdchar", x.id), oncontextmenu: (e) => { e.preventDefault(); charMenu(e.currentTarget, cur, x, env); } },
      h("span", { class: "sdcv" }, P.charCover(x) ? img(P.charCover(x)) : ic("user")), h("span", { class: "ell grow" }, x.name), h("small", { class: "mu" }, String(P.imageCount(x))))),
    B("캐릭터 추가", async () => { const n = await ask("캐릭터 이름"); if (!n) return; const { project: next, id } = addDefaultChar(proj, { name: n }); cur.cid = id; set(cur, next, env); }, "flat", "plus"));
  const scenes = c ? c.scenes.map((sc) => {
    const cov = P.coverOf(sc), n = combinationCount(sc.slots);
    return h("div", { class: "sds" + (env.sel === "sdscene:" + sc.id ? " on" : ""), tabindex: 0, onclick: () => env.open("sdscene", sc.id), onkeydown: (e) => { if (e.key === "Enter") env.open("sdscene", sc.id); }, oncontextmenu: (e) => { e.preventDefault(); sceneMenu(e.currentTarget, cur, c, sc, env); } },
      h("div", { class: "sdsi" }, cov ? img(cov, sc.name) : h("span", { class: "mu small" }, "그림 없음"), sc.images.length ? h("span", { class: "sdn" }, String(sc.images.length)) : null),
      h("div", { class: "sdsf" }, h("b", { class: "ell grow", title: sc.name }, sc.name),
        I("x", "예약 하나 빼기", () => set(cur, P.setReserve(cur.proj, c.id, sc.id, sc.reserve - 1), env), sc.reserve ? "" : "hid"),
        h("button", { class: "rsv" + (sc.reserve ? " on" : ""), title: n > 1 ? `예약 1장 = 조합 ${n}장` : "1장 예약", onclick: (e) => { e.stopPropagation(); set(cur, P.setReserve(cur.proj, c.id, sc.id, sc.reserve + 1), env); } }, sc.reserve ? `예약 ${sc.reserve}` : "+ 예약")));
  }) : [];
  const bar = h("div", { class: "mapbar" }, h("b", { class: "ell" }, env.o.name || "이름 없음"), env.viewSw(),
    h("span", { class: "mu small" }, q ? `그리는 중 ${q.done}/${q.total}${q.err ? " · " + q.err : ""}` : sum.jobs ? `예약 ${sum.jobs}장` : "예약 없음"),
    h("span", { class: "grow" }),
    proj.chars.length > 1 ? B("씬 한번에", () => env.open("sdall", "all"), "flat") : null,
    B("그림 설정", () => env.open("sdset", "set"), "flat", "gear"),
    q ? B("멈춤", () => q.ctl.abort(), "flat bad") : B(sum.jobs ? `생성 ${sum.jobs}장` : "생성", () => run(cur, env), sum.jobs ? "pri" : "flat"));
  const main = h("div", { class: "sdm" },
    c ? h("div", { class: "sdh" }, h("b", {}, c.name), h("span", { class: "mu small" }, `씬 ${c.scenes.length}개 · 더블클릭·우클릭으로 캐릭터 설정`), h("span", { class: "grow" }),
      B("씬 추가", async () => { const n = await ask("씬 이름 (감정 이미지 이름이 돼요)"); if (!n) return; set(cur, P.addScene(cur.proj, c.id, { name: P.uniqueSceneName(c, n) }), env); }, "flat", "plus"),
      B("감정 세트", () => addEmotions(cur, c, env), "flat")) : null,
    scenes.length ? h("div", { class: "sdg" }, scenes) : h("p", { class: "mu pad" }, "씬이 없어요. '씬 추가'나 '감정 세트'로 시작해요."));
  env.board.replaceChildren(h("div", { class: "mapwrap" }, bar, h("div", { class: "sdw" }, chars, main)));
}

function addEmotions(cur, c, env) {
  let p = cur.proj; const have = new Set(c.scenes.map((s) => s.name.toLowerCase())); let n = 0;
  for (const [name, prompt] of EMOTIONS) if (!have.has(name)) { p = P.addScene(p, c.id, { name, prompt }); n++; }
  set(cur, p, env); toast(n ? `감정 씬 ${n}개를 넣었어요` : "감정 씬이 이미 다 있어요");
}
function charMenu(a, cur, x, env) { env.menu(a, [{ t: "캐릭터 설정", icon: "edit", on: () => env.open("sdchar", x.id) }, { t: "복제", icon: "copy", on: () => set(cur, P.duplicateChar(cur.proj, x.id), env) }, cur.proj.chars.length > 1 ? { t: "지우기", icon: "trash", bad: true, on: async () => { if (!(await sure(`'${x.name}'과 씬·그림 목록을 지울까요? (봇에 넣은 그림은 남아요)`))) return; const next = P.removeChar(cur.proj, x.id); cur.cid = next.chars[0]?.id; set(cur, next, env); } } : null]); }
function sceneMenu(a, cur, c, sc, env) { env.menu(a, [{ t: "열기", icon: "edit", on: () => env.open("sdscene", sc.id) }, { t: "이 씬만 지금 그리기", on: () => run(cur, env, sc.id) }, { t: "복제", icon: "copy", on: () => set(cur, P.duplicateScene(cur.proj, c.id, sc.id), env) }, "-", { t: "지우기", icon: "trash", bad: true, on: async () => { if (!(await sure(`씬 '${sc.name}'을 지울까요?`))) return; set(cur, P.removeScenes(cur.proj, c.id, [sc.id]), env); } }]); }

// ---- 그리기(예약 차례로) ----
async function run(cur, env, onlySid = null) {
  if (cur.q) return;
  if (!(await S.sd.getToken())) { env.open("sdset", "set"); return toast("그림 설정에서 NovelAI 토큰을 먼저 넣어 주세요", { bad: true }); }
  let jobs = P.planJobs(cur.proj);
  if (onlySid) { const c = P.charOf(cur.proj, cur.cid), sc = c?.scenes.find((s) => s.id === onlySid); jobs = sc ? Array.from({ length: combinationCount(sc.slots) }, (_, k) => ({ cid: c.id, sid: sc.id, combo: k, one: true })) : []; }
  if (!jobs.length) return toast("예약한 씬이 없어요. 씬 카드의 '+ 예약'을 눌러요");
  const q = (cur.q = { ctl: new AbortController(), done: 0, total: jobs.length, err: "" }); env.redraw();
  try {
    for (const [k, job] of jobs.entries()) {
      if (q.ctl.signal.aborted) break;
      const c = P.charOf(cur.proj, job.cid), sc = P.sceneOf(cur.proj, job.cid, job.sid); if (!c || !sc) continue;
      const s = cur.proj.settings, prompt = buildPrompt({ top: s.top, own: P.ownPrompt(cur.proj, c), middle: P.middleFor(sc, job.combo), back: s.back }, cur.proj.pieces), uc = buildNegative(P.negFor(s.neg, sc), cur.proj.pieces), { width, height } = P.sizeFor(s.size, sc);
      const body = buildGenerateBody({ prompt, uc, width, height, seed: P.seedFor(s.seed, k), settings: s.sampling, chars: s.chars.filter((x) => x.on) });
      let data;
      for (let t = 0; ; t++) { try { data = await S.sd.image(body, { signal: q.ctl.signal, label: "sdview" }); break; } catch (e) { if (isStopError(e) || q.ctl.signal.aborted || t >= 2 || /토큰|Anlas/.test(e?.message)) throw e; q.err = `다시 시도 ${t + 1}번째`; env.redraw(); await new Promise((r) => setTimeout(r, 1500 * (t + 1))); } }
      const path = await S.sd.saveAsset(data); q.err = "";
      let next = P.addImage(cur.proj, c.id, sc.id, { path, seed: body.parameters.seed, prompt, w: width, h: height });
      if (!job.one && job.combo === combinationCount(sc.slots) - 1) next = P.setReserve(next, c.id, sc.id, P.sceneOf(next, c.id, sc.id).reserve - 1);
      q.done++; set(cur, next, env);
    }
  } catch (e) { if (!isStopError(e) && !q.ctl.signal.aborted) fail(e); }
  finally { cur.q = null; env.redraw(); env.resheet(); toast(q.done ? `${q.done}장 그렸어요` : "그리지 못했어요"); }
}

// ---- 오른쪽 패널 ----
// p.t: "sdscene"(p.i = 씬 id) | "sdchar"(캐릭터 id) | "sdset"
export function sdTitle(p) { const cur = S.cur; if (!cur) return ""; if (p.t === "sdset") return "그림 설정"; if (p.t === "sdall") return "씬 한번에 관리"; if (p.t === "sdchar") return P.charOf(cur.proj, p.i)?.name ?? ""; const c = P.charOf(cur.proj, cur.cid); return c?.scenes.find((s) => s.id === p.i)?.name ?? ""; }
export function sdSheet(p, env) {
  const cur = S.cur; if (!cur) return null;
  const lab = (t, el, hint) => h("label", { class: "f" }, h("span", {}, t), el, hint ? h("small", { class: "mu" }, hint) : null);
  const area = (v, on, ph = "", rows = 3) => h("textarea", { value: v ?? "", rows, placeholder: ph, spellcheck: false, class: "code", oninput: (e) => on(e.target.value) });
  const inp = (v, on, ph = "", type = "text") => h("input", { type, value: v ?? "", placeholder: ph, spellcheck: false, oninput: (e) => on(type === "number" ? Number(e.target.value) : e.target.value) });
  const choose = (v, opts, on) => h("select", { onchange: (e) => on(e.target.value) }, opts.map(([k, t]) => h("option", { value: k, selected: String(v) === String(k) }, t)));
  const quiet = (next) => set(cur, next, env, false);
  const sec = (t, ...k) => h("section", { class: "opt" }, h("h4", {}, t), ...k);

  if (p.t === "sdset") {
    const s = cur.proj.settings, sm = s.sampling, setS = (patch, re = false) => { set(cur, P.setSettings(cur.proj, patch), env, re); }, setM = (patch, re = false) => setS({ sampling: { ...cur.proj.settings.sampling, ...patch } }, re);
    const tok = h("input", { type: "password", placeholder: "pst-…", "aria-label": "NovelAI 토큰", onchange: (e) => S.sd.setToken(e.target.value).then(() => toast("토큰을 저장했어요")) }); S.sd.getToken().then((t) => { tok.value = t || ""; });
    return [
      sec("NovelAI", lab("토큰", tok, "NovelAI 계정 설정 → Get Persistent API Token. 이 기기에만 저장돼요.")),
      sec("프롬프트", lab("상위 프롬프트", area(s.top, (v) => setS({ top: v }), "모든 그림 앞에 (예: 1girl, masterpiece)"), "'|' 자리에 씬 프롬프트가 들어가요. 없으면 뒤에 붙어요."), lab("하위 프롬프트", area(s.back, (v) => setS({ back: v }), "모든 그림 맨 뒤에")), lab("네거티브", area(s.neg, (v) => setS({ neg: v }), "빼고 싶은 것"))),
      sec("모델·크기", lab("모델", choose(sm.model, MODELS.map((m) => [m.id, m.label]), (v) => setM({ model: v }, true))),
        lab("크기", choose(s.size.mode, [["scene", "씬마다(기본 세로)"], ...Object.entries(RESOLUTIONS).map(([k, r]) => [k, `${r.label} ${r.width}×${r.height}`])], (v) => setS({ size: { ...s.size, mode: v } })), "1024×1024를 넘으면 Anlas가 들어요."),
        h("div", { class: "row" }, lab("스텝", inp(sm.steps, (v) => setM({ steps: v }), "", "number")), lab("CFG", inp(sm.scale, (v) => setM({ scale: v }), "", "number"))),
        lab("샘플러", choose(sm.sampler, Object.entries(SAMPLER_KO), (v) => setM({ sampler: v }))),
        h("div", { class: "row" }, lab("품질 태그", choose(sm.quality, Object.entries(QUALITY_KO), (v) => setM({ quality: v }))), lab("네거티브 프리셋", choose(sm.ucPreset, ucPresetsFor(sm.model).map((k) => [k, UC_KO[k]]), (v) => setM({ ucPreset: v }))))),
      sec("시드", lab("방식", choose(s.seed.mode, [["random", "매번 새로"], ["fixed", "고정"], ["chain", "시작 값에서 이어서"]], (v) => setS({ seed: { ...s.seed, mode: v } }, true))), s.seed.mode !== "random" ? lab("시드 값", inp(s.seed.value, (v) => setS({ seed: { ...cur.proj.settings.seed, value: v } }), "", "number")) : null),
      h("p", { class: "mu small" }, "바이브·레퍼런스·캐릭터별 위치 프롬프트·조각 모음은 아직 이 화면에 없어요. 예전에 정해 둔 값은 그대로 쓰여요.")];
  }
  if (p.t === "sdall") return bulkSheet(cur, env, { lab, area, inp, sec });
  if (p.t === "sdchar") {
    const c = P.charOf(cur.proj, p.i); if (!c) return null;
    return [lab("이름", inp(c.name, (v) => quiet(P.updateChar(cur.proj, c.id, { name: v })))), lab("영문 이름", inp(c.en, (v) => quiet(P.updateChar(cur.proj, c.id, { en: v })), "파일 이름에 써요")),
      lab("캐릭터 프롬프트", area(c.prompt, (v) => quiet(P.updateChar(cur.proj, c.id, { prompt: v })), "외모 태그 (예: silver hair, red eyes, school uniform)", 6), "이 캐릭터의 모든 씬에 들어가요.")];
  }
  // 씬
  const c = P.charOf(cur.proj, cur.cid), sc = c?.scenes.find((s) => s.id === p.i); if (!sc) return null;
  const slots = sc.slots.length ? sc.slots : [[{ prompt: "", on: true }]];
  const slotEls = slots.map((sl, si) => lab(slots.length > 1 ? `조합 ${si + 1}열 (한 줄 = 하나, 열마다 하나씩 골라 섞어요)` : "씬 프롬프트 (여러 줄이면 줄마다 한 장씩)", area(sl.map((x) => x.prompt).join("\n"), (v) => { const next = slots.map((x, j) => (j === si ? v.split("\n").map((t) => ({ prompt: t, on: true })).filter((x, i, a) => x.prompt.trim() || a.length === 1) : x)); quiet(P.setSlots(cur.proj, c.id, sc.id, next)); }, "표정·포즈 (예: smile, waving)", 3)));
  const ims = P.sortedImages(sc);
  const put = (im, slot) => { const name = uniqueAssetName(env.o, slot, assetNameFor(c, sc)); env.change(`'${name}'으로 넣었어요`, () => { env.o[slot] = withAsset(env.o, slot, name, im.path, "png")[slot]; }); quiet(P.markSent(cur.proj, c.id, sc.id, im.path, name)); env.resheet(); };
  const slotsFor = env.kind === "module" ? [["assets", "에셋"]] : [["emotionImages", "감정 이미지"], ["additionalAssets", "추가 에셋"]];
  return [
    lab("씬 이름", inp(sc.name, (v) => quiet(P.updateScene(cur.proj, c.id, sc.id, { name: v }))), env.kind === "module" ? null : "봇에 감정 이미지로 넣으면 이 이름이 돼요."),
    ...slotEls,
    lab("씬 네거티브", area(sc.neg ?? "", (v) => quiet(P.updateScene(cur.proj, c.id, sc.id, { neg: v })), "이 씬에만 더 뺄 것 (예: open mouth, tears)", 2), "그림 설정의 네거티브 뒤에 붙어요."),
    h("div", { class: "row tight" }, B("조합 열 추가", () => set(cur, P.setSlots(cur.proj, c.id, sc.id, [...slots, [{ prompt: "", on: true }]]), env), "flat", "plus"), slots.length > 1 ? B("마지막 열 빼기", () => set(cur, P.setSlots(cur.proj, c.id, sc.id, slots.slice(0, -1)), env), "flat") : null),
    h("div", { class: "row tight sdrow" }, h("span", { class: "mu small" }, `예약 ${sc.reserve}장 · 1장 = 조합 ${combinationCount(sc.slots)}장`), I("x", "예약 하나 빼기", () => set(cur, P.setReserve(cur.proj, c.id, sc.id, sc.reserve - 1), env)), B("+ 예약", () => set(cur, P.setReserve(cur.proj, c.id, sc.id, sc.reserve + 1), env), "flat"), B("지금 그리기", () => run(cur, env, sc.id), "pri")),
    sec(`그림 ${ims.length}장`, ims.length ? h("div", { class: "sdgal" }, ims.map((im) => h("figure", { class: (im.fav ? "fav " : "") + (im.sent ? "sent" : "") },
      h("button", { class: "sdim", title: "크게 보기", onclick: () => big(im.path) }, img(im.path)),
      h("figcaption", {}, h("button", { class: "i" + (im.fav ? " pri" : ""), title: im.fav ? "즐겨찾기 빼기" : "즐겨찾기", "aria-label": "즐겨찾기", onclick: () => set(cur, P.setImage(cur.proj, c.id, sc.id, im.path, { fav: !im.fav }), env) }, im.fav ? "★" : "☆"),
        h("button", { class: "b flat small", onclick: (e) => env.menu(e.currentTarget, [...slotsFor.map(([k, t]) => ({ t: t + "로 넣기", on: () => put(im, k) })), { t: "대표 그림으로", on: () => set(cur, P.updateScene(cur.proj, c.id, sc.id, { cover: im.path }), env) }, "-", { t: "목록에서 지우기", icon: "trash", bad: true, on: () => set(cur, P.removeImages(cur.proj, c.id, sc.id, [im.path]), env) }]) }, im.sent ? `넣음: ${im.sent}` : "넣기…"))))) : h("p", { class: "mu small" }, "아직 그림이 없어요. '+ 예약' 뒤 위의 '생성', 또는 '지금 그리기'."))];
}
// ---- 씬 한번에: 모든(고른) 캐릭터에 씬 추가 · 같은 이름 씬을 모아 예약·이름·프롬프트·지우기 ----
function bulkSheet(cur, env, { lab, area, inp, sec }) {
  const proj = cur.proj, chars = proj.chars, picked = () => chars.filter((c) => !S.off.has(c.id)).map((c) => c.id);
  const cnt = h("small", { class: "mu" }), recount = () => { cnt.textContent = `${picked().length}/${chars.length}명 · 같은 이름 씬이 이미 있는 캐릭터는 건너뛰어요.`; }; recount();
  const go = (next, msg) => { set(cur, next, env); if (msg) toast(msg); };
  const who = h("div", { class: "sdbw" }, chars.map((c) => h("label", { class: "ck" }, h("input", { type: "checkbox", checked: !S.off.has(c.id), onchange: (e) => { e.target.checked ? S.off.delete(c.id) : S.off.add(c.id); recount(); } }), c.name || "(이름 없음)")));
  const nm = { v: "" }, pr = { v: "" }, ng = { v: "" };
  const added = (r, what) => (r.added ? `${what}: ${r.added}개 넣었어요` + (r.skipped ? ` (이미 있어 ${r.skipped}개 건너뜀)` : "") : "고른 캐릭터에 이미 다 있어요");
  const addOne = () => { if (!nm.v.trim()) return toast("씬 이름을 써 주세요", { bad: true }); const cids = picked(); if (!cids.length) return toast("캐릭터를 하나 이상 골라 주세요", { bad: true }); const r = BK.addSceneAll(cur.proj, { name: nm.v, prompt: pr.v, neg: ng.v }, cids); go(r.project, added(r, `‘${nm.v.trim()}’`)); };
  const rows = BK.sceneTable(proj), total = rows.reduce((n, r) => n + r.reserve, 0);
  const row = (r) => h("div", { class: "sdbk" },
    h("div", { class: "sdbk-h" }, h("b", { class: "ell grow", title: r.name }, r.name),
      h("span", { class: "mu small" }, `${r.have}/${chars.length}명`),
      I("x", "모두 예약 하나 빼기", () => go(BK.reserveAll(cur.proj, r.key, { add: -1 })), r.reserve ? "" : "hid"),
      h("button", { class: "rsv" + (r.reserve ? " on" : ""), title: "이 씬이 있는 캐릭터 모두 1장씩 예약", onclick: () => go(BK.reserveAll(cur.proj, r.key, { add: 1 })) }, r.reserve ? `예약 ${r.reserve}` : "+ 모두 예약"),
      I("more", "이 씬 한번에 고치기", (e) => env.menu(e.currentTarget, [
        { t: "이름 모두 바꾸기", icon: "edit", on: async () => { const n = await ask("새 씬 이름 (같은 이름 씬 모두)", r.name); if (n && n.trim()) go(BK.renameAll(cur.proj, r.key, n), `${r.have}개 씬 이름을 바꿨어요`); } },
        r.missing.length ? { t: `빠진 캐릭터에 채우기 (${r.missing.length}명)`, icon: "plus", on: () => { const x = BK.fillMissing(cur.proj, r.key); go(x.project, `${x.added}명에게 ‘${r.name}’을 넣었어요`); } } : null,
        r.have > 1 ? { t: "이 캐릭터의 프롬프트·네거티브를 모두에게", icon: "copy", sub: r.cells.filter((x) => x.sc).map((x) => ({ t: x.c.name || "(이름 없음)", on: () => go(BK.copyPromptAll(cur.proj, r.key, x.c.id), `‘${x.c.name}’의 ‘${r.name}’ 프롬프트·네거티브로 맞췄어요`) })) } : null,
        { t: "네거티브 모두 바꾸기", icon: "edit", on: async () => { const first = r.cells.find((x) => x.sc?.neg)?.sc.neg ?? ""; const n = await ask(`‘${r.name}’ 씬 네거티브 (같은 이름 씬 모두, 비우면 지움)`, first); if (n === undefined || n === null) return; go(BK.setNegAll(cur.proj, r.key, n), n.trim() ? `${r.have}개 씬의 네거티브를 바꿨어요` : `${r.have}개 씬의 네거티브를 지웠어요`); } },
        "-",
        { t: `모두 지우기 (${r.have}개)`, icon: "trash", bad: true, on: async () => { if (!(await sure(`모든 캐릭터에서 씬 ‘${r.name}’ ${r.have}개를 지울까요?${r.images ? ` 그림 목록 ${r.images}장도 빠져요(봇에 넣은 그림은 남아요).` : ""}`))) return; go(BK.removeAll(cur.proj, r.key), `‘${r.name}’ ${r.have}개를 지웠어요`); } }]))),
    r.missing.length ? h("small", { class: "mu" }, "없음: " + r.missing.map((c) => c.name || "(이름 없음)").join(", ")) : null);
  const list = h("div", { class: "sdbl" }), LIMIT = 80;
  const fill = () => { const q = S.find.trim().toLowerCase(), hit = q ? rows.filter((r) => r.key.includes(q)) : rows;
    list.replaceChildren(...(rows.length ? [] : [h("p", { class: "mu small" }, "아직 씬이 없어요.")]), ...(rows.length && !hit.length ? [h("p", { class: "mu small" }, "찾는 씬이 없어요.")] : []), ...hit.slice(0, LIMIT).map(row),
      ...(hit.length > LIMIT ? [h("p", { class: "mu small" }, `${hit.length - LIMIT}가지 더 있어요. 이름으로 찾아 좁혀 보세요.`)] : [])); };
  fill();
  return [
    sec("모든 캐릭터에 씬 추가",
      h("div", { class: "f" }, h("span", {}, "넣을 캐릭터"), who, cnt),
      lab("씬 이름", inp("", (v) => { nm.v = v; }, "예: sleep (감정 이미지 이름이 돼요)")),
      lab("씬 프롬프트", area("", (v) => { pr.v = v; }, "예: sleeping, closed eyes (비워도 돼요)")),
      lab("씬 네거티브", area("", (v) => { ng.v = v; }, "예: open eyes (비워도 돼요)", 2), "그림 설정의 네거티브 뒤에 붙어요."),
      h("div", { class: "row tight" }, B("추가", addOne, "pri", "plus"), B("감정 세트 모두에게", () => { const cids = picked(); if (!cids.length) return toast("캐릭터를 하나 이상 골라 주세요", { bad: true }); const r = BK.addScenesAll(cur.proj, EMOTIONS.map(([name, prompt]) => ({ name, prompt })), cids); go(r.project, added(r, "감정 씬")); }, "flat"))),
    sec(`씬 ${rows.length}가지 한번에 관리`,
      h("div", { class: "row tight sdrow" }, h("span", { class: "mu small grow" }, total ? `같은 이름 씬끼리 묶었어요 · 예약 합계 ${total}장` : "같은 이름 씬끼리 묶었어요(대소문자 무시)."), total ? B("예약 모두 0", () => go(BK.clearReserves(cur.proj), "예약을 모두 비웠어요"), "flat") : null),
      rows.length > 8 ? h("input", { type: "search", value: S.find, placeholder: `씬 이름 찾기 (${rows.length}가지)`, "aria-label": "씬 이름 찾기", oninput: (e) => { S.find = e.target.value; fill(); } }) : null,
      list)];
}
async function big(path) { const u = await thumb(path), d = h("dialog", { class: "sdbig", onclick: () => { d.close(); d.remove(); } }, h("img", { src: u, alt: "" })); document.body.append(d); d.showModal(); }
