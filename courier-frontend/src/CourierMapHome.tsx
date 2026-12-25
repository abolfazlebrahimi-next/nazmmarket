import {useState,type ReactNode} from 'react';
import {History,LocateFixed,Navigation} from 'lucide-react';
import DispatchMap from './DispatchMap';
import NavigationChoice from './NavigationChoice';
import {type Courier} from './api';
import CourierMenu from './CourierMenu';
import {courierLeg} from './courierLeg.mjs';
export default function CourierMapHome({courier,orders,busy,onLocate,go,message,children,active=true}:{courier:Courier;orders:Record<string,any>[];busy:boolean;onLocate:()=>void|Promise<void>;go:(p:string)=>void;message:string;children:ReactNode;active?:boolean}){
 const [recenterKey,setRecenterKey]=useState(0);
 const locate=async()=>{await onLocate();setRecenterKey(n=>n+1);};
 const next=orders.find(o=>o.claimedByMe&&o.status!==5)||orders.find(o=>o.status===3&&!o.claimedByMe&&!o.declinedByMe);
 const leg=courierLeg(courier,next);
 return <section className="courier-map-home" hidden={!active}><DispatchMap courier={courier} orders={orders.filter(o=>o.status!==5)} busy={busy} onLocate={()=>void locate()} active={active} recenterKey={recenterKey}/><div className="courier-map-top"><CourierMenu go={go}/><button aria-label="تاریخچه سفرها" onClick={()=>go('history')}><History size={23}/></button></div><div className="courier-map-bottom"><div className="courier-home-tools"><button onClick={()=>void locate()} disabled={busy}><LocateFixed size={19}/>موقعیت من</button>{next&&leg?<NavigationChoice destination={leg.destination} origin={{lat:courier.lat,lng:courier.lng}} label={leg.label}/>:<button onClick={()=>go('orders')}><Navigation size={18}/>سفارش‌ها</button>}</div>{leg&&<div className="courier-distance-card"><strong>{leg.label}</strong><span>{leg.km===null?'برای محاسبه فاصله، موقعیت خود را تازه کنید':`${leg.km.toLocaleString('fa-IR',{maximumFractionDigits:1})} کیلومتر فاصله مستقیم تقریبی`}</span><small>مسافت خیابانی و راهنمای زنده را در برنامه مسیریاب ببینید.</small></div>}<div className="courier-home-status"><i className={courier.online?'is-online':''}/><span>{message}</span></div><div className="courier-home-trips">{children}</div></div></section>;
}
