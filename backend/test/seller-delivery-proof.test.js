import test from 'node:test';
import assert from 'node:assert/strict';
import {ensureSellerDeliveryProof,verifySellerDeliveryProof} from '../seller-delivery-proof.js';
import {readDeliveryCode} from '../trip-security.js';
const original=process.env.SELLER_PII_KEY;process.env.SELLER_PII_KEY='42'.repeat(32);
test.after(()=>{if(original===undefined)delete process.env.SELLER_PII_KEY;else process.env.SELLER_PII_KEY=original;});
test('only a valid customer code confirms self-delivery; wrong attempts persist and lock out',async()=>{
 let proof=null;
 const tx={get:async()=>proof,run:async(sql,args)=>{
  if(sql.startsWith('INSERT INTO'))proof={code_encrypted:args[1],expires_at:args[2],attempts:0};
  if(sql.includes('attempts=attempts+1'))proof.attempts++;
  if(sql.includes('confirmed_at='))proof.confirmed_at=args[0];
 }};
 assert.match(await verifySellerDeliveryProof(tx,'o','123456'),/از مشتری/);
 const issued=await ensureSellerDeliveryProof(tx,'o');assert.deepEqual(await ensureSellerDeliveryProof(tx,'o'),issued);
 const code=readDeliveryCode(issued.code_encrypted),wrong=code==='111111'?'222222':'111111';
 for(let i=0;i<5;i++)assert.match(await verifySellerDeliveryProof(tx,'o',wrong),/صحیح نیست/);
 assert.equal(proof.attempts,5);assert.match(await verifySellerDeliveryProof(tx,'o',code),/بیش از حد/);assert.equal(proof.confirmed_at,undefined);
 proof.expires_at=new Date(Date.now()-1).toISOString();
 await ensureSellerDeliveryProof(tx,'o');assert.equal(proof.attempts,0);
 assert.equal(await verifySellerDeliveryProof(tx,'o',readDeliveryCode(proof.code_encrypted)),null);
 assert(proof.confirmed_at);
});
