import crypto from 'node:crypto';
import {db} from './db.js';
import {hash,parse,roles,tables,orderNotice,retryPolicy,problem} from './notifications-domain.js';
import {sendFcm,fcmEnabled} from './notifications-fcm.js';
export async function createCampaign(tx,payload,key,actor){
 const digest=hash(JSON.stringify({...payload,scheduledAt:payload.scheduleKey||null}));
 await tx.run('INSERT IGNORE INTO push_campaigns (dedupe_key,payload_hash,actor,title,body,image_url,target_json,audience_json,scheduled_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',[key,digest,actor,payload.title,payload.body,payload.imageUrl||'',JSON.stringify(payload.target),JSON.stringify(payload.audience),payload.scheduledAt,Date.now()]);
 const row=await tx.get('SELECT id,payload_hash FROM push_campaigns WHERE dedupe_key=?',[key]);
 if(row.payload_hash!==digest)throw problem('شناسهٔ ارسال قبلاً برای محتوای دیگری استفاده شده است.',409);
 return Number(row.id);
}
export async function collectOrderEvents(store=db){
 const events=await store.all('SELECT e.* FROM order_events e LEFT JOIN push_event_receipts p ON p.event_id=e.id WHERE p.event_id IS NULL ORDER BY e.id LIMIT 100');
 for(const event of events)await store.transaction(async tx=>{
  await tx.get('SELECT id FROM order_events WHERE id=? FOR UPDATE',[event.id]);
  if(await tx.get('SELECT event_id FROM push_event_receipts WHERE event_id=?',[event.id]))return;
  const notice=orderNotice(event);
  if(notice){
   const order=await tx.get('SELECT user_id FROM orders WHERE id=?',[event.order_id]);
   if(order)await createCampaign(tx,{...notice,imageUrl:'',target:{type:'order',orderId:event.order_id},audience:{type:'selected',recipients:[{role:'customer',id:Number(order.user_id)}]},scheduledAt:Date.parse(event.created_at)||Date.now()},`order-event:${event.id}`,`order:${event.actor_role}`);
  }
  await tx.run('INSERT INTO push_event_receipts (event_id,created_at) VALUES (?,?)',[event.id,Date.now()]);
 });
}
export function audienceQuery(audience,role,after=0,limit=100){
 if(audience.type!=='all'&&audience.type!==role&&audience.type!=='selected')return null;
 const values=[after];let where='id>?';
 if(audience.type==='selected'){
  const ids=audience.recipients.filter(p=>p.role===role).map(p=>p.id);
  if(!ids.length)return null;
  where+=` AND id IN (${ids.map(()=>'?').join(',')})`;values.push(...ids);
 }
 return {sql:`SELECT id FROM ${tables[role]} WHERE ${where} ORDER BY id LIMIT ${Math.min(1000,Math.max(1,limit))}`,values};
}
export async function expandCampaign(store=db){
 return store.transaction(async tx=>{
  const campaign=await tx.get("SELECT * FROM push_campaigns WHERE state='pending' AND scheduled_at<=? ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED",[Date.now()]);
  if(!campaign)return false;
  const audience=parse(campaign.audience_json),role=roles[campaign.fanout_role];
  if(!role){await tx.run("UPDATE push_campaigns SET state='expanded' WHERE id=?",[campaign.id]);return true;}
  const query=audienceQuery(audience,role,Number(campaign.fanout_after));
  const people=query?await tx.all(query.sql,query.values):[];
  for(const person of people){
   await tx.run('INSERT IGNORE INTO push_inbox (campaign_id,account_role,account_id,created_at) VALUES (?,?,?,?)',[campaign.id,role,person.id,Date.now()]);
   const inbox=await tx.get('SELECT id FROM push_inbox WHERE campaign_id=? AND account_role=? AND account_id=?',[campaign.id,role,person.id]);
   await tx.run('INSERT IGNORE INTO push_deliveries (inbox_id,device_id,token_hash,next_at) SELECT ?,device_id,token_hash,? FROM push_devices WHERE account_role=? AND account_id=? AND active=1',[inbox.id,Date.now(),role,person.id]);
  }
  const more=people.length===100;
  await tx.run('UPDATE push_campaigns SET fanout_role=?,fanout_after=? WHERE id=?',[more?campaign.fanout_role:Number(campaign.fanout_role)+1,more?people.at(-1).id:0,campaign.id]);
  return true;
 });
}
export async function dispatchOne(store=db,transport=sendFcm){
 const lease=crypto.randomUUID(),now=Date.now();
 const job=await store.transaction(async tx=>{
  const delivery=await tx.get("SELECT * FROM push_deliveries WHERE (state='pending' AND next_at<=?) OR (state='sending' AND lease_until<?) ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED",[now,now]);
  if(!delivery)return null;
  const record=await tx.get('SELECT i.account_role,i.account_id,i.campaign_id,c.title,c.body,c.image_url,c.target_json,d.token,d.session_hash,d.token_hash AS current_hash,d.active,d.account_role AS device_role,d.account_id AS device_account FROM push_inbox i JOIN push_campaigns c ON c.id=i.campaign_id LEFT JOIN push_devices d ON d.device_id=? WHERE i.id=?',[delivery.device_id,delivery.inbox_id]);
  if(!record||!record.active||record.current_hash!==delivery.token_hash||record.device_role!==record.account_role||Number(record.device_account)!==Number(record.account_id)){
   await tx.run("UPDATE push_deliveries SET state='skipped',error_code='DEVICE_UNBOUND' WHERE id=?",[delivery.id]);return null;
  }
  // Password reset / revoke-other-sessions can invalidate a session outside
  // the explicit logout route. Never keep pushing to such an old binding.
  const sessions={customer:['sessions','user_id'],seller:['seller_sessions','seller_id'],courier:['courier_sessions','courier_id']}[record.account_role];
  const live=sessions&&await tx.get(`SELECT s.token FROM ${sessions[0]} s JOIN ${tables[record.account_role]} a ON a.id=s.${sessions[1]} WHERE s.${sessions[1]}=? AND SHA2(s.token,256)=?${record.account_role==='customer'?'':' AND a.active=1'} LIMIT 1`,[record.account_id,record.session_hash]);
  if(!live){
   await tx.run('UPDATE push_devices SET active=0 WHERE device_id=? AND token_hash=? AND session_hash=?',[delivery.device_id,delivery.token_hash,record.session_hash]);
   await tx.run("UPDATE push_deliveries SET state='skipped',error_code='SESSION_REVOKED' WHERE id=?",[delivery.id]);return null;
  }
  if(Number(delivery.attempts)>=5){await tx.run("UPDATE push_deliveries SET state='failed',error_code='LEASE_EXHAUSTED' WHERE id=?",[delivery.id]);return null;}
  await tx.run("UPDATE push_deliveries SET state='sending',lease_id=?,lease_until=?,attempts=attempts+1 WHERE id=?",[lease,now+120000,delivery.id]);
  return {...delivery,...record,target:parse(record.target_json),attempts:Number(delivery.attempts)+1};
 });
 if(!job)return false;
 try{
  const providerId=await transport(job);
  await store.run("UPDATE push_deliveries SET state='sent',provider_id=?,error_code=NULL,lease_until=NULL WHERE id=? AND lease_id=?",[providerId,job.id,lease]);
 }catch(error){
  const policy=retryPolicy(error,job.attempts);
  await store.transaction(async tx=>{
   const result=await tx.run('UPDATE push_deliveries SET state=?,next_at=?,error_code=?,lease_until=NULL WHERE id=? AND lease_id=?',[policy.terminal?'failed':'pending',Date.now()+policy.delay,policy.code,job.id,lease]);
   if(result.affectedRows&&policy.invalid)await tx.run('UPDATE push_devices SET active=0 WHERE device_id=? AND token_hash=?',[job.device_id,job.token_hash]);
  });
 }
 return true;
}
let running=false;
export async function notificationTick(){
 if(running)return;running=true;
 try{
  await collectOrderEvents();
  for(let n=0;n<10;n++)if(!await expandCampaign())break;
  if(fcmEnabled())for(let n=0;n<25;n++)if(!await dispatchOne())break;
 }catch{console.warn('[notifications] worker pass failed; will retry (no order transaction affected)');}
 finally{running=false;}
}
export function startNotificationWorker(){
 void notificationTick();
 const timer=setInterval(()=>void notificationTick(),3000);timer.unref();return timer;
}
export async function unbindNotificationSession(token,role,store=db){
 if(!token)return;
 const table={customer:'sessions',seller:'seller_sessions',courier:'courier_sessions'}[role];
 if(!table)throw new Error('Invalid session role');
 // Serialize logout against registration using the real session row lock.
 await store.transaction(async tx=>{
  await tx.get(`SELECT token FROM ${table} WHERE token=? FOR UPDATE`,[token]);
  await tx.run('UPDATE push_devices SET active=0 WHERE session_hash=? AND account_role=?',[hash(token),role]);
  await tx.run(`DELETE FROM ${table} WHERE token=?`,[token]);
 });
}
