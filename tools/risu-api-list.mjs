// 리스(RisuAI)·포켓리스(PocketRisu)·리스바드(RisuBard) 소스에서 봇·모듈·플러그인이 쓸 수 있는 이름을 뽑아
// docs/RISU-API-LIST.md로 쓴다. 세 저장소는 이 저장소 옆 폴더(../RisuAI 등)에 있다고 본다.
//   node tools/risu-api-list.mjs
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const here = path.dirname(new URL(import.meta.url).pathname);
const base = path.resolve(here, "../..");
const APPS = [["RisuAI", "리스"], ["PocketRisu", "포켓"], ["RisuBard", "바드"]];
const rd = (r, f) => { try { return fs.readFileSync(path.join(base, r, f), "utf8"); } catch { return ""; } };
const uniq = (a) => [...new Set(a.filter(Boolean))].sort((x, y) => x.localeCompare(y));
const block = (src, re) => re.exec(src)?.[1] ?? "";
const fieldsOf = (body) => uniq([...body.matchAll(/^\s{2,4}(\w+)\??\s*:/gm)].map((m) => m[1]));

function extract(r) {
  const o = {};
  const cbs = rd(r, "src/ts/cbs.ts");
  o["CBS 함수 {{이름}} (괄호 안은 별칭)"] = uniq([...cbs.matchAll(/registerFunction\(\{\s*name:\s*['"]([^'"]+)['"]([\s\S]*?)(?=registerFunction\(\{|$)/g)].map((m) => {
    const al = /alias:\s*\[([^\]]*)\]/.exec(m[2]);
    return m[1] + (al && al[1].trim() ? ` (${al[1].replace(/['"\s]/g, "")})` : "");
  }));
  const lua = rd(r, "src/ts/process/scriptings.ts");
  const wrap = block(lua, /function luaCodeWrapper[\s\S]*?return `([\s\S]*?)\$\{code\}/);
  o["Lua 함수 (엔진이 넣는 것)"] = uniq([...lua.matchAll(/declareAPI\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1]));
  o["Lua 함수 (래퍼가 넣는 것)"] = uniq([...wrap.matchAll(/^\s*(?:local\s+)?function\s+([\w.:]+)|^\s*([\w.]+)\s*=\s*(?:async\()?function/gm)].map((m) => m[1] || m[2]));
  o["Lua 콜백 (봇이 정의하면 불림)"] = uniq([...lua.matchAll(/global\.get\('(\w+)'\)/g)].map((m) => m[1]).filter((x) => x !== "callListenMain"));
  o["Lua listenEdit 종류"] = uniq([...wrap.matchAll(/type == '(\w+)'/g), ...wrap.matchAll(/eventType == '(\w+)'/g)].map((m) => m[1]));
  const tr = rd(r, "src/ts/process/triggers.ts");
  o["트리거 시점 (type)"] = uniq((/type triggerMode\s*=\s*([^\n]+)/.exec(tr)?.[1] ?? "").match(/\w+/g) ?? []);
  o["트리거 효과·조건 (V1·V2 블록)"] = uniq([...tr.matchAll(/type:\s*((?:'[\w]+'\s*\|?\s*)+)/g)].flatMap((m) => m[1].match(/\w+/g)))
    .filter((x) => !o["트리거 시점 (type)"].includes(x));
  const sc = rd(r, "src/ts/process/scripts.ts");
  o["정규식 시점 (type)"] = uniq([...sc.matchAll(/['"](edit\w+)['"]/g)].map((m) => m[1]));
  o["정규식 플래그 <이름>"] = uniq([...sc.matchAll(/includes\('<?([a-z_]+)>?'\)/g)].map((m) => m[1]).filter((x) => x.length > 1));
  const lb = rd(r, "src/ts/process/lorebook.svelte.ts");
  o["로어북 데코레이터 @@이름"] = uniq([...lb.matchAll(/case '([a-z_]+)'/g)].map((m) => m[1]));
  const dts = rd(r, "src/ts/plugins/apiV3/risuai.d.ts");
  o["플러그인 v3 메서드 (Risuai.이름)"] = uniq([...dts.matchAll(/^\s{4}(\w+)\s*\(/gm)].map((m) => m[1]));
  const pl = rd(r, "src/ts/plugins/plugins.svelte.ts");
  o["플러그인 getDatabase 허용 키"] = uniq((block(pl, /export const allowedDbKeys\s*=\s*\[([\s\S]*?)\]/).match(/'(\w+)'/g) ?? []).map((x) => x.slice(1, -1)));
  const parser = rd(r, "src/ts/parser/parser.svelte.ts");
  o["화면 HTML에 남는 risu- 속성"] = uniq([...parser.matchAll(/['"](risu-[\w-]+)['"]/g)].map((m) => m[1]));
  const db = rd(r, "src/ts/storage/database.svelte.ts");
  o["봇(character) 필드"] = fieldsOf(block(db, /export interface character\s*\{([\s\S]*?)\n\}/));
  o["로어북 항목(loreBook) 필드"] = fieldsOf(block(db, /export interface loreBook\s*\{([\s\S]*?)\n\}/));
  o["정규식(customscript) 필드"] = fieldsOf(block(db, /export interface customscript\s*\{([\s\S]*?)\n\}/));
  o["페르소나(RisuPersona) 필드"] = fieldsOf(block(db, /export interface RisuPersona\s*\{([\s\S]*?)\n\}/));
  o["모듈(RisuModule) 필드"] = fieldsOf(block(rd(r, "src/ts/process/modules.ts"), /export interface RisuModule\s*\{([\s\S]*?)\n\}/));
  return o;
}

const data = Object.fromEntries(APPS.map(([r]) => [r, extract(r)]));
const head = (r) => { try { return execSync(`git -C ${path.join(base, r)} log -1 --format="%h %cs"`).toString().trim(); } catch { return "?"; } };
const lines = [
  "# 리스·포켓리스·리스바드 API 목록 (자동 생성)",
  "",
  `\`node tools/risu-api-list.mjs\`로 다시 만든다. 기준: ${APPS.map(([r, k]) => `${k} ${r}@${head(r)}`).join(" · ")}`,
  "",
  "표시: 이름만 있으면 세 앱 공통. `[리스·포켓]`처럼 붙어 있으면 그 앱에만 있다. **봇·모듈에 넣을 때는 공통만 쓴다** — 자세한 규칙은 RISU-COMPAT.md.",
  "이름이 같아도 동작이 다를 수 있다(인자·그룹 채팅·채팅 문맥). 알려진 동작 차이는 RISU-COMPAT.md 3절.",
  "",
];
for (const cat of Object.keys(data.RisuAI)) {
  const all = uniq(APPS.flatMap(([r]) => data[r][cat] ?? []));
  const tag = (n) => { const has = APPS.filter(([r]) => (data[r][cat] ?? []).includes(n)).map(([, k]) => k); return has.length === APPS.length ? n : `${n} [${has.join("·")}]`; };
  const diff = all.filter((n) => APPS.some(([r]) => !(data[r][cat] ?? []).includes(n))).length;
  lines.push(`## ${cat} — ${all.length}개${diff ? `, 차이 ${diff}개` : ", 차이 없음"}`, "", all.map((n) => "`" + tag(n) + "`").join(" · "), "");
}
fs.writeFileSync(path.join(here, "../docs/RISU-API-LIST.md"), lines.join("\n"));
console.log("docs/RISU-API-LIST.md", Object.keys(data.RisuAI).length, "묶음");
