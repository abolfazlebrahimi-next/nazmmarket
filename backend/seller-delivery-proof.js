import {createDeliveryCode,deliveryCodeMatches} from './trip-security.js';
// Caller holds the order lock. Codes are never returned to the seller.
export async function ensureSellerDeliveryProof(tx,orderId){
 let proof=await tx.get('SELECT * FROM seller_delivery_proofs WHERE order_id=? FOR UPDATE',[orderId]);
 if(!proof||Date.parse(proof.expires_at)<=Date.now()){
  const otp=createDeliveryCode(),expires=new Date(Date.now()+86400000).toISOString();
  await tx.run('INSERT INTO seller_delivery_proofs (order_id,code_encrypted,expires_at,attempts) VALUES (?,?,?,0) ON DUPLICATE KEY UPDATE code_encrypted=VALUES(code_encrypted),expires_at=VALUES(expires_at),attempts=0',[orderId,otp.encrypted,expires]);
  proof={code_encrypted:otp.encrypted,expires_at:expires,attempts:0};
 }
 return proof;
}
export async function verifySellerDeliveryProof(tx,orderId,code){
 const proof=await tx.get('SELECT * FROM seller_delivery_proofs WHERE order_id=? FOR UPDATE',[orderId]);
 if(!proof||Date.parse(proof.expires_at)<=Date.now())return 'از مشتری بخواهید کد تحویل را در سفارش‌های خود نمایش دهد.';
 if(Number(proof.attempts)>=5)return 'تعداد تلاش‌ها بیش از حد مجاز است؛ پس از پایان اعتبار، مشتری کد تازه دریافت کند.';
 if(!deliveryCodeMatches(code,proof.code_encrypted)){
  await tx.run('UPDATE seller_delivery_proofs SET attempts=attempts+1 WHERE order_id=?',[orderId]);
  return 'کد تحویل صحیح نیست؛ کد را از مشتری بگیرید.';
 }
 await tx.run('UPDATE seller_delivery_proofs SET confirmed_at=? WHERE order_id=?',[new Date().toISOString(),orderId]);
 return null;
}
