// 블럭 흐름 화면(앱 쪽): 왼쪽 팔레트 · 지도 동작(blk:*) · 오른쪽 패널의 블럭·토글 편집.
// 데이터는 blockstore(숨은 로어북 항목), 편집 규칙은 blockedit(순수). 고칠 때는 env.change()로 감싸 되돌리기·저장이 같이 된다.
import { h, B, I, ic, toast, ask, box } from "./lib.js";
import { sizable } from "./sizer.js";
import { PALETTE, GROUP_LABEL, searchPalette, newBlock, attach, newToggle, setAt, getAt, removeAt, moveAt, blockTitle, blockIssues, VAR_OP_TEXT, SET_TEXT } from "./blockedit.js";
import { blocksOf, setBlocks, initBlock, attachToggle, detachToggle } from "./blockstore.js";
import { PACKS, STATUS_DEFAULT, buildStatusPack, statusCfgOf, mergeDefaults, HUD_FROM_STATUS, buildHudPack, CHOICE_DEFAULT, buildChoicePack, setBgPart, bgField, DIRECTOR_DEFAULT, buildDirectorPack, STYLE_DEFAULT, buildStylePack, INV_DEFAULT, buildInventoryPack, QUEST_DEFAULT, buildQuestPack, NPC_DEFAULT, buildNpcPack, LINT_DEFAULT, buildLintPack } from "./packs.js";
import { blockText } from "./blockedit.js";
import { buildBlockLua } from "../../vendor/atelier/src/engine/blockslua.js";
import { newId } from "../../vendor/atelier/src/engine/util.js";
import { WORLDS, canAttach } from "./worlds.js";

const LS = { fold: "dusk.pal.fold", tab: "dusk.pal.tab", recent: "dusk.pal.recent", wfold: "dusk.pal.wfold" };
const ls = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 못 함 */ } } };
const C = 22;
const clone = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x))); // 리스 DB 값은 프록시라 structuredClone이 안 됨

// 블럭 데이터를 고치고 저장 자리에 다시 넣는다
function edit(env, text, fn) { env.change(text, () => { const d = blocksOf(env.o, env.k), data = { blocks: clone(d.blocks), toggles: clone(d.toggles), ui: clone(d.ui ?? {}) }; fn(data); setBlocks(env.o, env.k, data); }); }
const place = (env, key, at, size) => { const v = at ?? env.center?.() ?? { p: "L:flow", x: C, y: 2 * C }; env.lay[key] = { x: Math.max(C, v.x ?? C), y: Math.max(2 * C, v.y ?? 2 * C), w: size.w, h: size.h, p: "L:flow" }; env.fixed([key]); env.saveLayout(); };
const BLK = { w: 13 * C, h: 4 * C }, TGL = { w: 13 * C, h: 2 * C };
let CLIP = null;
const remember = (id) => ls.set(LS.recent, [id, ...ls.get(LS.recent, []).filter((x) => x !== id)].slice(0, 5));

// 팔레트 항목 하나를 쓴다. target: { id } 블럭 위 | { at } 지도 자리 | null(클릭)
export async function usePalette(env, item, target) {
  remember(item.id);
  const d = blocksOf(env.o, env.k), part = item.make({ toggles: d.toggles, tag: null });
  const selId = env.sel?.startsWith("b:") ? env.sel.slice(2) : null;
  // 토글 만들기: 블럭 줄 위에 놓거나, 블럭을 고른 채 누르면 만들고 그 블럭에 붙인다
  if (part.toggle) return makeToggle(env, part.toggle.kind, target?.at, target?.id ?? (!target ? selId : null));
  const onto = target?.id ?? (!target && selId && !part.when ? selId : null);
  if (onto) {
    edit(env, "블럭에 붙였어요", (data) => { const b = data.blocks.find((x) => x.id === onto); if (b) attach(b, part); });
    return env.select("b:" + onto);
  }
  const when = target?.when ? { when: target.when === "tag" ? { t: "tag", name: "" } : { t: target.when } } : null;
  const b = newBlock(part.when ? part : { ...(when ?? { when: { t: "start" } }), ...part }, newId);
  edit(env, "블럭을 만들었어요", (data) => data.blocks.push(b));
  place(env, "b:" + b.id, target?.at, BLK); env.select("b:" + b.id, true);
}
async function makeToggle(env, kind, at, onto) {
  const name = await ask(kind === "select" ? "토글 이름 (예: 난이도)" : "토글 이름 (예: 상태창 보기)"); if (!name?.trim()) return;
  let t;
  edit(env, onto ? "토글을 만들어 블럭에 붙였어요" : "토글을 만들었어요", (data) => { t = newToggle(kind, name.trim(), data.toggles); data.toggles.push(t); if (onto && kind !== "text") attachToggle(data.blocks.find((x) => x.id === onto), t.key, kind === "select" ? "is" : "on", kind === "select" ? "0" : ""); });
  if (onto) return env.select("b:" + onto);
  place(env, "t:" + t.key, at, TGL); env.select("t:" + t.key, true);
}

// 지도 동작 blk:*
export async function blockAct(env, name, a) {
  if (name === "new") { const b = newBlock(a.part, newId); edit(env, "블럭을 만들었어요", (data) => data.blocks.push(b)); place(env, "b:" + b.id, a.at, BLK); return env.select("b:" + b.id, true); }
  if (name === "tnew") return makeToggle(env, a.kind, a.at, a.onto);
  if (name === "field") return edit(env, "", (data) => { const b = data.blocks.find((x) => x.id === a.id); if (!b) return; if (a.path.join(".") === "when.t") b.when = a.value === "tag" ? { t: "tag", name: "" } : { t: a.value }; else if (a.path.at(-1) === "p" && a.value !== "" && !isNaN(Number(a.value))) setAt(b, a.path, Number(a.value)); else setAt(b, a.path, a.value); });
  if (name === "on") return edit(env, "", (data) => { const b = data.blocks.find((x) => x.id === a.id); if (b) b.on = b.on === false; });
  if (name === "dup") { let c; edit(env, "복제했어요", (data) => { const i = data.blocks.findIndex((x) => x.id === a.id); if (i < 0) return; c = { ...clone(data.blocks[i]), id: newId(), name: (data.blocks[i].name || blockTitle(data.blocks[i])) + " 사본" }; data.blocks.splice(i + 1, 0, c); }); if (c) { const v = env.lay["b:" + a.id]; place(env, "b:" + c.id, v ? { x: v.x + C, y: v.y + v.h + C } : null, BLK); } return; }
  if (name === "remove") { const gone = new Set(a.ids); edit(env, gone.size > 1 ? `블럭 ${gone.size}개를 지웠어요` : "블럭을 지웠어요", (data) => { data.blocks = data.blocks.filter((x) => !gone.has(x.id)); for (const b of data.blocks) b.do = b.do.filter((x) => !(x.t === "call" && gone.has(x.id))); }); return env.select(null); }
  if (name === "tattach") { const t = blocksOf(env.o, env.k).toggles.find((x) => x.key === a.key); if (!t) return; if (t.kind === "text") return toast("글 입력 토글은 블럭에 붙일 수 없어요. 블럭의 ‘만약’에서 값을 비교해요");
    let ok = false; edit(env, "", (data) => { ok = attachToggle(data.blocks.find((x) => x.id === a.id), t.key, t.kind === "select" ? "is" : "on", t.kind === "select" ? "0" : ""); });
    toast(!ok ? "이미 붙어 있어요" : t.kind === "select" ? `‘${t.name}’ 토글을 붙였어요. ‘${t.opts?.[0] ?? "첫 항목"}’을 골랐을 때만 해요 (블럭에서 바꿔요)` : `‘${t.name}’ 토글을 붙였어요. 토글이 켜졌을 때만 해요`); return; }
  if (name === "tdetach") return edit(env, "토글을 뗐어요", (data) => { detachToggle(data.blocks.find((x) => x.id === a.id), a.key); });
  if (name === "tremove") { edit(env, "토글을 지웠어요", (data) => { data.toggles = data.toggles.filter((t) => t.key !== a.key); }); return env.select(null); }
  // 복사·붙여넣기: 앱 안 클립보드 + 시스템 클립보드(다른 봇·모듈에도 붙여 넣게). 붙이면 새 id, 같이 복사한 블럭끼리의 '부르기'는 새 id로 이어 준다
  if (name === "copy") { const d = blocksOf(env.o, env.k), list = d.blocks.filter((b) => a.ids.includes(b.id)), keys = new Set(list.flatMap((b) => JSON.stringify(b.if ?? {}).match(/"key":"([^"]+)"/g) ?? []).map((m) => m.slice(7, -1))), payload = { dusk_blocks: 1, blocks: clone(list), toggles: clone(d.toggles.filter((t) => keys.has(t.key))) }; CLIP = payload; try { await navigator.clipboard.writeText(JSON.stringify(payload)); } catch { /* 앱 안 클립보드만 */ } return toast(`블럭 ${list.length}개를 복사했어요`); }
  if (name === "paste") {
    let pl = CLIP; try { const t = await navigator.clipboard.readText(); const j = JSON.parse(t); if (j?.dusk_blocks) pl = j; } catch { /* 시스템 클립보드에 블럭 없음 */ }
    if (!pl?.blocks?.length) return toast("붙여 넣을 블럭이 없어요. 블럭을 고르고 ⌘C(Ctrl+C)로 복사해요");
    const map = new Map(pl.blocks.map((b) => [b.id, newId()])), made = [];
    edit(env, `블럭 ${pl.blocks.length}개를 붙여 넣었어요`, (data) => {
      for (const t of pl.toggles ?? []) if (!data.toggles.some((x) => x.key === t.key)) data.toggles.push(clone(t));
      for (const b0 of pl.blocks) { const b = clone(b0); b.id = map.get(b0.id); for (const x of b.do ?? []) if (x.t === "call" && map.has(x.id)) x.id = map.get(x.id); if (data.blocks.some((y) => (y.name || "") === (b.name || "") && b.name)) b.name += " 사본"; data.blocks.push(b); made.push(b.id); }
    });
    const at = env.center?.() ?? { x: C, y: 2 * C }; made.forEach((id, i) => place(env, "b:" + id, { x: at.x + i * C, y: at.y + i * 5 * C }, BLK)); env.fixed(made.map((id) => "b:" + id)); return env.select("b:" + made[0]);
  }
  if (name === "packedit") return openPack(env, a.pack);
  if (name === "packon") return edit(env, a.on ? "꾸러미를 켰어요" : "꾸러미를 껐어요", (data) => { for (const b of data.blocks) if (b.pack === a.pack) b.on = !!a.on; });
  if (name === "packremove") return removePack(env, a.pack);
  if (name === "lua") { const d = blocksOf(env.o, env.k), code = buildBlockLua(d.blocks, d.toggles) ?? "(켜진 블럭이 없어서 Lua가 없어요)"; return box("블럭 Lua (읽기 전용)", h("pre", { class: "code luav" }, code), [["닫기", null]]); }
}

// ---- 왼쪽 팔레트 ----
export function paletteEl(env) {
  const fold = ls.get(LS.fold, false), d = blocksOf(env.o, env.k);
  if (fold) return h("aside", { class: "bpal folded" }, I("side", "팔레트 펴기", () => { ls.set(LS.fold, false); env.redraw(); }), ...["when", "if", "do", "toggle"].map((g) => h("i", { class: "pg g-" + g, title: GROUP_LABEL[g] })));
  const tab = ls.get(LS.tab, "blocks"), q = env.palQ ?? "";
  const item = (p) => h("button", { class: "pi g-" + p.group, title: `${p.desc}\n예: ${p.ex}`, draggable: false, onpointerdown: (e) => startDrag(env, p, e), onclick: (e) => { if (e.currentTarget.dataset.dragged) return; usePalette(env, p, null); } }, h("i", { class: "pg g-" + p.group }), h("span", { class: "pn" }, p.name), h("small", { class: "pe" }, p.ex));
  const list = searchPalette(q), groups = ["when", "if", "do", "toggle"].map((g) => [g, list.filter((p) => p.group === g)]).filter(([, l]) => l.length);
  const recent = ls.get(LS.recent, []).map((id) => PALETTE.find((p) => p.id === id)).filter(Boolean);
  const search = h("input", { type: "search", class: "bq", placeholder: "찾기 — 체력, 버튼, 확률…", value: q, "aria-label": "블럭 찾기", oninput: (e) => { env.palQ = e.target.value; const pos = e.target.selectionStart; env.redrawPal(); const i = document.querySelector(".bpal .bq"); i?.focus(); i?.setSelectionRange(pos, pos); } });
  return sizable(h("aside", { class: "bpal" },
    h("div", { class: "ph" }, h("b", { title: "블럭 팔레트 (Dusk 기능): 언제·만약·하기를 골라 자동 동작을 짜요. 저장하면 트리거(Lua)로 봇에 들어가요" }, "블럭 팔레트"), h("span", { class: "grow" }), I("side", "팔레트 접기", () => { ls.set(LS.fold, true); env.redraw(); })),
    search,
    h("div", { class: "seg ptabs" }, [["packs", "꾸러미", "여러 블럭을 묶은 완성 기능(상태 태그·상태창 등)"], ["blocks", "블럭", "언제·만약·하기·토글 낱개"], ["worlds", "세계관", "세계관마다 있는 전용 노드(종족·마법 체계·능력…)"]].map(([k, t, tip]) => h("button", { title: tip, class: tab === k ? "on" : "", onclick: () => { ls.set(LS.tab, k); env.redrawPal(); } }, t))),
    tab === "worlds" ? worldTab(env, q) : tab === "packs" ? h("div", { class: "plist" }, PACKS.filter((p) => !q || (p.name + p.desc).includes(q)).map((p) => { const have = d.blocks.some((b) => b.pack === p.id) || d.toggles.some((t) => t.pack === p.id); return h("button", { class: "pk2" + (p.ready ? "" : " soon"), disabled: !p.ready, title: p.desc, onclick: () => openPack(env, p.id) }, h("span", { class: "pn" }, p.name, have ? h("small", { class: "pin" }, " · 깔려 있음") : null, p.ready ? null : h("small", { class: "mu" }, " · 준비 중")), h("small", { class: "pe" }, p.desc)); }), h("p", { class: "mu small ptip" }, "꾸러미 = 여러 블럭을 묶은 완성 기능. 누르면 생길 블럭을 먼저 보여 줘요.")) :
      h("div", { class: "plist" }, groups.length ? groups.map(([g, l]) => h("section", { class: "pgrp" }, h("h4", { class: "g-" + g }, GROUP_LABEL[g]), l.map(item))) : h("p", { class: "mu small" }, "맞는 블럭이 없어요"),
        h("p", { class: "mu small ptip" }, env.sel?.startsWith("b:") ? "고른 블럭이 있어요 — 만약·하기를 누르면 그 블럭에 붙어요." : "누르면 새 블럭, 끌어서 블럭 위에 놓으면 거기에 붙어요.")),
    recent.length ? h("div", { class: "precent" }, h("small", { class: "mu" }, "최근 쓴 것"), recent.map(item)) : null,
    h("small", { class: "mu pfoot" }, `블럭 ${d.blocks.length} · 토글 ${d.toggles.length}`)), { key: "bpal", edge: "right", min: 200, max: 520 });
}
// ---- 세계관 노드 보관함 ----
// 고른 세계관이 위, 나머지는 '다른 세계관' 아래. 누르면 지도 가운데에, 끌면 놓은 자리에 만든다. '인물에 붙음' 노드는 인물 옆에 놓으면 그 인물에게 붙는다.
const BASE_LABEL = { person: ["인물", "person"], setting: ["설정", "lore"], place: ["장소", "place"], system: ["시스템", "system"], "g:aff": ["소속 그룹", "person"], "g:region": ["지역 그룹", "place"] };
function worldTab(env, q) {
  const mine = new Set(env.worlds ?? []), fold = new Set(ls.get(LS.wfold, null) ?? WORLDS.filter((w) => !mine.has(w.id)).map((w) => w.id));
  const hit = (w, t) => !q || (w.name + t.name + t.desc).includes(q);
  const card = (w, t) => { const ref = w.id + "." + t.id, att = canAttach(ref), [bl, bc] = BASE_LABEL[t.base] ?? ["", "lore"];
    return h("button", { class: "pk2 wn", title: t.desc + (att ? "\n인물 노드 옆에 놓으면 그 인물에게 붙어요" : ""), onpointerdown: (e) => startWDrag(env, ref, t.name, e), onclick: (e) => { if (e.currentTarget.dataset.dragged) return; env.mapAct?.("wnode", { ref, at: env.map()?.centerAt?.() }); } },
      h("span", { class: "pn" }, t.name, " ", h("span", { class: "kb kb-" + bc }, bl), att ? h("span", { class: "kb kb-att" }, "인물에 붙음") : null), h("small", { class: "pe" }, t.desc)); };
  const section = (w) => { const ts = w.nodes.filter((t) => hit(w, t)); if (!ts.length) return null; const shut = !q && fold.has(w.id);
    return h("section", { class: "pgrp wgrp" }, h("h4", { class: "wh" }, h("button", { class: "wt", "aria-expanded": String(!shut), onclick: () => { shut ? fold.delete(w.id) : fold.add(w.id); ls.set(LS.wfold, [...fold]); env.redrawPal(); } }, (shut ? "▸ " : "▾ ") + w.name, h("small", { class: "mu" }, ` ${w.axis === "era" ? "시대" : "장르"} · ${w.nodes.length}`)),
      h("button", { class: "wpick" + (mine.has(w.id) ? " on" : ""), title: mine.has(w.id) ? "이 작품의 세계관에서 빼기" : "이 작품의 세계관으로 고르기 (만들기 메뉴 맨 위에 떠요)", onclick: () => env.mapAct?.("worldpick", { id: w.id }) }, mine.has(w.id) ? "✓ 고름" : "고르기")),
      shut ? null : h("div", { class: "wcards" }, ts.map((t) => card(w, t)))); };
  const my = WORLDS.filter((w) => mine.has(w.id)), rest = WORLDS.filter((w) => !mine.has(w.id));
  return h("div", { class: "plist wlist" },
    my.length ? [h("div", { class: "row tight" }, h("small", { class: "mu grow" }, "이 작품의 세계관"), h("button", { class: "b flat small", title: "고른 세계관의 개요·대표 노드를 '세계관' 그룹에 한 번에 깔아요", onclick: () => env.mapAct?.("worldset", { at: env.map()?.centerAt?.() }) }, "세트 깔기")), ...my.map(section)] : h("p", { class: "mu small" }, "세계관 이름 옆 ‘고르기’를 누르면 이 작품의 세계관이 돼요. 고르지 않아도 어느 세계관 노드든 쓸 수 있어요."),
    my.length ? h("small", { class: "mu" }, "다른 세계관") : null, ...rest.map(section),
    h("p", { class: "mu small ptip" }, "누르면 지도 가운데에, 끌면 놓은 자리에 만들어요. ‘인물에 붙음’ 노드는 인물 노드 옆에 놓으면 착 붙어요."));
}
function startWDrag(env, ref, name, e) {
  if (e.button !== 0) return; const btn = e.currentTarget, sx = e.clientX, sy = e.clientY, att = canAttach(ref); let ghost = null; delete btn.dataset.dragged;
  const move = (ev) => { if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return; if (!ghost) { ghost = h("div", { class: "pghost wghost" }, name); document.body.append(ghost); btn.dataset.dragged = "1"; } ghost.style.left = ev.clientX + 12 + "px"; ghost.style.top = ev.clientY + 8 + "px"; if (att) env.map()?.dockHintAt?.(ev.clientX, ev.clientY, true); };
  const up = (ev) => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); if (!ghost) return; ghost.remove(); env.map()?.dockHintAt?.(-1, -1, false); const t = env.map()?.placeAt?.(ev.clientX, ev.clientY); if (t) env.mapAct?.("wnode", { ref, at: t.at, person: att ? t.person : null }); setTimeout(() => delete btn.dataset.dragged, 0); };
  addEventListener("pointermove", move); addEventListener("pointerup", up);
}
function startDrag(env, p, e) {
  if (e.button !== 0) return; const btn = e.currentTarget, sx = e.clientX, sy = e.clientY; let ghost = null;
  delete btn.dataset.dragged;
  const move = (ev) => { if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return; if (!ghost) { ghost = h("div", { class: "pghost g-" + p.group }, p.name); document.body.append(ghost); btn.dataset.dragged = "1"; } ghost.style.left = ev.clientX + 12 + "px"; ghost.style.top = ev.clientY + 8 + "px"; env.map()?.hiliteDrop?.(ev.clientX, ev.clientY); };
  const up = (ev) => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); if (!ghost) return; ghost.remove(); env.map()?.hiliteDrop?.(-1, -1); const t = env.map()?.dropTarget?.(ev.clientX, ev.clientY); if (t) usePalette(env, p, t); setTimeout(() => delete btn.dataset.dragged, 0); };
  addEventListener("pointermove", move); addEventListener("pointerup", up);
}

// ---- 꾸러미 ----
// 미리보기 창: 변수 표를 고치면 생길 블럭 문장이 바로 바뀌고, '넣기'로 깐다. 이미 깔려 있으면 그 설정으로 열고 통째로 바꾼다
// 꾸러미 정의: 표(rows) 또는 칸(form) 편집 → build() 결과 { blocks, toggles, ui?, bg?, defaults? }
const PACK_UI = {
  status: { rows: true, cols: [["name", "태그 이름(변수)", "예: 체력"], ["kind", "종류", [["num", "숫자"], ["text", "글"]]], ["start", "시작값"], ["min", "최소"], ["max", "최대"], ["note", "설명(AI에게)"]], blank: { name: "", kind: "num", start: "0", min: "", max: "", note: "" }, init: (d) => statusCfgOf(d.blocks) ?? STATUS_DEFAULT, build: (c) => buildStatusPack(c), off: (r, k) => r.kind === "text" && (k === "min" || k === "max"), note: "토글 1개(상태 태그 사용, 기본 켬)" },
  hud: { rows: true, cols: [["name", "변수", "예: 체력"], ["label", "보일 이름"], ["icon", "아이콘", "❤️"], ["kind", "모양", [["bar", "막대"], ["num", "숫자"], ["text", "글"]]], ["min", "최소"], ["max", "최대"], ["low", "이보다 낮으면 빨강"]], blank: { name: "", label: "", icon: "", kind: "num", min: "", max: "", low: "" }, init: (d) => d.toggles.find((t) => t.pack === "hud")?.packCfg ?? HUD_FROM_STATUS(statusCfgOf(d.blocks)), build: (c) => buildHudPack(c), off: (r, k) => (r.kind !== "bar" && (k === "min" || k === "max")) || (r.kind === "text" && k === "low"), note: "토글 1개(상태창 보기, 기본 켬) · 백그라운드 임베딩에 상태창 HTML" },
  director: { rows: false, fields: [["low", "평온 기준 (긴장도가 이보다 낮으면 평온)"], ["high", "고조 기준 (이 이상이면 고조)"], ["calm", "평온이 몇 턴 이어지면 사건"], ["hot", "고조가 몇 턴 이어지면 쉬어 가기"], ["event", "사건 지시(AI에게)"], ["rest", "쉬어 가기 지시(AI에게)"]], init: (d) => d.blocks.find((b) => b.pack === "director" && b.packCfg)?.packCfg ?? DIRECTOR_DEFAULT, build: (c) => buildDirectorPack(c), note: "토글 1개(연출 감독, 기본 켬) · 기본 변수 긴장·평온턴·고조턴" },
  style: { rows: false, fields: [["pov", "처음 시점", [["0", "3인칭"], ["1", "1인칭(캐릭터)"], ["2", "2인칭(너)"]]], ["len", "처음 분량", [["0", "짧게"], ["1", "보통"], ["2", "길게"]]], ["memo", "문체 메모(AI에게, 비워도 됨)", "예: 대사는 짧게, 의성어는 쓰지 않는다"], ["tempo", "긴장도로 템포 바꾸기", [["1", "씀 (연출 감독의 긴장도를 봐요)"], ["0", "안 씀"]]], ["low", "템포: 평온 기준"], ["high", "템포: 고조 기준"]], init: (d) => d.blocks.find((b) => b.pack === "style" && b.packCfg)?.packCfg ?? STYLE_DEFAULT, build: (c) => buildStylePack(c), note: "토글 3개(문체 지시·시점·분량 — 사용자가 사이드바에서 바꿔요)" },
  inventory: { rows: true, cols: [["name", "물건 이름", "예: 물약"], ["start", "시작 개수"], ["price", "값(AI에게, 비워도 됨)"]], blank: { name: "", start: "0", price: "" }, init: (d) => d.blocks.find((b) => b.pack === "inventory" && b.packCfg)?.packCfg ?? INV_DEFAULT, build: (c, d) => buildInventoryPack(c, { hasMoneyTag: (d?.blocks ?? []).some((b) => b.pack !== "inventory" && b.when?.t === "tag" && b.when.name === "돈") }), note: "토글 1개(소지품, 기본 켬) · 기본 변수에 개수·돈" },
  quest: { rows: true, cols: [["text", "단계 (할 일, 차례대로)", "예: 숲 입구에서 단서를 찾는다"]], blank: { text: "" }, init: (d) => d.blocks.find((b) => b.pack === "quest" && b.packCfg)?.packCfg ?? QUEST_DEFAULT, build: (c) => buildQuestPack(c), note: "토글 1개(퀘스트, 기본 켬) · 기본 변수 퀘스트=0" },
  npc: { rows: true, cols: [["name", "인물 이름", "예: 레이나"], ["goal", "목표(화면 밖에서 하는 일)", "예: 도둑 길드를 뒤쫓는다"], ["turns", "몇 턴 안 나오면"]], blank: { name: "", goal: "", turns: "3" }, init: (d) => d.blocks.find((b) => b.pack === "npc" && b.packCfg)?.packCfg ?? NPC_DEFAULT, build: (c) => buildNpcPack(c), note: "토글 1개(NPC 화면 밖, 기본 켬) · 기본 변수 부재_이름" },
  lint: { rows: false, fields: [["words", "금지어 (쉼표로)", "예: 갑자기, 순간"], ["me", "내 이름 (대사 대신 쓰기 감지)", "예: 유우"], ["rule", "출력 규칙 매 턴 알려 주기", [["1", "알려 줌"], ["0", "안 함"]]]], init: (d) => d.blocks.find((b) => b.pack === "lint" && b.packCfg)?.packCfg ?? LINT_DEFAULT, build: (c) => buildLintPack(c), note: "토글 1개(출력 검사, 기본 켬) · 변수 검사_금지어·검사_대신쓰기" },
  choice: { rows: false, fields: [["max", "항목 최대 개수 (2~6)"], ["when", "언제 쓰나", [["fork", "갈림길에서만"], ["always", "매 대답"]]], ["note", "항목 쓰는 법(AI에게)"]], init: (d) => d.blocks.find((b) => b.pack === "choice")?.packCfg ?? CHOICE_DEFAULT, build: (c) => buildChoicePack(c), note: "토글 1개(선택지 버튼, 기본 켬) · 화면에서 [선택: …]을 버튼으로 · 버튼 모양 스타일" }
};
// 미리보기 창: 고치면 생길 것이 바로 바뀌고, '넣기'로 깐다. 이미 깔려 있으면 그 설정으로 열고 통째로 바꾼다
export async function openPack(env, id) {
  const U = PACK_UI[id], meta = PACKS.find((p) => p.id === id); if (!U) return;
  const d = blocksOf(env.o, env.k), had = d.blocks.some((b) => b.pack === id) || d.toggles.some((t) => t.pack === id), cfg = clone(U.init(d)), prev = h("div", { class: "packprev" }), err = h("p", { class: "bad small" }), table = h("div", { class: "packrows" });
  const input = (o, k, spec, r) => Array.isArray(spec) ? h("select", { onchange: (e) => { o[k] = e.target.value; paint(); } }, spec.map(([v, t]) => h("option", { value: v, selected: String(o[k]) === v }, t))) : h("input", { value: o[k] ?? "", placeholder: spec ?? "", disabled: r && U.off?.(r, k), oninput: (e) => { o[k] = e.target.value; show(); } });
  const paint = () => {
    if (U.rows) table.replaceChildren(h("div", { class: "pr head", style: `grid-template-columns:repeat(${U.cols.length},minmax(0,1fr)) 28px` }, ...U.cols.map(([, t]) => h("span", {}, t)), h("span")), ...cfg.map((r, i) => h("div", { class: "pr", style: `grid-template-columns:repeat(${U.cols.length},minmax(0,1fr)) 28px` }, ...U.cols.map(([k, , spec]) => input(r, k, spec, r)), I("x", "빼기", () => { cfg.splice(i, 1); paint(); }))), h("div", {}, B("변수 추가", () => { cfg.push(clone(U.blank)); paint(); }, "flat", "plus")));
    else table.replaceChildren(...U.fields.map(([k, t, spec]) => h("label", { class: "f" }, h("span", {}, t), input(cfg, k, spec))));
    show(); };
  const show = () => { try { const P = U.build(cfg, d), ctx = { blocks: P.blocks, toggles: P.toggles }; err.textContent = ""; prev.replaceChildren(h("b", {}, `생길 것: 블럭 ${P.blocks.length}개 · ${U.note}`), ...P.blocks.map((b) => h("div", { class: "pv1" }, h("b", {}, b.name), h("pre", {}, blockText(b, ctx)))), P.defaults && Object.keys(P.defaults).length ? h("small", { class: "mu" }, "기본 변수에 더함(없는 것만): " + Object.entries(P.defaults).map(([k, v]) => `${k}=${v}`).join(", ")) : null, P.bg?.hud ? h("small", { class: "mu" }, "상태창은 넣은 뒤 미리보기 창(오른쪽 아래)·시험 창에서 바로 보여요.") : null); } catch (e) { err.textContent = e.message; prev.replaceChildren(); } };
  paint();
  const ok = await box(`${had ? "꾸러미 고치기" : "꾸러미 넣기"} · ${meta.name}`, h("div", { class: "packdlg" }, h("p", { class: "mu small" }, meta.desc), table, err, prev), [[had ? "바꾸기" : "넣기", () => true], ["취소", false]]);
  if (!ok) return;
  let P; try { P = U.build(cfg, d); } catch (e) { return toast(e.message, { bad: true }); }
  edit(env, `${meta.name} 꾸러미를 ${had ? "바꿨어요" : "넣었어요"}`, (data) => {
    data.blocks = [...data.blocks.filter((b) => b.pack !== id), ...P.blocks];
    const keys = new Set(P.toggles.map((t) => t.key)); data.toggles = [...data.toggles.filter((t) => t.pack !== id && !keys.has(t.key)), ...P.toggles];
    if (P.ui) data.ui = { ...data.ui, ...P.ui };
    if (P.defaults && env.kind !== "module") env.o.defaultVariables = mergeDefaults(env.o.defaultVariables, P.defaults);
    // 모듈엔 기본 변수가 없어서 시작값을 턴 시작 블럭으로 넣는다(맨 앞: 다른 블럭보다 먼저 돈다)
    if (P.defaults && env.kind === "module") { const ib = initBlock(P.defaults, { id: newId(), mark: id, name: "처음 값 넣기", pack: id }); if (ib) data.blocks.unshift(ib); }
    for (const [part, html] of Object.entries(P.bg ?? {})) env.o[bgField(env.kind)] = setBgPart(env.o[bgField(env.kind)], part, html);
  });
  const at = env.center?.() ?? { x: C, y: 2 * C }; P.blocks.forEach((b, i) => place(env, "b:" + b.id, { x: at.x, y: at.y + i * 5 * C }, BLK)); P.toggles.forEach((t, i) => place(env, "t:" + t.key, { x: at.x, y: at.y + (P.blocks.length + i) * 5 * C }, TGL));
  env.fixed([...P.blocks.map((b) => "b:" + b.id), ...P.toggles.map((t) => "t:" + t.key)]); env.select(P.blocks[0] ? "b:" + P.blocks[0].id : "t:" + P.toggles[0].key);
}
export function removePack(env, id) { edit(env, "꾸러미를 지웠어요", (data) => { data.blocks = data.blocks.filter((b) => b.pack !== id); data.toggles = data.toggles.filter((t) => t.pack !== id); if (id === "choice" && data.ui) delete data.ui.choices; for (const part of id === "hud" ? ["hud"] : id === "choice" ? ["choice"] : []) env.o[bgField(env.kind)] = setBgPart(env.o[bgField(env.kind)], part, null); }); env.select(null); }

// ---- 오른쪽 패널 ----
export function blockTitleOf(env, p) { const d = blocksOf(env.o, env.k); if (p.t === "btoggle") return d.toggles.find((t) => t.key === p.i)?.name ?? "토글"; const b = d.blocks.find((x) => x.id === p.i); return b ? blockTitle(b) : ""; }
export function blockSheet(env, p) {
  const d = blocksOf(env.o, env.k);
  const lab = (t, el, hint) => h("label", { class: "f" }, h("span", {}, t), el, hint ? h("small", { class: "mu" }, hint) : null);
  const sec = (t, ...k) => h("section", { class: "opt" }, h("h4", {}, t), ...k);
  const sel = (v, opts, on) => h("select", { onchange: (e) => on(e.target.value) }, opts.map(([k, t]) => h("option", { value: k, selected: String(v ?? "") === String(k) }, t)));
  const inp = (v, on, ph = "", list) => h("input", { value: v ?? "", placeholder: ph, spellcheck: false, list, onchange: (e) => on(e.target.value) });
  if (p.t === "btoggle") {
    const t = d.toggles.find((x) => x.key === p.i); if (!t) return null;
    const set = (k, v) => edit(env, "", (data) => { const x = data.toggles.find((y) => y.key === t.key); if (x) x[k] = v; });
    return [lab("이름", inp(t.name, (v) => set("name", v)), "사이드바에 보이는 이름이에요. 바꿔도 값은 그대로 남아요."), lab("종류", sel(t.kind, [["check", "켜기/끄기"], ["select", "고르기"], ["text", "글 입력"]], (v) => set("kind", v))),
      t.kind === "select" ? lab("항목 (쉼표로)", inp((t.opts ?? []).join(", "), (v) => set("opts", v.split(",").map((x) => x.trim()).filter(Boolean)))) : null,
      t.kind === "check" ? lab("기본값", sel(t.def, [["0", "꺼짐"], ["1", "켜짐"]], (v) => set("def", v)), "사용자가 아직 안 건드렸을 때의 값이에요.") : t.kind === "select" ? lab("기본값", sel(t.def, (t.opts ?? []).map((o, i) => [String(i), o]), (v) => set("def", Number(v)))) : lab("기본값", inp(t.def, (v) => set("def", v))),
      h("p", { class: "mu small" }, `키 ${t.key} · 블럭은 토글을 읽기만 해요.`)];
  }
  const b = d.blocks.find((x) => x.id === p.i); if (!b) return null;
  const up = (text, fn) => edit(env, text, (data) => { const x = data.blocks.find((y) => y.id === b.id); if (x) fn(x); });
  const others = d.blocks.filter((x) => x.id !== b.id), vars = h("datalist", { id: "blk-vars2" }, (env.vars ?? []).map((n) => h("option", { value: n })));
  const rowBtns = (path, n) => h("span", { class: "rb" }, I("back", "위로", () => up("", (x) => moveAt(x, path, -1)), "rot"), I("back", "아래로", () => up("", (x) => moveAt(x, path, 1)), "rot2"), I("x", "지우기", () => up("", (x) => removeAt(x, path))));
  const condRow = (c, path) => {
    const set = (k, v) => up("", (x) => setAt(x, [...path, k], k === "p" && v !== "" && !isNaN(Number(v)) ? Number(v) : v));
    let f = [];
    if (c.t === "var") f = [inp(c.name, (v) => set("name", v), "변수", "blk-vars2"), sel(c.op, Object.entries(VAR_OP_TEXT), (v) => set("op", v)), c.op === "있음" || c.op === "없음" ? null : inp(c.val, (v) => set("val", v), "값")];
    else if (c.t === "prob") f = [inp(c.p, (v) => set("p", v), "50 또는 수식"), h("span", { class: "mu" }, "% 확률")];
    else if (c.t === "out") f = [h("span", { class: "mu" }, "대답에"), inp(c.val, (v) => set("val", v), "말"), sel(c.op, [["포함", "이 있으면"], ["미포함", "이 없으면"]], (v) => set("op", v))];
    else if (c.t === "toggle") { const t = d.toggles.find((x) => x.key === c.key); f = [sel(c.key, [["", "토글 고르기"], ...d.toggles.map((x) => [x.key, x.name])], (v) => set("key", v)), sel(c.op, [["on", "켜져 있으면"], ["off", "꺼져 있으면"], ["is", "값이 ~이면"]], (v) => set("op", v)), c.op === "is" ? (t?.kind === "select" ? sel(c.val, t.opts.map((o, i) => [String(i), o]), (v) => set("val", v)) : inp(c.val, (v) => set("val", v), "값")) : null]; }
    else if (c.t === "group") f = [sel(c.mode, [["any", "하나라도 맞으면(또는)"], ["all", "모두 맞으면(그리고)"]], (v) => set("mode", v)), h("div", { class: "sub-conds" }, (c.list ?? []).map((x, i) => condRow(x, [...path, "list", i])), addCond([...path, "list"]))];
    return h("div", { class: "brow" }, h("div", { class: "bf" }, ...f.filter(Boolean)), rowBtns(path));
  };
  const addCond = (path) => sel("", [["", "+ 조건 추가"], ...PALETTE.filter((x) => x.group === "if").map((x) => [x.id, x.name])], (v) => { const it = PALETTE.find((x) => x.id === v); if (it) up("", (x) => getAt(x, path).push(it.make({ toggles: d.toggles }).if)); });
  const doRow = (a, path) => {
    const set = (k, v) => up("", (x) => setAt(x, [...path, k], (k === "min" || k === "max") ? (v === "" ? undefined : Number(v)) : v));
    let f = [];
    if (a.t === "set") f = [inp(a.name, (v) => set("name", v), "변수", "blk-vars2"), sel(a.op, Object.entries(SET_TEXT).filter(([k]) => k !== "tag" || b.when.t === "tag"), (v) => set("op", v)), a.op === "tag" ? null : inp(a.val, (v) => set("val", v), a.op === "expr" ? "예) HP + rand(1, 6)" : "값"), h("span", { class: "mu small" }, "범위"), inp(a.min, (v) => set("min", v), "최소"), inp(a.max, (v) => set("max", v), "최대")];
    else if (a.t === "prompt") f = [h("textarea", { rows: 3, value: a.text ?? "", placeholder: "AI에게 보낼 한 줄 (예: 부상으로 숨이 가쁨)", onchange: (e) => set("text", e.target.value) })];
    else if (a.t === "hide") f = [h("span", {}, "태그 숨기기"), inp(a.tag, (v) => set("tag", v), b.when.t === "tag" ? `비우면 [${b.when.name || "?"}]` : "태그 이름")];
    else if (a.t === "call") f = [sel(a.id, [["", "블럭 고르기"], ...others.map((x) => [x.id, blockTitle(x)])], (v) => set("id", v)), h("span", {}, "부르기")];
    return h("div", { class: "brow k-do" }, h("div", { class: "bf" }, ...f.filter(Boolean)), rowBtns(path));
  };
  return [vars,
    h("div", { class: "row tight" }, h("label", { class: "ck" }, h("input", { type: "checkbox", checked: b.on !== false, onchange: (e) => up("", (x) => { x.on = e.target.checked; }) }), "켜기")),
    lab("블럭 이름", inp(b.name, (v) => up("", (x) => { x.name = v; }), blockTitle({ ...b, name: "" }))),
    sec("언제", h("div", { class: "brow k-when" }, h("div", { class: "bf" }, sel(b.when.t, [["start", "턴 시작에 (보낼 때마다·다시 생성 때도)"], ["end", "턴 끝에 (대답이 저장된 뒤)"], ["tag", "출력에 태그가 나오면"]], (v) => up("", (x) => { x.when = v === "tag" ? { t: "tag", name: "" } : { t: v }; })), b.when.t === "tag" ? inp(b.when.name, (v) => up("", (x) => { x.when.name = v.replace(/^\[|\]$/g, "").trim(); }), "태그 이름 (예: HP)") : null)),
      b.when.t === "tag" ? h("small", { class: "mu" }, `대답에 [${b.when.name || "HP"}+5] [${b.when.name || "HP"}-3] [${b.when.name || "HP"}:값] 같은 태그가 나올 때마다 돌아요. 수식에서 태그값은 '태그값'으로 써요.`) : null),
    sec("만약", (b.if?.list ?? []).length > 1 ? h("div", { class: "row tight" }, sel(b.if.mode, [["all", "모두 맞으면 (그리고)"], ["any", "하나라도 맞으면 (또는)"]], (v) => up("", (x) => { x.if.mode = v; }))) : null, (b.if?.list ?? []).map((c, i) => condRow(c, ["if", "list", i])), addCond(["if", "list"]), (b.if?.list ?? []).length ? null : h("small", { class: "mu" }, "조건이 없으면 늘 해요.")),
    sec("하기", (b.do ?? []).map((a, i) => doRow(a, ["do", i])), sel("", [["", "+ 하기 추가"], ...PALETTE.filter((x) => x.group === "do").map((x) => [x.id, x.name])], (v) => { const it = PALETTE.find((x) => x.id === v); if (it) up("", (x) => attach(x, it.make({ toggles: d.toggles }))); })),
    h("div", { class: "row tight" }, B("Lua 보기", () => blockAct(env, "lua", {}), "flat"), B("복제", () => blockAct(env, "dup", { id: b.id }), "flat", "copy"), B("지우기", () => blockAct(env, "remove", { ids: [b.id] }), "flat bad", "trash"))];
}

// 지도 위 '고칠 곳 N개'
export function issuesOf(env, known) { const d = blocksOf(env.o, env.k); return blockIssues(d.blocks, d.toggles, known); }
