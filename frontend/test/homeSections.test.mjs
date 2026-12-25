import test from 'node:test';
import assert from 'node:assert/strict';
import ts from '../node_modules/typescript/lib/typescript.js';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const compile=src=>ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText;
const campaign=compile(read('../src/campaigns.ts'));
const source=compile(read('../src/homeSections.ts')).replace(/import .* from ['"]\.\/campaigns['"];?/,campaign);
const {sectionProducts}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
test('manual rails preserve selected order and ignore unavailable ids',()=>{
 const products=[{id:1,category:'dairy',price:95,oldPrice:100,stock:1},{id:2,category:'drinks',price:90,oldPrice:100,stock:1}];
 assert.deepEqual(sectionProducts({source:'manual',productIds:[2,999,1]},products).map(p=>p.id),[2,1]);
 assert.deepEqual(sectionProducts({source:'category',category:'dairy',productIds:[]},products).map(p=>p.id),[1]);
 assert.deepEqual(sectionProducts({source:'deals',productIds:[]},products).map(p=>p.id),[2]);
 assert.deepEqual(sectionProducts({source:'manual',productIds:[]},products),[]);
});
test('all category rows follow deals and editor appends rows rather than inserting above energy',()=>{
 const home=read('../src/pages/Home.tsx');assert.doesNotMatch(home,/rows.slice\(0, 1\)/);
 assert(home.indexOf("id:'deals'")<home.indexOf('...categories.filter'));
 assert.match(read('../../admin-frontend/src/HomeSections.tsx'),/setRows\(old=>\[\.\.\.old,\{id/);
 assert.match(read('../src/components/ProductRail.tsx'),/تخفیف بیش از ۵ درصد/);
});
