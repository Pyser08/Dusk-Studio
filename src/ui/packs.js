// 꾸러미: 여러 블럭을 묶은 완성 기능(BLOCKS-PLAN 4절). 넣기 전에 미리보기를 한 번 보여 주고 '넣기'로 깐다.
// 꾸러미가 깐 블럭·토글에는 pack: "<id>"를 붙인다(지도에 표시, 통째로 고치기·지우기). 꾸러미마다 켜고 끄는 토글을 기본으로 넣고 모든 블럭이 그 토글을 조건으로 본다.
import { newId } from "../../vendor/atelier/src/engine/util.js";

export const PACKS = [
  { id: "status", name: "상태 태그", ready: true, desc: "AI 대답의 [체력-10] [돈+50] [장소:시장] 같은 태그를 읽어 변수에 반영하고, 화면에서는 숨겨요. AI에게 태그 쓰는 법과 지금 값을 매 턴 알려 줘요. 다른 꾸러미(상태창·소지품·퀘스트)의 바탕이에요." },
  { id: "hud", name: "상태창", ready: false, desc: "변수를 골라 막대·아이콘 상태창(HTML)을 만들어요" },
  { id: "choice", name: "선택지 버튼", ready: false, desc: "[선택: A / B / C]를 버튼으로, 누르면 그 말을 보내요" },
  { id: "director", name: "연출 감독", ready: false, desc: "긴장도에 따라 사건을 부르거나 쉬어 가게 해요" },
  { id: "style", name: "문체·시점", ready: false, desc: "시점·길이·템포 지시를 상황에 따라 바꿔요" },
  { id: "inventory", name: "소지품·경제", ready: false, desc: "아이템·개수·가격(상태 태그로 늘고 줄어요)" },
  { id: "quest", name: "퀘스트·목표", ready: false, desc: "목표→단계→완료, 지금 할 일만 알려 줘요" },
  { id: "npc", name: "NPC 화면 밖 행동", ready: false, desc: "나오지 않은 인물도 자기 목표대로 움직여요" },
  { id: "lint", name: "출력 검사", ready: false, desc: "사용자 대사 대신 쓰기·금지어·태그 빠짐을 잡아요" }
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
