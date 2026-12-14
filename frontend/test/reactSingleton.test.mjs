import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from '../node_modules/vite/dist/node/index.js';
const repo=fileURLToPath(new URL('../..',import.meta.url));
for(const app of ['seller-frontend','courier-frontend','admin-frontend','frontend']){
 test(`${app}: production shared hooks and renderer resolve the same React instance`,async()=>{
  const resolved=new Map();
  await build({root:path.resolve(repo,app),configFile:path.resolve(repo,app,'vite.config.ts'),logLevel:'silent',build:{write:false},plugins:[{
   name:'assert-single-react',enforce:'pre',
   async resolveId(source,importer){
    if(!['react','react/jsx-runtime','react/jsx-dev-runtime','react-dom','react-dom/client'].includes(source))return null;
    const result=await this.resolve(source,importer,{skipSelf:true});
    if(result){if(!resolved.has(source))resolved.set(source,new Set());resolved.get(source).add(result.id);return result;}
    return null;
   }
  }]});
  assert.equal(resolved.get('react')?.size,1,`Duplicate React runtime: ${JSON.stringify([...resolved.get('react')||[]])}`);
  for(const [source,ids] of resolved){
   assert.equal(ids.size,1,`${source} has duplicate copies`);
   const expected=path.resolve(repo,app,'node_modules',source.startsWith('react-dom')?'react-dom':'react')+path.sep;
   for(const id of ids)assert.ok(id.startsWith(expected),`${source} unexpectedly loaded from ${id} instead of ${expected}`);
  }
 });
}
