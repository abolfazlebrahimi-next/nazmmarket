import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';
import {db,pool} from '../db.js';
import {splitOrderPayment,refundUnpaidWallet} from '../wallet-funding.js';
const originalFetch=globalThis.fetch;
process.env.BEZANBECARD_MODE='test';process.env.BEZANBECARD_SECRET_KEY='sk_test_fixture';process.env.PAYMENT_RETURN_ORIGIN='https://shop.example';
let wallet=300000,topup=null,providerStatus='requires_payment',providerAmount=500000,ledger=[],providerBodies=[];
const id='WT-11111111-1111-4111-8111-111111111111',key='WA-22222222-2222-4222-8222-222222222222';
db.transaction=async fn=>fn(db);
db.get=async(sql,v=[])=>{
 if(sql.includes('FROM admin_sessions'))return v[0]==='admin'?{expires_at:new Date(Date.now()+3600000).toISOString()}:null;
 if(sql.includes('FROM sessions'))return v[0]==='buyer'?{id:7,wallet}:v[0]==='other'?{id:8,wallet:0}:null;
 if(sql.includes('FROM users'))return Number(v[0])===7?{id:7,wallet,first_name:'علی',last_name:'آزمایشی',phone:'09120000001'}:null;
 if(sql.includes('FROM wallet_topups'))return topup&&topup.id===v[0]&&(v.length<2||Number(v[1])===topup.user_id)?{...topup}:null;
 if(sql.includes('FROM wallet_transactions'))return ledger.find(r=>r.order_id===v[0]&&r.kind===(sql.includes("'mixed_payment'")?'mixed_payment':'admin_adjustment'))||null;
 throw Error(sql);
};
db.all=async()=>ledger;
db.run=async(sql,v=[])=>{
 if(sql.includes('last_seen_at'))return {};
 if(sql.includes('INSERT IGNORE INTO wallet_topups')){topup??={id:v[0],user_id:v[1],amount_rial:v[2],created_at:v[3]};return {};}
 if(sql.includes('UPDATE wallet_topups SET provider_id')){topup.provider_id=v[0];topup.checkout_url=v[1];return {};}
 if(sql.includes('UPDATE wallet_topups SET settled_at')){topup.settled_at=v[0];return {};}
 if(sql.includes('INSERT INTO wallet_transactions')){
  if(ledger.some(r=>r.order_id===v[1]&&r.kind===v[2]))throw Object.assign(Error('duplicate'),{code:'ER_DUP_ENTRY'});
  ledger.push({user_id:v[0],order_id:v[1],kind:v[2],amount:v[3],note:v[4]});return {};
 }
 if(sql.includes('UPDATE users SET wallet')){wallet+=v[0];return {};}
 throw Error(sql);
};
globalThis.fetch=async(url,init)=>{
 if(String(url).startsWith('https://a.bezanbecard.com/')){
  if(init?.body)providerBodies.push(JSON.parse(init.body));
  return new Response(JSON.stringify({id:'pay_Topup1',reference:id,amount:providerAmount,currency:'irr',livemode:false,status:providerStatus,checkout_url:'https://bezanbecard.com/pay/topup'}),{status:200,headers:{'Content-Type':'application/json'}});
 }
 return originalFetch(url,init);
};
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
async function post(path,body={},token='buyer'){
 const r=await originalFetch(`http://127.0.0.1:${server.address().port}/api${path}`,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify(body)});
 return {status:r.status,body:await r.json()};
}
test('split 700k invoice uses 300k wallet and 400k external payment; full wallet and minimum boundary',()=>{
 assert.deepEqual(splitOrderPayment(700000,300000,true),{contribution:300000,remaining:400000});
 assert.deepEqual(splitOrderPayment(700000,900000,true),{contribution:700000,remaining:0});
 assert.deepEqual(splitOrderPayment(700000,300000,false),{contribution:0,remaining:700000});
 assert.throws(()=>splitOrderPayment(700000,699999,true),e=>e.status===400);
});
test('topup is owner-bound; starting or pending provider status never credits wallet',async()=>{
 assert.equal((await post('/me/wallet/topup',{amount:50000,requestId:id},null)).status,401);
 assert.equal((await post('/me/wallet/topup',{amount:-1,requestId:id})).status,400);
 assert.equal((await post('/me/wallet/topup',{amount:50000,requestId:id})).status,200);
 assert.equal(wallet,300000);
 assert.equal(providerBodies[0].description,'اضافه کردن موجودی کیف پول علی آزمایشی شماره تماس: 09120000001');
 assert.equal(providerBodies[0].reference,id);assert(!JSON.stringify(providerBodies[0]).includes('NM-'));
 assert.equal((await post(`/me/wallet/topups/${id}/verify`,{},'other')).status,409);
 assert.equal((await post(`/me/wallet/topups/${id}/verify`,{status:'succeeded'})).body.paid,false);
 assert.equal(wallet,300000);
});
test('only verified amount-matching success credits topup, retries credit once',async()=>{
 providerStatus='succeeded';providerAmount=1;
 assert.equal((await post(`/me/wallet/topups/${id}/verify`)).status,409);assert.equal(wallet,300000);
 providerAmount=500000;
 assert.equal((await post(`/me/wallet/topups/${id}/verify`)).body.paid,true);
 await post(`/me/wallet/topups/${id}/verify`);assert.equal(wallet,350000);assert.equal(ledger.filter(r=>r.kind==='topup').length,1);
});
test('admin can adjust with reason, no overdraft, unauthorized access or duplicate credit',async()=>{
 assert.equal((await post('/admin/users/7/wallet',{amount:10000,reason:'اصلاح حساب',requestId:key},'buyer')).status,401);
 assert.equal((await post('/admin/users/7/wallet',{amount:10000,reason:'اصلاح حساب',requestId:key},'admin')).status,200);
 await post('/admin/users/7/wallet',{amount:10000,reason:'اصلاح حساب',requestId:key},'admin');assert.equal(wallet,360000);
 assert.equal((await post('/admin/users/7/wallet',{amount:-999999,reason:'اصلاح حساب',requestId:key.replace('22222222','33333333')},'admin')).status,409);
 assert.equal((await post('/admin/users/7/wallet',{amount:-10000,reason:'اصلاح حساب',requestId:key.replace('22222222','44444444')},'admin')).status,200);assert.equal(wallet,350000);
 assert.equal(ledger.filter(r=>r.kind==='admin_adjustment').length,2);
});
test('cancelling an unpaid mixed order refunds only its wallet contribution exactly once',async()=>{
 ledger.push({order_id:'NM-MIXED',kind:'mixed_payment',amount:-300000});
 const order={id:'NM-MIXED',user_id:7,payment_status:'unpaid'};
 await refundUnpaidWallet(db,order);await refundUnpaidWallet(db,order);
 assert.equal(wallet,650000);assert.equal(ledger.filter(r=>r.kind==='mixed_refund').length,1);
 await refundUnpaidWallet(db,{...order,payment_status:'paid'});assert.equal(wallet,650000);
});
test.after(async()=>{globalThis.fetch=originalFetch;server.closeAllConnections();await new Promise(r=>server.close(r));await pool.end();});
