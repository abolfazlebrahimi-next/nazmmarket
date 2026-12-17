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
test('legacy relative env overrides cannot route panels away from the main server',async()=>{
 const config=await readFile(new URL('../../shared/apiBase.ts',import.meta.url),'utf8');
 assert.match(config,/configuredBase.replace/);
 assert.match(config,/=== "\/api" \? undefined : configuredBase/);
});
test('compiled panel config resolves legacy env to remote and preserves absolute overrides',async()=>{
 const ts=(await import('../node_modules/typescript/lib/typescript.js')).default;
 const src=await readFile(new URL('../../shared/apiBase.ts',import.meta.url),'utf8');
 const helpers=await readFile(new URL('../../shared/backendUrl.mjs',import.meta.url),'utf8');
 for(const [setting,expected] of [['/api','https://37.152.188.177/api'],['/api/','https://37.152.188.177/api'],['','https://37.152.188.177/api'],['https://staging.example/api/','https://staging.example/api']]){
  const input=src.replace(/import\s*\{[\s\S]*?\}\s*from "\.\/backendUrl.mjs";/,helpers).replace('import.meta',`({env:{VITE_API_URL:${JSON.stringify(setting)}}})`);
  const code=ts.transpileModule(input,{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod=await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
  assert.equal(mod.API_BASE,expected);
  assert.equal(mod.apiUrl('/catalog'),`${expected}/catalog`);
 }
});
