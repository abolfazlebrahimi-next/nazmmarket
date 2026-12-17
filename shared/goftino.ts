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

// Keep an explicit launcher above panel navigation even while the provider loads.
const launcher = document.createElement('button');
launcher.type = 'button';
launcher.id = 'online-support-fab';
launcher.setAttribute('aria-label', 'گفت‌وگوی آنلاین با پشتیبانی');
launcher.textContent = '☏';
Object.assign(launcher.style, {
  position: 'fixed', bottom: '88px', right: '16px', zIndex: '2147482000',
  border: 'none', borderRadius: '50%', width: '56px', height: '56px', padding: '0',
  background: '#0076c8', color: '#fff', cursor: 'pointer',
  font: '600 12px Tahoma, sans-serif', boxShadow: '0 4px 18px #12345240',
});
launcher.onclick = () => {
  openOnlineSupport();
  if (!(window as ChatWindow).Goftino) {
    launcher.textContent = '…';
    window.setTimeout(() => {
      if (!(window as ChatWindow).Goftino) { launcher.textContent = '↻'; launcher.title = 'اتصال ناموفق؛ تلاش دوباره'; }
    }, 12000);
  }
};
window.addEventListener('goftino_ready', () => { launcher.textContent = '☏'; });
if (document.body) document.body.appendChild(launcher);
else document.addEventListener('DOMContentLoaded', () => document.body.appendChild(launcher), {once: true});
