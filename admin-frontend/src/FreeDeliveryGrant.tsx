import {useEffect,useState} from 'react';
type Props={api:(path:string,init?:RequestInit)=>Promise<any>;user:{id:number;name:string};onClose:()=>void};
export default function FreeDeliveryGrant({api,user,onClose}:Props){
 const [quantity,setQuantity]=useState('1'),[reason,setReason]=useState('هدیهٔ ارسال رایگان توسط مدیریت'),[available,setAvailable]=useState<number|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [requestKey]=useState(()=>crypto.randomUUID());
 useEffect(()=>{let live=true;void api(`/users/${user.id}/free-deliveries`).then(r=>{if(live)setAvailable(r.available);}).catch(e=>{if(live)setMessage(e.message);});return()=>{live=false;};},[api,user.id]);
 return <div className="free-delivery-overlay" role="dialog" aria-modal="true" aria-label="هدیهٔ ارسال رایگان"><form className="panel" onSubmit={async e=>{e.preventDefault();setBusy(true);setMessage('');try{const r=await api(`/users/${user.id}/free-deliveries`,{method:'POST',body:JSON.stringify({quantity:Number(quantity),reason,requestKey})});setAvailable(r.available);setMessage('هدیه ثبت شد؛ ارسال‌های رایگان در خرید مشتری اعمال می‌شوند.');}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}}}>
 <h2>ارسال رایگان برای {user.name}</h2><p>ماندهٔ قابل استفاده: {available===null?'…':available.toLocaleString('fa-IR')}</p>
 <label>تعداد ارسال رایگان<input className="input" type="number" min="1" max="1000" required value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>
 <label>توضیح<input className="input" minLength={3} maxLength={300} required value={reason} onChange={e=>setReason(e.target.value)}/></label>
 <p role="status">{message}</p><button type="submit" disabled={busy||message.startsWith('هدیه ثبت شد')}>ثبت هدیه</button><button type="button" disabled={busy} onClick={onClose}>بستن</button>
 </form></div>;
}
