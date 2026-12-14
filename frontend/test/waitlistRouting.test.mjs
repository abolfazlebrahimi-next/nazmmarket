import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from '../node_modules/typescript/lib/typescript.js';
const source=await readFile(new URL('../../admin-frontend/src/waitlistApi.ts',import.meta.url),'utf8');
async function client(env){
 const base=(env.VITE_API_URL||'https://37.152.188.177/api').replace(/\/+$/,'');
 const code=ts.transpileModule(source.replace(/import \{\s*API_BASE\s*\} from [^;]+;/,`const API_BASE=${JSON.stringify(base)};`),{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText;
 return (await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).waitlistApi;
}
test('PHP waitlist uses the shared main API relay in development and production',async()=>{
 const savedFetch=globalThis.fetch,savedWindow=globalThis.window;
 const seen=[];globalThis.window={sessionStorage:{setItem(){},getItem(){return null},removeItem(){}}};
 globalThis.fetch=async url=>{seen.push(String(url));return new Response(JSON.stringify({success:true,data:{access_token:'fake-test-access',refresh_token:'fake-test-refresh'}}),{status:200})};
 try{
  for(const DEV of [true,false]){
   const api=await client({DEV});await api.login('test-only','test-only');
   assert.equal(seen.at(-1),'https://37.152.188.177/api/v1/admin/auth/login');
  }
  const api=await client({VITE_API_URL:'https://staging.test/api/'});
  await api.login('test-only','test-only');assert.equal(seen.at(-1),'https://staging.test/api/v1/admin/auth/login');
  globalThis.fetch=async()=>new Response('not found',{status:404});
  await assert.rejects(()=>api.login('test-only','test-only'),/api\/v1\/admin/);
 }finally{globalThis.fetch=savedFetch;if(savedWindow===undefined)delete globalThis.window;else globalThis.window=savedWindow;}
});
