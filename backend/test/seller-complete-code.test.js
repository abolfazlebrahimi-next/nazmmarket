import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';
import {db,pool} from '../db.js';
import {createDeliveryCode} from '../trip-security.js';
const original={get:db.get,run:db.run,transaction:db.transaction,key:process.env.SELLER_PII_KEY};
process.env.SELLER_PII_KEY='51'.repeat(32);
const otp=createDeliveryCode();
const order={id:'test-order',store_id:11,user_id:5,status:4,delivery_mode:'seller',delivery:50000,courier_fee:50000,payment_status:'paid',items:'[]'};
const proof={code_encrypted:otp.encrypted,expires_at:new Date(Date.now()+3600000).toISOString(),attempts:0};
let credits=0;
db.get=async sql=>{
 if(sql.includes('seller_sessions'))return {id:7,active:1};
 if(sql.includes('FROM stores'))return {id:11,seller_id:7};
 if(sql.includes('seller_delivery_proofs'))return proof;
 if(sql.includes('FROM orders'))return order;
 throw Error(sql);
};
db.run=async(sql,args)=>{
 if(sql.includes('attempts=attempts+1'))proof.attempts++;
 else if(sql.includes('SET confirmed_at='))proof.confirmed_at=args[0];
 else if(sql.includes('UPDATE orders SET status=5'))order.status=5;
 else if(sql.includes('INSERT IGNORE INTO seller_ledger')){assert(proof.confirmed_at);credits++;assert.equal(args[2],50000);}
 else if(!sql.includes('INSERT INTO order_events'))throw Error(sql);
 return {};
};
db.transaction=async work=>work(db);
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const post=code=>fetch(`http://127.0.0.1:${server.address().port}/api/seller/orders/test-order/self-delivery/complete`,{method:'POST',headers:{Authorization:'Bearer test','Content-Type':'application/json'},body:JSON.stringify({code})});
test('no seller payment before customer code and completion retry cannot double-credit',async()=>{
 for(const code of [undefined,'000000']){const r=await post(code);assert.equal(r.status,400);assert.equal(order.status,4);assert.equal(credits,0);}
 assert.equal(proof.attempts,2);
 assert.equal((await post(otp.code)).status,200);assert.equal(order.status,5);assert.equal(credits,1);
 assert.equal((await post(otp.code)).status,200);assert.equal(credits,1);
});
test.after(async()=>{db.get=original.get;db.run=original.run;db.transaction=original.transaction;if(original.key===undefined)delete process.env.SELLER_PII_KEY;else process.env.SELLER_PII_KEY=original.key;server.closeAllConnections();await new Promise(r=>server.close(r));await pool.end();});
