import test from 'node:test';
import assert from 'node:assert/strict';
import { saleUnit, saleUnits, unitWeight } from '../product-units.js';
import { sellerOrderMessage } from '../seller-order-sms.js';
import { readFileSync } from 'node:fs';
test('only two sale models, with safe legacy display and kg aliases',()=>{
 assert.deepEqual(saleUnits,['عدد','کیلو']);
 for(const unit of ['کیلو','کیلوگرم','kg'])assert.equal(saleUnit(unit),'کیلو');
 for(const unit of [undefined,'بسته ۹۰۰ گرمی','عدد'])assert.equal(saleUnit(unit),'عدد');
});
test('three units of kilogram yogurt are 3kg; price 100 per kg totals 300',()=>{
 const item={name:'ماست',unit:'کیلو',qty:3,price:100};
 assert.equal(unitWeight(item.unit,0.5)*item.qty,3);
 assert.equal(item.price*item.qty,300);
 assert.equal(unitWeight('عدد',0.9)*3,2.7);
 assert.match(sellerOrderMessage({id:'test',items:[item],total:300}),/3 کیلو ماست/);
});
test('order snapshot and transaction retain unit, weight and price semantics',()=>{
 const route=readFileSync(new URL('../routes/orders.js',import.meta.url),'utf8');
 assert.match(route,/unit: saleUnit\(product.unit\)/);
 assert.match(route,/weightKg: unitWeight\(product.unit,product.weight_kg\)/);
 assert.match(route,/saleUnit\(live.unit\) !== item.unit/);
 assert.match(route,/JSON.stringify\(items\)/);
 const seller=readFileSync(new URL('../routes/seller.js',import.meta.url),'utf8');
 assert.match(seller,/!saleUnits.includes\(b.unit\)/);
 assert.match(seller,/stock=\?,category=\?,unit=\?/);
});
