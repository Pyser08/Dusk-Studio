// 응답 복구 — 봇빌더 v1.2.6(magarindev-ctrl/BotBuilder, src/core.js)에서 옮김.
// 1) 원문 블록: JSON 뒤의 <<<이름>>> … <<</이름>>> 를 꺼내 {"block":"이름"} 자리에 넣는다(긴 코드·본문의 이스케이프 오류를 없앰).
// 2) 관대한 JSON 정규화: 주석·후행 쉼표·문자열 안 줄바꿈·비표준 역슬래시·여분 닫는 괄호를 고친다(고친 내용은 fixes로 알림).
// 3) 끊긴 응답·문법 오류는 위치와 앞뒤 원문을 담아 알린다.
// 4) CBS 검사: 리스에서 동작하지 않는 {{else}} 표기, 짝이 안 맞는 {{#if}}.

export class TruncatedResponseError extends Error { constructor(message) { super(message); this.name = 'TruncatedResponseError'; this.truncated = true; } }
export class BlockReferenceError extends Error { constructor(message, names) { super(message); this.name = 'BlockReferenceError'; this.blocks = true; this.blockNames = names; } }
export class JsonSyntaxError extends Error { constructor(message, detail) { super(message); this.name = 'JsonSyntaxError'; this.syntax = true; this.detail = detail; } }

const BLOCK_NAME = /^[A-Za-z0-9_.-]{1,40}$/;
const n = (x) => x.toLocaleString('ko-KR');

// ---------- 원문 블록 ----------
export function extractBlocks(raw) {
  const blocks = new Map(), parts = [];
  // 여는 태그는 줄 하나를 차지(들여쓰기 허용)하거나 JSON 닫는 } 바로 뒤 줄 끝. 닫는 태그는 어디에 붙어 있어도 받는다.
  const open = /(^|\})[ \t]*<<<\s*([^<>\r\n\/]{1,60}?)\s*>>>[ \t\r]*$/gm;
  let cursor = 0, m;
  while ((m = open.exec(raw))) {
    const tagStart = m.index + m[1].length, name = m[2];
    if (!BLOCK_NAME.test(name)) throw new Error('블록 이름은 영문·숫자·_ 1~40자여야 합니다: ' + name);
    if (blocks.has(name)) throw new Error('블록 이름이 중복됩니다: <<<' + name + '>>>');
    const bodyStart = m.index + m[0].length;
    const close = new RegExp('<<<\\s*/\\s*' + name.replace(/[.-]/g, '\\$&') + '\\s*>>>', 'g');
    close.lastIndex = bodyStart;
    const c = close.exec(raw);
    if (!c) throw new TruncatedResponseError(`응답이 중간에 끊겼어요 · 블록 <<<${name}>>>이 닫히지 않았어요(${n(raw.length)}자 받음). 다시 요청하거나 더 작게 나눠 요청해 주세요.`);
    blocks.set(name, raw.slice(bodyStart, c.index).replace(/^\r?\n/, '').replace(/\r?\n[ \t]*$/, '').replace(/[ \t]+$/, ''));
    parts.push(raw.slice(cursor, tagStart)); cursor = c.index + c[0].length; open.lastIndex = cursor;
  }
  parts.push(raw.slice(cursor));
  return { text: parts.join(''), blocks };
}
// 참조는 {"block":"이름"}. 정확히 "<<<이름>>>" 모양인 문자열도 참조로 본다(빠진 블록을 글자 그대로 저장하지 않게).
const blockName = (v) => (typeof v === 'string' ? v.trim().replace(/^<<<(.+?)>>>$/, '$1') : null);
const isTagString = (v) => typeof v === 'string' && /^\s*<<<[A-Za-z0-9_.-]{1,40}>>>\s*$/.test(v);
function resolveBlocks(value, blocks, used) {
  if (Array.isArray(value)) return value.map((v) => resolveBlocks(v, blocks, used));
  if (value && typeof value === 'object') {
    const names = Object.keys(value);
    if (names.length === 1 && names[0] === 'block') {
      const name = blockName(value.block);
      if (name === null || !blocks.has(name)) throw new BlockReferenceError('참조한 블록이 응답에 없어요: <<<' + value.block + '>>>', [...blocks.keys()]);
      used.add(name); return blocks.get(name);
    }
    return Object.fromEntries(names.map((k) => [k, resolveBlocks(value[k], blocks, used)]));
  }
  if (isTagString(value)) {
    const name = blockName(value);
    if (!blocks.has(name)) throw new BlockReferenceError('참조한 블록이 응답에 없어요: <<<' + name + '>>>', [...blocks.keys()]);
    used.add(name); return blocks.get(name);
  }
  return value;
}
export function applyBlocks(response, blocks) {
  const used = new Set(), out = resolveBlocks(response, blocks, used);
  const unused = [...blocks.keys()].filter((k) => !used.has(k));
  if (unused.length) throw new BlockReferenceError('JSON이 참조하지 않는 블록이 있어요: ' + unused.map((k) => '<<<' + k + '>>>').join(', ') + '. 블록을 쓸 자리에는 {"block":"이름"} 객체를 넣어야 해요.', unused);
  return out;
}

// ---------- 관대한 JSON 정규화 ----------
function sanitizeJsonMechanics(text) {
  let out = '', quoted = false, comments = 0, controls = 0, escapes = 0, ambiguous = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '\\') {
        const next = text[i + 1];
        if (next === undefined) { out += ch; continue; }
        if (next === 'u' && /^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) { out += text.slice(i, i + 6); i += 5; continue; }
        if ('"\\/bfnrt'.includes(next)) { if (next === 'b' || next === 'f') ambiguous++; out += ch + next; i++; continue; }
        if (next === '\n' || next === '\r' || next === '\t') { out += '\\\\'; escapes++; continue; }
        out += '\\\\' + next; escapes++; i++; continue;
      }
      if (ch === '"') { quoted = false; out += ch; continue; }
      if (ch === '\n') { out += '\\n'; controls++; continue; }
      if (ch === '\r') { out += '\\r'; controls++; continue; }
      if (ch === '\t') { out += '\\t'; controls++; continue; }
      out += ch; continue;
    }
    if (ch === '"') { quoted = true; out += ch; continue; }
    if (ch === '/' && text[i + 1] === '/') { const nl = text.indexOf('\n', i + 2); comments++; if (nl < 0) break; i = nl - 1; continue; }
    if (ch === '/' && text[i + 1] === '*') { const end = text.indexOf('*/', i + 2); if (end >= 0) { comments++; i = end + 1; continue; } }
    out += ch;
  }
  return { text: out, comments, controls, escapes, ambiguous };
}
function stripTrailingCommas(text) {
  let out = '', quoted = false, escaped = false, removed = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) { out += ch; if (escaped) escaped = false; else if (ch === '\\') escaped = true; else if (ch === '"') quoted = false; continue; }
    if (ch === '"') { quoted = true; out += ch; continue; }
    if (ch === ',') { let j = i + 1; while (j < text.length && /\s/.test(text[j])) j++; if (text[j] === '}' || text[j] === ']') { removed++; continue; } }
    out += ch;
  }
  return { text: out, removed };
}
function findExtraCloser(text) {
  const stack = []; let quoted = false, escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) { if (escaped) escaped = false; else if (ch === '\\') escaped = true; else if (ch === '"') quoted = false; continue; }
    if (ch === '"') { quoted = true; continue; }
    if (ch === '{' || ch === '[') { stack.push(ch); continue; }
    if (ch === '}' || ch === ']') { const expected = ch === '}' ? '{' : '['; if (!stack.length || stack.at(-1) !== expected) return i; stack.pop(); }
  }
  return -1;
}
// 고칠 수 있으면 { text, fixes }, 아니면 null. 이스케이프되지 않은 따옴표 같은 건 고치지 않는다(뜻이 바뀔 수 있음).
export function repairJson(text) {
  const fixes = [], s = sanitizeJsonMechanics(text);
  if (s.escapes && s.ambiguous) return null; // 정규식의 \b·\f가 섞이면 백스페이스로 바뀔 수 있어 손대지 않는다
  if (s.comments) fixes.push(`주석 ${s.comments}개 제거`);
  if (s.controls) fixes.push(`문자열 안 제어문자 ${s.controls}개 이스케이프`);
  if (s.escapes) fixes.push(`비표준 역슬래시 ${s.escapes}개 보정`);
  const c = stripTrailingCommas(s.text); let cur = c.text;
  if (c.removed) fixes.push(`후행 쉼표 ${c.removed}개 제거`);
  for (let i = 0; i < 3; i++) {
    try { JSON.parse(cur); return { text: cur, fixes }; } catch { /* 계속 */ }
    const pos = findExtraCloser(cur); if (pos < 0) return null;
    const ch = cur[pos]; cur = cur.slice(0, pos) + cur.slice(pos + 1);
    fixes.push(`여분 닫는 괄호 '${ch}' 1개 제거(${n(pos)}자 부근)`);
  }
  try { JSON.parse(cur); return { text: cur, fixes }; } catch { return null; }
}

// ---------- 끊김·문법 오류 진단 ----------
function* jsonSpans(raw) {
  let start = -1, stack = [], quoted = false, escaped = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (start < 0) {
      if (ch !== '{') continue;
      let j = i + 1; while (j < raw.length && /\s/.test(raw[j])) j++;
      if (raw[j] !== '"' && raw[j] !== '}') continue;
      start = i; stack = [ch]; quoted = false; escaped = false; continue;
    }
    if (quoted) { if (escaped) escaped = false; else if (ch === '\\') escaped = true; else if (ch === '"') quoted = false; continue; }
    if (ch === '"') { quoted = true; continue; }
    if (ch === '{' || ch === '[') { stack.push(ch); continue; }
    if (ch === '}' || ch === ']') {
      if (stack.at(-1) !== (ch === '}' ? '{' : '[')) { start = -1; stack = []; continue; }
      stack.pop(); if (!stack.length) { yield { chunk: raw.slice(start, i + 1), start, end: i + 1 }; start = -1; }
    }
  }
  if (start >= 0) yield { chunk: raw.slice(start), start, end: raw.length, open: true };
}
export const jsonSpanList = (raw) => [...jsonSpans(raw)];
export const jsonTruncated = (raw) => jsonSpanList(raw).some((s) => s.open);
function lineColumnOffset(text, line, column) {
  let cur = 1, off = 0;
  while (cur < line && off < text.length) { const nl = text.indexOf('\n', off); if (nl < 0) return -1; off = nl + 1; cur++; }
  return Math.min(text.length, off + Math.max(0, column - 1));
}
export function jsonSyntaxError(text) {
  const spans = jsonSpanList(text).filter((s) => !s.open);
  const broken = spans.map((s) => s.chunk).filter((c) => { try { JSON.parse(c); return false; } catch { return true; } });
  const cand = broken.find((c) => c.includes('"schemaVersion"')) ?? broken.sort((a, b) => b.length - a.length)[0];
  if (!cand) {
    // 본문이 비어 오면 대개 출력 한도를 생각(thinking)에 다 쓴 경우다
    if (!String(text ?? '').trim()) return new TruncatedResponseError('모델이 본문 없이 답을 끝냈어요. 출력 한도에 닿았을 수 있어요(생각하는 모델은 생각도 한도 안에서 써요). 설정 › 모델 › 길이에서 ‘최대 응답’을 늘려 주세요.');
    return new Error('완전한 JSON 응답 객체를 찾지 못했어요. 응답이 잘렸거나 JSON 없이 답했는지 확인해 주세요. 계속 그러면 설정 › 모델 › 길이에서 ‘최대 응답’(출력 한도)을 늘려 보세요.');
  }
  let reason = ''; try { JSON.parse(cand); } catch (e) { reason = e.message; }
  const atPos = /position (\d+)/.exec(reason), atLine = /line (\d+) column (\d+)/.exec(reason);
  const pos = atPos ? Number(atPos[1]) : atLine ? lineColumnOffset(cand, Number(atLine[1]), Number(atLine[2])) : findExtraCloser(cand);
  const snippet = pos >= 0 ? cand.slice(Math.max(0, pos - 40), pos + 40) : '';
  const detail = (pos >= 0 ? n(pos) + '자 부근' : '위치 불명') + (snippet ? ' ' + JSON.stringify(snippet) : '') + (reason ? ' · ' + reason.replace(/ in JSON at position \d+.*$/, '') : '');
  return new JsonSyntaxError('응답의 JSON 문법이 깨졌어요 · ' + detail + '. 흔한 원인은 문자열 안의 이스케이프되지 않은 큰따옴표예요. 긴 코드·본문은 <<<이름>>> 블록으로 보내면 이스케이프가 필요 없어요.', detail);
}

// ---------- CBS 검사 ----------
export function cbsIssues(text) {
  if (typeof text !== 'string' || !text.includes('{{')) return [];
  const issues = [];
  const bad = text.match(/\{\{\s*(?:#?else|elseif|else\s+if)\b[^}]*\}\}/gi) ?? [];
  if (bad.length) issues.push(`${bad.length}곳의 ${[...new Set(bad.map((x) => x.replace(/\s+/g, '')))].join(', ')}: 리스 CBS의 else는 {{:else}}예요. 다른 표기는 글자 그대로 보이고 조건 분기가 깨져요.`);
  const opens = (text.match(/\{\{#(?:if|if_pure|when)\b/g) ?? []).length;
  const closes = (text.match(/\{\{\/(?:if|if_pure|when)?\}\}/g) ?? []).length;
  if (opens !== closes) issues.push(`조건 블록 짝이 맞지 않아요: {{#if}} 계열 ${opens}개, {{/if}} 계열 ${closes}개.`);
  const elses = (text.match(/\{\{:else\}\}/g) ?? []).length;
  if (elses > opens) issues.push(`{{:else}}가 ${elses}개로 조건 블록 ${opens}개보다 많아요.`);
  return issues;
}
// 수정안의 모든 문자열에서 CBS 문제를 모은다
export function packetCbsIssues(value, path = '') {
  const out = [];
  const walk = (v, p) => { if (typeof v === 'string') { for (const m of cbsIssues(v)) out.push((p ? p + ': ' : '') + m); } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, p)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, v.comment || v.name || p); };
  walk(value, path);
  return [...new Set(out)];
}
