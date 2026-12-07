// 리스 화면 그대로 보기: 미리보기·시험 창에서 퍼스트 메시지·상태창(HTML·CSS·Lua 결과)이 실제 RisuAI 채팅 화면처럼 보이게 한다.
//   - 리스 기본(다크) 테마의 색 변수(--risu-theme-*, --FontColor*)와 .chattext 규칙, prose 글꼴(0.875rem, 줄 1.25rem)을 그대로 깐다.
//   - 메시지는 리스 '표준' 테마 배치: 왼쪽 네모 아바타(3.5rem) + 이름(큰 글자) + 본문(.chattext.prose.prose-invert).
//   - 모든 규칙은 .risu-screen 안에만 걸린다(앱 화면을 건드리지 않음). 봇 CSS는 엔진(ParseMarkdown)이 .chattext 아래로 옮겨 넣은 그대로 적용된다.
//   - 글(CBS·화면 정규식·Lua editDisplay·마크다운)은 리스와 같은 순서로 엔진이 만든다: risuChatParser(visualize) → ParseMarkdown.

// 리스 기본 테마 값(RisuAI 기본 다크 + 기본 글자색). 봇 CSS가 var(--FontColorStandard) 같은 값을 읽으면 리스와 같은 색이 나온다.
export const RISU_VARS = {
  "--FontColorStandard": "#fafafa", "--FontColorBold": "#fafafa", "--FontColorItalic": "#8C8D93", "--FontColorItalicBold": "#8C8D93", "--FontColorQuote1": "#8BE9FD", "--FontColorQuote2": "#FFB86C",
  "--risu-theme-bgcolor": "#282a36", "--risu-theme-darkbg": "#21222c", "--risu-theme-borderc": "#6272a4", "--risu-theme-selected": "#44475a", "--risu-theme-draculared": "#ff5555",
  "--risu-theme-textcolor": "#f8f8f2", "--risu-theme-textcolor2": "#64748b", "--risu-theme-darkborderc": "#4b5563", "--risu-theme-darkbutton": "#374151",
  "--risu-font-family": 'Arial, system-ui, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif',
};

// scope 안에만 거는 리스 화면 CSS. 선택자 무게는 :where로 리스 원래 규칙과 같게 맞춰, 봇 CSS가 리스에서처럼 이긴다. 같은 문자열을 시험 창(문서에 한 번)과 미리보기(그림자 DOM)에 쓴다.
export function risuCss(scope = ".risu-screen") {
  const S = scope, W = `:where(${scope})`, vars = Object.entries(RISU_VARS).map(([k, v]) => `${k}:${v}`).join(";");
  return `${S}{${vars};--risu-font-ui:var(--risu-font-family);--risu-font-prose:var(--risu-font-family);color-scheme:dark;position:relative;isolation:isolate;background:var(--risu-theme-bgcolor);color:var(--risu-theme-textcolor);font-family:var(--risu-font-family);font-size:16px;line-height:1.5;text-align:left}
${W} *{box-sizing:border-box}
${W} :where(*,::before,::after){border:0 solid;margin:0;padding:0}
${W} :where(button,input,select,textarea){font:inherit;color:inherit;background:transparent;border-radius:0;letter-spacing:inherit}
${W} :where(button,[role=button]){cursor:pointer}
${W} :where(img,svg,video,canvas,audio,iframe,embed,object){display:block;vertical-align:middle}
${W} :where(img,video){max-width:100%;height:auto}
${W} :where(ol,ul,menu){list-style:none}
${W} :where(a){color:inherit;text-decoration:inherit}
${W} :where(h1,h2,h3,h4,h5,h6){font-size:inherit;font-weight:inherit}
${W} :where(table){border-collapse:collapse;text-indent:0;border-color:inherit}
${W} :where(summary){display:list-item}
${W} :where([hidden]:not([hidden=until-found])){display:none!important}
${W} .risu-bg{position:absolute;inset:0;z-index:-1;overflow:hidden}
${W} .risu-chat{display:flex;justify-content:center;max-width:100%}
${W} .risu-card{display:flex;flex-direction:row;align-items:flex-start;flex-grow:1;max-width:100%;margin:.25rem 1rem;padding:.5rem;color:var(--risu-theme-textcolor)}
${W} .risu-icon{flex:none;width:3.5rem;height:3.5rem;min-width:3.5rem;border:1px solid var(--risu-theme-textcolor2);border-radius:.375rem;box-shadow:0 10px 15px -3px rgb(0 0 0/.1),0 4px 6px -4px rgb(0 0 0/.1);background:var(--risu-theme-textcolor2) center/cover no-repeat;display:flex;align-items:center;justify-content:center;color:var(--risu-theme-bgcolor);font-weight:700;font-size:1.25rem;overflow:hidden}
${W} .risu-col{display:flex;flex-direction:column;margin-left:1rem;width:100%;max-width:100%;min-width:0}
${W} .risu-name{font-size:1.25rem;line-height:1.75rem;color:var(--risu-theme-textcolor);display:flex;align-items:center;gap:.5rem;max-width:calc(100% - .5rem)}
${W} .risu-name .risu-tools{margin-left:auto;display:flex;align-items:center;gap:2px;font-size:13px}
${W} .chat-width{max-width:calc(100% - .5rem);word-break:normal;overflow-wrap:anywhere}
${W} .chattext{display:block;font-size:.875rem;line-height:1.25rem;color:var(--risu-theme-textcolor);font-family:var(--risu-font-prose);min-width:0}
${W} .chattext p{color:var(--FontColorStandard);margin:1.25em 0}
${W} .chattext p:first-child{margin-top:.3rem}
${W} .chattext em{color:var(--FontColorItalic);font-style:italic}
${W} .chattext strong{color:var(--FontColorBold);font-weight:600}
${W} .chattext strong em,${W} .chattext em strong{color:var(--FontColorItalicBold)}
${W} .chattext x-em{color:var(--FontColorItalicBold);font-style:italic;font-weight:bold}
${W} .chattext mark[risu-mark="quote1"]{background:transparent;color:var(--FontColorQuote1)}
${W} .chattext mark[risu-mark="quote2"]{background:transparent;color:var(--FontColorQuote2)}
${W} .chattext mark[risu-mark="blockquote1"]{border-left:4px solid var(--FontColorQuote1);background:color-mix(in srgb,transparent 90%,var(--FontColorQuote1) 10%);padding:.5rem 1rem;color:var(--FontColorQuote1)}
${W} .chattext mark[risu-mark="blockquote2"]{border-left:4px solid var(--FontColorQuote2);background:color-mix(in srgb,transparent 90%,var(--FontColorQuote2) 10%);padding:.5rem 1rem;color:var(--FontColorQuote2)}
${W} .chattext :where(h1,h2,h3,h4){color:var(--risu-theme-textcolor);font-weight:700;line-height:1.3}
${W} .chattext :where(h1){font-size:2.25em;margin:0 0 .89em}${W} .chattext :where(h2){font-size:1.5em;margin:2em 0 1em}${W} .chattext :where(h3){font-size:1.25em;margin:1.6em 0 .6em}${W} .chattext :where(h4){margin:1.5em 0 .5em}
${W} .chattext :where(a){color:#93c5fd;text-decoration:underline;font-weight:500}
${W} .chattext :where(ul,ol){padding-left:1.625em;margin:1.25em 0}${W} .chattext :where(ul){list-style:disc}${W} .chattext :where(ol){list-style:decimal}${W} .chattext :where(li){margin:.5em 0}
${W} .chattext :where(blockquote){font-style:italic;border-left:.25rem solid var(--risu-theme-borderc);padding-left:1em;margin:1.6em 0;color:var(--risu-theme-textcolor)}
${W} .chattext :where(hr){border:0;border-top:1px solid var(--risu-theme-darkborderc);margin:3em 0}
${W} .chattext :where(code){font-weight:600;font-size:.875em}${W} .chattext :where(pre){background:color-mix(in srgb,var(--risu-theme-darkbg) 86%,var(--risu-theme-bgcolor));padding:.85em 1.15em;border-radius:.375rem;overflow-x:auto;margin:1.7em 0}
${W} .chattext :where(table){width:100%;border-collapse:collapse;margin:2em 0;font-size:.875em}${W} .chattext :where(th){border-bottom:1px solid var(--risu-theme-borderc);text-align:left;padding:0 .57em .57em}${W} .chattext :where(td){border-bottom:1px solid var(--risu-theme-darkborderc);padding:.57em}
${W} .chattext :where(img){max-width:100%;margin:2em 0}
${W} .chattext :where(details){margin:.5em 0}
${W} .chattext [risu-btn],${W} .chattext [risu-trigger]{cursor:pointer}
${W} .x-risu-button-default{border:1px solid var(--risu-theme-darkborderc);color:var(--risu-theme-textcolor);border-radius:.375rem;padding:.5rem 1rem;background:var(--risu-theme-darkbutton)}
${W} .x-risu-risu-comment{border:1px solid var(--risu-theme-darkborderc);background:var(--risu-theme-darkbg);color:var(--risu-theme-textcolor);border-radius:.375rem;padding:.5rem 1rem}
${W} .risu-empty{color:var(--risu-theme-textcolor2);padding:1rem 1.5rem;font-size:.875rem}`;
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// 시험 창에서 메시지 옆에 붙는 앱 단추(수정·삭제·첫 메시지 넘기기·쓰인 로어북)용. 리스 화면 안에서도 눈에 띄지 않게
export const RISU_TOOLS_CSS = `.risu-tools{margin-left:auto;display:inline-flex;align-items:center;gap:2px;font:12px/1 system-ui,sans-serif;color:var(--risu-theme-textcolor2)}
.risu-tools button{all:unset;cursor:pointer;width:24px;height:24px;display:grid;place-items:center;border-radius:6px;color:var(--risu-theme-textcolor2)}
.risu-tools button:hover,.risu-tools button:focus-visible{background:var(--risu-theme-selected);color:var(--risu-theme-textcolor)}
.risu-tools svg{display:block;width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.risu-tools .flip svg{transform:scaleX(-1)}.risu-tools .acts{display:inline-flex;opacity:0}.risu-chat:hover .acts,.risu-chat:focus-within .acts{opacity:1}
.risu-why{display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin-top:8px;font:12px/1.4 system-ui,sans-serif;color:var(--risu-theme-textcolor2)}
.risu-why button{all:unset;cursor:pointer;background:var(--risu-theme-selected);color:var(--risu-theme-textcolor);border-radius:6px;padding:1px 8px}
.risu-status{color:var(--risu-theme-textcolor2);font:13px system-ui,sans-serif;padding:.5rem 1.5rem}`;

// 메시지 한 개의 겉모양(리스 표준 테마). html은 엔진이 만든 본문(이미 정리된 HTML)
export function risuMsgHtml({ name, avatar, html, role = "char", i = -1 }) {
  const icon = avatar ? `<div class="risu-icon" style="background-image:url(&quot;${esc(avatar)}&quot;)"></div>` : `<div class="risu-icon">${esc(String(name || "?").slice(0, 1))}</div>`;
  return `<div class="risu-chat" data-role="${role === "user" ? "user" : "char"}" data-i="${i}"><div class="risu-card">${icon}<span class="risu-col"><div class="risu-name chat-width"><span>${esc(name)}</span></div><span class="text chat-width chattext prose prose-invert minw-0">${html}</span></span></div></div>`;
}

// 리스가 화면에 그리는 순서 그대로 본문 HTML 만들기
export async function risuBody(E, c, data, i, role) {
  const shown = E.risuChatParser(data ?? "", { chara: c, chatID: i, rmVar: true, visualize: true, cbsConditions: { chatRole: role, firstmsg: i < 0 } });
  return E.ParseMarkdown(shown, c, "normal", i, { chatRole: role, firstmsg: i < 0 });
}
// 배경: 봇 배경 HTML + 켜진 모듈의 배경 임베딩(리스와 같이 한데 붙여 'back'으로)
export async function risuBack(E, c) {
  let mods = ""; try { mods = (E.getModules?.() ?? []).map((m) => m?.backgroundEmbedding).filter(Boolean).join("\n"); } catch {}
  const src = (c.backgroundHTML || "") + (mods ? "\n" + mods : "");
  return src.trim() ? E.ParseMarkdown(E.risuChatParser(src, { chara: c }), c, "back") : "";
}

// 버튼 누름(risu-btn·risu-trigger) 찾기: 리스처럼 가장 가까운 버튼을 올라가며 찾는다
export const risuButton = (target) => target?.closest?.("[risu-trigger],[risu-btn]") ?? null;
