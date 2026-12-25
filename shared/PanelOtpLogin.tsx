import { userFacingError } from "./userFacingError.mjs";
import { useEffect, useState } from "react";
import { apiUrl } from "./apiBase";
import "./panelOtp.css";

const digits = (v: string) => v.replace(/[۰-۹]/g,d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g,"");
export default function PanelOtpLogin({role,onToken}:{role:"seller"|"courier";onToken:(token:string)=>Promise<void>}) {
 const [open,setOpen]=useState(false), [phone,setPhone]=useState(""), [code,setCode]=useState(""), [sent,setSent]=useState(false), [busy,setBusy]=useState(false), [error,setError]=useState(""), [remaining,setRemaining]=useState(0);
 useEffect(()=>{ if(!remaining)return; const timer=window.setTimeout(()=>setRemaining(n=>Math.max(0,n-1)),1000);return ()=>window.clearTimeout(timer); },[remaining]);
 const call = async (path:string, body:unknown) => {
  const r=await fetch(apiUrl(path),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const data=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(userFacingError(data.error?.message, r.status));
  return data;
 };
 const send=async()=>{
  if(phone.length!==11||!phone.startsWith("09"))return setError("شماره موبایل ۱۱ رقمی معتبر وارد کنید.");
  setBusy(true);setError("");
  try {await call("/auth/otp/request",{phone,role});setSent(true);setCode("");setRemaining(60);}
  catch(e){setError(userFacingError(e instanceof Error?e.message:null));}finally{setBusy(false);}
 };
 return <section className="panel-otp" dir="rtl">
  <button type="button" className="panel-otp-toggle" onClick={()=>setOpen(v=>!v)} aria-expanded={open}>{open?"بستن ورود پیامکی":"ورود با کد پیامکی"}</button>
  {open&&<form onSubmit={async e=>{e.preventDefault();if(!sent)return void send();if(code.length<4)return setError("کد پیامکی را کامل وارد کنید.");setBusy(true);setError("");try{const data=await call("/auth/otp/panel/verify",{role,phone,code});await onToken(data.token);}catch(e){setError(e instanceof Error?e.message:"ورود انجام نشد.");}finally{setBusy(false);}}}>
   <label>شماره موبایل<input type="tel" autoComplete="tel" inputMode="numeric" dir="ltr" value={phone} maxLength={11} readOnly={sent} onChange={e=>setPhone(digits(e.target.value).slice(0,11))} required /></label>
   {sent&&<><label>کد پیامکی<input autoComplete="one-time-code" inputMode="numeric" dir="ltr" value={code} minLength={4} maxLength={12} onChange={e=>setCode(digits(e.target.value).slice(0,12))} required /></label><p>اگر حساب ثبت‌شده باشد، درخواست کد ارسال شده است. پذیرش سرویس به معنی تحویل قطعی پیامک نیست.</p></>}
   {error&&<p role="alert">{error}</p>}
   <button type="submit" disabled={busy}>{busy?"در حال بررسی…":sent?"تأیید و ورود":"دریافت کد"}</button>
   {sent&&<><button type="button" disabled={busy||remaining>0} onClick={()=>void send()}>{remaining?`ارسال دوباره پس از ${remaining} ثانیه`:"ارسال دوباره"}</button><button type="button" disabled={busy} onClick={()=>{setSent(false);setCode("");setError("");}}>تغییر شماره</button></>}
  </form>}
 </section>;
}
