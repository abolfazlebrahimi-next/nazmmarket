import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('order items use available catalog photos, preserving quantity and amount',()=>{
 const src=read('../../seller-frontend/src/SellerApp.tsx');
 assert.match(src,/products=\{products\}/);
 assert.match(src,/item.imageUrl \|\| products.find\(product=>product.id===item.id\)\?\.imageUrl/);
 assert.match(src,/money\(item.qty\)/);assert.match(src,/money\(item.price \* item.qty\)/);
});
test('photo has accessible name, lazy loading, media resolution and failed image fallback',()=>{
 const src=read('../../seller-frontend/src/OrderItemPhoto.tsx');
 for(const pattern of [/alt=\{name\}/,/loading="lazy"/,/apiMedia\(src\)/,/onError/,/failed!==src/,/تصویر کالا موجود نیست/])assert.match(src,pattern);
});
