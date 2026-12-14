// 아카 소개글(ה-1) 만들기: 아카 편집기가 지우지 않게 인라인 꾸밈만 쓴다. 실행: node tools/build-arca-he1.mjs
import fs from "node:fs"; import path from "node:path";
const out = path.resolve(import.meta.dirname, "../docs/arca/dusk-studio-he-1.html"), R = "https://github.com/Pyser08/Dusk-Studio", DL = R + "/releases/latest/download/Dusk-Studio-";
const C = { v: ["#a891ff", "#c4b1ff", "#2a2147"], g: ["#5fd3a3", "#8fe6c2", "#1c2e2a"], o: ["#f0a35c", "#f6c08e", "#33251a"], p: ["#f27fb2", "#f9aecf", "#3a1d2e"], b: ["#6ea8ff", "#a6c9ff", "#1a2740"] };
const pill = (t, c) => `<span style="display:inline-block;margin:3px;padding:5px 12px;border-radius:999px;background-color:${c ? C[c][2] : "#221f3a"};border:1px solid ${c ? C[c][0] : "#3b3659"};color:${c ? C[c][1] : "#c9c6e3"};font-size:13px;font-weight:bold;">${t}</span>`;
const img = (f, alt, cap) => `<div style="padding-top:12px;"><img src="img/${f}" alt="${alt}" style="max-width:100%;border:1px solid #3b3659;border-radius:10px;"></div><div style="padding-top:4px;color:#9d99c1;font-size:12px;text-align:center;">${cap}</div>`;
const li = (t) => `<div style="padding:2px 0 2px 14px;color:#c9c6e3;">· ${t}</div>`, b = (t) => `<b style="color:#ecebf6;">${t}</b>`;
const card = (c, tag, title, body) => `<div style="margin:0 0 12px;padding:15px 16px;border-radius:12px;background-color:#1b1930;border:1px solid #3b3659;border-left:4px solid ${C[c][0]};">
<div style="color:${C[c][1]};font-size:12px;font-weight:bold;">${tag}</div>
<div style="font-size:18px;font-weight:bold;color:#ecebf6;padding-bottom:4px;">${title}</div>
${body}
</div>`;
const head = (c, t, s) => `<div style="margin:28px 0 12px;text-align:center;"><div style="font-size:22px;font-weight:bold;color:${C[c][1]};">${t}</div><div style="color:#9d99c1;font-size:14px;">${s}</div></div>`;
const step = (n, c, t, s) => `<div style="margin:0 0 8px;padding:11px 14px;border-radius:10px;background-color:${C[c][2]};border:1px solid ${C[c][0]};"><span style="display:inline-block;width:24px;height:24px;line-height:24px;border-radius:999px;text-align:center;background-color:${C[c][0]};color:#151326;font-weight:bold;font-size:13px;">${n}</span> <b style="color:${C[c][1]};font-size:15px;">${t}</b><div style="color:#d9d7ec;padding-left:30px;">${s}</div></div>`;
const btn = (f, t, pri) => `<a href="${DL}${f}" style="text-decoration:none;"><span style="display:inline-block;margin:3px 4px 3px 0;padding:9px 16px;border-radius:10px;${pri ? "background-color:#7c5cf0;background-image:linear-gradient(135deg,#4f7cf7,#7c5cf0);color:#ffffff;font-weight:bold;" : "background-color:#221f3a;border:1px solid #3b3659;color:#ecebf6;"}font-size:14px;">${t}</span></a>`;
const os = (n, x) => `<div style="color:#c9c6e3;font-weight:bold;">${n}</div><div style="padding:4px 0 10px;">${x}</div>`;
const html = `<div style="max-width:760px;margin:0 auto;background-color:#151326;border:1px solid #3b3659;border-radius:14px;padding:24px 16px;color:#ecebf6;font-size:15px;line-height:1.7;">
<div style="text-align:center;padding:4px 0 18px;">
<div style="display:inline-block;padding:18px 30px;border-radius:16px;background-color:#1b1930;border:2px solid #7c5cf0;box-shadow:0 0 22px rgba(124,92,240,0.4);">
<div style="font-size:32px;font-weight:bold;color:#ecebf6;line-height:1.3;">Dusk Studio</div>
<div style="font-size:15px;color:#c4b1ff;font-weight:bold;">ה‎-1 · 헤-1 · 베타</div>
</div>
<div style="padding-top:16px;font-size:18px;font-weight:bold;color:#ecebf6;">리스 봇을 지도로 만들고, 같은 엔진으로 바로 시험해요</div>
<div style="color:#c9c6e3;">만든 봇은 리스에서 그대로 돌아가요.</div>
<div style="padding-top:8px;">${["Windows", "macOS", "Linux", "무료 · AGPL-3.0"].map((x) => pill(x)).join("")}</div>
</div>

${head("p", "이번 판의 중심 · SOP", "Rashalight 님의 SOP(Sort Of Persona)를 허락받아 넣었어요")}
<div style="margin:0 0 12px;color:#c9c6e3;text-align:center;">인물을 한 줄 적으면 AI가 시트를 채우고, 스스로 약점을 짚어요.<br>무엇을 고칠지는 내가 골라요.</div>
${step(1, "p", "한 줄 적기", "“바닷가 마을의 무뚝뚝한 우편배달부”처럼 적으면 시트 초안과 성향 막대 10개를 써요.")}
${step(2, "v", "1차 검토", "겹치는 설정, 흔한 표현, 연기하기 모호한 문장을 번호로 짚고 고치는 방법까지 적어요.")}
${step(3, "g", "고르기", "마음에 드는 번호만 켜요. ‘효과 큰 것만 고르기’도 있어요.")}
${step(4, "o", "2차 검토", "고른 것만 고쳐요. 보고 나서 확정하거나 바꾸기 전으로 되돌려요.")}
${img("07-sop-review.png", "1차 검토 결과", "1차 검토. 종류, 문제, 고치는 방법이 색으로 나뉘어 보여요")}

<div style="height:12px;"></div>
${card("p", "SOP · 페르소나", "시트를 지도로 펼쳐 봐요", `<div style="color:#c9c6e3;">기본 정보·외모·핵심 정체성·말투·감정 같은 묶음이 노드로 둘러서요.</div>
${li("노드를 누르면 오른쪽에서 바로 고치고, 스위치로 묶음째 뺄 수 있어요")}
${li("시트는 영어, 화면은 한국어. 칸마다 번역이 자동으로 붙어요(구글 번역, 끌 수 있어요)")}
${li("“말투를 더 짧게”처럼 말로 시키면 그 묶음만 고쳐요")}
${img("06-sop-map.png", "SOP 페르소나 지도", "페르소나 지도와 자동번역")}`)}
${card("p", "SOP · 봇과 모듈", "인물 노드에도 그대로", `${li(`인물 하나만 켜거나, ${b("전체 인물 SOP 켜기")}로 한 번에 켜요`)}
${li("켜 두면 AI에게 새 인물을 만들어 달라고 해도 SOP 시트로 써요")}
${li("전체 인물을 한꺼번에 채우고, 1차·2차 검토도 한꺼번에 해요")}
${li("시트는 인물 로어북 안에 글로 들어가서 리스에서도 그대로 읽혀요")}`)}

${head("v", "인물만 보기", "로어북이 100개를 넘어도 사람부터 찾아요")}
${card("v", "새 기능", "누르면 이어진 것이 촤라락", `<div style="color:#c9c6e3;">인물 노드만 또렷해지고, 하나를 누르면 관계·연쇄·조건·변수·소속이 둘레로 펼쳐져요.</div>
${li("선 위에 “동료”, “켜면”처럼 어떤 사이인지 적혀요")}
${li("펼쳐진 다른 인물을 누르면 그 사람 중심으로 다시 펼쳐져요")}
${li("끄면 원래 배치 그대로예요")}
${img("08-people-fan.gif", "인물을 누르면 이어진 노드가 펼쳐지는 모습", "예제 「등불섬 연대기」 · 로어북 122개, 인물 16명")}`)}
${card("g", "이번에 같이", "손맛과 편의", `${li("메뉴·창·노드·카드가 통통 튀어요. 컴퓨터의 ‘동작 줄이기’를 켜면 꺼져요")}
${li("AI가 쓰는 글이 실시간으로 보이고, 어디서나 작업 중 표시와 중지 단추가 떠요")}
${li("AI를 쓰는 자리마다 모델을 바로 바꿔요")}
${li("ו‎-7에서 앱을 켤 때 기본 페르소나와 일부 설정이 준비되지 않던 문제를 고쳤어요")}
${li("시험 대화를 켜 두면 AI 수정안의 ‘적용’ 단추가 가려지던 문제를 고쳤어요")}
${li("플러그인 코드를 고치면 커서가 맨 끝으로 튕기던 문제를 고쳤어요")}`)}

${head("b", "Dusk Studio로 하는 일", "처음 보는 분을 위해 지난 판 기능까지 모았어요")}
${card("v", "지도", "로어북 하나가 노드 하나", `<div style="color:#c9c6e3;">끌어다 놓고, 묶고, 선으로 이어요.</div>
${li("이게 켜지면 저것도 켜지는 연쇄, 켜졌을 때만·확률·턴 조건")}
${li("소속 그룹과 지역 그룹, 판타지·미스터리 같은 세계관 세트")}
${li("시험 문장을 적으면 켜지는 로어북에 불이 들어와요")}
${img("09-map.png", "등불섬 연대기 지도 전체", "한 화면에 다 들어온 로어북 122개")}`)}
${card("p", "인물", "옆에 놓으면 붙어요", `${li("성향 막대 10개, 부위별 복장과 프리셋")}
${li("서로 부르는 말과 호감을 따로 적는 관계 노드")}
${li("호감·신뢰가 차야 드러나는 숨은 속성, 지금 있는 지역")}
${li("전부 인물 로어북 한 덩어리로 합쳐져요")}`)}
${card("o", "규칙", "Lua 없이 블럭으로", `${li("“턴 시작에 · 확률 30%로 · 프롬프트에 넣기”를 끌어 붙여요")}
${li("토글을 블럭에 붙이면 켰을 때만 움직여요")}
${li("게이지·시계·날씨 흐름·업적·엔딩·판정 같은 기믹과 꾸러미")}`)}
${card("g", "AI 제작", "말로 시키고, 보고 나서 적용", `${li("한 줄 아이디어로 봇·모듈 초안을 만들어요")}
${li("바뀔 곳과 이유를 먼저 보여 주고, 적용할지는 내가 정해요")}
${li("글에서 고른 부분만 고치기, 한↔영 번역, 내 지침을 맨 앞에 넣는 프리셋")}`)}
${card("b", "확인", "올리기 전에 앱 안에서", `${li("리스와 같은 엔진으로 시험 대화")}
${li(`${b("AI가 받는 글")}: 모델을 부르지 않고 실제 요청 글을 봐요`)}
${li("첫 메시지·상태창 미리보기, 로어북끼리 어긋난 곳을 찾는 모순 검사")}`)}
${card("p", "그림", "SD 스튜디오와 Dusk Comfy", `${li("인물·복장·씬별로 한꺼번에 그려 봇에 넣어요")}
${li("NovelAI로, 또는 내 컴퓨터의 ComfyUI로 그려요")}`)}
${card("v", "만들 수 있는 것", "봇 · 모듈 · 페르소나 · 플러그인", `${li("모듈도 봇과 같은 지도에서 만들어요")}
${li("플러그인 코드는 구조 지도로 보고, AI가 쉽게 설명해 줘요")}
${li("파일을 끌어다 놓아 가져오고, 봇끼리 합치며 충돌을 검사해요")}
${li("charx·PNG·JSON·risum으로 내보내요")}`)}
${card("g", "AI 연결", "쓰던 구독 그대로", `<div>${["Claude Code 구독", "Codex 구독", "GitHub Copilot", "Gemini", "Vertex AI", "OpenAI", "Anthropic", "DeepSeek", "OpenRouter", "OpenAI 호환 주소"].map((x) => pill(x)).join("")}</div>
${li("키는 운영체제 보안 저장소로 암호화해 이 컴퓨터에만 둬요")}`)}

<div style="margin:28px 0 16px;padding:18px 16px;border-radius:12px;background-color:#1b1930;border:2px solid #7c5cf0;">
<div style="font-size:20px;font-weight:bold;color:#ecebf6;padding-bottom:4px;">내려받기</div>
<div style="color:#c9c6e3;padding-bottom:10px;">이미 쓰고 있다면 앱이 새 판을 알려 주고 설치까지 해요.</div>
${os("Windows", btn("win-x64.exe", "설치 파일 (.exe)", 1) + btn("win-x64.zip", "압축본 (.zip)"))}
${os("macOS", btn("mac-arm64.dmg", "Apple 실리콘 (.dmg)", 1) + btn("mac-x64.dmg", "Intel (.dmg)"))}
${os("Linux", btn("linux-x86_64.AppImage", "AppImage", 1) + btn("linux-x64.tar.gz", "압축본 (.tar.gz)"))}
<div style="padding:12px 14px;border-radius:10px;background-color:#151326;border:1px solid #3b3659;font-size:13px;color:#c9c6e3;">
<div style="color:#f6c08e;font-weight:bold;padding-bottom:4px;">처음 켤 때 경고가 뜨면</div>
<div>서명하지 않은 앱이라 처음 한 번 경고가 떠요.</div>
<div>${b("Windows")} · 추가 정보 → 실행</div>
<div>${b("macOS")} · 터미널에서 <span style="color:#c4b1ff;">xattr -cr "/Applications/Dusk Studio.app"</span></div>
<div>${b("Linux")} · <span style="color:#c4b1ff;">chmod +x</span> 후 실행</div>
</div>
<div style="text-align:center;padding-top:14px;">
<a href="https://pyser08.github.io/Dusk-Studio/site/" style="text-decoration:none;">${pill("사용 안내서", "v")}</a><a href="${R}" style="text-decoration:none;">${pill("GitHub 저장소", "v")}</a>
</div>
</div>

<div style="padding:14px 16px;border-radius:12px;background-color:#1b1930;border:1px solid #3b3659;text-align:center;">
<div style="color:#c4b1ff;font-size:12px;font-weight:bold;padding-bottom:8px;">Special Thanks</div>
${pill("SOP · Rashalight", "p")}${pill("봇빌더", "v")}${pill("SDStudio", "g")}${pill("Comfy 공방", "o")}${pill("Risu64", "b")}
<div style="padding-top:6px;color:#9d99c1;font-size:12px;">SOP 양식과 지침은 원작 라이선스(CC BY-NC-SA 4.0)를 따라요.</div>
</div>
</div>
`;
fs.writeFileSync(out, html); console.log("만듦", out, html.length);
