// 꾸러미: 여러 블럭을 묶은 완성 기능(BLOCKS-PLAN 4절). 넣기 전에 미리보기를 한 번 보여 주고 '넣기'로 깐다.
// 꾸러미가 깐 블럭·토글에는 pack: "<id>"를 붙인다(지도에 표시, 통째로 고치기·지우기). 꾸러미마다 켜고 끄는 토글을 기본으로 넣고 모든 블럭이 그 토글을 조건으로 본다.
import { newId } from "../../vendor/atelier/src/engine/util.js";

export const PACKS = [
  { id: "status", name: "상태 태그", ready: true, desc: "AI 대답의 [체력-10] [돈+50] [장소:시장] 같은 태그를 읽어 변수에 반영하고, 화면에서는 숨겨요. AI에게 태그 쓰는 법과 지금 값을 매 턴 알려 줘요. 다른 꾸러미(상태창·소지품·퀘스트)의 바탕이에요." },
  { id: "hud", name: "상태창", ready: true, desc: "변수를 골라 막대·숫자·아이콘 상태창을 백그라운드 임베딩에 넣어요. 값이 낮으면 빨갛게 바뀌어요. 상태 태그 꾸러미가 있으면 그 변수로 시작해요." },
  { id: "choice", name: "선택지 버튼", ready: true, desc: "AI가 대답 끝에 [선택: A / B / C]를 쓰게 하고, 화면에서 버튼으로 바꿔요. 누르면 그 말이 내 메시지로 들어가고, 보내기를 누르면 AI가 이어서 대답해요." },
  { id: "director", name: "연출 감독", ready: true, desc: "AI가 대답 끝에 긴장도 [긴장:0~100]를 적게 하고, 평온이 몇 턴 이어지면 사건을, 고조가 이어지면 쉬어 가기를 지시해요." },
  { id: "style", name: "문체·시점", ready: true, desc: "시점(1·2·3인칭)·분량을 사이드바 토글로 고르게 하고, 긴장도에 따라 템포 지시를 바꿔요. 문체 메모도 넣을 수 있어요." },
  { id: "inventory", name: "소지품·경제", ready: true, desc: "물건 목록(이름·시작 개수·가격)을 정하면 AI가 [물약-1] [돈-30] 태그로 개수와 돈을 바꿔요. 0개 아래로는 안 내려가요." },
  { id: "quest", name: "퀘스트·목표", ready: true, desc: "단계 목록을 정하면 지금 할 일 한 줄만 AI에게 알려 주고, 이루면 AI가 [퀘스트+1]로 다음 단계로 넘겨요. 끝나면 마무리를 한 번 지시해요." },
  { id: "npc", name: "NPC 화면 밖 행동", ready: true, desc: "인물과 목표를 정하면, 그 인물이 몇 턴 안 나올 때 그동안 목표대로 움직이고 있다고 AI에게 알려 다시 나올 때 드러내게 해요." },
  { id: "lint", name: "출력 검사", ready: true, desc: "AI 대답에 금지어나 '내 이름:'(내 대사 대신 쓰기)가 나오면 다음 턴에 경고하고 횟수를 세요. 출력 규칙도 매 턴 알려 줘요." }
];

export const STATUS_DEFAULT = [
  { name: "체력", kind: "num", start: "100", min: "0", max: "100", note: "0이면 쓰러짐" },
  { name: "돈", kind: "num", start: "0", min: "", max: "", note: "" },
  { name: "장소", kind: "text", start: "", min: "", max: "", note: "지금 있는 곳" }
];
// 태그 이름으로 쓸 수 없는 글자(공백·[]·:=+-)는 _로
export const tagName = (s) => String(s ?? "").trim().replace(/[\s\[\]:=+\-]+/g, "_");
const n = (v) => (String(v ?? "").trim() !== "" && !isNaN(Number(v)) ? Number(v) : undefined);

// vars: [{ name, kind: "num"|"text", start, min, max, note }] → { blocks, toggles, defaults: { 이름: 시작값 } }
export function buildStatusPack(vars, { toggleKey = "dusk_tags", mkId = newId } = {}) {
  const list = vars.map((v) => ({ ...v, name: tagName(v.name) })).filter((v) => v.name);
  if (!list.length) throw new Error("변수를 하나 이상 넣어 주세요");
  const dup = list.find((v, i) => list.findIndex((w) => w.name === v.name) !== i); if (dup) throw new Error(`'${dup.name}'이(가) 두 번 있어요`);
  const on = { t: "toggle", key: toggleKey, op: "on" };
  const desc = (v) => `${v.name}(${v.kind === "text" ? "글" : "숫자"}${v.kind !== "text" && (n(v.min) !== undefined || n(v.max) !== undefined) ? `, ${v.min ?? ""}~${v.max ?? ""}` : ""}${v.note ? ", " + v.note : ""})`;
  const ex = list.slice(0, 3).map((v) => (v.kind === "text" ? `[${v.name}:${v.start || "값"}]` : `[${v.name}-10]`)).join(" ");
  const guide = { id: mkId(), name: "상태 태그 사용법 알려 주기", pack: "status", packCfg: list, on: true, when: { t: "start" }, if: { mode: "all", list: [on] }, do: [{ t: "prompt", text:
    `[상태 태그 규칙] 대답 맨 끝에, 이번 대답에서 바뀐 상태만 태그로 적는다. 숫자는 [이름+숫자] 또는 [이름-숫자], 글은 [이름:값]. 바뀐 것이 없으면 태그를 쓰지 않는다. 태그는 화면에 보이지 않는다.\n쓸 수 있는 태그: ${list.map(desc).join(" · ")}\n지금 상태: ${list.map((v) => `${v.name} {{getvar::${v.name}}}`).join(" · ")}\n예: ${ex}` }] };
  const reads = list.map((v) => {
    const set = { t: "set", name: v.name, op: "tag" }; if (v.kind !== "text") { if (n(v.min) !== undefined) set.min = n(v.min); if (n(v.max) !== undefined) set.max = n(v.max); }
    return { id: mkId(), name: `[${v.name}] 태그 읽기`, pack: "status", on: true, when: { t: "tag", name: v.name }, if: { mode: "all", list: [on] }, do: [set, { t: "hide" }] };
  });
  return { blocks: [guide, ...reads], toggles: [{ key: toggleKey, name: "상태 태그 사용", kind: "check", def: "1", pack: "status" }], defaults: Object.fromEntries(list.filter((v) => String(v.start ?? "") !== "").map((v) => [v.name, String(v.start)])) };
}
// 이미 깔린 꾸러미의 설정(고치기용)
export const statusCfgOf = (blocks) => blocks.find((b) => b.pack === "status" && Array.isArray(b.packCfg))?.packCfg ?? null;
// 기본 변수 줄에 없는 것만 더한다
export function mergeDefaults(text, defaults) {
  const lines = String(text ?? "").split("\n").filter((l, i, a) => l.trim() || i < a.length - 1), has = new Set(lines.map((l) => l.split("=")[0].trim()).filter(Boolean));
  for (const [k, v] of Object.entries(defaults)) if (!has.has(k)) lines.push(`${k}=${v}`);
  return lines.filter((l) => l.trim()).join("\n");
}

// ---- 백그라운드 임베딩 안의 꾸러미 몫: <!-- dusk:id --> … <!-- /dusk:id --> 사이만 고친다(작성자가 쓴 HTML은 그대로) ----
export function setBgPart(text, id, html) {
  const a = `<!-- dusk:${id} -->`, b = `<!-- /dusk:${id} -->`, src = String(text ?? ""), i = src.indexOf(a), j = src.indexOf(b, i + 1);
  const rest = i >= 0 && j > i ? (src.slice(0, i).replace(/\n$/, "") + src.slice(j + b.length).replace(/^\n/, "")) : src;
  return html ? (rest ? rest.replace(/\n*$/, "\n") : "") + `${a}\n${html}\n${b}` : rest;
}
export const bgField = (kind) => (kind === "module" ? "backgroundEmbedding" : "backgroundHTML");

// ---- 꾸러미 B 상태창 ----
// 행: { name: 변수, label, icon, kind: "bar"|"num"|"text", min, max, low(이 값보다 작으면 빨강) }. 리스 CBS(세 앱 공통)로 그린다 — 값이 바뀌면 화면을 다시 그릴 때 따라 바뀐다.
export const HUD_FROM_STATUS = (cfg) => (cfg ?? STATUS_DEFAULT).map((v) => ({ name: v.name, label: v.name, icon: v.name === "체력" ? "❤️" : v.name === "돈" ? "💰" : v.name === "장소" ? "📍" : "", kind: v.kind === "text" ? "text" : n(v.min) !== undefined && n(v.max) !== undefined ? "bar" : "num", min: v.min ?? "", max: v.max ?? "", low: v.kind !== "text" && n(v.max) !== undefined ? String(Math.round(((n(v.max) - (n(v.min) ?? 0)) * 0.3 + (n(v.min) ?? 0)))) : "" }));
const g = (name) => `{{getvar::${name}}}`;
export function hudHtml(rows, toggleKey = "dusk_hud") {
  const list = rows.filter((r) => String(r.name ?? "").trim());
  if (!list.length) throw new Error("보여 줄 변수를 하나 이상 넣어 주세요");
  const row = (r) => {
    const v = g(r.name.trim()), lab = `<span class="dh-i">${r.icon ?? ""}</span><span class="dh-l">${r.label || r.name}</span>`;
    const color = r.kind !== "text" && n(r.low) !== undefined ? `{{#if {{less::${v}::${n(r.low)}}}}}#e5484d{{/if}}{{#if {{greaterequal::${v}::${n(r.low)}}}}}#3fae7a{{/if}}` : "#3fae7a"; // {{:else}}는 #if에서 안 먹어서 두 번
    if (r.kind === "bar") { const lo = n(r.min) ?? 0, hi = n(r.max) ?? 100; if (hi <= lo) throw new Error(`'${r.name}': 최대가 최소보다 커야 해요`); return `<div class="dh-row">${lab}<div class="dh-bar"><i style="width:{{min::100::{{max::0::{{? (${v}-(${lo}))/(${hi - lo})*100}}}}}}%;background:${color}"></i></div><b>${v}</b></div>`; }
    if (r.kind === "num") return `<div class="dh-row">${lab}<b style="color:${color}">${v}</b></div>`;
    return `<div class="dh-row">${lab}<b>${v}</b></div>`;
  };
  return `{{#if {{notequal::{{getglobalvar::toggle_${toggleKey}}}::0}}}}<div class="dusk-hud">${list.map(row).join("")}</div>{{/if}}
<style>.dusk-hud{position:sticky;top:6px;z-index:5;margin:6px auto;max-width:520px;padding:8px 12px;border-radius:12px;background:rgba(20,20,28,.72);color:#fff;font:13px/1.4 sans-serif;display:flex;flex-direction:column;gap:4px}.dh-row{display:flex;align-items:center;gap:8px}.dh-i{width:18px;text-align:center}.dh-l{min-width:52px;opacity:.85}.dh-bar{flex:1;height:8px;border-radius:99px;background:rgba(255,255,255,.18);overflow:hidden}.dh-bar i{display:block;height:100%;border-radius:99px}.dh-row b{min-width:34px;text-align:right}</style>`;
}
export function buildHudPack(rows) {
  return { blocks: [], toggles: [{ key: "dusk_hud", name: "상태창 보기", kind: "check", def: "1", pack: "hud", packCfg: rows }], bg: { hud: hudHtml(rows) } };
}

// ---- 꾸러미 G 선택지 버튼 ----
// cfg: { max: 2~6, when: "always"|"fork", note }. 사용법 블럭이 AI에게 [선택: A / B / C]를 쓰게 하고, 엔진이 화면에서 버튼으로 바꾼다
export const CHOICE_DEFAULT = { max: "3", when: "fork", note: "사용자가 할 행동이나 말로, 각 20자 이내" };
export function buildChoicePack(cfg, { mkId = newId } = {}) {
  const max = Math.max(2, Math.min(6, Math.round(Number(cfg.max) || 3)));
  const text = `[선택지 규칙] ${cfg.when === "always" ? "매 대답" : "이야기가 갈림길에 오면 그 대답"} 맨 끝에 [선택: 첫째 / 둘째 / 셋째] 한 줄을 적는다. 항목은 2~${max}개, '/'로 나눈다.${cfg.note ? " " + cfg.note + "." : ""} 사용자는 이것을 버튼으로 본다.`;
  return {
    blocks: [{ id: mkId(), name: "선택지 쓰는 법 알려 주기", pack: "choice", packCfg: { ...cfg, max: String(max) }, on: true, when: { t: "start" }, if: { mode: "all", list: [{ t: "toggle", key: "dusk_choice", op: "on" }] }, do: [{ t: "prompt", text }] }],
    toggles: [{ key: "dusk_choice", name: "선택지 버튼", kind: "check", def: "1", pack: "choice" }],
    ui: { choices: { toggle: "dusk_choice" } },
    bg: { choice: `<style>.dusk-choices{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.dusk-choice{padding:6px 12px;border-radius:99px;border:1px solid rgba(127,127,127,.45);background:rgba(127,127,127,.12);color:inherit;cursor:pointer;font:inherit}.dusk-choice:hover{background:rgba(127,127,127,.25)}</style>` }
  };
}

// ---- 꾸러미 E 연출 감독 ----
// AI가 대답 끝에 [긴장:숫자]를 적고, 턴 시작마다 평온·고조가 몇 턴 이어졌는지 센다. 평온이 오래면 사건을, 고조가 오래면 쉬어 가기를 지시한다.
// 세는 블럭이 턴 시작에 도는 이유: 턴 끝에서는 '턴 끝' 블럭이 태그보다 먼저 돌아 방금 긴장도를 못 본다. 리롤은 엔진 스냅샷이 되돌린다.
export const DIRECTOR_DEFAULT = { low: "30", high: "70", calm: "3", hot: "3", event: "평온이 오래 이어졌다. 이번 대답에서 작은 사건이나 뜻밖의 변화를 일으켜라.", rest: "긴장이 오래 이어졌다. 이번 대답은 숨 돌릴 틈(대화·정리·휴식)을 줘라." };
export function buildDirectorPack(c, { mkId = newId } = {}) {
  const low = n(c.low), high = n(c.high), calm = n(c.calm), hot = n(c.hot);
  if (low === undefined || high === undefined || !(low < high)) throw new Error("'평온 기준'이 '고조 기준'보다 작은 숫자여야 해요");
  if (!(calm >= 1) || !(hot >= 1)) throw new Error("몇 턴 뒤는 1 이상이어야 해요");
  const on = { t: "toggle", key: "dusk_director", op: "on" }, B = (name, when, list, todo) => ({ id: mkId(), name, pack: "director", on: true, when, if: { mode: "all", list: [on, ...list] }, do: todo });
  const v = (name, op, val) => ({ t: "var", name, op, val: String(val) }), set = (name, op, val) => ({ t: "set", name, op, val: String(val) }), S = { t: "start" };
  const blocks = [
    B("평온 세기", S, [v("긴장", "<", low)], [set("평온턴", "+", 1)]), B("평온 끊기", S, [v("긴장", ">=", low)], [set("평온턴", "=", 0)]),
    B("고조 세기", S, [v("긴장", ">=", high)], [set("고조턴", "+", 1)]), B("고조 끊기", S, [v("긴장", "<", high)], [set("고조턴", "=", 0)]),
    B("사건 부르기", S, [v("평온턴", ">=", calm)], [{ t: "prompt", text: "[연출] " + String(c.event ?? "").trim() }]),
    B("쉬어 가기", S, [v("고조턴", ">=", hot)], [{ t: "prompt", text: "[연출] " + String(c.rest ?? "").trim() }]),
    B("긴장도 쓰는 법 알려 주기", S, [], [{ t: "prompt", text: `[연출 규칙] 대답 맨 끝에 이번 장면의 긴장도를 [긴장:숫자] 태그로 적는다(0 평온 · 50 갈등 · 100 절정). 태그는 화면에 보이지 않는다.\n지금 긴장도 {{getvar::긴장}} · 평온 {{getvar::평온턴}}턴째 · 고조 {{getvar::고조턴}}턴째` }]),
    B("[긴장] 태그 읽기", { t: "tag", name: "긴장" }, [], [{ t: "set", name: "긴장", op: "tag", min: 0, max: 100 }, { t: "hide" }])
  ];
  blocks[6].packCfg = { ...c };
  return { blocks, toggles: [{ key: "dusk_director", name: "연출 감독", kind: "check", def: "1", pack: "director" }], defaults: { 긴장: "20", 평온턴: "0", 고조턴: "0" } };
}

// ---- 꾸러미 H 문체·시점 ----
// 시점·분량은 사용자가 사이드바 토글로 고르고, 블럭이 고른 것에 맞는 지시를 넣는다. 템포는 긴장도(연출 감독 꾸러미)를 본다.
const POV = ["3인칭 관찰자 시점으로 쓴다.", "캐릭터의 1인칭 시점으로, 캐릭터가 보고 느끼는 것만 쓴다.", "사용자를 '너'라고 부르는 2인칭으로 쓴다."], POV_NAME = ["3인칭", "1인칭(캐릭터)", "2인칭(너)"];
const LEN = ["대답은 3~5문장으로 짧게 쓴다.", "대답은 2~4문단으로 쓴다.", "대답은 5문단 이상, 묘사를 넉넉히 쓴다."], LEN_NAME = ["짧게", "보통", "길게"];
export const STYLE_DEFAULT = { pov: "0", len: "1", memo: "", tempo: "1", low: "30", high: "70" };
export function buildStylePack(c, { mkId = newId } = {}) {
  const on = { t: "toggle", key: "dusk_style", op: "on" }, B = (name, list, text) => ({ id: mkId(), name, pack: "style", on: true, when: { t: "start" }, if: { mode: "all", list: [on, ...list] }, do: [{ t: "prompt", text }] });
  const blocks = [
    ...POV.map((t, i) => B(`시점: ${POV_NAME[i]}`, [{ t: "toggle", key: "dusk_pov", op: "is", val: String(i) }], "[문체] " + t)),
    ...LEN.map((t, i) => B(`분량: ${LEN_NAME[i]}`, [{ t: "toggle", key: "dusk_len", op: "is", val: String(i) }], "[분량] " + t))
  ];
  if (String(c.memo ?? "").trim()) blocks.push(B("문체 메모", [], "[문체] " + String(c.memo).trim()));
  if (c.tempo === "1") { const lo = n(c.low) ?? 30, hi = n(c.high) ?? 70; if (!(lo < hi)) throw new Error("템포: 평온 기준이 고조 기준보다 작아야 해요");
    blocks.push(B("긴장 높으면 빠르게", [{ t: "var", name: "긴장", op: ">=", val: String(hi) }], "[템포] 지금은 긴장이 높다. 문장을 짧게 끊고 행동 위주로 빠르게 쓴다."), B("평온하면 느긋하게", [{ t: "var", name: "긴장", op: "<", val: String(lo) }], "[템포] 지금은 평온하다. 감각 묘사와 대화를 여유 있게 쓴다.")); }
  blocks[0].packCfg = { ...c };
  return { blocks, toggles: [{ key: "dusk_style", name: "문체 지시", kind: "check", def: "1", pack: "style" }, { key: "dusk_pov", name: "시점", kind: "select", opts: POV_NAME, def: Number(c.pov) || 0, pack: "style" }, { key: "dusk_len", name: "분량", kind: "select", opts: LEN_NAME, def: Number(c.len) || 0, pack: "style" }] };
}

// ---- 꾸러미 C 소지품·경제 ----
// 물건마다 변수(이름 = 개수). AI가 [검+1] [물약-1] [돈-50]으로 늘리고 줄인다(0 아래로는 안 감). 돈 태그는 상태 태그 꾸러미에 이미 있으면 다시 안 만든다.
export const INV_DEFAULT = [{ name: "물약", start: "2", price: "30" }, { name: "열쇠", start: "0", price: "" }];
export function buildInventoryPack(rows, { money = "돈", hasMoneyTag = false, mkId = newId } = {}) {
  const list = rows.map((r) => ({ ...r, name: tagName(r.name) })).filter((r) => r.name);
  if (!list.length) throw new Error("물건을 하나 이상 넣어 주세요");
  const on = { t: "toggle", key: "dusk_inv", op: "on" }, B = (name, when, todo) => ({ id: mkId(), name, pack: "inventory", on: true, when, if: { mode: "all", list: [on] }, do: todo });
  const guide = B("소지품 알려 주기", { t: "start" }, [{ t: "prompt", text: `[소지품 규칙] 물건을 얻거나 잃거나 쓰면 대답 맨 끝에 [이름+개수] 또는 [이름-개수]로, 돈이 오가면 [${money}+금액]/[${money}-금액]로 적는다. 가진 것보다 많이 쓰거나 팔 수 없다. 태그는 화면에 보이지 않는다.\n가진 것: ${list.map((r) => `${r.name} {{getvar::${r.name}}}개`).join(" · ")} · ${money} {{getvar::${money}}}${list.some((r) => r.price) ? "\n값: " + list.filter((r) => r.price).map((r) => `${r.name} ${r.price}`).join(" · ") : ""}` }]);
  guide.packCfg = list;
  const reads = list.map((r) => B(`[${r.name}] 개수 읽기`, { t: "tag", name: r.name }, [{ t: "set", name: r.name, op: "tag", min: 0 }, { t: "hide" }]));
  if (!hasMoneyTag) reads.push(B(`[${money}] 읽기`, { t: "tag", name: money }, [{ t: "set", name: money, op: "tag", min: 0 }, { t: "hide" }]));
  return { blocks: [guide, ...reads], toggles: [{ key: "dusk_inv", name: "소지품", kind: "check", def: "1", pack: "inventory" }], defaults: { ...Object.fromEntries(list.map((r) => [r.name, String(r.start || "0")])), [money]: "0" } };
}

// ---- 꾸러미 D 퀘스트·목표 ----
// 단계 목록 → 변수 퀘스트(0부터). 지금 단계의 할 일 한 줄만 알려 주고, 이루면 AI가 [퀘스트+1]. 다 끝나면 완료 알림을 한 번 넣는다.
export const QUEST_DEFAULT = [{ text: "마을 사람에게 사라진 아이 이야기를 듣는다" }, { text: "숲 입구에서 단서를 찾는다" }, { text: "아이를 데리고 돌아온다" }];
export function buildQuestPack(rows, { mkId = newId } = {}) {
  const steps = rows.map((r) => String(r.text ?? "").trim()).filter(Boolean);
  if (!steps.length) throw new Error("단계를 하나 이상 넣어 주세요");
  const on = { t: "toggle", key: "dusk_quest", op: "on" }, N = steps.length, B = (name, when, list, todo) => ({ id: mkId(), name, pack: "quest", on: true, when, if: { mode: "all", list: [on, ...list] }, do: todo });
  const blocks = steps.map((t, i) => B(`${i + 1}단계 알려 주기`, { t: "start" }, [{ t: "var", name: "퀘스트", op: "=", val: String(i) }], [{ t: "prompt", text: `[목표 ${i + 1}/${N}] 지금 할 일: ${t}. 이야기 속에서 이것이 이루어지면 그 대답 맨 끝에 [퀘스트+1]을 적는다(화면엔 안 보인다). 억지로 서두르지 않는다.` }]));
  blocks[0].packCfg = steps.map((text) => ({ text }));
  blocks.push(B("완료 알리기", { t: "start" }, [{ t: "var", name: "퀘스트", op: "=", val: String(N) }], [{ t: "prompt", text: "[목표] 모든 단계를 끝냈다. 이번 대답에서 그 결말을 자연스럽게 마무리한다." }, { t: "set", name: "퀘스트", op: "=", val: String(N + 1) }]));
  blocks.push(B("[퀘스트] 태그 읽기", { t: "tag", name: "퀘스트" }, [], [{ t: "set", name: "퀘스트", op: "tag", min: 0, max: N }, { t: "hide" }]));
  return { blocks, toggles: [{ key: "dusk_quest", name: "퀘스트", kind: "check", def: "1", pack: "quest" }], defaults: { 퀘스트: "0" } };
}

// ---- 꾸러미 F NPC 화면 밖 행동 ----
// AI가 인물이 나오면 [이름:등장]을 적는다. 턴 시작마다 '부재_이름'을 1 늘리고, 등장 태그가 오면 0으로. N턴 넘게 안 나오면 그동안 목표대로 움직이고 있다고 지시한다.
export const NPC_DEFAULT = [{ name: "", goal: "", turns: "3" }];
export function buildNpcPack(rows, { mkId = newId } = {}) {
  const list = rows.map((r) => ({ ...r, name: tagName(r.name), goal: String(r.goal ?? "").trim() })).filter((r) => r.name);
  if (!list.length) throw new Error("인물을 하나 이상 넣어 주세요");
  const on = { t: "toggle", key: "dusk_npc", op: "on" }, B = (name, when, list2, todo) => ({ id: mkId(), name, pack: "npc", on: true, when, if: { mode: "all", list: [on, ...list2] }, do: todo }), S = { t: "start" }, blocks = [];
  for (const r of list) { const v = "부재_" + r.name, N = Math.max(1, Math.round(n(r.turns) ?? 3));
    blocks.push(B(`${r.name} 안 나온 턴 세기`, S, [], [{ t: "set", name: v, op: "+", val: "1" }]));
    blocks.push(B(`${r.name} 화면 밖`, S, [{ t: "var", name: v, op: ">=", val: String(N + 1) }], [{ t: "prompt", text: `[화면 밖] ${r.name}은(는) 지금 장면에 없지만 ${r.goal ? `'${r.goal}'을(를) 위해` : "자기 목표대로"} 움직이고 있다(${N}턴 넘게 안 나옴). 다시 나오면 그동안 한 일을 한두 문장으로 드러낸다. 억지로 등장시키지는 않는다.` }]));
    blocks.push(B(`[${r.name}] 등장 읽기`, { t: "tag", name: r.name }, [], [{ t: "set", name: v, op: "=", val: "0" }, { t: "hide" }])); }
  const guide = B("등장 표시 알려 주기", S, [], [{ t: "prompt", text: `[등장 표시] 다음 인물이 대답에 나오거나 말하면 그 대답 맨 끝에 [이름:등장]을 적는다(화면엔 안 보인다): ${list.map((r) => r.name).join(", ")}` }]);
  guide.packCfg = list; blocks.unshift(guide);
  return { blocks, toggles: [{ key: "dusk_npc", name: "NPC 화면 밖", kind: "check", def: "1", pack: "npc" }], defaults: Object.fromEntries(list.map((r) => ["부재_" + r.name, "0"])) };
}

// ---- 꾸러미 I 출력 검사 ----
// 방금 대답에 금지어나 '내 이름:'(사용자 대사 대신 쓰기)가 있으면 다음 요청에 경고를 넣고 횟수를 센다.
export const LINT_DEFAULT = { words: "", me: "", rule: "1" };
export function buildLintPack(c, { mkId = newId } = {}) {
  const words = String(c.words ?? "").split(",").map((x) => x.trim()).filter(Boolean), me = String(c.me ?? "").trim();
  if (!words.length && !me && c.rule !== "1") throw new Error("금지어나 내 이름 중 하나는 넣어 주세요");
  const on = { t: "toggle", key: "dusk_lint", op: "on" }, B = (name, when, mode, list2, todo) => ({ id: mkId(), name, pack: "lint", on: true, when, if: { mode: "all", list: [on, { t: "group", mode, list: list2 }] }, do: todo }), blocks = [];
  if (c.rule === "1") blocks.push({ id: mkId(), name: "출력 규칙 알려 주기", pack: "lint", on: true, when: { t: "start" }, if: { mode: "all", list: [on] }, do: [{ t: "prompt", text: `[출력 규칙] 사용자${me ? `(${me})` : ""}의 대사·생각·행동을 대신 쓰지 않는다.${words.length ? ` 쓰지 않을 말: ${words.join(", ")}.` : ""}` }] });
  if (words.length) blocks.push(B("금지어 잡기", { t: "end" }, "any", words.map((w) => ({ t: "out", op: "포함", val: w })), [{ t: "set", name: "검사_금지어", op: "+", val: "1" }, { t: "prompt", text: `[검사] 지난 대답에 쓰지 말아야 할 말(${words.join(", ")}) 중 하나가 있었다. 이번엔 쓰지 마라.` }]));
  if (me) blocks.push(B("대사 대신 쓰기 잡기", { t: "end" }, "any", [`${me}:`, `${me} :`, `${me}："`].map((w) => ({ t: "out", op: "포함", val: w })), [{ t: "set", name: "검사_대신쓰기", op: "+", val: "1" }, { t: "prompt", text: `[검사] 지난 대답에서 사용자(${me})의 말을 대신 썼다. 사용자의 대사·행동은 쓰지 마라.` }]));
  if (!blocks.length) throw new Error("만들 블럭이 없어요");
  blocks[0].packCfg = { ...c };
  return { blocks, toggles: [{ key: "dusk_lint", name: "출력 검사", kind: "check", def: "1", pack: "lint" }] };
}
