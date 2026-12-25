import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import app from '../app.js';
import {db,pool} from '../db.js';

test('removed device/inbox/admin endpoints do not remain reachable; customer logout still revokes session',async()=>{
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const base=`http://127.0.0.1:${server.address().port}`;
 const run=db.run;const revoked=[];db.run=async(sql,values)=>{revoked.push({sql,values});return {affectedRows:1};};
 try{
  for(const [method,path] of [['POST','/api/notifications/devices/register'],['POST','/api/notifications/devices/unregister'],['GET','/api/notifications'],['POST','/api/admin/notifications/send']]){
   const res=await fetch(base+path,{method,headers:{'Content-Type':'application/json'},...(method==='POST'?{body:'{}'}:{})});
   // Admin middleware may reject before the now-removed child route.
   assert(method==='POST'&&path.includes('/admin/')?[401,404].includes(res.status):res.status===404,`${path}: ${res.status}`);
  }
  const res=await fetch(base+'/api/auth/logout',{method:'POST',headers:{Authorization:'Bearer test-session'}});
  assert.equal(res.status,200);assert.deepEqual(await res.json(),{ok:true});
  assert(revoked.some(r=>r.sql==='DELETE FROM sessions WHERE token=?'&&r.values[0]==='test-session'));
 }finally{db.run=run;await new Promise(r=>server.close(r));await pool.end();}
});

test('startup, migrations and session logout no longer depend on push; internal courier messages remain',async()=>{
 const source=async name=>readFile(new URL('../'+name,import.meta.url),'utf8');
 assert.doesNotMatch(await source('index.js'),/startNotificationWorker/);
 assert.doesNotMatch(await source('db.js'),/migrateNotifications/);
 for(const role of ['seller','courier'])assert.match(await source(`routes/${role}.js`),new RegExp(`DELETE FROM ${role}_sessions WHERE token=\\?`));
 const courier=await source('routes/courier.js');assert.match(courier,/notifications/);
 const manifest=JSON.parse(await source('package.json'));assert.equal(manifest.dependencies['google-auth-library'],undefined);
});
