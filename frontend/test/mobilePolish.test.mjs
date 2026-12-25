import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
test('search suggestions use per-user history rather than canned terms',()=>{
 const s=read('../src/pages/Store.tsx');
 assert.match(s,/readSearchHistory\(searchIdentity\)/);
 assert.match(s,/rememberSearch\(searchIdentity, q\)/);
 assert.doesNotMatch(s,/"شیر تازه",|"نان سنگک",/);
 assert.match(s,/موجودی: \{pd\(p.stock \?\? 0\)\}/);
});
test('native widget is lifted above navigation and promotion wording is neutral',()=>{
 assert.match(read('../../shared/goftino.ts'),/bottom: calc\(120px/);
 assert.doesNotMatch(read('../src/components/ProductRail.tsx'),/تخفیف واقعی/);
});
test('admin mobile navigation and authenticated no-cache profile endpoint exist',()=>{
 assert.match(read('../../admin-frontend/src/AdminApp.tsx'),/admin-mobile-bottom/);
 const backend=read('../../backend/routes/admin.js');
 assert.match(backend,/router.get\("\/stores\/:id\/profile"/);
 assert.match(backend,/decryptSellerValue\(row.national_id_enc\)/);
 assert.match(backend,/last_seen_at>=\?/);
});
