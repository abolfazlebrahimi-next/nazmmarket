import {useEffect,useRef,useState} from 'react';
import {apiUrl} from './apiBase';
import {getPushBridge,parseNativeDevice,safePushTarget,type PushTarget} from './pushBridge.mjs';
import './pushCenter.css';
type Role='customer'|'seller'|'courier';
type Notice={id:string;title:string;body:string;imageUrl:string|null;target:PushTarget;readAt:number|null;createdAt:number};
export default function PushCenter({role,token,onNavigate,embedded=false,onUnreadChange}:{role:Role;token:string|null;onNavigate:(target:PushTarget)=>void;embedded?:boolean;onUnreadChange?:(count:number)=>void}){
 const [count,setCount]=useState(0),[items,setItems]=useState<Notice[]>([]),[open,setOpen]=useState(false),[error,setError]=useState(''),[cursor,setCursor]=useState<string|null>(null),[busy,setBusy]=useState(false),[permission,setPermission]=useState(''),[available,setAvailable]=useState(false);
 useEffect(()=>{onUnreadChange?.(count);},[count,onUnreadChange]);
 useEffect(()=>{if(embedded&&token){setOpen(true);void load();}},[embedded,token]);
 const request=async(path:string,method='GET',body?:unknown)=>{
  const response=await fetch(apiUrl('/notifications'+path),{method,headers:{Authorization:`Bearer ${token}`,'X-Notification-Role':role,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const data=await response.json();if(!response.ok)throw new Error(data.error?.message||'دریافت اعلان‌ها انجام نشد.');return data;
 };
 const latest=useRef({request,onNavigate});latest.current={request,onNavigate};
 const refresh=async()=>{const result=await latest.current.request('/unread-count');setCount(result.count);};
 const load=async(before?:string)=>{
  setBusy(true);setError('');try{const result=await latest.current.request(before?`?before=${encodeURIComponent(before)}`:'');setItems(current=>before?[...current,...result.items]:result.items);setCursor(result.nextBefore);await refresh();}catch(e){setError(e instanceof Error?e.message:'دریافت اعلان‌ها انجام نشد.');}finally{setBusy(false);}
 };
 const navigate=async(notice:Notice)=>{
  const target=safePushTarget(notice.target);if(!target)return;
  try{await latest.current.request(`/${notice.id}/read`,'PATCH');setItems(current=>current.map(n=>n.id===notice.id?{...n,readAt:Date.now()}:n));await refresh();}catch{/* Opening owned content must work even if marking read fails. */}
  setOpen(false);latest.current.onNavigate(target);
 };
 useEffect(()=>{
  if(!token){setCount(0);setItems([]);setOpen(false);return;}
  let disposed=false,lastBinding='',boundDeviceId='';
  let bridge=getPushBridge();setAvailable(Boolean(bridge));
  try{setPermission(bridge?.getPermissionStatus()||'unavailable');bridge?.onAuthChanged?.(JSON.stringify({loggedIn:true,role}));}catch{/* Native bridge is optional. */}
  const sync=async()=>{
   if(disposed)return;
   bridge=getPushBridge();if(!bridge)return;
   setAvailable(true);try{setPermission(bridge.getPermissionStatus());bridge.onAuthChanged?.(JSON.stringify({loggedIn:true,role}));}catch{/* optional */}
   let device;try{device=parseNativeDevice(bridge.getToken());}catch{return;}
   if(!device)return;
   const binding=JSON.stringify(device);if(binding===lastBinding)return;
   try{await request('/devices/register','POST',device);if(!disposed){lastBinding=binding;boundDeviceId=device.deviceId;}}catch{if(!disposed)setError('ثبت دستگاه برای اعلان انجام نشد؛ دوباره برنامه را باز کنید.');}
  };
  const pendingKey=`naz-push-click:${role}`;
  const click=async(event?:Event)=>{
   bridge=getPushBridge();if(!bridge||disposed)return;
   let value:unknown=(event as CustomEvent|undefined)?.detail;
   try{
    if(!value){const stored=sessionStorage.getItem(pendingKey)||bridge.getInitialNotification?.();if(stored)value=JSON.parse(stored);}
    const data=typeof value==='string'?JSON.parse(value):value as {notificationId?:string;role?:string};
    if(!data||data.role!==role||!/^\d{1,16}$/.test(String(data.notificationId||'')))return;
    sessionStorage.setItem(pendingKey,JSON.stringify(data));
    // Resolve the destination from the authenticated inbox, never from an
    // Android Intent URL or untrusted notification click payload.
    const result=await request('/'+data.notificationId);
    if(disposed)return;await navigate(result.item);sessionStorage.removeItem(pendingKey);
   }catch{if(!disposed)setError('بازکردن اعلان انجام نشد؛ از مرکز اعلان‌ها دوباره تلاش کنید.');}
  };
  const nativeToken=()=>{void sync();};
  const nativePermission=()=>{try{setPermission(bridge?.getPermissionStatus()||'unknown');}catch{/* optional */}void sync();};
  const focus=()=>{if(!disposed){void refresh().catch(()=>{});void sync();}};
  void sync();void click();void refresh().catch(()=>{});
  window.addEventListener('nazarabad:push-token',nativeToken);window.addEventListener('nazarabad:push-token-changed',nativeToken);window.addEventListener('nazarabad:push-permission',nativePermission);window.addEventListener('nazarabad:notification-click',click);window.addEventListener('focus',focus);
  const timer=setInterval(()=>{if(!document.hidden&&!disposed)void refresh().catch(()=>{});},30000);
  return()=>{
   disposed=true;clearInterval(timer);window.removeEventListener('nazarabad:push-token',nativeToken);window.removeEventListener('nazarabad:push-token-changed',nativeToken);window.removeEventListener('nazarabad:push-permission',nativePermission);window.removeEventListener('nazarabad:notification-click',click);window.removeEventListener('focus',focus);
   try{bridge?.onAuthChanged?.(JSON.stringify({loggedIn:false,role}));}catch{/* optional */}
   if(boundDeviceId)void request('/devices/unregister','POST',{deviceId:boundDeviceId}).catch(()=>{});
  };
 },[token,role]);
 if(!token)return null;
 return <div className={`naz-push ${embedded?'naz-push-embedded':''}`}><button type="button" className="naz-push-bell" aria-label={`اعلان‌های برنامه، ${count} خوانده‌نشده`} onClick={()=>{setOpen(true);void load();}}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>{count>0&&<span>{count>99?'۹۹+':count.toLocaleString('fa-IR')}</span>}</button>{(open||embedded)&&<div className="naz-push-overlay" role={embedded?"region":"dialog"} aria-modal={embedded?undefined:true} aria-label="اعلان‌های برنامه" dir="rtl"><section className="naz-push-panel"><header><h2>اعلان‌ها</h2>{!embedded&&<button onClick={()=>setOpen(false)} aria-label="بستن اعلان‌ها">×</button>}</header>{available&&<div className="naz-push-permission"><span>مجوز اعلان دستگاه: {permission==='granted'?'فعال':permission==='denied'?'غیرفعال':'نامشخص'}</span><button onClick={()=>{try{getPushBridge()?.requestPermission();}catch{setError('درخواست مجوز در دسترس نیست.');}}}>تنظیم مجوز اعلان</button></div>}<button disabled={busy||count===0} onClick={async()=>{try{await request('/read-all','POST');setItems(current=>current.map(n=>({...n,readAt:n.readAt||Date.now()})));await refresh();}catch{setError('ثبت خواندن اعلان‌ها انجام نشد.');}}}>خواندن همه</button>{error&&<p role="alert">{error}</p>}{busy&&!items.length&&<p>در حال دریافت…</p>}{!busy&&!items.length&&<p>هنوز اعلانی ندارید.</p>}{items.map(item=><button key={item.id} className={`naz-push-item ${item.readAt?'':'is-unread'}`} onClick={()=>void navigate(item)}>{item.imageUrl&&<img src={item.imageUrl} alt="" loading="lazy" onError={e=>{e.currentTarget.style.display='none';}}/>}<strong>{!item.readAt&&<i/>}{item.title}</strong><p>{item.body}</p><time>{new Date(item.createdAt).toLocaleString('fa-IR')}</time></button>)}{cursor&&<button disabled={busy} onClick={()=>void load(cursor)}>اعلان‌های بیشتر</button>}</section></div>}</div>;
}
