import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from '../node_modules/typescript/lib/typescript.js';
import {DEFAULT_API_BASE,normalizeApiBase,joinApiUrl,resolveApiMedia} from '../../shared/backendUrl.mjs';
const remote='https://37.152.188.177/api';
test('API defaults to main API with normalized separators',()=>{
 assert.equal(DEFAULT_API_BASE,remote);
 for(const value of [undefined,'',' ',remote+'/'])assert.equal(joinApiUrl(normalizeApiBase(value),'/catalog'),remote+'/catalog');
});
test('uploaded images resolve to main API and external images remain unchanged',()=>{
 assert.deepEqual(resolveApiMedia({image:'/api/uploads/a.jpg',external:'https://example.com/a.jpg'},DEFAULT_API_BASE),{image:remote+'/uploads/a.jpg',external:'https://example.com/a.jpg'});
});
test('every panel routes through main API resolver, including compatibility imports',async()=>{
 const read=path=>readFile(new URL(path,import.meta.url),'utf8');
 const shared=await read('../../shared/apiBase.ts');
 assert.match(shared,/API_BASE = DEFAULT_API_BASE/);
 const helpers=await read('../../shared/backendUrl.mjs');
 const code=ts.transpileModule(shared.replace(/import .*?;/,helpers),{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText;
 const config=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 for(const path of ['/seller/withdrawals','/auth/otp/request','/admin/home-sections','/courier/orders'])assert.equal(config.apiUrl(path),remote+path);
 for(const app of ['frontend','seller-frontend','courier-frontend','admin-frontend']){const vite=await read(`../../${app}/vite.config.ts`);assert.match(vite,/https:\/\/37\.152\.188\.177/);assert.match(vite,/proxy/);}
 assert.match(await read('../../frontend/src/api/base.ts'),/shared\/apiBase/);
 assert.match(await read('../../shared/apiBaseLocal.ts'),/from '\.\/apiBase'/);
 for(const file of ['seller-frontend/src/api.ts','courier-frontend/src/api.ts','admin-frontend/src/AdminApp.tsx'])assert.match(await read('../../'+file),/shared\/apiBase/);
});
