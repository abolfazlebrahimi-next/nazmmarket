import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';
import {db,pool} from '../db.js';
const grants=new Map();const originals={get:db.get,run:db.run,transaction:db.transaction};
db.get=async(sql,args)=>{
 if(sql.includes('FROM admin_sessions'))return {token:'admin-test',expires_at:new Date(Date.now()+8*3600000).toISOString(),mfa_verified:1};
 if(sql.includes('FROM users'))return Number(args[0])===7?{id:7}:null;
 if(sql.includes('SUM(quantity)'))return {n:[...grants.values()].filter(g=>g.user_id===Number(args[0])).reduce((n,g)=>n+g.quantity,0)};
 if(sql.includes('COUNT(*)'))return {n:0};
 if(sql.includes('request_key'))return grants.get(args[0]);
 throw Error(sql);
};
db.run=async(sql,args)=>{if(sql.includes('INSERT INTO free_delivery_grants')){grants.set(args[3],{user_id:Number(args[0]),quantity:args[1],reason:args[2]});return {insertId:grants.size};}throw Error(sql);};
db.transaction=async fn=>fn(db);
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const post=async(body,auth=true)=>{
 const r=await fetch(`http://127.0.0.1:${server.address().port}/api/admin/users/7/free-deliveries`,{method:'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer admin-test'}:{})},body:JSON.stringify(body)});
 return {status:r.status,body:await r.json()};
};
test('admin grants are authenticated, validated and retry-safe',async()=>{
 const body={quantity:3,reason:'هدیهٔ مدیریت',requestKey:'11111111-1111-4111-8111-111111111111'};
 assert.equal((await post(body,false)).status,401);
 assert.equal((await post({...body,quantity:-1})).status,400);
 assert.deepEqual(await post(body),{status:200,body:{available:3}});
 assert.deepEqual(await post(body),{status:200,body:{available:3}});
 assert.equal(grants.size,1);
 assert.equal((await post({...body,quantity:4})).status,409);
});
test.after(async()=>{Object.assign(db,originals);server.closeAllConnections();await new Promise(r=>server.close(r));await pool.end();});
