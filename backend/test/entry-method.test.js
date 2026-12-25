import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';
import {db,pool} from '../db.js';
const original=db.get;
const queries=[];
db.get=async(sql,params)=>{queries.push(sql);assert.match(sql,/^SELECT id FROM (users|seller_accounts|courier_accounts) WHERE phone=\?$/);return params[0]==='09123456789'?{id:1}:null;};
const server=app.listen(0,'127.0.0.1');
await new Promise(r=>server.once('listening',r));
const post=async body=>{
 const response=await fetch(`http://127.0.0.1:${server.address().port}/api/auth/entry-method`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 return {status:response.status,cache:response.headers.get('cache-control'),data:await response.json()};
};
test('all public panel roles route existing phones to passwords and new phones to OTP',async()=>{
 for(const role of ['customer','seller','courier']){
  const old=await post({role,phone:'۰۹۱۲۳۴۵۶۷۸۹'});
  assert.equal(old.status,200);assert.deepEqual(old.data,{method:'password'});assert.equal(old.cache,'no-store');
  assert.deepEqual((await post({role,phone:'09123456780'})).data,{method:'otp'});
 }
 assert(queries.some(s=>s.includes('seller_accounts')));
 assert(queries.some(s=>s.includes('courier_accounts')));
});
test('discovery cannot select admin or arbitrary database tables',async()=>{
 for(const role of ['admin','__proto__','stores'])assert.equal((await post({role,phone:'09123456789'})).status,400);
 assert.equal((await post({phone:'bad'})).status,400);
});
test('phone discovery is rate limited independently from SMS sending',async()=>{
 let limited=false;
 for(let i=0;i<45;i++){if((await post({phone:'09123456780'})).status===429){limited=true;break;}}
 assert(limited);
});
test.after(async()=>{db.get=original;server.closeAllConnections();await new Promise(r=>server.close(r));await pool.end();});
