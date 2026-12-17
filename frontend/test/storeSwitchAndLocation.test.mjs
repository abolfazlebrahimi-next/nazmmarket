import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('location dialog stays open if saving fails and selected coordinates are saved',()=>{
 const s=read('../../seller-frontend/src/SellerApp.tsx');
 assert.match(s,/if\(await saveStoreLocation\(\{ lat, lng \}\)\) setMapPick\(false\)/);
 assert.match(s,/onLocation=\{\(\)=>\{if\(profile.lat && profile.lng\)/);
 assert.match(s,/برداشت تمام موجودی قابل برداشت/);
 assert.match(s,/افزودن فروشگاه جدید/);
});
test('customer free shipping chip is next to delivery and minimum basket chips',()=>{
 const s=read('../src/pages/Store.tsx');
 assert.match(s,/icon:Truck,text:`ارسال رایگان از/);
});
test('selected-store lists and ID mutations are scoped',()=>{
 const s=read('../../backend/routes/seller.js');
 assert.match(s,/SELECT \* FROM products WHERE seller_id = \? AND store_id=\?/);
 assert.match(s,/SELECT \* FROM seller_promos WHERE seller_id = \? AND store_id=\?/);
 assert.match(s,/WHERE id=\? AND seller_id=\? AND store_id=\?/);
});
