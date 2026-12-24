import {supportLauncherState} from "./supportScroll.mjs";
import { chatViewport } from "./goftinoLayout.mjs";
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

// Keep launcher clearance separate from the conversation viewport. Provider frames
// are cross-origin: resize their outer frame only, never inspect their contents.
const writtenStyles = new WeakMap<HTMLElement, Map<string,string>>();
const savedStyles = new Map<HTMLElement, Map<string, {value:string;priority:string}>>();
function applyWidgetStyle(target:HTMLElement, values:Record<string,string>) {
  let saved=savedStyles.get(target);
  if(!saved){saved=new Map();savedStyles.set(target,saved);}
  for(const [key,value] of Object.entries(values)){
    if(!saved.has(key))saved.set(key,{value:target.style.getPropertyValue(key),priority:target.style.getPropertyPriority(key)});
    let written=writtenStyles.get(target);
    if(!written){written=new Map();writtenStyles.set(target,written);}
    written.set(key,value);
    if(target.style.getPropertyValue(key)!==value || target.style.getPropertyPriority(key)!=='important') target.style.setProperty(key,value,'important');
  }
}
function restoreWidgetStyles(){
  for(const [target,styles] of savedStyles){
    for(const [key,{value,priority}] of styles){
      // Do not overwrite dimensions/position the provider changed while closing.
      if(target.style.getPropertyValue(key)!==writtenStyles.get(target)?.get(key))continue;
      if(value)target.style.setProperty(key,value,priority);else target.style.removeProperty(key);
    }
  }
  savedStyles.clear();
}
let launcherVisible=false;
const scrollPositions=new WeakMap<EventTarget,number>();
const launcherStyle=document.createElement('style');
launcherStyle.textContent=`iframe.naz-support-launcher{transition:opacity .25s ease,transform .25s ease!important}iframe.naz-support-launcher-hidden{opacity:0!important;pointer-events:none!important;visibility:hidden!important;transform:translateY(18px)!important}@media(prefers-reduced-motion:reduce){iframe.naz-support-launcher{transition:none!important}}`;
document.head.appendChild(launcherStyle);
document.addEventListener('scroll',event=>{
 const target=event.target||document;
 const current=target===document?window.scrollY:(target as HTMLElement).scrollTop||0;
 launcherVisible=supportLauncherState(scrollPositions.get(target)||0,current,launcherVisible);
 scrollPositions.set(target,current);
 scheduleWidgetLayout();
},{passive:true,capture:true});
function updateLauncherVisibility(){
 document.querySelectorAll<HTMLIFrameElement>('iframe').forEach(frame=>{
  if(!/goftino/i.test(`${frame.src} ${frame.id}`))return;
  const rect=frame.getBoundingClientRect();
  const compact=rect.width>0&&rect.width<=180&&rect.height<=200;
  frame.classList.toggle('naz-support-launcher',compact);
  frame.classList.toggle('naz-support-launcher-hidden',compact&&!launcherVisible);
 });
}
function fitNativeWidget(){
  updateLauncherVisibility();
  if(!window.matchMedia('(max-width: 767px)').matches){restoreWidgetStyles();return;}
  const viewport=chatViewport(window.innerWidth,window.innerHeight,window.visualViewport);
  document.querySelectorAll<HTMLIFrameElement>('iframe').forEach(frame=>{
    if(!/goftino/i.test(`${frame.src} ${frame.id}`))return;
    const rect=frame.getBoundingClientRect();
    if(!rect.width || !rect.height || getComputedStyle(frame).display==='none')return;
    const wrapper=frame.parentElement;
    const target=wrapper && getComputedStyle(wrapper).position==='fixed' ? wrapper : frame;
    if(getComputedStyle(target).position!=='fixed')return;
    if(rect.width<=180 && rect.height<=200){
      // No blanket #goftino_w bottom rule: an open chat must use the screen.
      // Release expanded geometry when the provider collapses the frame again.
      for(const element of new Set<HTMLElement>([target,frame])){
        const saved=savedStyles.get(element);
        if(saved && [...saved.keys()].some(key=>key!=='bottom' && key!=='top')){
          for(const [key,{value,priority}] of saved){
            if(element.style.getPropertyValue(key)!==writtenStyles.get(element)?.get(key))continue;
            if(value)element.style.setProperty(key,value,priority);else element.style.removeProperty(key);
          }
          savedStyles.delete(element);
        }
      }
      applyWidgetStyle(target,{top:'auto',bottom:'calc(120px + env(safe-area-inset-bottom, 0px))'});
      return;
    }
    const layout={position:'fixed',top:`${viewport.top}px`,left:`${viewport.left}px`,right:'auto',bottom:'auto',width:`${viewport.width}px`,height:`${viewport.height}px`,'max-width':`${viewport.width}px`,'max-height':`${viewport.height}px`,'min-width':'0','min-height':'0','box-sizing':'border-box','z-index':'2147483647'};
    applyWidgetStyle(target,layout);
    if(target!==frame)applyWidgetStyle(frame,{width:'100%',height:'100%','max-width':'100%','max-height':'100%','min-width':'0','min-height':'0','box-sizing':'border-box'});
  });
  for(const target of savedStyles.keys())if(!target.isConnected)savedStyles.delete(target);
}
let layoutPending=false;
function scheduleWidgetLayout(){
  if(layoutPending)return;
  layoutPending=true;
  requestAnimationFrame(()=>{layoutPending=false;fitNativeWidget();});
}
const widgetObserver=new MutationObserver(scheduleWidgetLayout);
widgetObserver.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['style','src','class','hidden']});
window.addEventListener('resize',scheduleWidgetLayout);
window.addEventListener('orientationchange',scheduleWidgetLayout);
window.addEventListener('goftino_ready',scheduleWidgetLayout);
window.visualViewport?.addEventListener('resize',scheduleWidgetLayout);
window.visualViewport?.addEventListener('scroll',scheduleWidgetLayout);
scheduleWidgetLayout();

// The provider may reuse the expanded iframe for its launcher. Release our
// important sizing before measuring the collapsed frame, otherwise our own
// viewport dimensions can prevent compact-frame detection forever.
function releaseConversationLayout(){
  restoreWidgetStyles();
  scheduleWidgetLayout();
}
window.addEventListener('goftino_closeWidget',releaseConversationLayout);
window.addEventListener('goftino_closeChat',releaseConversationLayout);
