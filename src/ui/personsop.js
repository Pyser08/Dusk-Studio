// 봇·모듈의 인물 노드에 SOP 시트 쓰기. 시트는 da_person.sop = { on, text, da_off, da_hold, da_concept }에 있고,
//   person.js의 personBlock이 시트가 있으면 예전 칸(나이·외모·성격·표현) 대신 시트를 프롬프트 끝에 붙인다.
//   칸·입력줄은 페르소나 것(persona.js)을 그대로 쓴다 → nodePersona가 로어북 항목을 페르소나처럼 보이게 한다.
//   전체 검토: 1차(OOC 1, 고칠 곳 찾기) → 사람이 고름 → 2차(OOC 2, 고른 것만 고치기)
import { h, B, I, fail } from "./lib.js";
import { ensurePerson, stripBlock, sheetOn, oldLines } from "./person.js";
import { personaEl, personaDock, personaModel } from "./persona.js";

// 되돌리기·검토 결과는 봇 파일에 넣지 않고 앱이 켜져 있는 동안만 들고 있는다
const MEM = new Set(["da_prev", "da_review"]), mems = new Map(), MAPK = { personaPrompt: "text" };
export const isNode = (x) => x?.extentions?.da_kind === "person" && x.mode !== "folder";
// get(): 지금 항목(되돌리기·적용 뒤에는 객체가 바뀌므로 매번 찾는다)
export function nodePersona(key, get) {
  let mem = mems.get(key); if (!mem) mems.set(key, (mem = {}));
  const sop = () => { const d = ensurePerson(get()); return (d.sop ??= {}); }, at = (k) => MEM.has(k) ? mem : sop();
  return new Proxy({}, {
    get: (_, k) => k === "id" ? "node:" + key : k === "name" ? get().comment : k === "da_axes" ? (ensurePerson(get()).axes ??= {}) : at(k)[MAPK[k] ?? k],
    set: (_, k, v) => { if (k === "da_axes") ensurePerson(get()).axes = v ?? {}; else if (k !== "name" && k !== "id") { at(k)[MAPK[k] ?? k] = v; if (k === "personaPrompt" && v) sop().on = true; } return true; },
    deleteProperty: (_, k) => { if (k === "da_axes") ensurePerson(get()).axes = {}; else delete at(k)[MAPK[k] ?? k]; return true; },
  });
}
// AI에게 줄 자료: 이름 + 노드에 적힌 글 + 예전 인물 정보 칸
export const nodeMaterial = (x, content) => [`Name: ${String(x.comment ?? "").trim() || "(unnamed)"}`, stripBlock(content).slice(0, 8000), oldLines(x.extentions?.da_person).join("\n")].filter(Boolean).join("\n");
export const nodeAge = (x) => x.extentions?.da_person?.age ?? "";

// 인물 패널의 SOP 부분. c: { ctx, all, setAll(on), setOn(on), openAll() }
export const sopSwitch = ({ on, all, setAll, setOn, openAll, openMap }) => h("section", { class: "rp-card sopsw" },
  h("label", { class: "ck" }, h("input", { type: "checkbox", checked: on, onchange: (e) => setOn(e.target.checked) }), "이 인물에 SOP 쓰기"),
  h("label", { class: "ck" }, h("input", { type: "checkbox", checked: all, onchange: (e) => setAll(e.target.checked) }), "전체 인물 SOP 켜기"),
  h("p", { class: "mu small" }, all ? "AI가 새로 만드는 인물도 SOP 시트로 채워요. 인물마다 AI를 한 번 더 부르고, 시트가 긴 만큼 대화 때 토큰도 더 들어요." : "SOP는 인물을 자세한 시트로 적는 양식이에요. 전체로 켜면 AI가 새로 만드는 인물에도 써요."),
  on || all ? h("div", { class: "foot pa-rvt" }, on ? B("시트 크게 보기 (지도)", openMap, "pri", "expand") : null, all ? B("전체 인물 채우기 · 검토…", openAll, "", "check") : null) : null);
// 입력줄(dock)은 패널 맨 아래에 붙여 두려고 따로 돌려준다
export function sopPanel(ctx) { const d = personaDock(ctx); d.el.classList.add("ndock"); return { dock: d.el, el: h("div", { class: "sopn" }, personaEl({ ...ctx, only: "node" })) }; }

// ---- 전체 인물 창 ---- 작업은 창을 닫아도 이어지고, 다시 열면 그대로 보인다. 작품마다 하나
const runs = new Map();
export const sopRun = (key) => { let r = runs.get(key); if (!r) runs.set(key, (r = { busy: "", stop: false, cur: null, note: new Map(), paint: null })); return r; };
// jobs: [{ key, name, go(dock) → Promise }], 한 명씩 차례로. 하나가 실패해도 다음으로 넘어가고, 멈추면 남은 것도 안 한다
export async function runNodes(R, label, jobs, dockOf) {
  if (R.busy) throw new Error("전체 인물 작업이 이미 돌고 있어요."); Object.assign(R, { busy: label, stop: false }); let done = 0, bad = 0;
  try { for (const j of jobs) { if (R.stop) break; const d = dockOf(j.key); if (!d) continue; R.cur = { key: j.key, d }; R.note.set(j.key, { t: label + " 중…" }); R.paint?.();
      let err = ""; try { await j.go(d); if (d.state.bad) err = d.state.say; } catch (e) { err = String(e?.message ?? e); } if (d.state.halted) { R.stop = true; R.note.set(j.key, { t: "멈췄어요" }); break; } if (err) bad++; else done++; R.note.set(j.key, { t: err || d.state.say || "끝났어요", bad: !!err }); R.paint?.(); } }
  finally { const stopped = R.stop; Object.assign(R, { busy: "", cur: null, stop: false }); R.paint?.(); R.last = { done, bad, stopped }; }
  return R.last;
}
// env: { R, list() → [{ key, name, p }], dockOf(key), modelPick, title }
export function openSopAll(env) {
  const { R } = env, body = h("div", { class: "sopall" }), d = h("dialog", { class: "sopdlg", "aria-label": "전체 인물 SOP", onclose: () => { R.paint = null; d.remove(); } }, h("div", { class: "soph" }, h("h3", {}, "전체 인물 SOP"), I("x", "닫기", () => d.close())), body);
  const filled = (p) => !!String(p.personaPrompt ?? "").trim(), picked = (p) => (p.da_review?.items ?? []).filter((x) => x.on && x.cat !== "KEEP");
  const go = (label, rows, f) => { if (!rows.length) throw new Error("할 인물이 없어요."); runNodes(R, label, rows.map((r) => ({ key: r.key, go: f })), env.dockOf).catch(fail); };
  const shut = new Set();
  function paint() {
    const top = body.querySelector(".sopl")?.scrollTop ?? 0, all = env.list(), empty = all.filter((r) => !filled(r.p)), full = all.filter((r) => filled(r.p)), rv = full.filter((r) => r.p.da_review), sel = full.filter((r) => picked(r.p).length), n = sel.reduce((a, r) => a + picked(r.p).length, 0), busy = !!R.busy;
    const mark = (f) => { for (const r of rv) for (const x of r.p.da_review.items) if (x.cat !== "KEEP") x.on = f(x, r.p.da_review); paint(); }, step = (no, t, sub, ...k) => h("div", { class: "sops" }, h("b", {}, t), h("span", { class: "mu small grow" }, sub), ...k), off = (b, v) => { b.disabled = v; return b; };
    const mdl = env.modelPick("main", paint); for (const m of mdl) m.disabled = busy;
    body.replaceChildren(
      step(0, "채우기", empty.length ? `시트가 빈 인물 ${empty.length}명을 지금 설정을 바탕으로 써요` : "모든 인물의 시트가 있어요", off(B(`빈 인물 채우기`, () => go("채우는", empty, (x) => x.run.fill("")), "", "spark"), busy || !empty.length)),
      step(1, "1차 검토", `인물 ${full.length}명의 시트에서 고칠 곳을 찾아요. 글은 안 바뀌어요`, off(B("1차 검토", () => go("1차 검토하는", full, (x) => x.run.review()), "", "check"), busy || !full.length)),
      step(2, "2차 검토", n ? `고른 ${n}개만 시트에 반영해요(인물 ${sel.length}명)` : "1차 검토에서 반영할 항목을 고르면 할 수 있어요", off(B("2차 검토", () => go("2차 검토하는", sel, (x) => x.run.fix()), "pri", "check"), busy || !n)),
      h("div", { class: "sopt" }, h("span", { class: "mdl" }, ...mdl), h("span", { class: "grow" }), ...(rv.length ? [off(B("효과 큰 것만 고르기", () => mark((x, v) => v.top.includes(x.n)), "flat"), busy), off(B("모두 고르기", () => mark(() => true), "flat"), busy), off(B("모두 풀기", () => mark(() => false), "flat"), busy)] : []),
        busy ? B("멈추기", () => { R.stop = true; R.cur?.d.run.stop(); }, "", "stop") : null),
      h("div", { class: "sopl" }, ...(all.length ? all.map((r) => { const v = r.p.da_review, nt = R.note.get(r.key), M = personaModel(r.p), cnt = Object.keys(M.vals).filter(M.filled).length, d2 = h("details", { class: "sopp", open: !!v && !shut.has(r.key), ontoggle: (e) => { if (e.target.open) shut.delete(r.key); else if (v) shut.add(r.key); } },
        h("summary", {}, h("b", {}, r.name), h("small", { class: "mu" }, filled(r.p) ? `${cnt}칸` : "비어 있음"), v ? h("small", { class: "mu" }, `고칠 곳 ${v.items.filter((x) => x.cat !== "KEEP").length}개 · 고름 ${picked(r.p).length}개`) : null, nt ? h("small", { class: nt.bad ? "pa-bad" : "sopn-t" }, nt.t) : null),
        v ? v.items.length ? env.reviewRows(v, busy ? null : paint) : h("pre", { class: "pa-rvraw" }, v.report) : h("p", { class: "mu small" }, "아직 검토하지 않았어요.")); return d2; }) : [h("p", { class: "mu" }, "인물 노드가 없어요.")])));
    body.querySelector(".sopl").scrollTop = top;
  }
  R.paint = paint; document.body.append(d); paint(); d.showModal();
}
