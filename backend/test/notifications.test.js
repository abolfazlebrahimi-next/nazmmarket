import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCampaign,orderNotice,retryPolicy,hash} from '../notifications-domain.js';
import {createCampaign,collectOrderEvents,expandCampaign,dispatchOne,unbindNotificationSession,audienceQuery} from '../notifications-service.js';
import {registerDevice} from '../routes/notifications.js';
import {pool} from '../db.js';
import {getPushBridge,parseNativeDevice,safePushTarget,trustedPushOrigin} from '../../shared/pushBridge.mjs';
const txStore=methods=>{const store={...methods};store.transaction=async work=>work(store);return store;};
const payload=()=>validateCampaign({title:'عنوان',body:'پیام',audience:{type:'selected',recipients:[{role:'customer',id:7}]},target:{type:'order',orderId:'NM-ABC-123'}});
test('real status/actor mappings use exact copy; other transitions are ignored',()=>{
 assert.deepEqual(orderNotice({status:2,actor_role:'seller'}),{title:'سفارش شما تأیید شد',body:'فروشگاه سفارش شما را تأیید کرد و در حال آماده‌سازی آن است.'});
 assert.equal(orderNotice({status:0,actor_role:'seller'}).title,'سفارش شما لغو شد');
 assert.equal(orderNotice({status:4,actor_role:'courier'}).body,'پیک نظرآباد شاپ در حال رساندن سفارش به شماست.');
 assert.equal(orderNotice({status:5,actor_role:'courier'}).body,'ممنون که از نظرآباد شاپ خرید کردید. 💙');
 for(const status of [-1,1,3])assert.equal(orderNotice({status,actor_role:'seller'}),null);
 assert.equal(orderNotice({status:0,actor_role:'customer'}),null);assert.equal(orderNotice({status:4,actor_role:'customer'}),null);
});
test('campaign validation rejects arbitrary links, unsafe images, huge/invalid audiences; selected recipients dedup',()=>{
 assert.throws(()=>validateCampaign({title:'a',body:'b',audience:{type:'selected',recipients:[]}}));
 assert.throws(()=>validateCampaign({...payload(),target:{type:'url',url:'javascript:alert(1)'}}));
 assert.throws(()=>validateCampaign({...payload(),imageUrl:'http://host/image.png'}));
 assert.throws(()=>validateCampaign({...payload(),scheduledAt:'wrong'}));
 const p=validateCampaign({...payload(),scheduledAt:undefined,audience:{type:'selected',recipients:[{role:'customer',id:7},{role:'customer',id:7}]}});assert.equal(p.audience.recipients.length,1);
 assert.equal(audienceQuery(p.audience,'seller'),null);assert.deepEqual(audienceQuery(p.audience,'customer').values,[0,7]);
 for(const role of ['customer','seller','courier'])assert(audienceQuery({type:'all'},role).sql.includes('id>?'));
});
test('campaign idempotency survives immediate-send timestamps and rejects payload replacement',async()=>{
 let row;const store=txStore({run:async(sql,v)=>{row??={id:1,payload_hash:v[1]};},get:async()=>row});
 const p=payload();assert.equal(await createCampaign(store,p,'same','admin'),1);assert.equal(await createCampaign(store,{...p,scheduledAt:p.scheduledAt+9000},'same','admin'),1);
 await assert.rejects(createCampaign(store,{...p,title:'different'},'same','admin'),e=>e.status===409);
});
test('order outbox collects each committed event once, targets the actual owner and ignores unrelated events',async()=>{
 const events=[{id:5,order_id:'NM-ABC',status:2,actor_role:'seller',created_at:new Date().toISOString()},{id:6,order_id:'NM-ABC',status:3,actor_role:'seller'}],receipts=new Set(),campaigns=[];let row;
 const store=txStore({all:async()=>events.filter(e=>!receipts.has(e.id)),get:async(sql,v)=>{if(sql.includes('push_event_receipts'))return receipts.has(v[0])?{}:null;if(sql.includes('FROM orders'))return {user_id:7};if(sql.includes('push_campaigns'))return row;return {id:v[0]};},run:async(sql,v)=>{if(sql.includes('INSERT IGNORE INTO push_campaigns')){campaigns.push(v);row={id:1,payload_hash:v[1]};}if(sql.includes('INSERT INTO push_event_receipts'))receipts.add(v[0]);return {};}});
 await collectOrderEvents(store);await collectOrderEvents(store);assert.equal(campaigns.length,1);assert.deepEqual(JSON.parse(campaigns[0][7]),{type:'selected',recipients:[{role:'customer',id:7}]});assert.equal(receipts.size,2);
});
test('fanout expands all three roles and queues every active device without requiring push permission',async()=>{
 const campaign={id:1,state:'pending',fanout_role:0,fanout_after:0,audience_json:JSON.stringify({type:'all'})},inbox=[],deliveries=[];
 const store=txStore({get:async(sql)=>sql.includes('push_campaigns')?campaign.state==='pending'?campaign:null:{id:inbox.length},all:async()=>[{id:7}],run:async(sql,v)=>{if(sql.includes('INSERT IGNORE INTO push_inbox'))inbox.push(v);if(sql.includes('INSERT IGNORE INTO push_deliveries'))deliveries.push(v);if(sql.includes('SET fanout_role'))campaign.fanout_role=v[0];if(sql.includes("SET state='expanded'"))campaign.state='expanded';return {};}});
 for(let i=0;i<4;i++)await expandCampaign(store);assert.deepEqual(inbox.map(v=>v[1]),['customer','seller','courier']);assert.equal(deliveries.length,3);assert.equal(campaign.state,'expanded');
});
test('one account binds multiple devices; refresh updates only its device; guessed device takeover is refused',async()=>{
 const devices=new Map();const store=txStore({get:async(sql,v)=>sql.includes('secret_hash')?devices.get(v[0]):[...devices.values()].find(d=>d.token_hash===v[0]),run:async(sql,v)=>{devices.set(v[0],{device_id:v[0],account_role:v[1],account_id:v[2],token:v[3],token_hash:v[4],secret_hash:v[6]});return {};}});
 const account={role:'customer',id:7,sessionHash:hash('session')},device={deviceId:'device-1234567890',deviceSecret:'ab'.repeat(32),token:'fcm-token-123456789012345'};
 await registerDevice(store,account,device);await registerDevice(store,account,{...device,deviceId:'device-2234567890',token:'another-fcm-token-123456789'});assert.equal(devices.size,2);
 await registerDevice(store,account,{...device,token:'refreshed-token-1234567890'});assert.equal(devices.get(device.deviceId).token,'refreshed-token-1234567890');
 await assert.rejects(registerDevice(store,{...account,id:8},{...device,deviceSecret:'cd'.repeat(32)}),e=>e.status===403);
 await registerDevice(store,{...account,id:8},device);assert.equal(devices.get(device.deviceId).account_id,8);
});
test('logout locks session, unbinds only matching session/role, then revokes login atomically',async()=>{
 const calls=[];const store=txStore({get:async(sql,v)=>{calls.push([sql,v]);return {};},run:async(sql,v)=>{calls.push([sql,v]);return {};}});
 await unbindNotificationSession('token','customer',store);assert.match(calls[0][0],/FOR UPDATE/);assert.deepEqual(calls[1][1],[hash('token'),'customer']);assert.match(calls[2][0],/DELETE FROM sessions/);
});
function deliveryStore({active=1,error,revoked=false}={}){
 const updates=[];const job={id:1,inbox_id:2,device_id:'device-1234567890',token_hash:'current',attempts:0};
 const store=txStore({get:async sql=>sql.includes('SELECT s.token')?(revoked?null:{token:'fixture'}):sql.includes('FROM push_deliveries')?job:{active,account_role:'customer',account_id:7,device_role:'customer',device_account:7,current_hash:'current',session_hash:'session-hash',token:'fake-fcm',target_json:'{"type":"home"}'},run:async(sql,v)=>{updates.push([sql,v]);return {affectedRows:1};}});
 return {store,updates,transport:async()=>{if(error)throw {code:error};return 'projects/test/messages/1';}};
}
test('dispatch records provider acceptance, invalid token cleanup, retry and unbound skip separately',async()=>{
 const accepted=deliveryStore();await dispatchOne(accepted.store,accepted.transport);assert(accepted.updates.some(([sql])=>sql.includes("state='sent'")));
 const invalid=deliveryStore({error:'UNREGISTERED'});await dispatchOne(invalid.store,invalid.transport);assert(invalid.updates.some(([sql])=>sql.includes('UPDATE push_devices SET active=0')));assert(invalid.updates.some(([,v])=>v[0]==='failed'));
 const transient=deliveryStore({error:'UNAVAILABLE'});await dispatchOne(transient.store,transient.transport);assert(transient.updates.some(([,v])=>v[0]==='pending'));assert(!transient.updates.some(([sql])=>sql.includes('UPDATE push_devices')));
 const unbound=deliveryStore({active:0});let sent=false;await dispatchOne(unbound.store,async()=>{sent=true;});assert.equal(sent,false);assert(unbound.updates.some(([sql])=>sql.includes("state='skipped'")));
 const revoked=deliveryStore({revoked:true});await dispatchOne(revoked.store,async()=>{throw Error('revoked session must never send');});assert(revoked.updates.some(([sql])=>sql.includes("error_code='SESSION_REVOKED'")));
 assert.equal(retryPolicy({code:'UNAVAILABLE'},5).terminal,true);
});
test('optional browser bridge is inert on normal/untrusted pages; validates device and click destinations',()=>{
 assert.equal(getPushBridge({location:{origin:'https://evil.example'},NazarabadPush:{isAvailable:()=>true}}),null);assert.equal(getPushBridge(undefined),null);
 assert.equal(trustedPushOrigin('https://my.nazarabadshop.ir.evil.example'),false);
 assert.equal(parseNativeDevice('bad json'),null);assert.equal(safePushTarget({type:'url',url:'https://evil.example'}),null);
 assert.deepEqual(safePushTarget({type:'order',orderId:'NM-ABC'}),{type:'order',orderId:'NM-ABC'});
});
test.after(()=>pool.end());
