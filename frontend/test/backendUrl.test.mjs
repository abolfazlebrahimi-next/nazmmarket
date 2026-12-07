import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DEFAULT_API_BASE,normalizeApiBase,joinApiUrl,resolveApiMedia} from '../../shared/backendUrl.mjs';
test('deployed backend base accepts trailing slash without duplicate path separators',()=>{
 assert.equal(DEFAULT_API_BASE,'https://37.152.188.177/api');
 for(const base of [undefined,'','  ','https://37.152.188.177/api/',' https://37.152.188.177/api/// '])
  assert.equal(joinApiUrl(normalizeApiBase(base),'/auth/otp/request'),'https://37.152.188.177/api/auth/otp/request');
 assert.equal(joinApiUrl('/api/','/catalog'),'/api/catalog');
 assert.equal(joinApiUrl('https://example.com/v2/api/','/seller/auth/me'),'https://example.com/v2/api/seller/auth/me');
});
test('relative uploads follow the backend; external/map/blob assets and nulls are preserved',()=>{
 const input={photoUrl:'/api/uploads/a.png',items:[{imageUrl:'/api/uploads/b.jpg'}],other:'https://example.com/image.jpg',blob:'blob:123',local:'/branding/logo.png',empty:null};
 const result=resolveApiMedia(input,DEFAULT_API_BASE);
 assert.equal(result.photoUrl,'https://37.152.188.177/api/uploads/a.png');
 assert.equal(result.items[0].imageUrl,'https://37.152.188.177/api/uploads/b.jpg');
 for(const key of ['other','blob','local','empty']) assert.equal(result[key],input[key]);
 assert.equal(input.photoUrl,'/api/uploads/a.png');
 assert.equal(resolveApiMedia('/api/uploads/a.png','/api/'),'/api/uploads/a.png');
});
test('all four apps share the backend setting, including protected media and health probes',async()=>{
 for (const file of ['../../frontend/src/api/client.ts','../../seller-frontend/src/api.ts','../../courier-frontend/src/api.ts','../../admin-frontend/src/AdminApp.tsx','../../courier-frontend/src/CourierApp.tsx','../../seller-frontend/src/BackendReadiness.tsx']) {
  const src=await readFile(new URL(file,import.meta.url),'utf8');
  assert.match(src,/shared\/apiBase/);
  assert.doesNotMatch(src,/fetch\(["'`]\/api\//);
 }
 const config=await readFile(new URL('../../shared/apiBase.ts',import.meta.url),'utf8');
 assert.match(config,/VITE_API_URL/);
});
test('development defaults to same-origin API; explicit builds retain their override',async()=>{
 const config=await readFile(new URL('../../shared/apiBase.ts',import.meta.url),'utf8');
 assert.match(config,/env\?\.DEV\s*\?\s*"\/api"/);
 for(const app of ['frontend','seller-frontend','courier-frontend','admin-frontend']){
  const vite=await readFile(new URL(`../../${app}/vite.config.ts`,import.meta.url),'utf8');
  assert.match(vite,/proxy/);
  assert.match(vite,/4000/);
 }
 assert.equal(joinApiUrl('/api','/auth/me'),'/api/auth/me');
});
