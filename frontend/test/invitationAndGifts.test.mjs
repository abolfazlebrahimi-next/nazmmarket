import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('invitation uses a personal account code, not a shared guest code',()=>{
 const s=read('../src/pages/Account.tsx');
 assert.doesNotMatch(s,/NAZ-NAZARABAD|NAZ-\$|هر دو نفر تخفیف/);
 assert.match(s,/`نظرآباد-\$\{c.user.id\}`/);
 assert.match(s,/if \(!referralCode\)/);
 assert.match(s,/ارسال رایگان هدیه بگیرید/);
});
test('admin gifts reach server pricing and transactionally reserve an order credit',()=>{
 assert.match(read('../../admin-frontend/src/Customers.tsx'),/FreeDeliveryGrant/);
 const s=read('../../backend/routes/orders.js');
 assert.match(s,/freeDeliveryBalance\(tx,req.user.id\)/);
 assert.match(s,/reserveFreeDelivery\(tx,req.user.id,id\)/);
 assert.match(s,/delivery \+ sellerShipping \+ giftedShipping/);
});
