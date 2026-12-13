import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from '../node_modules/typescript/lib/typescript.js';
const source=await readFile(new URL('../../admin-frontend/src/waitlistApi.ts',import.meta.url),'utf8');
async function client(env){
 const code=ts.transpileModule(source.replaceAll('import.meta.env',JSON.stringify(env)),{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText;
 return (await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).waitlistApi;
}
test('PHP waitlist never falls through to local Node in development or production',async()=>{
 const savedFetch=globalThis.fetch,savedWindow=globalThis.window;
 const seen=[];globalThis.window={sessionStorage:{setItem(){},getItem(){return null},removeItem(){}}};
 globalThis.fetch=async url=>{seen.push(String(url));return new Response(JSON.stringify({success:true,data:{access_token:'fake-test-access',refresh_token:'fake-test-refresh'}}),{status:200})};
 try{
  for(const DEV of [true,false]){
   const api=await client({DEV,VITE_API_URL:'/api'});await api.login('test-only','test-only');
   assert.equal(seen.at(-1),DEV?'/waitlist-api/v1/admin/auth/login':'https://nazarabadshop.ir/api/v1/admin/auth/login');
  }
  const api=await client({DEV:true,VITE_WAITLIST_API_BASE_URL:' https://php.test/api/// '});
  await api.login('test-only','test-only');assert.equal(seen.at(-1),'/waitlist-api/v1/admin/auth/login');
  const config=await readFile(new URL('../../admin-frontend/vite.config.ts',import.meta.url),'utf8');assert.match(config,/\"\/waitlist-api\"/);assert.match(config,/secure:\s*true/);
  globalThis.fetch=async()=>new Response('not found',{status:404});
  await assert.rejects(()=>api.login('test-only','test-only'),/VITE_WAITLIST_API_BASE_URL/);
 }finally{globalThis.fetch=savedFetch;if(savedWindow===undefined)delete globalThis.window;else globalThis.window=savedWindow;}
});
