import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('waitlist browser traffic is routed through the main API rather than a development-only PHP proxy',async()=>{
 const src=await readFile(new URL('../../admin-frontend/src/waitlistApi.ts',import.meta.url),'utf8');
 assert.match(src,/shared\/apiBase/);assert.doesNotMatch(src,/https:\/\/nazarabadshop\.ir|waitlist-api|VITE_WAITLIST_API_BASE_URL/);
 const app=await readFile(new URL('../../backend/app.js',import.meta.url),'utf8');assert.match(app,/app\.use\("\/api\/v1\/admin", waitlistRelay\)/);
});
