import {useEffect,useId,useRef,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import './notificationFrame.css';

/** Portal is essential: a sticky/filtered/transformed header is a containing
 * block for fixed descendants. The dialog must belong to the viewport. */
export default function NotificationFrame({children,toolbar,title='اعلان‌ها',subtitle,embedded=false,onClose}:{children:ReactNode;toolbar?:ReactNode;title?:string;subtitle?:string;embedded?:boolean;onClose:()=>void}){
 const heading=useId(),panel=useRef<HTMLElement>(null),close=useRef<HTMLButtonElement>(null),onCloseRef=useRef(onClose);
 onCloseRef.current=onClose;
 useEffect(()=>{
  if(embedded)return;
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const body=document.body,scrollX=window.scrollX,scrollY=window.scrollY;
  const keys=['overflow','paddingRight','position','top','left','right','width','boxSizing'] as const;
  const saved=Object.fromEntries(keys.map(key=>[key,body.style[key]]));
  const gap=window.innerWidth-document.documentElement.clientWidth;
  if(gap>0)body.style.paddingRight=`${parseFloat(getComputedStyle(body).paddingRight||'0')+gap}px`;
  // Fixed-body locking also stops iOS overscroll and an in-flight smooth page
  // scroll. Preserve the exact background position until the dialog closes.
  body.style.overflow='hidden';body.style.position='fixed';body.style.top=`-${scrollY}px`;
  body.style.left='0';body.style.right='0';body.style.width='100%';body.style.boxSizing='border-box';
  close.current?.focus({preventScroll:true});
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();onCloseRef.current();}};
  document.addEventListener('keydown',escape,true);
  return()=>{document.removeEventListener('keydown',escape,true);for(const key of keys)body.style[key]=saved[key];window.scrollTo({left:scrollX,top:scrollY,behavior:'instant'});if(previous?.isConnected)previous.focus({preventScroll:true});};
 },[embedded]);
 const content=<section ref={panel} className={`naz-notice-panel ${embedded?'naz-notice-inline':'naz-notice-dialog'}`} role={embedded?'region':'dialog'} aria-modal={embedded?undefined:true} aria-labelledby={heading} dir="rtl" onKeyDown={event=>{
  if(embedded)return;
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();onClose();return;}
  if(event.key!=='Tab')return;
  const nodes=Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')||[]).filter(el=>el.getClientRects().length>0);
  const first=nodes[0],last=nodes.at(-1);if(!first){event.preventDefault();return;}
  if(event.shiftKey&&(document.activeElement===first||!panel.current?.contains(document.activeElement))){event.preventDefault();last?.focus();}
  else if(!event.shiftKey&&(document.activeElement===last||!panel.current?.contains(document.activeElement))){event.preventDefault();first.focus();}
 }}><div className="naz-notice-heading"><div><h2 id={heading}>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{!embedded&&<button ref={close} type="button" className="naz-notice-close" aria-label="بستن اعلان‌ها" onClick={onClose}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>}</div>{toolbar&&<div className="naz-notice-toolbar">{toolbar}</div>}<div className="naz-notice-content" tabIndex={0} aria-label="فهرست اعلان‌ها">{children}</div></section>;
 return embedded?content:createPortal(<div className="naz-notice-overlay" onClick={event=>{if(event.target===event.currentTarget)onClose();}}>{content}</div>,document.body);
}
