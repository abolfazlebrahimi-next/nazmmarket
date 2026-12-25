import test from 'node:test';
import assert from 'node:assert/strict';
import {sellerWallet} from '../seller-wallet.js';
test('withdrawable seller balance subtracts reserved withdrawals exactly once',async()=>{
 const tx={get:async(sql)=>({n:sql.includes('seller_net_amount')?900000:sql.includes('seller_ledger')?100000:250000})};
 const wallet=await sellerWallet(1,tx);
 assert.deepEqual(wallet,{earned:1000000,goodsEarned:900000,deliveryEarned:100000,reserved:250000,available:750000});
});
test('only settled completed sales fund seller withdrawals',async()=>{
 const tx={get:async(sql)=>{
  if(sql.includes('seller_net_amount')){assert.match(sql,/status=5/);assert.match(sql,/payment_status='paid'/);}
  if(sql.includes('seller_withdrawals'))assert.match(sql,/status IN \('pending','paid'\)/);
  return {n:0};
 }};
 assert.equal((await sellerWallet(1,tx)).available,0);
});
