// One shared loader for the floating support widget in all panels.
const widgetId = "ttEbyu";
let pendingOpen = false;
type ChatWindow = Window & { Goftino?: { open: () => void } };
export function openOnlineSupport() {
  const api = (window as ChatWindow).Goftino;
  if (api) api.open();
  else { pendingOpen = true; installGoftino(); }
}
function installGoftino() {
  if (document.getElementById("goftino-widget-loader")) return;
  const script = document.createElement("script");
  script.id = "goftino-widget-loader";
  script.async = true;
  let stored = "";
  try { stored = localStorage.getItem(`goftino_${widgetId}`) || ""; } catch { /* storage may be blocked */ }
  script.src = `https://www.goftino.com/widget/${widgetId}${stored ? `?o=${encodeURIComponent(stored)}` : ""}`;
  document.head.appendChild(script);
}
window.addEventListener("goftino_ready", () => {
  if (pendingOpen) { pendingOpen = false; (window as ChatWindow).Goftino?.open(); }
});
installGoftino();

// Offset the provider's own launcher, never add a second support button.
const mobileWidgetStyle = document.createElement("style");
mobileWidgetStyle.textContent = `@media(max-width:767px){
  #goftino_w, iframe[src*="goftino.com"][id*="widget"] {
    bottom: calc(120px + env(safe-area-inset-bottom, 0px)) !important;
  }
}`;
document.head.appendChild(mobileWidgetStyle);

// Some provider versions position the launcher wrapper rather than #goftino_w.
// Lift only compact launcher frames, not the full conversation window.
function liftNativeLauncher() {
  if (!window.matchMedia('(max-width: 767px)').matches) return;
  document.querySelectorAll<HTMLIFrameElement>('iframe').forEach(frame => {
    if (!/goftino/i.test(`${frame.src} ${frame.id}`)) return;
    const rect = frame.getBoundingClientRect();
    if (rect.width > 180 || rect.height > 200 || !rect.width) return;
    let target: HTMLElement = frame;
    if (frame.parentElement && getComputedStyle(frame.parentElement).position === 'fixed') target = frame.parentElement;
    if (getComputedStyle(target).position !== 'fixed') return;
    const offset = 'calc(120px + env(safe-area-inset-bottom, 0px))';
    if (target.style.bottom !== offset) target.style.setProperty('bottom', offset, 'important');
  });
}
const launcherObserver = new MutationObserver(liftNativeLauncher);
launcherObserver.observe(document.documentElement, {childList:true, subtree:true, attributes:true, attributeFilter:['style','src']});
window.addEventListener('resize', liftNativeLauncher);
window.addEventListener('goftino_ready', liftNativeLauncher);
