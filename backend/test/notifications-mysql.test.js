import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import app from '../app.js';
import {db,pool,migrate} from '../db.js';
import {collectOrderEvents,createCampaign,expandCampaign,dispatchOne,unbindNotificationSession} from '../notifications-service.js';
import {registerDevice} from '../routes/notifications.js';
import {validateCampaign,hash} from '../notifications-domain.js';
// Explicit separate opt-in: never run concurrently with the checkout integration suite.
const enabled=process.env.RUN_PUSH_MYSQL_TESTS==='1'&&/_test$/.test(process.env.MYSQL_DATABASE||'');
test('isolated MySQL8: migration, multi-device login/refresh/logout, order-event dedup, single/all fanout, acceptance and ownership',{skip:!enabled,timeout:120000},async()=>{
 await migrate();await migrate();
 const key=crypto.randomUUID(),session=crypto.randomBytes(32).toString('hex'),now=new Date().toISOString(),campaigns=[];
 const inserted=await db.run('INSERT INTO users (phone,password_hash,first_name,created_at) VALUES (?,?,?,?)',['T'+Date.now(),'unusable-test-only','Push test',now]);
 const user=Number(inserted.insertId),order='NM-PUSH-'+Date.now();let server;
 try{
  await db.run('INSERT INTO sessions (token,user_id,created_at) VALUES (?,?,?)',[session,user,now]);
  await db.run('INSERT INTO orders (id,user_id,store_name,items,subtotal,total,status,time,created_at) VALUES (?,?,?,?,?,?,?,?,?)',[order,user,'test','[]',0,0,2,'00:00',now]);
  const account={id:user,role:'customer',sessionHash:hash(session),sessionToken:session},device={deviceId:'push-test-'+key,deviceSecret:'ab'.repeat(32),token:'fake-fcm-'+key};
  await registerDevice(db,account,device);await registerDevice(db,account,{...device,deviceId:device.deviceId+'-2',token:device.token+'-2'});await registerDevice(db,account,{...device,token:device.token+'-refresh'});
  assert.equal(Number((await db.get('SELECT COUNT(*) n FROM push_devices WHERE account_id=? AND account_role=? AND active=1',[user,'customer'])).n),2);
  await db.run('INSERT INTO order_events (order_id,status,actor_role,created_at) VALUES (?,?,?,?)',[order,2,'seller',now]);
  await collectOrderEvents();await collectOrderEvents();
  const orderCampaign=await db.get("SELECT id FROM push_campaigns WHERE target_json LIKE ? AND actor='order:seller'",['%'+order+'%']);assert(orderCampaign);campaigns.push(orderCampaign.id);
  for(const audience of [{type:'selected',recipients:[{role:'customer',id:user}]},{type:'all'}]){
   const p=validateCampaign({title:'test',body:'test',audience});const id=await db.transaction(tx=>createCampaign(tx,p,key+audience.type,'integration'));campaigns.push(id);
   assert.equal(await db.transaction(tx=>createCampaign(tx,p,key+audience.type,'integration')),id);
  }
  for(let i=0;i<300;i++){if(!await expandCampaign())break;}
  for(const id of campaigns)assert.equal(Number((await db.get('SELECT COUNT(*) n FROM push_inbox WHERE campaign_id=? AND account_role=? AND account_id=?',[id,'customer',user])).n),1);
  let accepted=0;for(let i=0;i<300;i++){if(!await dispatchOne(db,async()=>{accepted++;return 'projects/test/messages/'+accepted;}))break;}
  assert(accepted>=6);
  server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const response=await fetch(`http://127.0.0.1:${server.address().port}/api/notifications`,{headers:{Authorization:'Bearer '+session}});assert.equal(response.status,200);assert.equal((await response.json()).items.length,3);
  await unbindNotificationSession(session,'customer');
  assert.equal(Number((await db.get('SELECT COUNT(*) n FROM push_devices WHERE account_id=? AND account_role=? AND active=1',[user,'customer'])).n),0);
  assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/api/notifications`,{headers:{Authorization:'Bearer '+session}})).status,401);
 }finally{
  if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}
  for(const id of campaigns){await db.run('DELETE d FROM push_deliveries d JOIN push_inbox i ON i.id=d.inbox_id WHERE i.campaign_id=?',[id]);await db.run('DELETE FROM push_inbox WHERE campaign_id=?',[id]);await db.run('DELETE FROM push_campaigns WHERE id=?',[id]);}
  await db.run('DELETE p FROM push_event_receipts p JOIN order_events e ON e.id=p.event_id WHERE e.order_id=?',[order]);await db.run('DELETE FROM order_events WHERE order_id=?',[order]);await db.run('DELETE FROM push_devices WHERE account_role=? AND account_id=?',['customer',user]);await db.run('DELETE FROM users WHERE id=?',[user]);
 }
});
test.after(()=>pool.end());
