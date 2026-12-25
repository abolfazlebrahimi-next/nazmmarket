import {db,walletMovement} from './db.js';
import {paymentConfig,paymentRequest,validatePayment,checkoutUrl} from './bezanbecard.js';
const invalid=(message,status=400)=>Object.assign(new Error(message),{status});
const attempt=row=>({order_id:row.id,provider_id:row.provider_id,amount_rial:row.amount_rial});
export async function reconcileTopup(row){
 const p=await paymentRequest(`/payments/${encodeURIComponent(row.provider_id)}`);
 validatePayment(p,attempt(row),paymentConfig().live);
 return db.transaction(async tx=>{
  const current=await tx.get('SELECT * FROM wallet_topups WHERE id=? FOR UPDATE',[row.id]);
  if(!current||current.provider_id!==p.id)throw invalid('پرداخت معتبر نیست.',409);
  validatePayment(p,attempt(current),paymentConfig().live);
  if(p.status==='succeeded'&&!current.settled_at){
   await tx.get('SELECT id FROM users WHERE id=? FOR UPDATE',[current.user_id]);
   await walletMovement(tx,{userId:Number(current.user_id),orderId:current.id,kind:'topup',amount:Number(current.amount_rial)/10,note:'شارژ کیف پول با پرداخت تأییدشده'});
   await tx.run('UPDATE wallet_topups SET settled_at=? WHERE id=?',[new Date().toISOString(),current.id]);
  }
  const user=await tx.get('SELECT wallet FROM users WHERE id=?',[current.user_id]);
  return {wallet:Number(user.wallet),paid:Boolean(current.settled_at)||p.status==='succeeded'};
 });
}
export async function startTopup(userId,body){
 const amount=Number(body.amount),id=String(body.requestId||'');
 if(!/^WT-[a-f0-9-]{36}$/.test(id)||!Number.isSafeInteger(amount)||amount<1000||amount>200000000)throw invalid('مبلغ شارژ باید بین ۱٬۰۰۰ و ۲۰۰٬۰۰۰٬۰۰۰ تومان باشد.');
 const config=paymentConfig();
 await db.run('INSERT IGNORE INTO wallet_topups (id,user_id,amount_rial,created_at) VALUES (?,?,?,?)',[id,userId,amount*10,new Date().toISOString()]);
 let row=await db.get('SELECT * FROM wallet_topups WHERE id=? AND user_id=?',[id,userId]);
 if(!row||Number(row.amount_rial)!==amount*10)throw invalid('شناسهٔ درخواست قبلاً استفاده شده است.',409);
 if(row.settled_at)throw invalid('این شارژ قبلاً ثبت شده است.',409);
 if(row.checkout_url)return {id,checkoutUrl:checkoutUrl(row.checkout_url)};
 if(Date.now()-Date.parse(row.created_at)>23*3600000)throw invalid('مهلت این درخواست گذشته است؛ درخواست جدید بسازید.',409);
 const user=await db.get('SELECT first_name,last_name,phone FROM users WHERE id=?',[userId]);
 if(!user)throw invalid('کاربر یافت نشد.',404);
 const name=[user.first_name,user.last_name].map(value=>String(value||'').replace(/[\r\n\t]/g,' ').trim()).filter(Boolean).join(' ')||'بدون نام';
 const description=`اضافه کردن موجودی کیف پول ${name} شماره تماس: ${String(user.phone||'')}`;
 const p=await paymentRequest('/payments',{amount:amount*10,reference:id,description,return_url:`${config.origin}/?wallet_topup=${encodeURIComponent(id)}`,expires_in:1800,allow_partial:false},`naz-wallet-${id}`);
 validatePayment(p,{...attempt(row),provider_id:p?.id},config.live);
 const url=checkoutUrl(p.checkout_url);
 await db.run('UPDATE wallet_topups SET provider_id=?,checkout_url=? WHERE id=? AND (provider_id IS NULL OR provider_id=?)',[p.id,url,id,p.id]);
 return {id,checkoutUrl:url};
}
