import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('seller including health, admin including waitlist use local API; courier stays remote',()=>{
 for(const file of ['seller-frontend/src/api.ts','seller-frontend/src/BackendReadiness.tsx','admin-frontend/src/AdminApp.tsx','admin-frontend/src/waitlistApi.ts'])assert.match(read(`../../${file}`),/shared\/apiBaseLocal/);
 assert.match(read('../../shared/apiBaseLocal.ts'),/API_BASE = '\/api'/);
 assert.match(read('../../shared/RoleLogin.tsx'),/role === "seller" \? localApiUrl : remoteApiUrl/);
 assert.match(read('../../courier-frontend/src/api.ts'),/shared\/apiBase"/);
 for(const app of ['seller-frontend','admin-frontend'])assert.match(read(`../../${app}/vite.config.ts`),/http:\/\/127\.0\.0\.1:4000/);
});
