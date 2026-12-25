import {Router} from 'express';
import {db} from '../db.js';
import {bearerToken} from '../auth.js';
import {hash,roles,parse,problem} from '../notifications-domain.js';
export async function notificationAuth(req,res,next){
 const role=String(req.headers['x-notification-role']||'customer');
 if(!roles.includes(role))throw problem('نوع حساب معتبر نیست.');
 const token=bearerToken(req);if(!token)throw problem('ورود به حساب لازم است.',401);
 const sql={customer:'SELECT u.id FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?',seller:'SELECT a.id FROM seller_sessions s JOIN seller_accounts a ON a.id=s.seller_id WHERE s.token=? AND a.active=1',courier:'SELECT a.id FROM courier_sessions s JOIN courier_accounts a ON a.id=s.courier_id WHERE s.token=? AND a.active=1'}[role];
 const account=await db.get(sql,[token]);if(!account)throw problem('نشست معتبر نیست؛ دوباره وارد شوید.',401);
 req.pushAccount={role,id:Number(account.id),sessionHash:hash(token),sessionToken:token};res.set('Cache-Control','no-store');next();
}
export function pushRateLimit(action,max=120,windowMs=60000){
 return async(req,_res,next)=>{
  const principal=req.pushAccount?`${req.pushAccount.role}:${req.pushAccount.id}`:hash(bearerToken(req));
  const bucket=`${action}:${principal}`,now=Date.now(),start=now-now%windowMs;
  await db.transaction(async tx=>{
   await tx.run('INSERT IGNORE INTO push_rate_limits (bucket,window_start,hits) VALUES (?,?,0)',[bucket,start]);
   const row=await tx.get('SELECT window_start,hits FROM push_rate_limits WHERE bucket=? FOR UPDATE',[bucket]);
   const hits=Number(row.window_start)===start?Number(row.hits):0;
   if(hits>=max)throw problem('تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید.',429);
   await tx.run('UPDATE push_rate_limits SET window_start=?,hits=? WHERE bucket=?',[start,hits+1,bucket]);
  });next();
 };
}
export async function registerDevice(store,account,body){
 const deviceId=String(body.deviceId||''),token=String(body.token||''),secret=String(body.deviceSecret||'');
 if(!/^[a-zA-Z0-9:_-]{16,128}$/.test(deviceId)||!/^[a-f0-9]{64}$/.test(secret)||token.length<20||token.length>4096||/\s/.test(token))throw problem('اطلاعات دستگاه معتبر نیست.');
 await store.transaction(async tx=>{
  const sessionTable={customer:['sessions','user_id'],seller:['seller_sessions','seller_id'],courier:['courier_sessions','courier_id']}[account.role];
  if(account.sessionToken&&!await tx.get(`SELECT token FROM ${sessionTable[0]} WHERE token=? AND ${sessionTable[1]}=? FOR UPDATE`,[account.sessionToken,account.id]))throw problem('نشست معتبر نیست؛ دوباره وارد شوید.',401);
  const existing=await tx.get('SELECT device_id,secret_hash FROM push_devices WHERE device_id=? FOR UPDATE',[deviceId]);
  const secretHash=hash(secret);
  if(existing&&existing.secret_hash!==secretHash)throw problem('ثبت دستگاه مجاز نیست.',403);
  const duplicate=await tx.get('SELECT device_id FROM push_devices WHERE token_hash=? FOR UPDATE',[hash(token)]);
  if(duplicate&&duplicate.device_id!==deviceId)throw problem('توکن به دستگاه دیگری متصل است.',409);
  await tx.run('INSERT INTO push_devices (device_id,account_role,account_id,token,token_hash,session_hash,secret_hash,active,updated_at) VALUES (?,?,?,?,?,?,?,1,?) ON DUPLICATE KEY UPDATE account_role=VALUES(account_role),account_id=VALUES(account_id),token=VALUES(token),token_hash=VALUES(token_hash),session_hash=VALUES(session_hash),active=1,updated_at=VALUES(updated_at)',[deviceId,account.role,account.id,token,hash(token),account.sessionHash,secretHash,Date.now()]);
 });return {ok:true};
}
const router=Router();router.use(notificationAuth);
router.post('/devices/register',pushRateLimit('device',60,3600000),async(req,res)=>res.json(await registerDevice(db,req.pushAccount,req.body||{})));
router.post('/devices/unregister',pushRateLimit('device'),async(req,res)=>{
 const id=String(req.body?.deviceId||'');if(!/^[a-zA-Z0-9:_-]{16,128}$/.test(id))throw problem('شناسهٔ دستگاه معتبر نیست.');
 await db.run('UPDATE push_devices SET active=0 WHERE device_id=? AND account_role=? AND account_id=? AND session_hash=?',[id,req.pushAccount.role,req.pushAccount.id,req.pushAccount.sessionHash]);res.json({ok:true});
});
router.use(pushRateLimit('inbox',180));
router.get('/',async(req,res)=>{
 const before=req.query.before?Number(req.query.before):Number.MAX_SAFE_INTEGER;
 if(!Number.isSafeInteger(before)||before<1)throw problem('صفحه معتبر نیست.');
 const rows=await db.all('SELECT i.id,i.read_at,i.created_at,c.title,c.body,c.image_url,c.target_json FROM push_inbox i JOIN push_campaigns c ON c.id=i.campaign_id WHERE i.account_role=? AND i.account_id=? AND i.id<? ORDER BY i.id DESC LIMIT 30',[req.pushAccount.role,req.pushAccount.id,before]);
 res.json({items:rows.map(row=>({id:String(row.id),title:row.title,body:row.body,imageUrl:row.image_url||null,target:parse(row.target_json),readAt:row.read_at?Number(row.read_at):null,createdAt:Number(row.created_at)})),nextBefore:rows.length===30?String(rows.at(-1).id):null});
});
router.get('/unread-count',async(req,res)=>res.json({count:Number((await db.get('SELECT COUNT(*) AS n FROM push_inbox WHERE account_role=? AND account_id=? AND read_at IS NULL',[req.pushAccount.role,req.pushAccount.id])).n)}));
router.post('/read-all',async(req,res)=>{await db.run('UPDATE push_inbox SET read_at=? WHERE account_role=? AND account_id=? AND read_at IS NULL',[Date.now(),req.pushAccount.role,req.pushAccount.id]);res.json({ok:true});});
router.get('/:id',async(req,res)=>{
 if(!/^\d{1,16}$/.test(req.params.id))throw problem('اعلان معتبر نیست.');
 const row=await db.get('SELECT i.id,i.read_at,i.created_at,c.title,c.body,c.image_url,c.target_json FROM push_inbox i JOIN push_campaigns c ON c.id=i.campaign_id WHERE i.id=? AND i.account_role=? AND i.account_id=?',[req.params.id,req.pushAccount.role,req.pushAccount.id]);
 if(!row)throw problem('اعلان یافت نشد.',404);
 res.json({item:{id:String(row.id),title:row.title,body:row.body,imageUrl:row.image_url||null,target:parse(row.target_json),readAt:row.read_at?Number(row.read_at):null,createdAt:Number(row.created_at)}});
});
router.patch('/:id/read',async(req,res)=>{
 if(!/^\d{1,16}$/.test(req.params.id))throw problem('اعلان معتبر نیست.');
 await db.run('UPDATE push_inbox SET read_at=COALESCE(read_at,?) WHERE id=? AND account_role=? AND account_id=?',[Date.now(),req.params.id,req.pushAccount.role,req.pushAccount.id]);res.json({ok:true});
});
export default router;
