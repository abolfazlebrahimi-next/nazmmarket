import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('address actions are per-address and last address may be removed',()=>{
 const s=readFileSync(new URL('../src/pages/AddressFlow.tsx',import.meta.url),'utf8');
 assert.match(s,/aria-expanded=\{menuAddressId === a.id\}/);
 assert.match(s,/حذف این آدرس/);
 assert.doesNotMatch(s,/key=\{`rm-/);
 assert.match(s,/next\[0\]\?\.id \?\? 0/);
});
test('support has an explicit floating launcher and connection feedback',()=>{
 const s=readFileSync(new URL('../../shared/goftino.ts',import.meta.url),'utf8');
 assert.match(s,/online-support-fab/);
 assert.match(s,/اتصال ناموفق/);
 assert.match(s,/openOnlineSupport\(\)/);
});
