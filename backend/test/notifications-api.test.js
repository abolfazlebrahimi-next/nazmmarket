import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';
import {db,pool} from '../db.js';
const saved={get:db.get,run:db.run,all:db.all,transaction:db.transaction};
let device=null,campaign=null;const inbox={id:10,account_id:7,title:'عنوان',body:'متن',target_json:'{"type":"home"}',created_at:Date.now(),read_at:null};
db.transaction=async work=>work(db);
db.get=async(sql,v=[])=>{
 if(sql.includes('FROM admin_sessions'))return v[0]==='admin'?{expires_at:new Date(Date.now()+3600000).toISOString()}:null;
 if(sql.includes('FROM sessions'))return v[0]==='buyer'?{id:7}:v[0]==='other'?{id:8}:null;
 if(sql.includes('push_rate_limits'))return {window_start:0,hits:0};
 if(sql.includes('push_devices'))return sql.includes('secret_hash')?device:device?.token_hash===v[0]?device:null;
 if(sql.includes('push_campaigns WHERE dedupe_key'))return campaign;
 if(sql.includes('COUNT(*)'))return {n:v[1]===7&&!inbox.read_at?1:0};
 if(sql.includes('FROM push_inbox'))return v[2]===7?inbox:null;
 throw Error(sql);
};
db.all=async(sql,v=[])=>sql.includes('push_inbox')&&v[1]===7?[inbox]:[];
db.run=async(sql,v=[])=>{
 if(sql.includes('push_rate_limits')||sql.includes('admin_sessions SET'))return {};
 if(sql.includes('INSERT INTO push_devices')){device={device_id:v[0],account_id:v[2],token_hash:v[4],secret_hash:v[6],session_hash:v[5],active:1};return {};}
 if(sql.includes('UPDATE push_devices')){if(v[2]===device?.account_id)device.active=0;return {};}
 if(sql.includes('UPDATE push_inbox')){if(v.at(-1)===7)inbox.read_at=v[0];return {};}
 if(sql.includes('INSERT IGNORE INTO push_campaigns')){campaign??={id:1,payload_hash:v[1]};return {};}
 throw Error(sql);
};
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
async function call(path,token='buyer',body,method=body?'POST':'GET'){
 const response=await fetch(`http://127.0.0.1:${server.address().port}/api${path}`,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 return {status:response.status,body:await response.json()};
}
test('notification APIs require a real role session; device owner ignores supplied user_id',async()=>{
 const payload={deviceId:'device-1234567890',deviceSecret:'ab'.repeat(32),token:'test-fcm-token-1234567890',user_id:8};
 assert.equal((await call('/notifications/devices/register',null,payload)).status,401);
 assert.equal((await call('/notifications/devices/register','buyer',payload)).status,200);assert.equal(device.account_id,7);
 assert.equal((await call('/notifications/devices/unregister','other',{deviceId:payload.deviceId})).status,200);assert.equal(device.active,1);
 assert.equal((await call('/notifications/devices/unregister','buyer',{deviceId:payload.deviceId})).status,200);assert.equal(device.active,0);
});
test('inbox listing, click resolution, unread and mark-read enforce account ownership',async()=>{
 assert.equal((await call('/notifications','buyer')).body.items.length,1);assert.equal((await call('/notifications','other')).body.items.length,0);
 assert.equal((await call('/notifications/10','other')).status,404);assert.equal((await call('/notifications/10','buyer')).body.item.id,'10');
 assert.equal((await call('/notifications/unread-count')).body.count,1);
 await call('/notifications/10/read','other',{},'PATCH');assert.equal(inbox.read_at,null);
 await call('/notifications/10/read','buyer',{},'PATCH');assert(inbox.read_at);
 assert.equal((await call('/notifications/unread-count')).body.count,0);
 assert.equal((await call('/notifications/read-all','buyer',{})).status,200);
});
test('admin-only send: final broadcast confirmation, single-recipient test, idempotent retries',async()=>{
 const payload={title:'عنوان',body:'متن',audience:{type:'all'},requestId:'request-1234567890'};
 assert.equal((await call('/admin/notifications/send','buyer',payload)).status,401);
 assert.equal((await call('/admin/notifications/send','admin',payload)).status,400);
 assert.equal((await call('/admin/notifications/send','admin',{...payload,confirmBroadcast:true})).status,202);
 assert.equal((await call('/admin/notifications/send','admin',{...payload,confirmBroadcast:true})).status,202);
 assert.equal((await call('/admin/notifications/test','admin',payload)).status,400);
 campaign=null;assert.equal((await call('/admin/notifications/test','admin',{...payload,audience:{type:'selected',recipients:[{role:'customer',id:7}]}})).status,202);
});
test.after(async()=>{Object.assign(db,saved);server.closeAllConnections();await new Promise(r=>server.close(r));await pool.end();});
