import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rawNumber,formatNumber} from '../../shared/numberFormat.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('formatted numbers preserve numeric payloads and Persian pasted values',()=>{
 assert.equal(formatNumber('600000'),'600,000');
 assert.equal(rawNumber('۶۰۰٬۰۰۰'),'600000');
 assert.equal(formatNumber('1234567.5'),'1,234,567.5');
 assert.equal(rawNumber('۱۲۳,۴۵۶'),'123456');
});
test('courier listing and acceptance do not reject typed out-of-city names',()=>{
 assert.doesNotMatch(read('../../backend/routes/courier.js'),/AND \(o.address_city=''/);
 assert.doesNotMatch(read('../../backend/routes/courier-trips.js'),/o.address_city !== "نظرآباد"/);
 assert.doesNotMatch(read('../../backend/routes/seller.js'),/address_city NOT IN/);
});
test('per-product first offer percentages reach catalog and checkout',()=>{
 assert.match(read('../../backend/routes/catalog.js'),/COALESCE\(f.percent,o.percent\)/);
 assert.match(read('../../backend/routes/orders.js'),/COALESCE\(f.percent,o.percent\)/);
 assert.match(read('../../backend/routes/seller.js'),/productPercents\[productId\]/);
});
test('store detail shows store tags and unit without redundant label',()=>{
 const s=read('../src/pages/Store.tsx');assert.match(s,/store.tags.map/);assert.doesNotMatch(s,/واحد فروش:/);
});
