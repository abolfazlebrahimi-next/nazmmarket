import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import ts from '../node_modules/typescript/lib/typescript.js';
test('courier startup survives browsers blocking both localStorage and sessionStorage',async()=>{
 const source=await readFile(new URL('../../courier-frontend/src/api.ts',import.meta.url),'utf8');
 const code=ts.transpileModule(source.replace(/import \{ apiUrl, apiMedia \} from [^;]+;/,'const apiUrl=(p:string)=>p;const apiMedia=(x:unknown)=>x;'),{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText;
 const saved=Object.fromEntries(['localStorage','sessionStorage'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 for(const k of Object.keys(saved))Object.defineProperty(globalThis,k,{configurable:true,get(){throw new Error('Storage blocked')}});
 try{const api=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));assert.equal(api.getToken(),null);assert.doesNotThrow(()=>api.setToken('test-only'));assert.doesNotThrow(()=>api.setToken(null));}
 finally{for(const [key,value] of Object.entries(saved)){if(value)Object.defineProperty(globalThis,key,value);else delete globalThis[key];}}
});
test('deployment verifier rejects missing chunks and a source HTML upload',async()=>{
 const root=await mkdtemp(join(tmpdir(),'nazm-panel-build-'));
 const script=fileURLToPath(new URL('../../scripts/verify-panel-build.mjs',import.meta.url));
 const run=()=>spawnSync(process.execPath,[script,root],{encoding:'utf8'});
 try{
 await mkdir(join(root,'assets'));await writeFile(join(root,'index.html'),'<script type="module" src="/assets/main.js"></script>');
 assert.notEqual(run().status,0);await writeFile(join(root,'assets/main.js'),'console.log("fixture")');assert.equal(run().status,0);
 await writeFile(join(root,'index.html'),'<script type="module" src="/src/main.tsx"></script>');assert.notEqual(run().status,0);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('both role panels show startup help before JavaScript and contain render failures',async()=>{
 for(const panel of ['seller-frontend','courier-frontend']){
 const html=await readFile(new URL(`../../${panel}/index.html`,import.meta.url),'utf8');assert.match(html,/panel-boot-status/);assert.match(html,/<noscript>/);assert.match(html,/addEventListener\('error'/);
 const entry=await readFile(new URL(`../../${panel}/src/main.tsx`,import.meta.url),'utf8');assert.match(entry,/<PanelErrorBoundary/);
 const manifest=JSON.parse(await readFile(new URL(`../../${panel}/package.json`,import.meta.url),'utf8'));assert.match(manifest.scripts.build,/verify-panel-build/);
 }
});
