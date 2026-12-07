// 화면 글자(노드 종류·칸 이름·메뉴·도구 막대·팔레트·꾸러미)를 뽑아 docs/APP-TERMS.md에 빠진 말을 알려 준다.
//   node tools/app-terms-check.mjs        (빠진 말이 있으면 종료 코드 1)
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const rd = (f) => fs.readFileSync(path.join(root, f), "utf8");
const doc = rd("docs/APP-TERMS.md");
// 사전에 안 넣어도 되는 흔한 동작 말
const COMMON = new Set(["튜토리얼 다시 보기", "예제 튜토리얼 다시 보기", "업데이트 확인", "열기", "복제", "삭제", "지우기", "닫기", "저장", "취소", "확인", "되돌리기", "다시 하기", "더 보기", "설정", "새 채팅", "다시 생성", "이름 바꾸기", "고르기 끝", "시험", "폴더 밖", "적용", "버리기", "열어서 자세히", "전체 보기", "risum 내보내기", "토글 지우기", "꾸러미 통째로 지우기", "그룹과 안의 것 모두 지우기"]);
const terms = new Map(); // 말 → 나온 곳
const add = (t, where) => {
  t = String(t).replace(/\$\{[^}]*\}/g, " ").replace(/[…✓]/g, "").replace(/\(.*?\)/g, "").replace(/^[+·\s]+|[\s·]+$/g, "").replace(/\s+/g, " ").trim();
  if (!t || !/[가-힣]/.test(t) || t.length > 24 || COMMON.has(t)) return;
  if (!terms.has(t)) terms.set(t, where);
};
const files = ["src/ui/map.js", "src/ui/app.js", "src/ui/review.js", "src/ui/mapedit.js", "src/ui/blockedit.js", "src/ui/blockui.js", "src/ui/packs.js", "src/ui/rulepanel.js"];
for (const f of files) {
  const s = rd(f);
  for (const m of s.matchAll(/\{\s*t:\s*(`[^`]*`|"[^"]*")/g)) if (!m[1].includes("${")) add(m[1].slice(1, -1), f + " 메뉴");             // 메뉴 항목
  for (const m of s.matchAll(/class:\s*"mt[^"]*"[^}]*\}[^"]*"([^"]+)"\)/g)) add(m[1], f + " 도구 막대");
  for (const m of s.matchAll(/const (?:KIND|GKIND|STATE|SEC|FN|LABEL|NODE_KINDS)\s*=\s*([\[{][\s\S]*?[\]}]);/g))
    for (const v of m[1].matchAll(/"([^"]*[가-힣][^"]*)"/g)) if (v[1].length <= 16) add(v[1], f + " 이름표");
  const box = /blockedit/.test(f) ? /export const PALETTE\s*=\s*\[([\s\S]*?)\n\];/.exec(s)?.[1] : /packs|blockui/.test(f) ? /export const PACKS\s*=\s*\[([\s\S]*?)\n\];/.exec(s)?.[1] : null;
  if (box) for (const m of box.matchAll(/\b(?:name|t):\s*"([^"]*[가-힣][^"]*)"/g)) add(m[1], f + " 팔레트·꾸러미");
}
const norm = (x) => x.replace(/\s+/g, "");
const D = norm(doc);
const missing = [...terms].filter(([t]) => !D.includes(norm(t)) && !t.split(" ").every((w) => w.length < 2 || D.includes(w)));
if (missing.length) { console.log(`사전에 없는 화면 말 ${missing.length}개 (docs/APP-TERMS.md에 넣거나, 흔한 말이면 COMMON에):`); for (const [t, w] of missing) console.log(`- ${t}   ← ${w}`); process.exitCode = 1; }
else console.log(`화면 말 ${terms.size}개 모두 사전에 있어요`);
