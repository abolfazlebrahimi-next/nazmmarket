import {useEffect,useRef,useState} from 'react';
import {Settings,Package,History,Wallet,Bell,LifeBuoy,ShieldCheck} from 'lucide-react';
const items=[['settings','تنظیمات',Settings],['orders','سفارش‌های من',Package],['history','تاریخچه سفرها',History],['wallet','تسویه حساب',Wallet],['messages','پیام‌ها',Bell],['verify','مدارک و احراز هویت',ShieldCheck],['tickets','پشتیبانی',LifeBuoy]] as const;
export default function CourierMenu({go}:{go:(page:string)=>void}){
 const [open,setOpen]=useState(false);const host=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(!open)return;
  const close=(e:PointerEvent)=>{if(!host.current?.contains(e.target as Node))setOpen(false);};
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus();}};
  document.addEventListener('pointerdown',close);document.addEventListener('keydown',escape);
  return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',escape);};
 },[open]);
 return <div ref={host} className="courier-quick-menu"><button ref={trigger} type="button" aria-label="منوی سفیر" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><Settings size={20}/></button>{open&&<nav className="courier-quick-options" aria-label="بخش‌های حساب سفیر">{items.map(([id,label,Icon])=><button type="button" key={id} onClick={()=>{setOpen(false);go(id);}}><Icon size={17}/><span>{label}</span></button>)}</nav>}</div>;
}
