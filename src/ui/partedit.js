// 부분 수정: 옆 칸 글에서 고른 부분만 AI가 고친다. 나머지 글은 맥락으로만 보내고, 답으로 받은 글로 고른 자리만 바꾼다.
import { pickFragments, renderFragments } from "./fragments.js";

const clip = (t, n) => (t.length > n ? t.slice(0, n) + "\n…(뒤 생략)" : t);
export function partMessages({ whole, part, request, field }) {
  const frag = renderFragments(pickFragments({ text: request + "\n" + part, budget: 4000 }));
  return [
    { role: "system", content: "너는 리스(RisuAI) 봇 제작을 돕는다. 사용자가 글의 한 부분만 골라 고쳐 달라고 했다. 고른 부분을 요청대로 고친 글만 출력한다. 설명·머리말·따옴표·코드 울타리(```)를 붙이지 않는다. 고른 부분 밖의 글은 출력하지 않는다. 앞뒤 글과 말투·문체·{{char}}/{{user}} 같은 표기를 맞춘다." + (frag ? "\n\n" + frag : "") },
    { role: "user", content: `[칸] ${field || "글"}\n[전체 글 — 맥락용, 고치지 마라]\n${clip(whole, 6000)}\n\n[고칠 부분]\n${part}\n\n[요청]\n${request}` }
  ];
}
// 모델 답에서 감싼 울타리·따옴표를 벗긴다
export function readPart(raw) {
  let t = String(raw ?? "").trim();
  const m = t.match(/^```[^\n]*\n([\s\S]*?)\n```$/); if (m) t = m[1];
  if (/^["“].*["”]$/s.test(t) && !/["“”]/.test(t.slice(1, -1))) t = t.slice(1, -1);
  return t;
}
