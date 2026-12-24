import {walletMovement} from './db.js';
// Order row must be locked by callers. The immutable ledger is authoritative,
// not customer input or mutable quote metadata.
export async function walletContribution(tx,orderId){
 const row=await tx.get("SELECT amount FROM wallet_transactions WHERE order_id=? AND kind='mixed_payment'",[orderId]);
 return Math.max(0,-Number(row?.amount||0));
}
export async function refundUnpaidWallet(tx,order){
 if(order.payment_status!=='unpaid')return;
 const amount=await walletContribution(tx,order.id);
 if(amount)await walletMovement(tx,{userId:Number(order.user_id),orderId:order.id,kind:'mixed_refund',amount,note:'بازگشت سهم کیف پول سفارش لغوشده'});
}
export function splitOrderPayment(total,balance,useWallet){
 const contribution=useWallet?Math.min(total,Math.max(0,Number(balance)||0)):0;
 const remaining=total-contribution;
 // Provider minimum is 1,000 toman. Do not silently debit less than requested.
 if(remaining>0&&remaining<1000)throw Object.assign(new Error('مبلغ باقی‌مانده کمتر از حداقل پرداخت است؛ کیف پول را شارژ کنید یا بدون کیف پول پرداخت کنید.'),{status:400,code:'payment_below_minimum'});
 return {contribution,remaining};
}
