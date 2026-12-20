import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from '../node_modules/typescript/lib/typescript.js';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('actual seller withdrawal request encodes object exactly once with numeric amount',async()=>{
 let src=read('../../seller-frontend/src/api.ts').replace(/^import .*;$/gm,'');
 src='const apiUrl=p=>"/api"+p;const apiMedia=d=>d;const userFacingError=m=>m;\n'+src;
 const code=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText;
 const {sellerApi}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 const original=globalThis.fetch;
 globalThis.fetch=async(url,options)=>{
  assert.equal(url,'/api/seller/withdrawals');assert.equal(options.method,'POST');
  assert.equal(options.headers['Content-Type'],'application/json');
  const body=JSON.parse(options.body);assert.equal(typeof body,'object');
  assert.deepEqual(body,{amount:100005,iban:'IR560560611828006201735801'});
  return new Response(JSON.stringify({ok:true}),{headers:{'Content-Type':'application/json'}});
 };
 try{await sellerApi.withdraw({amount:100005,iban:'IR560560611828006201735801'});}finally{globalThis.fetch=original;}
});
test('order alarm repeats every 15 seconds for unconfirmed orders only and has cleanup/mute',()=>{
 const hook=read('../../seller-frontend/src/useOrderAlarm.ts');
 assert.match(hook,/order.status===1/);assert.match(hook,/setInterval\(ring,15000\)/);
 assert.match(hook,/clearInterval\(timer\)/);assert.match(hook,/!enabled\|\|!ready/);
 assert.match(hook,/await audio.current.resume\(\)/);assert.match(hook,/naz_seller_order_sound/);
 const app=read('../../seller-frontend/src/SellerApp.tsx');
 assert.doesNotMatch(app,/if \(!seller \|\| page !== "orders"\) return/);
 assert.match(app,/قطع آلارم سفارش/);assert.match(app,/فعال‌سازی صدا/);
});
