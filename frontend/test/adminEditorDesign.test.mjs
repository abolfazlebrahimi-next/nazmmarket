import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('homepage editor displays catalog thumbnails, store, price and selection filters',()=>{
 const src=read('../../admin-frontend/src/HomeSections.tsx');
 for(const expected of [/apiMedia\(p.imageUrl\)/,/loading="lazy"/,/selectedOnly/,/categoryFilter/,/home-product-price/,/home-product-stock/])assert.match(src,expected);
 assert.match(read('../../backend/routes/admin.js'),/p.image_url AS imageUrl,p.price,p.old_price AS oldPrice/);
});
test('admin product dialogs clear mobile bottom nav and stay scrollable',()=>{
 const css=read('../../admin-frontend/src/adminShell.css');
 assert.match(css,/\.admin-shell \.modal-backdrop\{z-index:1200\}/);
 assert.match(css,/padding:16px 12px calc\(96px \+ env\(safe-area-inset-bottom/);
 assert.match(css,/max-height:calc\(100dvh - 128px/);
});
