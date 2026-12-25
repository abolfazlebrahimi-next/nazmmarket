import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
test('seller and courier have one shared phone-first login; verification proof opens the next form',async()=>{
 for(const app of ['seller','courier']){
  const src=await read(`../../${app}-frontend/src/${app==='seller'?'Seller':'Courier'}App.tsx`);
  assert.match(src,/<RoleLogin/);
  assert.doesNotMatch(src,/<PanelOtpLogin/);
  assert.match(src,/signupToken/);
 }
 const login=await read('../../shared/RoleLogin.tsx');
 assert.match(login,/needsRegistration/);assert.match(login,/method\s*===?\s*"password"/);
 assert.match(login,/autoComplete="one-time-code"/);
 assert.match(login,/seconds\s*>\s*0/);
});
test('courier route layout is scoped, responsive and imported after legacy CSS',async()=>{
 const entry=await read('../../courier-frontend/src/main.tsx');
 assert.ok(entry.indexOf('./workspace.css')>entry.indexOf('./redesign.css'));
 const css=await read('../../courier-frontend/src/workspace.css');
 assert.match(css,/\.courier-shell \.orders-grid/);
 assert.match(css,/@media\s*\(max-width:\s*767px\)/);
 assert.match(css,/\.courier-shell \.sidebar nav\s*\{\s*position:\s*static/);
 assert.match(css,/prefers-reduced-motion/);
});
test('admin login is password-only and settings retain separate phone-change verification',async()=>{
 const ui=await read('../../admin-frontend/src/AdminApp.tsx');
 assert.doesNotMatch(ui,/loginChallenge/);assert.match(ui,/api\("\/login"/);
 const security=await read('../../admin-frontend/src/AdminSecurity.tsx');
 assert.match(security,/\/security\/phone\/request/);assert.match(security,/\/security\/phone\/confirm/);
});
test('minimal role entry removes explanatory copy and keeps the two reference actions',async()=>{
 const login=await read('../../shared/RoleLogin.tsx');
 assert.match(login,/\bminimal\b/);
 assert.doesNotMatch(login,/سلام! برای ادامه|اگر حسابی نداشته باشید|حریم خصوصی|ورود \| ثبت‌نام|ثبت‌نام با تأیید شماره/);
 assert.match(login,/auth-field-label/);
 assert.match(login,/auth-secondary-actions/);
 assert.match(login,/فراموشی رمز عبور/);
 assert.match(login,/ورود با رمز عبور/);
 assert.match(login,/result\.needsRegistration/);
});
test('both operational panels use the shared five-item mobile bottom navigation',async()=>{
 const component=await read('../../shared/MobileNav.tsx');
 assert.match(component,/aria-current/);
 for(const role of ['seller','courier']){
  const src=await read(`../../${role}-frontend/src/${role==='seller'?'Seller':'Courier'}App.tsx`);
  assert.match(src,/<MobileNav/);
 }
 const css=await read('../../shared/mobileNav.css');
 assert.match(css,/position:\s*fixed/);
 assert.match(css,/safe-area-inset-bottom/);
 assert.match(css,/repeat\(5/);
});
test('administrator order controls require a reason and actual-delivery attestation',async()=>{
 const ui=await read('../../admin-frontend/src/OrderControl.tsx');
 assert.match(ui,/expectedStatus/);assert.match(ui,/confirmDelivered/);assert.match(ui,/minLength=\{5\}/);
 const admin=await read('../../admin-frontend/src/AdminApp.tsx');
 assert.match(admin,/<OrderControl/);
});
