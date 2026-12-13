import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeRequestId} from '../../shared/requestId.mjs';
test('SMS request ids work even without secure-context randomUUID',()=>{
 assert.equal(makeRequestId({randomUUID:()=> 'fixture-uuid'}),'fixture-uuid');
 const bytes={getRandomValues:a=>{a.fill(7);return a}};
 assert.match(makeRequestId(bytes),/^[0-9a-f]{32}$/);
 const a=makeRequestId(null),b=makeRequestId(null);assert.match(a,/^[-a-zA-Z0-9]{16,80}$/);assert.notEqual(a,b);
});
test('admin SMS has a dedicated menu and distinguishes queueing from delivery',async()=>{
 const app=await readFile(new URL('../../admin-frontend/src/AdminApp.tsx',import.meta.url),'utf8');
 assert.match(app,/\["sms", "مرکز پیامک", MessageSquare\]/);assert.match(app,/page === "sms"/);
 const ui=await readFile(new URL('../../admin-frontend/src/SmsCenter.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(ui,/crypto\.randomUUID\(/);assert.match(ui,/sendEnabled/);assert.match(ui,/result.replayed/);assert.match(ui,/role="status"/);
});

test('SMS composer explains recipients, message, consent and tracking as separate steps',async()=>{
 const ui=await readFile(new URL('../../admin-frontend/src/SmsCenter.tsx',import.meta.url),'utf8');
 for(const phrase of ['گیرنده را مشخص کنید','متن پیام را بنویسید','بازبینی و تأیید ارسال','نتیجه و پیگیری ارسال‌ها','ابتدا یک پیام تکی'])assert.ok(ui.includes(phrase));
 assert.match(ui,/recipientError/);assert.match(ui,/setConfirm\(false\)/);assert.match(ui,/پیش‌نمایش/);
});
