import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('customer frontend and homepage requests resolve through main-server config',()=>{
 assert.match(read('../src/api/base.ts'),/from '\.\.\/\.\.\/\.\.\/shared\/apiBase'/);
 assert.match(read('../src/api/client.ts'),/from "\.\/base"/);
 assert.match(read('../vite.config.ts'),/http:\/\/127\.0\.0\.1:4000/);
 assert.match(read('../vite.config.ts'),/"\/api": \{ target: API_TARGET/);
 for(const app of ['seller-frontend','courier-frontend'])assert.match(read(`../../${app}/src/api.ts`),/shared\/apiBase/);
 assert.match(read('../../admin-frontend/src/AdminApp.tsx'),/shared\/apiBase/);
 assert.match(read('../../shared/backendUrl.mjs'),/DEFAULT_API_BASE = "https:\/\/37\.152\.188\.177\/api"/);
});
