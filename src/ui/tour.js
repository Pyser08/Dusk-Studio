// 처음 쓰는 사람용 단계 안내: 화면의 한 곳을 밝히고 옆에 말풍선. 홈(첫 실행)·지도(처음 봇을 열 때) 두 묶음.
// 본 묶음은 localStorage에 적어 두고, '더 보기 > 튜토리얼 다시 보기'로 언제든 다시 본다.
import { face } from "./rune.js";
import { h } from "./lib.js";

const LS = (k) => "dusk.tour." + k;
const byText = (sel, t) => [...document.querySelectorAll(sel)].find((e) => e.offsetParent && e.textContent.trim().startsWith(t));
const vis = (sel) => [...document.querySelectorAll(sel)].find((e) => e.offsetParent);

export const TOURS = {
  home: [
    { at: () => vis(".aistat"), t: "1. AI 연결", d: "먼저 쓰는 AI 공급자를 연결해요. 키는 이 컴퓨터의 보안 저장소에만 저장돼요. 메인·보조 모델도 여기서 골라요." },
    { at: () => vis(".home .idea"), t: "2. 말로 만들기", d: "만들고 싶은 봇을 한두 줄로 적고 보내면 AI가 초안을 만들어요." },
    { at: () => vis(".home .quick"), t: "3. 직접 만들기", d: "빈 봇으로 처음부터 만들거나, 리스 파일(charx·PNG·JSON)을 가져와 고칠 수 있어요." },
    { at: () => vis(".home .tiles"), t: "4. 내 작품", d: "만든 봇이 여기 모여요. 누르면 열고, 오른쪽 클릭으로 복제·삭제해요." },
  ],
  map: [
    { at: () => byText("button", "지도")?.parentElement, t: "1. 카드와 지도", d: "같은 봇을 카드 목록이나 지도로 봐요. 지도에서는 설정 하나하나가 노드예요." },
    { at: () => byText("button", "+ 로어북")?.parentElement, t: "2. 노드 추가", d: "로어북·그룹·자동 규칙을 지도에 놓아요. 노드 위 점을 끌어 다른 노드에 놓으면 연쇄로 이어져요." },
    { at: () => vis(".bpal"), t: "3. 블럭 팔레트", d: "‘턴 시작에’, ‘확률로’ 같은 블럭을 끌어 노드에 붙이면 Lua 없이 동작을 만들 수 있어요." },
    { at: () => vis(".mp, .map, .board"), t: "4. 노드 고치기", d: "노드를 누르면 오른쪽 패널이 열려요. 인물 로어북은 ‘프롬프트·인물 정보’ 탭에서 성향 게이지와 복장을 정해요." },
    { at: () => document.querySelector('[aria-label="AI에게 시키기"]')?.closest("div"), t: "5. AI에게 시키기", d: "고칠 내용을 말로 적으면 AI가 수정안을 보여 줘요. 글의 일부만 골라 두면 그 부분만 고쳐요." },
    { at: () => byText("header button", "시험"), t: "6. 시험 대화", d: "리스와 같은 엔진으로 바로 대화해 봐요. 어떤 로어북이 쓰였는지도 같이 보여요." },
  ],
};

export const tourDone = (k) => localStorage.getItem(LS(k)) === "1";
let live = null;
export const touring = () => !!live;

export function startTour(k, { force = false } = {}) {
  if (live || (!force && tourDone(k))) return;
  // before가 있는 단계(예제 안내: 노드로 옮기기·미리보기 열기)는 그때 가서 대상을 찾는다
  const steps = (TOURS[k] ?? []).filter((s) => s.before || s.at());
  if (!steps.length) return;
  let i = 0;
  const ring = h("div", { class: "tour-ring", "aria-hidden": "true" });
  const box = h("div", { class: "tour-box", role: "dialog", "aria-label": "튜토리얼" });
  const wrap = h("div", { class: "tour" }, ring, box);
  const end = () => { localStorage.setItem(LS(k), "1"); wrap.remove(); removeEventListener("resize", place); removeEventListener("keydown", key, true); live = null; };
  const go = (d) => { i += d; if (i >= steps.length) return end(); i = Math.max(0, i); paint(); };
  const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); end(); } else if (e.key === "ArrowRight" || e.key === "Enter") { e.preventDefault(); go(1); } else if (e.key === "ArrowLeft") go(-1); };
  function place() {
    const el = steps[i].at(); if (!el) return go(1);
    if (!el.closest(".map")) el.scrollIntoView?.({ block: "nearest" });
    const r = el.getBoundingClientRect(), pad = 6;
    Object.assign(ring.style, { left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px" });
    const bw = Math.min(340, innerWidth - 24), bh = box.offsetHeight || 160;
    let top = r.bottom + 14; if (top + bh > innerHeight - 12) top = Math.max(12, r.top - bh - 14);
    const left = Math.min(Math.max(12, r.left), innerWidth - bw - 12);
    Object.assign(box.style, { left: left + "px", top: top + "px", width: bw + "px" });
  }
  let turn = 0;
  async function paint() {
    const me = ++turn, s = steps[i], last = i === steps.length - 1;
    if (s.before) { box.replaceChildren(h("small", { class: "mu" }, `${i + 1} / ${steps.length}`), h("b", {}, s.t)); try { await s.before(); } catch {} for (let n = 0; n < 30 && !s.at() && me === turn; n++) await new Promise((r) => setTimeout(r, 100)); await new Promise((r) => setTimeout(r, 250)); if (me !== turn || !live) return; if (!s.at()) return go(1); }
    // 루네가 말풍선으로 안내: 첫 단계 인사(웃음), 마지막 윙크, 단계마다 mood로 바꿀 수 있다
    box.replaceChildren(h("div", { class: "tour-hd" }, face(s.mood ?? (i === 0 ? "smile" : last ? "wink" : "basic"), 44), h("div", {}, h("small", { class: "mu" }, `${i + 1} / ${steps.length}`), h("b", {}, s.t))), h("p", {}, s.d),
      h("div", { class: "row tight" }, h("button", { type: "button", class: "b flat", onclick: end }, "건너뛰기"), h("span", { class: "grow" }),
        i ? h("button", { type: "button", class: "b flat", onclick: () => go(-1) }, "이전") : null,
        h("button", { type: "button", class: "b pri", onclick: () => go(1) }, last ? "끝" : "다음")));
    place(); requestAnimationFrame(place);
    box.querySelector(".pri").focus();
  }
  document.body.append(wrap); addEventListener("resize", place); addEventListener("keydown", key, true);
  live = { k }; paint();
}
