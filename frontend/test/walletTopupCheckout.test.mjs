import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rawNumber,formatNumber} from '../../shared/numberFormat.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('wallet amount accepts Persian and Arabic digits and groups thousands',()=>{
 for(const value of ['۴۰۰٬۰۰۰','٤٠٠,٠٠٠','400000'])assert.equal(formatNumber(rawNumber(value)),'400,000');
 const account=read('../src/pages/Account.tsx');assert.match(account,/\[100000,200000,500000\]/);assert.match(account,/مبلغ شارژ — تومان/);assert.match(account,/inputMode="numeric"/);
});
test('insufficient wallet opens topup before placing order, with no mixed debit from checkout',()=>{
 const checkout=read('../src/pages/CartFlow.tsx');
 assert.match(checkout,/c\.setSheet\(`wallet:\$\{Math\.max\(0,c\.payable-c\.wallet\)\}`\);\s*return;/);
 assert(checkout.indexOf('c.setSheet(`wallet:')<checkout.indexOf('await c.placeOrder('));
 assert.doesNotMatch(checkout,/useWallet:/);
 assert.match(checkout,/disabled: false/);
});
test('successful checkout topup returns for explicit confirmation, never automatically creates order',()=>{
 const app=read('../src/App.tsx');const callback=app.slice(app.indexOf("const url=new URL(window.location.href),id=url.searchParams.get('wallet_topup')"),app.indexOf('const url=new URL(window.location.href),orderId='));
 assert.match(callback,/setSub\(\{name:'checkout'\}\)/);assert.match(callback,/if\(r.paid\)/);assert.doesNotMatch(callback,/placeOrder/);
});
