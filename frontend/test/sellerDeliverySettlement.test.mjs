import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('seller completion verifies customer proof before marking completed or crediting shipping',()=>{
 const src=read('../../backend/routes/seller.js').split('router.post("/orders/:id/self-delivery/complete"')[1];
 assert(src.indexOf('verifySellerDeliveryProof')<src.indexOf('UPDATE orders SET status=5'));
 assert(src.indexOf('verifySellerDeliveryProof')<src.indexOf('INSERT IGNORE INTO seller_ledger'));
 assert.match(src,/if\(message\)return \{message\}/);
 assert.match(read('../../backend/seller-wallet.js'),/o.delivery_mode='seller'/);
 assert.match(read('../../backend/seller-wallet.js'),/LEAST\(o.seller_net_amount/);
 assert.doesNotMatch(read('../../backend/routes/seller.js'),/SUM\(total\)/);
});
test('customer can see seller delivery code and seller must enter it',()=>{
 assert.doesNotMatch(read('../src/pages/Orders.tsx'),/o.status === 4 && o.deliveryMode !== "seller"/);
 assert.match(read('../../seller-frontend/src/SellerApp.tsx'),/ثبت کد تحویل مشتری/);
 assert.match(read('../../seller-frontend/src/api.ts'),/body:\{code\}/);
});
