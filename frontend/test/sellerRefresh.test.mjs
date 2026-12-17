import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('seller mobile chrome and registration omit confusing extras',()=>{
 const s=read('../../seller-frontend/src/SellerApp.tsx');
 assert.doesNotMatch(s,/id:"more"|متصل به سرور|className="top-avatar"|ورود فروشندگان/);
 assert.match(s,/min=\{15\}/);
 assert.match(s,/FreeDeliveryPanel/);
 assert.doesNotMatch(s,/: "خودم ارسال می‌کنم"/);
});
test('seller startup has an accessible animated loading state',()=>{
 const s=read('../../seller-frontend/index.html');
 assert.match(s,/boot-loader/);assert.match(s,/role="status"/);
 assert.doesNotMatch(s,/در حال دریافت فایل‌های برنامه/);
});
