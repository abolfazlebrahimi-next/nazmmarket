import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
test('all panels load shared floating support and use local API',()=>{
 for(const app of ['frontend','seller-frontend','courier-frontend','admin-frontend']) {
  assert.match(read(`../../${app}/src/main.tsx`),/shared\/goftino/);
  assert.match(read(`../../${app}/.env.development`),/VITE_API_URL=\/api/);
 }
});
test('new accounts cannot bypass OTP via password entry or panel signup',()=>{
 const password=read('../../backend/routes/password-entry.js');
 assert.match(password,/otp_signup_required/);
 assert.doesNotMatch(password,/INSERT INTO users|password_signup/);
 assert.doesNotMatch(read('../../backend/panel-signup.js'),/password_signup/);
});
test('order history only contains completed orders',()=>{
 assert.match(read('../src/pages/Orders.tsx'),/historyOnly\s*\? o.status === 5/);
});
