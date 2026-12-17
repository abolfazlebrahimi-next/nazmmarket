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
    bottom: calc(82px + env(safe-area-inset-bottom, 0px)) !important;
  }
}`;
document.head.appendChild(mobileWidgetStyle);
