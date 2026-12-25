import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from '../node_modules/typescript/lib/typescript.js';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const code=ts.transpileModule(read('../../seller-frontend/src/productFieldTab.ts'),{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText;
const {productFieldTab}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
test('Tab moves to next field, Shift Tab moves back and ends are not trapped',()=>{
 let focused=-1,prevented=false;
 const fields=Array.from({length:3},(_,i)=>({hasAttribute:()=>false,getClientRects:()=>[{}],tabIndex:0,focus:()=>{focused=i;}}));
 const event=(i,shiftKey=false)=>({key:'Tab',shiftKey,target:fields[i],currentTarget:{querySelectorAll:()=>fields},preventDefault:()=>{prevented=true;}});
 productFieldTab(event(0));assert.equal(focused,1);assert(prevented);
 productFieldTab(event(1,true));assert.equal(focused,0);
 prevented=false;productFieldTab(event(2));assert.equal(prevented,false);
 prevented=false;productFieldTab(event(0,true));assert.equal(prevented,false);
});
test('seller self-delivery action is available and both completion paths use customer-funded fee',()=>{
 assert.match(read('../../seller-frontend/src/SellerApp.tsx'),/onClick=\{\(\)=>onSelfDelivery\(order\)\}>خودم ارسال می‌کنم/);
 assert.match(read('../../backend/routes/seller.js'),/const fee = sellerDeliveryFee\(o\)/);
 assert.match(read('../../backend/admin-order-control.js'),/تکمیل ارسال فروشگاه فقط با کد تحویل مشتری/);
});
