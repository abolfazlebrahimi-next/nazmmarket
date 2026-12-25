import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('address actions are per-address and last address may be removed',()=>{
 const s=readFileSync(new URL('../src/pages/AddressFlow.tsx',import.meta.url),'utf8');
 assert.match(s,/aria-expanded=\{menu===a.id\}/);
 assert.match(s,/حذف آدرس/);
 assert.match(s,/ویرایش آدرس/);
 assert.doesNotMatch(s,/key=\{`rm-/);
 assert.match(s,/next\[0\]\?\.id\?\?0/);
});
test('support uses only the native Goftino widget and keeps online support opening',()=>{
 const s=readFileSync(new URL('../../shared/goftino.ts',import.meta.url),'utf8');
 assert.doesNotMatch(s,/online-support-fab|createElement\('button'\)/);
 assert.match(s,/www\.goftino\.com\/widget/);
 assert.match(s,/openOnlineSupport\(\)/);
});
