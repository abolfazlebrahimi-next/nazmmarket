import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
test('checkout offers online and wallet only and never defaults to cash',async()=>{
 const source=await read('../src/pages/CartFlow.tsx');
 assert.doesNotMatch(source,/key:\s*["']cash["']/);
 assert.match(source,/key:\s*["']online["']/);assert.match(source,/key:\s*["']wallet["']/);
 assert.match(source,/useState<"online" \| "wallet">\("online"\)/);
 const server=await read('../../backend/routes/orders.js');
 assert.match(server,/invalid_payment_method/);assert.doesNotMatch(server,/\? body.payment : "cash"/);
});
test('first-purchase price preview and server both waive delivery and customer fees',async()=>{
 const source=await read('../src/App.tsx');assert.match(source,/firstPurchaseEligible \? 0 : commissionBreakdown/);
 assert.match(source,/cartCount === 0 \|\| firstPurchaseEligible/);
 const server=await read('../../backend/routes/orders.js');assert.match(server,/checkoutBenefits\(/);assert.match(server,/AND status<>0 LIMIT 1/);
 assert.match(server,/quote\.fee,\s*\n\s*0, \/\/ The actual courier rate/);
});
