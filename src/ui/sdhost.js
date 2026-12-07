// SD 스튜디오만 따로 띄운다. 예전에는 Dusk Atelier 플러그인 화면 전체(createApp + open: 홈·온보딩·업데이트 확인·모듈 목록)를
// 먼저 띄운 뒤 그 위에 에셋 제작 화면을 열어서 느렸다. 지금은 에셋 제작 화면이 쓰는 것(api·svc·assets·state·root·win·toast)만 만든다.
import { CSS2, FONT_LINK } from "../../vendor/atelier/src/ui/styles.js";
import { normalizeTheme, resolveMode, themeVars } from "../../vendor/atelier/src/ui/theme.js";
import { glassThemeInput, glassExtraVars } from "../../vendor/atelier/src/ui/glassthemes.js";
import { createPrefs } from "../../vendor/atelier/src/ui/prefs.js";
import { createService } from "../../vendor/atelier/src/data/service.js";
import { createAssetLoader } from "../../vendor/atelier/src/ui/assets.js";
import { toast } from "../../vendor/atelier/src/ui/kit.js";
import { h, installImeGuard } from "../../vendor/atelier/src/ui/dom.js";
import { installTooltips } from "../../vendor/atelier/src/ui/tooltip.js";
import { createSdStudio } from "../../vendor/atelier/src/data/sdstudio.js";
import { openAssetStudio } from "../../vendor/atelier/src/ui/screens/sdstudio/studio.js";

let H = null;
const shown = (win) => [...win.children].some((c) => !c.hidden && !c.classList.contains("rb-toasts"));
async function host(api) {
  if (H) return H;
  if (!document.getElementById("rb-style")) { document.head.append(h("link", { rel: "stylesheet", href: FONT_LINK }), h("style", { id: "rb-style" }, CSS2)); }
  const prefs = createPrefs(api); await prefs.load().catch(() => {});
  const root = h("div", { class: "rb-root", hidden: true }), win = h("div", { class: "rb-win", role: "dialog", "aria-modal": "true", "aria-label": "SD 스튜디오" });
  root.append(win); document.body.append(root); installTooltips(root); installImeGuard(root);
  const scheme = matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  const theme = prefs.ui?.theme, th = normalizeTheme(theme), glass = th.skin === "glass" && th.contrast !== "high", mode = resolveMode(theme ?? { mode: "auto" }, scheme);
  const { vars, scheme: sc } = themeVars(glass ? glassThemeInput(th, mode) : theme, mode);
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  for (const [k, v] of Object.entries(glassExtraVars(glass ? th : { gtheme: "mine" }, sc))) if (v) root.style.setProperty(k, v);
  win.style.colorScheme = sc; win.classList.add("rb-sd-only");
  const ctx = { api, prefs, svc: createService(api, prefs), assets: createAssetLoader(api), state: {}, root, win, toast: (t, o) => toast(win, t, o), isMobile: () => (root.clientWidth || 1e3) <= 760 };
  // 에셋 제작 화면이 닫히면(창에서 빠지면) 틀도 숨긴다
  new MutationObserver(() => { if (!shown(win)) root.hidden = true; }).observe(win, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  H = { ctx, root, studio: createSdStudio(api) };
  return H;
}
export async function openSdOnly(api, target) {
  const x = await host(api); x.root.hidden = false; let live;
  try { live = await openAssetStudio(x.ctx, target, x.studio); } catch (e) { x.root.hidden = true; throw e; }
  if (!shown(x.ctx.win)) x.root.hidden = true;
  return { close: () => { live?.close?.(); if (!shown(x.ctx.win)) x.root.hidden = true; } };
}
