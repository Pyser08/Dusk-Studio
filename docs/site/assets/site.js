(function(){
var NAV=[["처음이라면",[["guide/start","처음 사용자 가이드"]]],
["AI 연결",[["guide/connect","AI 연결하기"]]],
["만들기",[["guide/make","봇 만들기 · 고치기"],["guide/kinds","모듈 · 페르소나 · 플러그인"],["guide/map","지도와 노드"],["guide/check","확인 도구"],["guide/examples","예제와 튜토리얼"]]],
["그림",[["guide/art","SD 스튜디오 · Dusk Comfy"]]],
["도움말",[["guide/update","내보내기 · 업데이트"],["guide/faq","자주 묻는 질문"]]]];
var de=document.documentElement;try{var sv=localStorage.getItem("ds-theme");if(sv=="light"||sv=="dark")de.setAttribute("data-theme",sv)}catch(e){}
var b=document.body,root=b.getAttribute("data-root")||"",cur=b.getAttribute("data-page")||"";
var top=document.createElement("header");top.className="top";
top.innerHTML='<button class="btn menu" aria-label="메뉴">☰</button><a class="brand" href="'+root+'index.html"><img src="'+root+'assets/img/rune-logo.webp" alt=""><span>Dusk Studio 안내서</span></a><span class="sp"></span><button class="srch" aria-label="검색">🔍 <span>검색</span><kbd>Ctrl K</kbd></button><a class="lnk gh" href="https://github.com/Pyser08/Dusk-Studio">GitHub</a><button class="btn thm" aria-label="다크/라이트 바꾸기"></button>';
b.insertBefore(top,b.firstChild);
var side=document.querySelector(".side");
if(side){var h="";NAV.forEach(function(g){h+="<h4>"+g[0]+"</h4>";g[1].forEach(function(p){var href=root+p[0]+(p[0].slice(-1)=="/"?"index.html":".html");h+=p[2]?"":'<a href="'+href+'"'+(p[0]==cur?' class="on"':"")+">"+p[1]+"</a>"})});side.innerHTML=h;
side.addEventListener("click",function(e){if(e.target.tagName=="A")b.classList.remove("open")})}
var thm=top.querySelector(".thm");function themeNow(){return de.getAttribute("data-theme")||(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark")}function ic(){thm.textContent=themeNow()=="dark"?"🌙":"☀️";thm.title=themeNow()=="dark"?"라이트로 바꾸기":"다크로 바꾸기"}ic();
thm.onclick=function(){var n=themeNow()=="dark"?"light":"dark";de.setAttribute("data-theme",n);try{localStorage.setItem("ds-theme",n)}catch(e){}ic();window.dispatchEvent(new Event("ds-theme"))};
var IMG={"guide/start":"rune-wave","guide/connect":"rune-thinking","guide/make":"rune-smile","guide/kinds":"rune-basic","guide/map":"rune-cheer","guide/check":"rune-surprised","guide/examples":"rune-wink","guide/art":"rune-cheer","guide/update":"rune-bow","guide/faq":"rune-sorry"};
var mh=document.querySelector("main"),h1=mh&&mh.querySelector("h1");if(h1&&!mh.querySelector(".phero")){var ph=document.createElement("div");ph.className="phero";var ey=h1.previousElementSibling,ld=h1.nextElementSibling;mh.insertBefore(ph,ey&&ey.classList.contains("eyebrow")?ey:h1);if(ey&&ey.classList.contains("eyebrow"))ph.appendChild(ey);ph.appendChild(h1);if(ld&&ld.classList.contains("lead"))ph.appendChild(ld);if(IMG[cur2()]){var im=document.createElement("img");im.src=root+"assets/img/"+IMG[cur2()]+".webp";im.alt="";ph.appendChild(im)}}
function cur2(){return document.body.getAttribute("data-page")||""}
if(!document.querySelector(".side"))top.querySelector(".menu").style.display="none";
top.querySelector(".menu").onclick=function(){b.classList.toggle("open")};
var toc=document.querySelector(".toc"),hs=document.querySelectorAll("main h2[id]");
if(toc&&hs.length){var s="<b>이 페이지</b>";hs.forEach(function(x){s+='<a href="#'+x.id+'">'+x.textContent+"</a>"});toc.innerHTML=s;
var links=toc.querySelectorAll("a");if("IntersectionObserver" in window){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){links.forEach(function(l){l.classList.toggle("on",l.getAttribute("href")=="#"+e.target.id)})}})},{rootMargin:"-80px 0px -70% 0px"});hs.forEach(function(x){io.observe(x)})}}
var w=document.createElement("script");w.src=root+"assets/widgets.js?v=20261122";document.body.appendChild(w);
})();
