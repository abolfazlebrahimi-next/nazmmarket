import {useEffect,useState,type ReactNode} from 'react';
import {History,Settings,LocateFixed,Navigation,Wallet} from 'lucide-react';
import DispatchMap from './DispatchMap';
import NavigationChoice from './NavigationChoice';
import {type Courier,api,money} from './api';
import {courierLeg} from './courierLeg.mjs';
export default function CourierMapHome({courier,orders,busy,onLocate,go,message,children}:{courier:Courier;orders:Record<string,any>[];busy:boolean;onLocate:()=>void;go:(p:string)=>void;message:string;children:ReactNode}){
 const [balance,setBalance]=useState<number|null>(null);
 useEffect(()=>{let active=true;const load=()=>{void api('/wallet').then(r=>{if(active)setBalance(Number(r.available??r.wallet?.available??0));}).catch(()=>{});};load();const timer=setInterval(load,60000);return()=>{active=false;clearInterval(timer);};},[]);
 const next=orders.find(o=>o.claimedByMe&&o.status!==5)||orders.find(o=>o.status===3&&!o.claimedByMe&&!o.declinedByMe);
 const leg=courierLeg(courier,next);
 return <section className="courier-map-home"><DispatchMap courier={courier} orders={orders.filter(o=>o.status!==5)} busy={busy} onLocate={onLocate}/><div className="courier-map-top"><button aria-label="حساب و تنظیمات" onClick={()=>go('settings')}><Settings size={23}/></button><button className="courier-map-balance" onClick={()=>go('wallet')}><Wallet size={17}/><strong>{balance===null?'…':money(balance)}</strong><small>تومان</small></button><button aria-label="تاریخچه سفرها" onClick={()=>go('history')}><History size={23}/></button></div><div className="courier-map-bottom"><div className="courier-home-tools"><button onClick={onLocate} disabled={busy}><LocateFixed size={19}/>موقعیت من</button>{next&&leg?<NavigationChoice destination={leg.destination} origin={{lat:courier.lat,lng:courier.lng}} label={leg.label}/>:<button onClick={()=>go('orders')}><Navigation size={18}/>سفارش‌ها</button>}</div>{leg&&<div className="courier-distance-card"><strong>{leg.label}</strong><span>{leg.km===null?'برای محاسبه فاصله، موقعیت خود را تازه کنید':`${leg.km.toLocaleString('fa-IR',{maximumFractionDigits:1})} کیلومتر فاصله مستقیم تقریبی`}</span><small>مسافت خیابانی و راهنمای زنده را در برنامه مسیریاب ببینید.</small></div>}<div className="courier-home-status"><i className={courier.online?'is-online':''}/><span>{message}</span></div><div className="courier-home-trips">{children}</div></div></section>;
}
