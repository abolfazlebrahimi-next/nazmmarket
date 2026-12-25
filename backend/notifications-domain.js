import crypto from 'node:crypto';
export const roles=['customer','seller','courier'];
export const tables={customer:'users',seller:'seller_accounts',courier:'courier_accounts'};
export const hash=value=>crypto.createHash('sha256').update(String(value)).digest('hex');
export const problem=(message,status=400)=>Object.assign(new Error(message),{status});
export const parse=(value,fallback={})=>{try{return typeof value==='string'?JSON.parse(value):value||fallback;}catch{return fallback;}};
export function targetPayload(value){
 const target=value||{type:'home'};
 if(!['home','orders','order','wallet','support'].includes(target.type))throw problem('مقصد اعلان معتبر نیست.');
 if(target.type==='order'){
  if(!/^NM-[A-Z0-9-]{1,36}$/.test(String(target.orderId||'')))throw problem('شناسهٔ سفارش معتبر نیست.');
  return {type:'order',orderId:String(target.orderId)};
 }
 return {type:target.type};
}
export function validateCampaign(body){
 const title=String(body.title||'').trim(),text=String(body.body||'').trim(),image=String(body.imageUrl||'').trim();
 if(!title||title.length>120||!text||text.length>1000)throw problem('عنوان تا ۱۲۰ و متن تا ۱۰۰۰ نویسه لازم است.');
 if(image){try{const url=new URL(image);if(url.protocol!=='https:'||url.username||url.password||image.length>1000)throw 0;}catch{throw problem('تصویر باید نشانی HTTPS معتبر باشد.');}}
 const audience=body.audience||{};
 if(!['all',...roles,'selected'].includes(audience.type))throw problem('مخاطبان معتبر انتخاب کنید.');
 let recipients=[];
 if(audience.type==='selected'){
  if(!Array.isArray(audience.recipients)||!audience.recipients.length||audience.recipients.length>1000)throw problem('بین ۱ تا ۱۰۰۰ مخاطب انتخاب کنید.');
  const seen=new Set();
  for(const person of audience.recipients){
   const id=Number(person.id),role=person.role;
   if(!roles.includes(role)||!Number.isSafeInteger(id)||id<=0)throw problem('مخاطب معتبر نیست.');
   if(!seen.has(`${role}:${id}`)){seen.add(`${role}:${id}`);recipients.push({role,id});}
  }
 }
 const scheduledAt=body.scheduledAt?Date.parse(body.scheduledAt):Date.now();
 if(!Number.isFinite(scheduledAt)||scheduledAt>Date.now()+366*86400000)throw problem('زمان ارسال معتبر نیست.');
 return {title,body:text,imageUrl:image,scheduleKey:body.scheduledAt||null,target:targetPayload(body.target),audience:{type:audience.type,...(audience.type==='selected'?{recipients}:{})},scheduledAt};
}
export function orderNotice(event){
 const status=Number(event.status),role=event.actor_role;
 if(status===2&&role==='seller')return {title:'سفارش شما تأیید شد',body:'فروشگاه سفارش شما را تأیید کرد و در حال آماده‌سازی آن است.'};
 if(status===0&&role==='seller')return {title:'سفارش شما لغو شد',body:'سفارش شما توسط فروشنده لغو شد. برای مشاهده جزئیات وارد برنامه شوید.'};
 if(status===4&&role==='courier')return {title:'سفارشت تو راهه!',body:'پیک نظرآباد شاپ در حال رساندن سفارش به شماست.'};
 if(status===5&&['courier','seller','admin'].includes(role))return {title:'سفارش شما تحویل داده شد',body:'ممنون که از نظرآباد شاپ خرید کردید. 💙'};
 return null;
}
export function retryPolicy(error,attempt){
 const code=String(error?.code||'transport_error').slice(0,100);
 const invalid=['UNREGISTERED','messaging/registration-token-not-registered'].includes(code);
 const terminal=invalid||['SENDER_ID_MISMATCH','INVALID_ARGUMENT'].includes(code)||attempt>=5;
 return {code,invalid,terminal,delay:Math.min(3600000,30000*2**Math.max(0,attempt-1))+Math.floor(Math.random()*5000)};
}
