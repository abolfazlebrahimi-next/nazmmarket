import test from 'node:test';
import assert from 'node:assert/strict';
import {sellerShippingDiscount as discount} from '../shipping-promotion.js';
test('seller covers shipping only at qualifying discounted subtotal',()=>{
 const store={free_delivery_min:600000};
 assert.equal(discount(store,599999,95000,'courier'),0);
 assert.equal(discount(store,600000,95000,'courier'),95000);
 assert.equal(discount(store,700000,95000,'pickup'),0);
 assert.equal(discount({},700000,95000,'courier'),0);
 assert.equal(discount(store,700000,0,'courier'),0);
});
