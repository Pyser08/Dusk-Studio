// Dusk Studio 안내서(GitHub Pages, docs/site) 만들기: 페이지 내용은 여기 한 곳에 두고 같은 틀로 찍는다.
// 모양·검색·목차는 Dusk Atelier 안내서와 같은 assets(site.css·site.js·widgets.js)를 쓴다. 실행: node tools/build-site.mjs
import fs from "node:fs"; import path from "node:path";
const out = path.resolve(import.meta.dirname, "../docs/site"), V = "20261215a";
const REL = "https://github.com/Pyser08/Dusk-Studio/releases/latest/download/";
const note = (ico, html, cls = "note") => `<div class="${cls}"><span class="ico">${ico}</span><div>${html}</div></div>`;
const tip = (ico, html) => note(ico, html, "tip");
const shot = (f, cap) => `<img class="shot" src="../assets/img/${f}" alt="${cap}" loading="lazy"><span class="cap2">${cap}</span>`;
const check = (key, title, items) => `<div class="demo"><h4>체크리스트 · ${title}</h4><p class="cap">누르면 체크돼요. 이 기기의 브라우저에 진행이 저장돼요.</p><ul class="check" data-key="${key}">${items.map((x) => `<li><div>${x}</div></li>`).join("")}</ul><div class="meter"><i></i></div><small class="meter-l" style="color:var(--mute)"></small></div>`;
const qa = (q, a) => `<details class="qa"><summary>${q}</summary><div>${a}</div></details>`;
const ORDER = ["start", "connect", "make", "kinds", "map", "check", "examples", "art", "update", "faq"];
const P = {};
P.start = { t: "처음 사용자 가이드", ey: "처음이라면", lead: "내려받고, 켜고, AI를 연결해 첫 봇을 만들기까지예요.", body: `
<h2 id="what">Dusk Studio는</h2>
<p>리스(RisuAI) 봇을 <b>지도처럼 펼쳐 놓고</b> 만드는 데스크톱 앱이에요. 로어북 하나가 노드 하나예요. 인물·지역·세계관을 끌어다 붙이며 만들고, 리스와 같은 엔진으로 앱 안에서 바로 시험해요. 결과는 charx·PNG·JSON으로 내보내 리스·포켓리스에서 그대로 써요.</p>
${shot("04-example-map.jpg", "예제 「등불섬 연대기」를 연 지도")}
<h2 id="install">설치</h2>
${check("install", "내려받고 열기", [
  `내 컴퓨터에 맞는 파일 받기 — <a href="${REL}Dusk-Studio-win-x64.exe">Windows (.exe)</a> · <a href="${REL}Dusk-Studio-mac-arm64.dmg">macOS 애플 실리콘 (.dmg)</a> · <a href="${REL}Dusk-Studio-mac-x64.dmg">macOS 인텔 (.dmg)</a> · <a href="${REL}Dusk-Studio-linux-x86_64.AppImage">Linux (AppImage)</a>`,
  "Windows: SmartScreen이 뜨면 <b>추가 정보 → 실행</b>",
  `macOS: ‘손상되었거나 열 수 없음’이 뜨면 터미널에서 <code>xattr -cr "/Applications/Dusk Studio.app"</code>`,
  "Linux: <code>chmod +x</code> 후 실행",
  "앱을 켜면 루네가 말풍선으로 화면을 짚어 줘요. 끝까지 따라가 보세요"])}
${tip("💡", `서명하지 않은 베타라서 처음 한 번만 운영체제가 막아요. 파일 이름에 판 이름이 없어서 위 링크는 늘 <a href="https://github.com/Pyser08/Dusk-Studio/releases/latest">최신 판</a>을 받아요. 압축본(Windows <code>.zip</code>, Linux <code>.tar.gz</code>)도 있어요.`)}
<h2 id="first">처음 켜면</h2>
${shot("07-tour.jpg", "처음 안내 — 루네가 말풍선으로 짚어 줘요")}
<ul><li>홈 입력칸에 만들고 싶은 봇을 <b>말로</b> 적으면 AI가 초안을 만들어요(AI 연결이 필요해요).</li><li><b>빈 봇</b>은 처음부터 직접, <b>파일 가져오기</b>는 리스 charx·PNG·JSON을 불러와요.</li><li><b>예제</b>로 견본 봇 두 개를 바로 열어 볼 수 있어요.</li><li>안내를 다시 보려면 <b>더 보기 › 튜토리얼 다시 보기</b>.</li></ul>
<h2 id="next">다음으로</h2>
<div class="cards"><a class="card" href="connect.html"><img src="../assets/img/rune-thinking.webp" alt=""><div><b>AI 연결하기</b><span>구독·Copilot·API 키</span></div></a><a class="card" href="examples.html"><img src="../assets/img/rune-wink.webp" alt=""><div><b>예제와 튜토리얼</b><span>견본 봇으로 둘러보기</span></div></a><a class="card" href="map.html"><img src="../assets/img/rune-cheer.webp" alt=""><div><b>지도와 노드</b><span>만드는 법</span></div></a></div>
<h2 id="license">라이선스와 도움 주신 분들</h2>
<p>AGPL-3.0이에요. 리스바드 엔진(GPL-3.0)을 함께 묶고, Dusk Comfy(soya님 Comfy공방 개조판, AGPL-3.0)가 앱 안에 들어 있어요. <b>봇빌더</b>, <b>SDStudio</b>, <b>Comfy 공방</b>, <b>Risu64</b> 개발자님들께 감사드려요.</p>` };
P.connect = { t: "AI 연결하기", ey: "AI 연결", lead: "구독으로, Copilot으로, 또는 API 키로 연결해요. 키는 이 컴퓨터에 암호화해 둬요.", body: `
<h2 id="where">어디서</h2>
<p>오른쪽 위 <b>AI 연결하기</b>(또는 <b>더 보기 › 설정 › AI 연결</b>) › <b>+ 연결 추가</b>에서 고르고, <b>메인·보조 모델</b>에서 모델을 정해요.</p>
${note("🔐", "키·토큰은 운영체제 보안 저장소로 암호화해 이 컴퓨터에만 둬요. 요청은 고른 공급자에게만 가요.")}
<h2 id="sub">구독으로 (키 없이)</h2>
<p><b>Claude Code (구독)</b> · <b>Codex (구독)</b>: Claude Pro·Max나 ChatGPT 구독으로 써요. 터미널에서 <code>claude</code>나 <code>codex</code>를 한 번 실행해 로그인해 두면 끝이에요. 요청마다 CLI를 실행해서 첫 답이 몇 초 느려요.</p>
<h2 id="copilot">GitHub Copilot</h2>
${shot("06-copilot.jpg", "GitHub Copilot 연결 카드")}
<ol><li><b>+ 연결 추가 › GitHub Copilot</b>.</li><li><b>GitHub로 로그인</b>을 누르면 브라우저가 열려요. 앱에 뜬 코드(클립보드에도 복사돼요)를 github.com/login/device에 넣고 승인해요.</li><li><b>모델 불러오기</b> 후 <b>메인·보조 모델</b>에서 골라요.</li></ol>
<p>API 주소는 기본 <code>https://api.githubcopilot.com</code>이고, 기업·조직 계정이면 그 계정의 주소를 알아서 써요. Copilot 구독(무료 포함)이 있는 계정이어야 해요.</p>
<h2 id="key">API 키로</h2>
<ul><li><b>OpenAI · Anthropic · DeepSeek · OpenRouter</b> 등: 키를 붙여 넣고 <b>모델 불러오기</b>.</li><li><b>Gemini Studio</b>: Google AI Studio 키를 넣어요.</li><li><b>Vertex AI</b>: Google Cloud 콘솔 › IAM › 서비스 계정 › 키 만들기(JSON)를 통째로 붙여 넣고 지역(예: <code>global</code>)을 적어요. Vertex AI 사용자 권한이 필요해요.</li><li><b>직접 입력(OpenAI 호환)</b>: 주소(…/v1까지)와 요청 형식(OpenAI 호환·Anthropic·Gemini)을 정해요.</li></ul>
<h2 id="models">메인·보조 모델과 길이</h2>
<p><b>메인</b>은 봇 만들기·시험 대화에, <b>보조</b>는 모순 검사 같은 가벼운 일에 써요. 보조를 비우면 메인을 써요.</p>
${tip("📏", "<b>길이 › 최대 컨텍스트</b>가 작으면 요청을 못 만들어요. 로어북이 큰 봇은 16000 이상을 권해요.")}
<h2 id="fail">안 될 때</h2>
<p>실패하면 AI 대화 칸에 이유가 빨간 글씨로 떠요. “이유 없이 요청을 거절했어요”가 뜨면 연결 주소·모델 이름·키를 확인하세요. 더 많은 경우는 <a href="faq.html">자주 묻는 질문</a>에 있어요.</p>` };
P.make = { t: "봇 만들기 · 고치기", ey: "만들기", lead: "말로 시키고, 직접 고치고, 되돌려요.", body: `
<h2 id="ai">AI에게 시키기</h2>
<p>아래 입력줄에 “호감도 상태창 만들어 줘”, “츤데레 소꿉친구로 바꿔 줘”처럼 적으면 AI가 고칠 내용을 먼저 보여 줘요. <b>바로 적용</b>을 켜면 확인 없이 들어가요.</p>
<h2 id="views">카드와 지도</h2>
<p>위쪽 <b>카드 / 지도</b>로 보는 방식을 바꿔요. 카드는 목록이고, 지도는 노드를 펼쳐 놓은 판이에요(<a href="map.html">지도와 노드</a>).</p>
${shot("01-map.jpg", "지도 보기")}
<h2 id="find">찾기 · 실행</h2>
<p><kbd>⌘K</kbd> / <kbd>Ctrl K</kbd>로 기능·노드를 이름으로 찾아 바로 실행해요. 머리줄 화살표로 <b>되돌리기 / 다시 하기</b>.</p>
<h2 id="code">코드 칸</h2>
<p>Lua·정규식·HTML 칸은 코드 편집기예요. 코드 속 변수·로어북 이름을 누르면 지도에서 그 노드를 보여 줘요.</p>` };
P.kinds = { t: "모듈 · 페르소나 · 플러그인", ey: "만들기", lead: "봇 말고도 리스에서 쓰는 모듈(.risum), 페르소나, 플러그인(.js)을 만들어요.", body: `
<h2 id="module">모듈</h2>
${shot("08-module.jpg", "날씨 모듈 — 시험 봇에 켜고 ‘AI가 받는 글’로 확인")}
<p>여러 봇에 같이 끼우는 로어북·정규식·Lua 묶음이에요. 홈 입력칸 왼쪽에서 <b>모듈</b>을 고르고 “호감도 상태창”, “날씨 시스템”처럼 적으면 AI가 모듈로 초안을 만들어요. 비워 두고 보내거나 <b>빈 모듈</b>을 누르면 빈 모듈이 생겨요.</p>
<ul><li>지도·노드·그룹·블럭·꾸러미·시험 문장·모순 검사·AI에게 시키기는 봇과 똑같이 써요. 모듈이 지원하지 않는 첫 메시지·설명·대표 그림·표정·기본 변수 칸만 없어요.</li><li>모듈은 <b>시험 봇</b>에 켜서 확인해요. 지도 위쪽 <b>모든 봇에 켜기</b>(카드 보기에선 <b>모든 봇에서 켜기</b>)를 켜면 시험 문장·미리보기·AI가 받는 글·시험 대화가 그 봇으로 돌아가요. 꺼져 있으면 미리보기와 시험 칸에 켜기 버튼이 떠요.</li><li>모듈엔 기본 변수가 없어서, 꾸러미·게이지의 <b>시작값</b>은 <b>처음 값 넣기</b> 블럭(보낼 때, 한 번만)으로 들어가요.</li><li>봇 쪽에서는 카드 보기 이름 아래 칩으로 그 봇에만 모듈을 켜요.</li><li>내보내기는 <b>더 보기 › risum 내보내기</b>, 가져오기는 홈 <b>파일 가져오기</b>에서 <code>.risum</code>을 골라요.</li></ul>
<h2 id="persona">페르소나</h2>
${shot("13-persona-map.jpg", "페르소나 지도 — 노드를 누르면 오른쪽에서 고쳐요")}
<p>시험 대화에서 ‘나’로 쓰는 인물이에요. 홈 <b>페르소나</b>로 만들면 <b>지도</b>로 열려요. 가운데가 페르소나, 둘레가 섹션(기본 정보·외모·핵심 정체성·성향·감정·말투…)이에요. 노드를 누르면 오른쪽 패널에 그 카드가 열리고, 가운데 노드를 누르면 이름·그림·전체 글이 나와요. AI 입력줄은 봇 화면처럼 지도 아래에 있어요.</p>
<ul><li>노드에는 <b>채운 칸 수</b>와 짧은 요약이 보여요. 빈 섹션은 흐리고 선이 점선이에요.</li><li>노드의 <b>스위치</b>를 끄면 그 섹션은 페르소나 글에서 빠져요. 적은 값은 남아 있어서 다시 켜면 그대로 돌아와요.</li><li>지도를 줄이면 섹션이 색 칸으로 바뀌어요.</li><li>보기만 지도예요. 저장은 페르소나 글 하나라서 리스·다른 앱에서도 그대로 써요.</li><li>위쪽 <b>지도 | 카드</b>로 바꿀 수 있고, 페르소나마다 마지막 보기를 기억해요.</li></ul>
${shot("09-persona.jpg", "카드 보기 — 섹션마다 카드 · 오른쪽 위에 채운 칸 수")}
<p><b>카드</b> 보기에서는 모든 섹션을 한 번에 채워요. 빈 칸은 글에 넣지 않아요.</p>
<ul><li><b>채운 칸</b>: 이름 아래 막대와 카드마다 붙은 숫자로 얼마나 채웠는지 보여요.</li><li><b>성향</b>: 인물 노드와 같은 10가지 막대(관계 주도성·다정함…)를 끌거나 ←→ 키로 움직여요. 가운데(보통)에서 뚜렷하게 옮긴 것만 ‘핵심 정체성’ 끝에 <code>- Tendencies:</code> 한 줄로 들어가요. 리스에서도 그냥 글로 읽혀요.</li><li>칸마다 예시가 흐리게 보이고, 마우스를 올리면 영어 원문 설명이 나와요. 아는 칸만 채우면 돼요.</li><li>맨 위 <b>Reading Note</b> 한 줄은 AI에게 시트를 읽는 법을 알려 줘요. 저절로 들어가요.</li><li><b>성인 항목</b>은 나이 칸이 18살 이상일 때만 나와요.</li></ul>
<ul><li><b>AI 입력줄</b>: 비어 있을 때 인물을 한 줄 적으면 초안을 쓰고, 그 뒤엔 “말투를 더 짧게”처럼 말로 고쳐요. 섹션을 고르면 그 섹션만 고치고, <b>바꾸기 전으로</b> 되돌릴 수 있어요.</li><li><b>빈 칸 채우기</b>는 빈 칸만 채워요. <b>1차 검토</b>는 뺄 것·합칠 것을 번호로 짚어 주고, <b>2차 검토</b>는 그중 고른 항목만 고쳐요.</li><li><b>자동번역</b>: 영어 칸 아래에 한국어 번역이 보여요(저장되는 글은 그대로). 한국어로 적은 칸은 <b>영어로 넣기</b>로 바꿀 수 있어요. 켜 두면 칸의 글을 구글 번역으로 보내요.</li><li>예전 양식 페르소나는 열 때 SOP 칸으로 옮겨져요. 원래 글도 남아 있어요.</li><li><b>이 페르소나로 시험하기</b>를 켜면 시험 대화가 이 인물로 진행돼요.</li><li>양식에 없는 내용은 아래 원문 칸에 그대로 적어도 돼요.</li></ul>
${shot("15-sop-review.jpg", "1차 검토 — 고칠 번호만 골라 2차로 반영해요")}
<p>시트 양식은 Rashalight 님의 <b>SOP(Sort Of Persona)</b>예요(CC BY-NC-SA 4.0, 허락받아 넣었어요).</p>
<h2 id="node-sop">인물 노드에도 SOP</h2>
<p>봇·모듈의 인물도 같은 시트로 쓸 수 있어요. 인물을 열고 <b>프롬프트·인물 정보</b> 탭 맨 위에서 켜요.</p>
<ul><li><b>이 인물에 SOP 쓰기</b>는 한 명만, <b>전체 인물 SOP 켜기</b>는 모두에게 켜요. 전체를 켜면 AI가 새로 만드는 인물도 시트로 써요.</li><li><b>시트 크게 보기 (지도)</b>로 페르소나처럼 펼쳐 고쳐요.</li><li><b>전체 인물 채우기 · 검토</b>에서 여러 명을 한꺼번에 채우고 1차·2차 검토를 해요.</li><li>시트는 인물 로어북 글 안에 들어가서 리스에서도 그대로 읽혀요.</li></ul>
<h2 id="plugin">플러그인</h2>
${shot("14-plugin-map.jpg", "코드 구조 지도 — 훅을 누르면 등록한 줄로, 이어진 것만 또렷하게")}
<p>플러그인은 <b>코드 구조 지도</b>로 열려요. 코드를 실행하지 않고 읽어서 네 칸으로 보여 줘요. 저장되는 건 코드 그대로예요.</p>
<ul><li><b>설정</b>: 머리말의 <code>//@arg</code> 인자. <code>getArgument</code>로 읽는 함수와 선으로 이어져요.</li><li><b>시작 · 훅</b>: 맨 위 코드와 리스가 부르는 곳. 공급자(<code>addProvider</code>), 보내기 전·받은 뒤 바꾸기(<code>addRisuReplacer</code>), 스크립트(<code>addRisuScriptHandler</code>), 버튼, 끌 때 정리 같은 것이에요.</li><li><b>함수</b>: 맨 위에 만든 함수. 어디서 부르는지 선으로 보여요. 아무도 안 부르는 함수는 점선이에요.</li><li><b>쓰는 API</b>: 저장소·네트워크·리스 데이터·AI 부르기·화면. 누를 때마다 다음 쓰는 곳으로 가요.</li><li>노드를 누르면 오른쪽 코드 칸에서 그 줄이 골라지고, 이어진 노드와 선만 또렷해져요. 줄이면 색 칸으로 보여요.</li><li>괄호나 따옴표가 안 닫혀서 끝까지 못 읽으면 위에 알림이 뜨고, <b>그 줄로</b>를 누르면 그 자리로 가요. 거기까지 읽은 건 그대로 보여요.</li><li>위쪽 <b>지도 | 코드</b>로 바꿀 수 있고, 플러그인마다 마지막 보기를 기억해요.</li></ul>
${shot("10-plugin.jpg", "코드 보기 — 머리말·코드·검사")}
<p>리스 플러그인(API 3.0) <code>.js</code>를 만들어요. 위 칸(표시 이름·영문 이름·버전)을 고치면 코드 맨 위 머리말이 같이 바뀌어요.</p>
<ul><li>코드를 고치면 바로 <b>검사</b>해서 머리말 누락·문법 오류를 알려 줘요.</li><li><b>내려받기 (.js)</b> 뒤 리스 <b>설정 › 플러그인</b>에서 그 파일을 가져와요.</li><li>새 플러그인에는 Dusk 기능과 주고받는 <b>DA Interop</b> 스니펫이 들어 있어요. 필요 없으면 지워도 돼요.</li></ul>
${tip("🔍", "<kbd>⌘K</kbd>로 모듈·페르소나·플러그인도 이름으로 찾아 바로 열어요. 홈의 <b>내 작품</b>에서 종류별로 거를 수 있어요.")}` };
P.map ={ t: "지도와 노드", ey: "만들기", lead: "노드 하나가 로어북 하나. 끌어다 붙이고, 이어서 만들어요.", body: `
<h2 id="node">노드</h2>
<p>노드를 누르면 오른쪽 패널에서 고쳐요. 패널 가장자리를 끌면 폭이 바뀌고, 두 번 누르면 기본 폭으로 돌아가요.</p>
<h2 id="group">그룹: 세계관 · 지역 · 소속</h2>
<p>세계관 세트(판타지·미스터리 등)를 깔면 개요·종족·마법 같은 틀 노드가 생기고, 칸은 고르기 칩·막대·별점으로 채워요. 적은 칸만 프롬프트에 붙어요. 지역 안에 지역을 겹겹이 넣고, 소속 그룹은 확률·최대 인원을 정해요.</p>
<h2 id="person">인물</h2>
${shot("05-person-relations.jpg", "인물에 붙은 속성·관계 노드")}
<p>속성·관계·숨은 속성·현재 위치 노드를 인물 옆에 놓으면 착 붙어 그 인물의 일부가 돼요. 관계 노드에는 서로 부르는 말과 호감(→·← 따로)을, 숨은 속성은 호감·신뢰 같은 조건이 맞을 때만 AI에게 들어가요. 내보내면 인물 로어북 한 덩어리로 합쳐져 리스에서도 그대로 돌아가요.</p>
<h2 id="people">인물만 보기</h2>
${shot("16-people-fan.jpg", "인물을 누르면 이어진 노드가 둘레로 펼쳐져요")}
<p>지도 위쪽 <b>인물만 보기</b>를 누르면 인물 노드만 또렷해져요. 접어 둔 폴더 안 인물도 보여요. 인물을 누르면 붙은 노드·관계·연쇄·조건·변수·소속이 펼쳐지고, 한 번 더 누르면 오른쪽에서 열려요. 빈 곳이나 <kbd>Esc</kbd>를 누르면 접혀요. 끄면 배치는 그대로예요.</p>
<h2 id="chain">연쇄</h2>
<p>노드 위 점을 끌어 다른 노드에 놓으면 “이게 켜지면 저것도” 연결이 생겨요. 선은 ×나 Delete로 지워요.</p>
<h2 id="blocks">블럭</h2>
<p>왼쪽 <b>블럭 팔레트</b>에서 “턴 시작에 · 확률 30%로 · 프롬프트에 넣기” 같은 블럭을 끌어 붙여 Lua 없이 동작을 만들어요.</p>
<h2 id="toggle">토글을 블럭에 붙이기</h2>
${shot("11-toggle.jpg", "‘날씨 보기’ 토글이 붙은 블럭 — 토글이 켜졌을 때만 해요")}
<p>토글은 사용자가 사이드바에서 켜고 끄는 칸이에요. <b>토글</b> 상자의 토글 줄을 끌어 <b>자동 규칙</b>의 블럭 줄에 놓으면 붙어요. 붙은 블럭은 그 토글이 켜졌을 때만 하고(고르기 토글은 첫 항목일 때, 블럭에서 바꿔요), 블럭 줄 머리에 토글 칩이 보여요.</p>
<ul><li>칩의 <b>×</b>로 떼요. 블럭 메뉴 › <b>토글 붙이기</b>에서도 붙이고 떼요.</li><li>블럭을 고른 채 팔레트의 <b>토글 만들기</b>를 누르거나 블럭 줄 위에 놓으면, 새 토글을 만들고 바로 붙여요.</li><li>토글 줄 오른쪽에 붙은 블럭 수가 보여요.</li></ul>
<h2 id="block-color">블럭 색</h2>
<p>블럭은 주로 무엇을 하는지에 따라 색이 달라요: <b style="color:#3b7ddd">파랑</b> 프롬프트 넣기, <b style="color:#1f9d7a">초록</b> 변수 바꾸기, <b style="color:#8a94a6">회색</b> 태그 숨기기, <b style="color:#e08a2c">주황</b> 블럭 부르기, <b style="color:#e5484d">빨강</b> 아직 하기 없음, <b style="color:#9b6cf0">보라</b> 토글. 지도를 줄이면 글 대신 이 색 칸으로 보여서 멀리서도 어떤 블럭인지 알 수 있어요. 토글이 붙은 블럭은 보라 테두리가 둘러요. 아래 범례에도 나와요.</p>
<h2 id="layout">정리</h2>
<p><b>자동 정렬</b>로 다시 배치하고 <b>전체 보기</b>로 한 화면에 맞춰요. 많이 줄이면 노드 이름만 크게 보여요.</p>` };
P.check = { t: "확인 도구", ey: "만들기", lead: "시험 문장 · 미리보기 · AI가 받는 글 · 모순 검사 · 시험 대화.", body: `
<h2 id="test-line">시험 문장</h2><p>지도 위 입력칸에 문장을 적으면 그 문장에 켜지는 로어북에 불이 들어와요.</p>
<h2 id="preview">미리보기</h2><p>첫 메시지와 상태창(HTML·CSS)을 리스 화면 그대로 보여 줘요.</p>
<h2 id="prompt">AI가 받는 글</h2><p>모델을 부르지 않고, 리스가 실제로 조립하는 요청 글을 보여 줘요. 토큰이 모자라면 그 자리에 이유가 떠요.</p>
<h2 id="lint">모순 검사</h2><p>로어북끼리 어긋나는 곳(나이·숫자)을 찾아요. AI를 연결하면 관계·시간 순서·장소까지 봐요. 목록을 누르면 그 노드로 가요.</p>
<h2 id="chat">시험 대화</h2><p>오른쪽 <b>시험</b> 칸에서 봇과 바로 대화해요.</p>` };
P.examples = { t: "예제와 튜토리얼", ey: "만들기", lead: "견본 봇을 열고, 루네의 단계 안내를 따라 기능을 둘러봐요.", body: `
<h2 id="open">여는 법</h2><p>홈 › <b>예제</b>(또는 ⌘K › ‘예제 열기’). 파일을 따로 받지 않아도 돼요.</p>
<h2 id="lamp">등불섬 연대기</h2>
${shot("04-example-map.jpg", "등불섬 연대기 — 로어북 122개")}
<p>기능을 거의 다 쓴 로어북 122개짜리 견본이에요. SD 스튜디오 설정도 들어 있어요. 14단계 튜토리얼이 실제 노드를 짚어 가며 세계관 → 지역 → 인물 → 숨은 속성 → 연쇄 → 블럭 → 미리보기 → AI가 받는 글 → 모순 검사 → SD 순서로 보여 줘요.</p>
${tip("📏", "요청에 5천 토큰 남짓이 필요해요. 최대 컨텍스트가 8000보다 작으면 열 때 알려 줘요.")}
<h2 id="big">로어북 100개 시험 봇</h2><p>소속·장소·시스템·연쇄·조건·변수·블럭을 다루는 10단계 안내가 붙어 있어요.</p>
<h2 id="again">다시 보기</h2><p><b>더 보기 › 예제 튜토리얼 다시 보기</b>.</p>` };
P.art = { t: "SD 스튜디오 · Dusk Comfy", ey: "그림", lead: "NovelAI로, 또는 내 컴퓨터의 ComfyUI로 인물·복장별 그림을 만들어 봇에 넣어요.", body: `
<h2 id="sd">SD 스튜디오</h2>
<p>오른쪽 <b>SD</b> 탭. 인물·복장마다 캐릭터를 만들고 씬(표정·상황)별 프롬프트로 그려요. <b>가져오기·내보내기 › SDStudio·Dusk 백업 가져오기</b>로 설정을 옮겨요. 머리줄 <b>더 보기 › 에셋 이미지 지침·정규식 넣기</b>를 누르면 봇이 대화 중에 그림을 꺼내 쓰게 돼요.</p>
<h2 id="comfy">Dusk Comfy</h2>
<p>soya님의 Comfy공방 개조판이 설치판에 들어 있어요(AGPL-3.0). 오른쪽 <b>Comfy</b> 탭으로 열어요.</p>
${check("comfy", "처음 켜기", ["<b>설정 › 로컬 그림</b>에서 <b>설치</b>", "<b>실행</b> — 처음엔 Python·ComfyUI·모델(수 GB)을 받느라 오래 걸려요. <b>실행 로그</b>로 진행을 봐요", "한 번 준비되면 다음부터는 앱을 켤 때 뒤에서 바로 켜져요"])}
<h2 id="where">설치 위치 바꾸기</h2>
<p><b>위치 바꾸기…</b>로 폴더를 골라요(기본은 앱 데이터 폴더). 고른 폴더 안에 <code>dusk-comfy</code>가 생겨요.</p>
<ul><li><b>옮기기</b>: 모델·설정·만든 그림을 통째로 옮겨요. Python 환경만 다음 실행 때 다시 만들어요(몇 분).</li><li><b>새로 설치(지금 폴더는 그대로)</b>: 새 위치에 새로 깔아요. 예전 폴더는 필요 없으면 직접 지워요.</li><li>이미 Dusk Comfy가 있는 폴더를 고르면 <b>그 설치 쓰기</b>.</li><li><b>기본 위치로</b>를 누르면 원래 자리로 돌아가요.</li></ul>
${tip("⚠️", "남은 자리가 모자라거나 경로에 한글·띄어쓰기가 있으면 미리 경고해요. Windows는 <code>D:\\DuskComfy</code>처럼 짧은 영문 경로를 권해요.")}
<h2 id="batch">일괄 생성</h2><p>인물 로어북 복장 카드의 <b>로컬로 일괄 생성</b>을 누르면 복장마다 기본 씬을 Dusk Comfy에 맡겨요. 다 그려지면 봇의 추가 에셋에 <code>인물.복장.씬</code> 이름으로 들어가요.</p>` };
P.update = { t: "내보내기 · 업데이트", ey: "도움말", lead: "리스로 보내고, 새 판을 받아요.", body: `
<h2 id="export">내보내기</h2><p>봇은 머리줄 <b>더 보기 › charx / PNG / JSON 내보내기</b>, 모듈은 <b>risum 내보내기</b>, 플러그인은 화면의 <b>내려받기 (.js)</b>. 리스·포켓리스에서 <b>가져오기</b>로 그대로 열려요. 지도·블럭 같은 Dusk 데이터도 봇 안에 들어가서, 다시 가져와도 살아 있어요.</p>
<h2 id="update">자동 업데이트</h2><p>새 판이 나오면 앱이 알려 주고, 누르면 받아서 설치해요. 직접 확인은 <b>더 보기 › 업데이트 확인</b>.</p>
${tip("ℵ", "ℵ-1(알레프) 판에는 업데이트 기능이 없어요. 그 판이면 릴리스에서 한 번만 새로 받으세요.")}
<h2 id="data">데이터</h2><ul><li>봇·설정은 이 컴퓨터의 앱 데이터 폴더에만 있어요.</li><li>Vertex·Copilot·구독 CLI 요청은 이 컴퓨터 안 중계(127.0.0.1)를 한 번 거쳐요.</li><li>Dusk Comfy는 이 컴퓨터(127.0.0.1)에서만 열려요.</li></ul>` };
P.faq = { t: "자주 묻는 질문", ey: "도움말", lead: "막혔을 때.", body: `
${qa("AI가 ‘다 받았어요 · 0자’만 보이고 사라져요", "ו-1까지 Gemini Studio 연결 주소가 겹쳐 실패하던 문제예요. ו-2부터 고쳐졌어요. 최신 판으로 업데이트하세요. 지금은 실패하면 이유가 빨간 글씨로 떠요.")}
${qa("“이유 없이 요청을 거절했어요”가 떠요", "서버가 빈 오류를 돌려준 거예요. 연결 주소·모델 이름·API 키를 확인하세요. 모델 이름은 <b>모델 불러오기</b>로 고르는 게 안전해요.")}
${qa("‘AI가 받는 글’이 안 나오고 토큰이 모자라대요", "<b>설정 › AI 연결 › 길이 › 최대 컨텍스트</b>를 늘리세요. 예제 「등불섬 연대기」는 8000 이상, 큰 봇은 16000 이상을 권해요.")}
${qa("Vertex AI가 안 돼요", "ו-1 설치판에는 Vertex 중계 파일이 빠져 있었어요. ו-2부터 들어 있어요. 서비스 계정에 Vertex AI 사용자 권한이 있는지도 확인하세요.")}
${qa("Copilot 로그인 코드가 만료됐대요", "코드는 15분쯤 유효해요. <b>GitHub로 로그인</b>을 다시 눌러 새 코드를 받으세요.")}
${qa("Dusk Comfy 첫 실행이 너무 오래 걸려요", "처음엔 Python·ComfyUI·모델(수 GB)을 받아요. <b>설정 › 로컬 그림 › 실행 로그</b>로 진행을 보세요. 디스크가 모자라면 <b>위치 바꾸기…</b>로 다른 드라이브로 옮길 수 있어요.")}
${qa("macOS에서 ‘손상되었거나 열 수 없음’이 떠요", `서명하지 않은 베타라서예요. 터미널에서 <code>xattr -cr "/Applications/Dusk Studio.app"</code> 후 다시 여세요.`)}
${qa("모듈·페르소나·플러그인은 어디 있어요?", "ו-4부터 홈에 <b>빈 모듈</b>·<b>페르소나</b>·<b>플러그인</b>으로 나와요. <a href=\"kinds.html\">모듈 · 페르소나 · 플러그인</a>을 보세요.")}
${qa("모듈 미리보기가 비어 있어요", "모듈은 봇에 켜야 보여요. 미리보기 안의 <b>모든 봇에서 켜기</b>를 누르거나, 봇 카드 보기에서 그 모듈 칩을 켜세요.")}` };
const wrap = (k, p) => { const i = ORDER.indexOf(k), prev = ORDER[i - 1], next = ORDER[i + 1];
  const pager = `<div class="pager">${prev ? `<a href="${prev}.html"><small>← 이전</small>${P[prev].t}</a>` : `<a href="../index.html"><small>← 처음으로</small>안내서 허브</a>`}${next ? `<a class="n" href="${next}.html"><small>다음 →</small>${P[next].t}</a>` : ""}</div>`;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><title>${p.t} · Dusk Studio</title><link rel="icon" href="../assets/img/rune-logo.webp"><link rel="stylesheet" href="../assets/site.css?v=${V}"></head>
<body data-root="../" data-page="guide/${k}">
<div class="wrap"><nav class="side"></nav><main>
<span class="eyebrow">${p.ey}</span><h1>${p.t}</h1>
<p class="lead">${p.lead}</p>${p.body}
${pager}
<footer>Dusk Studio 베타 기준이에요. 판에 따라 화면 이름이 조금 다를 수 있어요.</footer>
</main><aside class="toc"></aside></div>
<script src="../assets/site.js?v=${V}"></script></body></html>
`; };
for (const k of ORDER) fs.writeFileSync(path.join(out, "guide", k + ".html"), wrap(k, P[k]));
const bt = (k, ico, cls, chips) => `<a class="bt noimg ${cls}" href="guide/${k}.html"><i class="bi">${ico}</i><b>${P[k].t}</b><div class="ch">${chips.map((c) => `<em>${c}</em>`).join("")}</div></a>`;
fs.writeFileSync(path.join(out, "index.html"), `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><title>Dusk Studio 안내서</title><meta name="description" content="리스 봇을 지도처럼 만드는 앱 Dusk Studio의 사용법"><link rel="icon" href="assets/img/rune-logo.webp"><link rel="stylesheet" href="assets/site.css?v=${V}"></head>
<body data-root="" data-page="">
<div class="hub">
<div class="ban"><img src="assets/img/04-example-map.jpg" alt="Dusk Studio 지도 화면"><div class="ttl"><b>Dusk Studio</b><span>리스 봇을 지도처럼 만들어요</span></div><img class="rn" src="assets/img/rune-wave.webp" alt=""></div>
<div class="sbox"><button class="sin" data-open-search>🔍 무엇이 궁금하세요? <kbd>Ctrl K</kbd></button></div>
<div class="pop"><button data-q="Copilot">🐙 Copilot</button><button data-q="Gemini">✨ Gemini</button><button data-q="최대 컨텍스트">📏 최대 컨텍스트</button><button data-q="설치 위치">📁 Comfy 설치 위치</button><button data-q="예제">📖 예제</button><button data-q="모듈">🧩 모듈</button></div>
<p class="sub">로어북 하나가 노드 하나. 끌어다 붙여 만들고, 리스와 같은 엔진으로 바로 시험하는 데스크톱 앱이에요.</p>
<div class="bento"><a class="bt big" href="guide/start.html"><img src="assets/img/rune-cheer.webp" alt=""><b>처음 사용자 가이드</b><span>내려받기 → 켜기 → AI 연결 → 첫 봇. 체크리스트를 따라 하면 끝나요.</span><span class="go2">시작하기 →</span></a>${bt("connect", "🔌", "switch", ["구독", "Copilot", "API 키"])}${bt("examples", "📖", "story", ["예제 2개", "단계 안내"])}${bt("map", "🗺️", "manage", ["인물", "연쇄", "블럭"])}${bt("kinds", "🧩", "switch", ["모듈", "페르소나", "플러그인"])}${bt("check", "🔍", "memory", ["미리보기", "모순 검사"])}${bt("make", "✍️", "look", ["말로 시키기", "⌘K"])}${bt("art", "🎨", "image", ["SD", "Dusk Comfy", "설치 위치"])}${bt("update", "⬆️", "cocoa", ["내보내기", "자동 업데이트"])}${bt("faq", "❓", "faq", ["막혔을 때"])}</div>
<footer>AGPL-3.0 · <a href="https://github.com/Pyser08/Dusk-Studio">GitHub</a> · <a href="https://github.com/Pyser08/Dusk-Studio/releases/latest">최신 릴리스</a></footer>
</div>
<script src="assets/site.js?v=${V}"></script></body></html>
`);
console.log("안내서", ORDER.length + 1, "쪽 →", path.relative(process.cwd(), out));
