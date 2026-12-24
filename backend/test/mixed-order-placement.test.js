import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';
import {db,pool} from '../db.js';
process.env.BEZANBECARD_MODE='test';process.env.BEZANBECARD_SECRET_KEY='sk_test_fixture';
delete process.env.MELIPAYAMAK_ORDER_SMS_URL;
let wallet=300000,order=null,writes=[];
const product={id:10,master_product_id:10,name:'کالا',price:700000,category:'خوراکی',stock:5,active:1};
db.transaction=async fn=>fn(db);
db.get=async(sql,v=[])=>{
 if(sql.includes('FROM sessions'))return {id:7,wallet};
 if(sql.includes('FROM stores'))return {id:1,seller_id:2,min_basket:0,is_active:1};
 if(sql.includes('FROM products'))return product;
 if(sql.includes('FROM master_products'))return {id:10,active:1};
 if(sql.includes('FROM users'))return {id:7,wallet};
 if(sql.includes('FROM platform_settings'))return null;
 if(sql.includes('FROM seller_accounts'))return {first_activity_at:new Date().toISOString()};
 if(sql.includes('FROM first_offer_redemptions'))return null;
 if(sql.includes('FROM orders WHERE user_id'))return null;
 if(sql.includes('FROM orders'))return order;
 throw Error(sql);
};
db.run=async(sql,v=[])=>{
 writes.push({sql,v});
 if(sql.includes('UPDATE users SET wallet'))wallet+=v[0];
 if(sql.includes('INSERT INTO orders'))order={id:v[0],user_id:v[1],store_id:v[2],items:v[4],subtotal:v[5],discount:v[6],delivery:v[7],total:v[8],payment:v[13],payment_status:v[14],status:v[16]};
 if(sql.includes('UPDATE orders SET destination_lat'))order.fare_details=v[2];
 return {affectedRows:1};
};
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
test('checkout atomically debits only wallet share, leaves full invoice intact and holds order unpaid',async()=>{
 const r=await fetch(`http://127.0.0.1:${server.address().port}/api/orders`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer buyer'},body:JSON.stringify({storeId:1,items:{10:1},deliveryMode:'pickup',payment:'online',useWallet:true,amount:1})});
 const result=await r.json();assert.equal(r.status,201,JSON.stringify(result));
 assert.equal(wallet,0);assert.equal(result.order.total,700000);assert.equal(result.order.walletContribution,300000);assert.equal(result.order.status,-1);assert.equal(result.order.paymentStatus,'unpaid');
 const debit=writes.find(w=>w.sql.includes('INSERT INTO wallet_transactions'));assert.equal(debit.v[2],'mixed_payment');assert.equal(debit.v[3],-300000);
});
test('when wallet covers entire invoice no external payment remains and ordinary wallet settlement is used',async()=>{
 wallet=900000;writes=[];
 const r=await fetch(`http://127.0.0.1:${server.address().port}/api/orders`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer buyer'},body:JSON.stringify({storeId:1,items:{10:1},deliveryMode:'pickup',payment:'online',useWallet:true})});
 const result=await r.json();assert.equal(r.status,201,JSON.stringify(result));assert.equal(wallet,200000);assert.equal(result.order.payment,'wallet');assert.equal(result.order.paymentStatus,'paid');assert.equal(result.order.status,1);
 const debit=writes.find(w=>w.sql.includes('INSERT INTO wallet_transactions'));assert.equal(debit.v[2],'order_payment');assert.equal(debit.v[3],-700000);
});
test.after(async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));await pool.end();});
