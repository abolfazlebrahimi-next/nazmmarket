import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from '../node_modules/typescript/lib/typescript.js';
import {DEFAULT_API_BASE,normalizeApiBase,joinApiUrl,resolveApiMedia} from '../../shared/backendUrl.mjs';
test('API defaults to local same-origin with normalized separators',()=>{
 assert.equal(DEFAULT_API_BASE,'/api');
 for(const value of [undefined,'',' ','/api/'])assert.equal(joinApiUrl(normalizeApiBase(value),'/catalog'),'/api/catalog');
});
test('uploaded images stay on the local backend and external images remain unchanged',()=>{
 assert.deepEqual(resolveApiMedia({image:'/api/uploads/a.jpg',external:'https://example.com/a.jpg'},DEFAULT_API_BASE),{image:'/api/uploads/a.jpg',external:'https://example.com/a.jpg'});
});
test('every panel routes to the shared same-origin resolver with a local Vite proxy',async()=>{
 const read=path=>readFile(new URL(path,import.meta.url),'utf8');
 const shared=await read('../../shared/apiBase.ts');
 assert.match(shared,/API_BASE = '\/api'/);assert.doesNotMatch(shared,/VITE_API_URL/);
 const helpers=await read('../../shared/backendUrl.mjs');
 const input=shared.replace(/import .*?;/,helpers);
 const code=ts.transpileModule(input,{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText;
 const config=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 assert.equal(config.apiUrl('/seller/withdrawals'),'/api/seller/withdrawals');
 for(const app of ['frontend','seller-frontend','courier-frontend','admin-frontend']){
  const vite=await read(`../../${app}/vite.config.ts`);assert.match(vite,/4000/);assert.match(vite,/proxy/);
 }
 assert.match(await read('../../frontend/src/api/base.ts'),/shared\/apiBase/);
 assert.match(await read('../../shared/apiBaseLocal.ts'),/from '\.\/apiBase'/);
});
