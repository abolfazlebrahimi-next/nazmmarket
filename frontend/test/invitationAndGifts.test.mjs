import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('invitation section and sharing code are completely removed',()=>{
 const s=read('../src/pages/Account.tsx');
 assert.doesNotMatch(s,/دعوت دوستان|دعوت از دوستان|referralCode|referralLink|shareReferral|case "invite"|sheet: "invite"/);
});
test('admin gifts reach server pricing and transactionally reserve an order credit',()=>{
 assert.match(read('../../admin-frontend/src/Customers.tsx'),/FreeDeliveryGrant/);
 const s=read('../../backend/routes/orders.js');
 assert.match(s,/freeDeliveryBalance\(tx,req.user.id\)/);
 assert.match(s,/reserveFreeDelivery\(tx,req.user.id,id\)/);
 assert.match(s,/delivery \+ sellerShipping \+ giftedShipping/);
});
