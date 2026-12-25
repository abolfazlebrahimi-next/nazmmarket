import {Router} from 'express';
import {db} from '../db.js';
import {bearerToken} from '../auth.js';
import {roles,tables,hash,parse,problem,validateCampaign} from '../notifications-domain.js';
import {createCampaign,audienceQuery} from '../notifications-service.js';
import {pushRateLimit} from './notifications.js';
const router=Router();
router.use(pushRateLimit('admin-notifications',180));
router.get('/recipients',async(req,res)=>{
 const q=String(req.query.q||'').trim();if(q.length<2||q.length>80)throw problem('حداقل دو نویسه از نام یا شماره وارد کنید.');
 const requested=req.query.role?String(req.query.role):null;if(requested&&!roles.includes(requested))throw problem('نوع حساب معتبر نیست.');
 const results=[];
 for(const role of requested?[requested]:roles){
  const name={customer:"CONCAT(first_name,' ',last_name)",seller:'owner_name',courier:'full_name'}[role];
  const rows=await db.all(`SELECT id,${name} AS name,phone FROM ${tables[role]} WHERE phone LIKE ? OR ${name} LIKE ? ORDER BY id LIMIT 30`,[`%${q}%`,`%${q}%`]);
  results.push(...rows.map(row=>({...row,id:Number(row.id),role})));
 }res.json({items:results});
});
router.post('/audience-count',async(req,res)=>{
 // Use the same validation/filters as sending; counts are a preview, not a
 // locked snapshot of accounts that may register before a scheduled send.
 const payload=validateCampaign({...req.body,title:'شمارش',body:'شمارش'});
 let count=0;for(const role of roles){const query=audienceQuery(payload.audience,role,0,1000);if(query)count+=Number((await db.get(`SELECT COUNT(*) n FROM (${query.sql.replace(/ ORDER BY id LIMIT.*$/,'')}) p`,query.values)).n);}
 res.json({count});
});
async function send(req,res,test=false){
 const payload=validateCampaign(req.body||{}),key=String(req.body.requestId||'');
 if(!/^[a-zA-Z0-9_-]{16,100}$/.test(key))throw problem('شناسهٔ یکتای ارسال معتبر لازم است.');
 if(test){if(payload.audience.type!=='selected'||payload.audience.recipients.length>5)throw problem('ارسال آزمایشی فقط به ۱ تا ۵ حساب انتخاب‌شده مجاز است.');payload.scheduledAt=Date.now();payload.scheduleKey=null;}
 else if(payload.audience.type!=='selected'&&req.body.confirmBroadcast!==true)throw problem('تأیید نهایی ارسال گروهی لازم است.');
 const actor=`${String(process.env.ADMIN_USERNAME||'admin').slice(0,50)}:${hash(bearerToken(req)).slice(0,16)}`;
 const id=await db.transaction(tx=>createCampaign(tx,payload,`${test?'test':'admin'}:${key}`,actor));
 res.status(202).json({id:String(id),state:'queued',test});
}
router.post('/send',pushRateLimit('admin-push-send',20,3600000),(req,res)=>send(req,res));
router.post('/test',pushRateLimit('admin-push-test',30,3600000),(req,res)=>send(req,res,true));
router.get('/history',async(req,res)=>{
 const before=req.query.before?Number(req.query.before):Number.MAX_SAFE_INTEGER;if(!Number.isSafeInteger(before)||before<1)throw problem('صفحه معتبر نیست.');
 const rows=await db.all(`SELECT c.id,c.title,c.body,c.image_url,c.actor,c.state,c.created_at,c.scheduled_at,c.audience_json,c.target_json,
 (SELECT COUNT(*) FROM push_inbox i WHERE i.campaign_id=c.id) AS recipients,
 (SELECT COUNT(*) FROM push_deliveries d JOIN push_inbox i ON i.id=d.inbox_id WHERE i.campaign_id=c.id AND d.state='sent') AS accepted,
 (SELECT COUNT(*) FROM push_deliveries d JOIN push_inbox i ON i.id=d.inbox_id WHERE i.campaign_id=c.id AND d.state='failed') AS failed,
 (SELECT COUNT(*) FROM push_deliveries d JOIN push_inbox i ON i.id=d.inbox_id WHERE i.campaign_id=c.id AND d.state IN ('pending','sending')) AS pending,
 (SELECT COUNT(*) FROM push_deliveries d JOIN push_inbox i ON i.id=d.inbox_id WHERE i.campaign_id=c.id AND d.state='skipped') AS skipped
 FROM push_campaigns c WHERE c.id<? ORDER BY c.id DESC LIMIT 30`,[before]);
 res.json({items:rows.map(row=>({...row,id:String(row.id),audience:parse(row.audience_json),target:parse(row.target_json),audience_json:undefined,target_json:undefined})),nextBefore:rows.length===30?String(rows.at(-1).id):null});
});
router.post('/:id/retry',pushRateLimit('admin-push-retry',20,3600000),async(req,res)=>{
 if(!/^\d{1,16}$/.test(req.params.id))throw problem('اعلان معتبر نیست.');
 await db.transaction(async tx=>{
  const campaign=await tx.get('SELECT state FROM push_campaigns WHERE id=? FOR UPDATE',[req.params.id]);if(!campaign||campaign.state!=='expanded')throw problem('اعلان هنوز برای ارسال مجدد آماده نیست.',409);
  await tx.run("INSERT INTO push_deliveries (inbox_id,device_id,token_hash,next_at) SELECT i.id,d.device_id,d.token_hash,? FROM push_inbox i JOIN push_devices d ON d.account_role=i.account_role AND d.account_id=i.account_id AND d.active=1 WHERE i.campaign_id=? ON DUPLICATE KEY UPDATE attempts=IF(state IN ('failed','skipped'),0,attempts),next_at=IF(state IN ('failed','skipped'),VALUES(next_at),next_at),state=IF(state IN ('failed','skipped'),'pending',state)",[Date.now(),req.params.id]);
  // Record the actor without creating a duplicate inbox notification.
  await tx.run('INSERT INTO push_audit (campaign_id,action,actor,created_at) VALUES (?,?,?,?)',[req.params.id,'retry',`${String(process.env.ADMIN_USERNAME||'admin').slice(0,50)}:${hash(bearerToken(req)).slice(0,16)}`,Date.now()]);
 });res.status(202).json({ok:true});
});
export default router;
