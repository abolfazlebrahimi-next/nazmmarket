import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';
import {db,pool} from '../db.js';
const original={get:db.get,run:db.run,fetch:globalThis.fetch,url:process.env.MELIPAYAMAK_OTP_URL,key:process.env.AUTH_OTP_HASH_KEY};
process.env.MELIPAYAMAK_OTP_URL='https://console.melipayamak.com/api/send/otp/test-key';
process.env.AUTH_OTP_HASH_KEY='test-only-key-with-sufficient-length-123';
const sends=[],audits=[];let status=200,payload={code:'012345',status:'sent'};
db.get=async sql=>{if(sql.includes('FROM auth_otps'))return null;if(sql.includes('FROM users'))throw Error('OTP sending must not depend on customer existence');throw Error(sql);};
db.run=async(sql,args)=>{if(sql.includes('INSERT INTO otp_dispatches'))audits.push(args);return {};};
globalThis.fetch=async(url,init)=>{if(String(url).startsWith('https://console.melipayamak.com/')){sends.push(JSON.parse(init.body));return new Response(JSON.stringify(payload),{status,headers:{'Content-Type':'application/json'}});}return original.fetch(url,init);};
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const post=phone=>original.fetch(`http://127.0.0.1:${server.address().port}/api/auth/otp/request`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone,purpose:'login'})});
test('new and previously registered numbers take the same provider path without account filtering',async()=>{
 for(const phone of ['09123456789','09123456780']){const res=await post(phone);assert.equal(res.status,200);assert.equal('code' in await res.json(),false);}
 assert.deepEqual(sends,[{to:'09123456789'},{to:'09123456780'}]);
});
test('provider rejection is auditable and browser gets a non-sensitive reference',async()=>{
 status=400;payload={status:'rejected'};
 const res=await post('09123456781');assert.equal(res.status,502);
 const {error}=await res.json();assert.equal(error.code,'otp_send_failed');assert.match(error.requestId,/^[0-9a-f-]{36}$/);
 const audit=audits.at(-1);assert.equal(audit[0],error.requestId);assert.equal(audit[2],400);assert.equal(audit[3],null);assert.equal(audit[4],'rejected');
 assert(!JSON.stringify(audit).includes('09123456781'));
});
test.after(async()=>{db.get=original.get;db.run=original.run;globalThis.fetch=original.fetch;for(const [key,value] of [['MELIPAYAMAK_OTP_URL',original.url],['AUTH_OTP_HASH_KEY',original.key]]){if(value===undefined)delete process.env[key];else process.env[key]=value;}server.closeAllConnections();await new Promise(r=>server.close(r));await pool.end();});
