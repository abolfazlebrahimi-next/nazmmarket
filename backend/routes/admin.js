import { saleUnits, unitWeight } from '../product-units.js';
import adminNotifications from "./admin-notifications.js";
import { readHomeSections, validateHomeSections } from "../home-sections.js";
import { freeDeliveryBalance } from "../free-deliveries.js";
import { decryptSellerValue } from "../seller-security.js";
import adminSms from "./admin-sms.js";
import {controlOrder} from "../admin-order-control.js";
import {adminPhone,requestAdminChallenge,consumeAdminChallenge,validAdminPassword} from "../admin-mfa.js";
import adminOperations from "./admin-operations.js";
import { Router } from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import { notifyCourier } from "../courier-notifications.js";
import { readDocument, decryptPrivateJSON } from "../private-documents.js";
import multer from "multer";
import { uploadDir } from "../storage-paths.js";
import { db, mapOrder, walletMovement } from "../db.js";
import { bearerToken, loginThrottle, normalizePhone, isValidPhone } from "../auth.js";
import { normalizeImage } from "../images.js";
export const ADMIN_SESSION_TTL_MS = 8 * 3600 * 1000;
const unauthorized = (res, message) =>
  res.status(401).json({ error: { message } });

/* The session is renewed while the admin keeps working, so an expired token is
   never what breaks a dashboard mid-task; after eight idle hours it still dies.
   Login is password-only; phone-change verification is a separate operation. */
export const requireAdmin = async (req, res, next) => {
  const token = bearerToken(req) || "";
  if (!token) return unauthorized(res, "ورود مدیر الزامی است.");
  const row = await db.get(
    "SELECT token, expires_at, mfa_verified FROM admin_sessions WHERE token=?",
    [token],
  );
  if (!row) return unauthorized(res, "ورود مدیر الزامی است.");

  const expiresAt = Date.parse(row.expires_at ?? "");
  if (Number.isFinite(expiresAt) && expiresAt <= Date.now()) {
    try {
      await db.run("DELETE FROM admin_sessions WHERE token=?", [token]);
    } catch {}
    return unauthorized(
      res,
      "نشست مدیریت تمام شده است؛ دوباره وارد شوید.",
    );
  }
  if (Number.isFinite(expiresAt) && expiresAt - Date.now() < ADMIN_SESSION_TTL_MS / 4) {
    try {
      await db.run("UPDATE admin_sessions SET expires_at=? WHERE token=?", [
        new Date(Date.now() + ADMIN_SESSION_TTL_MS).toISOString(),
        token,
      ]);
    } catch {}
  }
  next();
};
const router = Router();
const fail = (res, status, message) =>
  res.status(status).json({ error: { message } });
router.post("/login", loginThrottle, async (req,res)=>{
 if(!validAdminPassword(String(req.body?.username||""),String(req.body?.password||"")))return fail(res,401,"اطلاعات ورود مدیر معتبر نیست یا حساب مدیر پیکربندی نشده است.");
 const token=crypto.randomBytes(32).toString("hex");
 await db.run("INSERT INTO admin_sessions (token,expires_at,mfa_verified) VALUES (?,?,1)",[token,new Date(Date.now()+ADMIN_SESSION_TTL_MS).toISOString()]);
 res.json({token});
});
router.post("/login/otp",loginThrottle,async(req,res)=>{
 const phone=normalizePhone(req.body?.phone||'');
 if(!isValidPhone(phone)||phone!==await adminPhone(db))return fail(res,401,'شماره موبایل مدیر معتبر نیست.');
 try{res.json(await requestAdminChallenge(db,'login'));}catch(e){return fail(res,e.status||503,e.status?e.message:'ارسال کد انجام نشد.');}
});
router.post("/login/verify",loginThrottle,async(req,res)=>{
 const token=await db.transaction(async tx=>{
  const challenge=await consumeAdminChallenge(tx,req.body?.challenge,normalizePhone(req.body?.code||''),'login');
  if(!challenge)return null;
  const token=crypto.randomBytes(32).toString('hex');
  await tx.run('INSERT INTO admin_sessions (token,expires_at,mfa_verified) VALUES (?,?,1)',[token,new Date(Date.now()+ADMIN_SESSION_TTL_MS).toISOString()]);
  return token;
 });
 if(!token)return fail(res,401,'کد تأیید نادرست یا منقضی شده است.');
 res.json({token});
});
router.use(requireAdmin);
router.use("/notifications",adminNotifications);
router.get("/home-sections",async(_req,res)=>res.json({sections:await readHomeSections(db)}));
router.get("/home-sections/products",async(_req,res)=>res.json({products:await db.all("SELECT p.id,p.name,p.category,p.active,p.stock,p.image_url AS imageUrl,p.price,p.old_price AS oldPrice,s.name AS storeName FROM products p JOIN stores s ON s.id=p.store_id WHERE p.seller_id IS NOT NULL ORDER BY p.id DESC")}));
router.put("/home-sections",async(req,res)=>{
 let sections;try{sections=validateHomeSections(req.body?.sections);}catch(e){return fail(res,400,e.message);}
 const ids=[...new Set(sections.flatMap(s=>s.productIds))];
 if(ids.length){const rows=await db.all(`SELECT id FROM products WHERE id IN (${ids.map(()=>'?').join(',')})`,ids);if(rows.length!==ids.length)return fail(res,400,"بعضی کالاها حذف شده‌اند؛ فهرست را تازه کنید.");}
 await db.run("INSERT INTO home_sections_config (id,payload,updated_at) VALUES (1,?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload),updated_at=VALUES(updated_at)",[JSON.stringify(sections),new Date().toISOString()]);res.json({sections});
});
router.get("/security",async(_req,res)=>res.json({phone:await adminPhone(db)}));
router.post("/security/phone/request",loginThrottle,async(req,res)=>{
 if(!validAdminPassword(String(req.body?.username||""),String(req.body?.password||"")))return fail(res,401,"نام کاربری و رمز مدیر معتبر نیست.");
 const phone=normalizePhone(req.body?.phone||"");
 if(!isValidPhone(phone))return fail(res,400,"شماره موبایل معتبر وارد کنید.");
 try{res.json(await requestAdminChallenge(db,"phone_change",bearerToken(req),phone));}catch(e){return fail(res,e.status||503,e.status?e.message:"ارسال کد انجام نشد.");}
});
router.post("/security/phone/confirm",loginThrottle,async(req,res)=>{
 const ok=await db.transaction(async tx=>{
  // Use the same lock order as the request path for safe phone changes.
  await tx.get("SELECT phone FROM admin_security WHERE id=1 FOR UPDATE");
  const challenge=await consumeAdminChallenge(tx,req.body?.challenge,normalizePhone(req.body?.code||""),"phone_change",bearerToken(req));
  if(!challenge)return false;
  await tx.run("UPDATE admin_security SET phone=? WHERE id=1",[challenge.new_phone]);
  await tx.run("DELETE FROM admin_mfa_challenges");
  await tx.run("DELETE FROM admin_sessions");return true;
 });
 if(!ok)return fail(res,401,"کد تغییر شماره نادرست یا منقضی شده است.");
 res.json({ok:true,loginRequired:true});
});
router.use(adminOperations);
router.use(adminSms);
router.post("/logout", async (req, res) => {
  await db.run("DELETE FROM admin_sessions WHERE token=?", [bearerToken(req)]);
  res.json({ ok: true });
});
router.get("/orders", async (req, res) => {
  const page = Math.max(
      1,
      Math.min(1000000, parseInt(String(req.query.page), 10) || 1),
    ),
    size = 30,
    q = String(req.query.q || "")
      .trim()
      .slice(0, 100),
    status = String(req.query.status || "all");
  const where = [],
    values = [];
  if (q) {
    where.push("(id LIKE ? OR store_name LIKE ?)");
    values.push("%" + q + "%", "%" + q + "%");
  }
  if (/^[0-5]$/.test(status)) {
    where.push("status=?");
    values.push(Number(status));
  }
  const clause = where.length ? " WHERE " + where.join(" AND ") : "";
  const total = Number(
    (await db.get("SELECT COUNT(*) n FROM orders" + clause, values)).n,
  );
  res.json({
    rows: (
      await db.all(
        `SELECT * FROM orders${clause} ORDER BY created_at DESC,id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`,
        values,
      )
    ).map(mapOrder),
    total,
    page,
    size,
  });
});
router.get("/users/:id/free-deliveries",async(req,res)=>{
  res.set("Cache-Control","no-store");
  if(!await db.get("SELECT id FROM users WHERE id=?",[req.params.id]))return fail(res,404,"مشتری پیدا نشد.");
  res.json({available:await freeDeliveryBalance(db,req.params.id)});
});
router.post("/users/:id/free-deliveries",async(req,res)=>{
  const quantity=Number(req.body?.quantity),reason=String(req.body?.reason||"").trim(),key=String(req.body?.requestKey||"");
  if(!Number.isInteger(quantity)||quantity<1||quantity>1000||reason.length<3||reason.length>300||!/^[a-f0-9-]{36}$/i.test(key))return fail(res,400,"تعداد ۱ تا ۱۰۰۰، توضیح و شناسهٔ درخواست معتبر الزامی است.");
  const result=await db.transaction(async tx=>{
    const user=await tx.get("SELECT id FROM users WHERE id=? FOR UPDATE",[req.params.id]);
    if(!user)return null;
    const prior=await tx.get("SELECT user_id,quantity,reason FROM free_delivery_grants WHERE request_key=?",[key]);
    if(prior&&(Number(prior.user_id)!==Number(user.id)||Number(prior.quantity)!==quantity||prior.reason!==reason))throw Object.assign(new Error("شناسهٔ درخواست برای عملیات دیگری استفاده شده است."),{status:409});
    if(!prior)await tx.run("INSERT INTO free_delivery_grants (user_id,quantity,reason,request_key,created_at) VALUES (?,?,?,?,?)",[user.id,quantity,reason,key,new Date().toISOString()]);
    return {available:await freeDeliveryBalance(tx,user.id)};
  });
  if(!result)return fail(res,404,"مشتری پیدا نشد.");res.json(result);
});
router.get("/users", async (req, res) => {
  const page = Math.max(
      1,
      Math.min(1000000, parseInt(String(req.query.page), 10) || 1),
    ),
    size = 30,
    q = String(req.query.q || "")
      .trim()
      .slice(0, 100),
    orders = String(req.query.orders || "all"),
    codes = String(req.query.codes || "all"),
    sort = String(req.query.sort || "newest"),
    since = new Date(Date.now() - 30 * 86400000).toISOString();
  const where = q
    ? ["(u.phone LIKE ? OR u.first_name LIKE ? OR u.last_name LIKE ? OR CONCAT_WS(' ', u.first_name, u.last_name) LIKE ?)"]
    : [];
  const values = q ? Array(4).fill("%" + q + "%") : [];
  if (orders === "with") where.push("stat.orders > 0");
  if (orders === "without") where.push("stat.orders = 0");
  if (codes === "used") where.push("codes.code_uses > 0");
  if (codes === "unused") where.push("COALESCE(codes.code_uses, 0) = 0");
  const clause = where.length ? " WHERE " + where.join(" AND ") : "";
  const orderClause =
    sort === "orders"
      ? "ORDER BY stat.orders DESC, u.id DESC"
      : sort === "spend"
        ? "ORDER BY stat.spend DESC, u.id DESC"
        : sort === "codes"
          ? "ORDER BY COALESCE(codes.code_uses, 0) DESC, u.id DESC"
          : sort === "oldest"
            ? "ORDER BY u.id ASC"
            : "ORDER BY u.id DESC";
  // One aggregated sub-select per fact keeps the full customer list readable
  // with names, phone, order count, spend and redeemed codes without an N+1
  // query per row.
  const select = `FROM users u
    LEFT JOIN (
      SELECT user_id, COUNT(*) AS orders,
             COALESCE(SUM(CASE WHEN status=5 THEN total ELSE 0 END),0) AS spend,
             MAX(created_at) AS last_order
      FROM orders GROUP BY user_id
    ) stat ON stat.user_id = u.id
    LEFT JOIN (
      SELECT user_id, COUNT(*) AS code_uses,
             COALESCE(SUM(discount), 0) AS code_discount
      FROM promo_redemptions GROUP BY user_id
    ) codes ON codes.user_id = u.id`;
  const total = Number(
    (await db.get("SELECT COUNT(*) n " + select + clause, values)).n,
  );
  res.json({
    rows: await db.all(
      `SELECT u.id,u.phone,u.first_name,u.last_name,u.created_at,u.wallet,u.last_seen_at,u.last_login_at,
        COALESCE(stat.orders,0) AS orders, COALESCE(stat.spend,0) AS spend,
        stat.last_order AS lastOrder,
        COALESCE(codes.code_uses, 0) AS codeUses,
        COALESCE(codes.code_discount, 0) AS codeDiscount,
        (u.last_seen_at>=? AND EXISTS(SELECT 1 FROM sessions s WHERE s.user_id=u.id)) AS active
       ${select}${clause} ${orderClause} LIMIT ${size} OFFSET ${(page - 1) * size}`,
      [new Date(Date.now()-5*60000).toISOString(), ...values],
    ),
    total,
    page,
    size,
  });
});
router.get('/users/:id/wallet',async(req,res)=>{
 const user=await db.get('SELECT id,wallet FROM users WHERE id=?',[req.params.id]);
 if(!user)return res.status(404).json({error:{message:'کاربر یافت نشد.'}});
 res.json({wallet:Number(user.wallet),tx:await db.all('SELECT * FROM wallet_transactions WHERE user_id=? ORDER BY id DESC LIMIT 50',[user.id])});
});
router.post('/users/:id/wallet',async(req,res)=>{
 const amount=Number(req.body.amount),reason=String(req.body.reason||'').trim(),requestId=String(req.body.requestId||'');
 if(!Number.isSafeInteger(amount)||!amount||Math.abs(amount)>200000000||reason.length<3||reason.length>180||!/^WA-[a-f0-9-]{36}$/.test(requestId))return res.status(400).json({error:{message:'مبلغ معتبر، دلیل و شناسهٔ درخواست لازم است.'}});
 const result=await db.transaction(async tx=>{
  const user=await tx.get('SELECT id,wallet FROM users WHERE id=? FOR UPDATE',[req.params.id]);
  if(!user)throw Object.assign(new Error('کاربر یافت نشد.'),{status:404});
  const previous=await tx.get("SELECT user_id,amount FROM wallet_transactions WHERE order_id=? AND kind='admin_adjustment'",[requestId]);
  if(previous){if(Number(previous.user_id)!==Number(user.id)||Number(previous.amount)!==amount)throw Object.assign(new Error('شناسهٔ درخواست تکراری است.'),{status:409});return {wallet:Number(user.wallet)};}
  if(Number(user.wallet)+amount<0)throw Object.assign(new Error('موجودی کیف پول نمی‌تواند منفی شود.'),{status:409});
  const changed=await walletMovement(tx,{userId:Number(user.id),orderId:requestId,kind:'admin_adjustment',amount,note:`اصلاح توسط مدیر: ${reason}`});
  if(!changed)throw Object.assign(new Error('شناسهٔ درخواست قبلاً استفاده شده است.'),{status:409});
  return {wallet:Number(user.wallet)+amount};
 });res.json(result);
});
router.get("/dashboard", async (_req, res) => {
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const stats = {};
  const queries = {
    users: "SELECT COUNT(*) n FROM users",
    activeUsers:
      "SELECT COUNT(DISTINCT user_id) n FROM sessions WHERE created_at>=?",
    sellers: "SELECT COUNT(*) n FROM seller_accounts",
    activeSellers:
      "SELECT COUNT(*) n FROM seller_accounts a JOIN stores s ON s.seller_id=a.id WHERE a.active=1 AND s.is_active=1",
    stores: "SELECT COUNT(*) n FROM stores WHERE seller_id IS NOT NULL",
    products: "SELECT COUNT(*) n FROM master_products",
    orders: "SELECT COUNT(*) n FROM orders",
    sales: "SELECT COALESCE(SUM(total),0) n FROM orders WHERE status=5",
    dailySales:
      "SELECT COALESCE(SUM(total),0) n FROM orders WHERE status=5 AND LEFT(created_at,10)=?",
    monthlySales:
      "SELECT COALESCE(SUM(total),0) n FROM orders WHERE status=5 AND LEFT(created_at,7)=?",
    discounts: "SELECT COALESCE(SUM(discount),0) n FROM orders WHERE status<>0",
    couriers: "SELECT COUNT(*) n FROM courier_accounts",
    pendingCouriers:
      "SELECT COUNT(*) n FROM courier_accounts WHERE verification_status='pending'",
    approvedCouriers:
      "SELECT COUNT(*) n FROM courier_accounts WHERE verification_status='approved'",
    rejectedCouriers:
      "SELECT COUNT(*) n FROM courier_accounts WHERE verification_status='rejected'",
    correctionCouriers:
      "SELECT COUNT(*) n FROM courier_accounts WHERE verification_status='needs_correction'",
  };
  // Stored dates are UTC; date reports explicitly use UTC for reproducibility.
  for (const [key, sql] of Object.entries(queries))
    stats[key] = Number(
      (
        await db.get(
          sql,
          key === "activeUsers"
            ? [since]
            : key === "dailySales"
              ? [new Date().toISOString().slice(0, 10)]
              : key === "monthlySales"
                ? [new Date().toISOString().slice(0, 7)]
                : [],
        )
      ).n,
    );
  stats.inactiveUsers = stats.users - stats.activeUsers;
  stats.inactiveSellers = stats.sellers - stats.activeSellers;
  for (let status = 0; status <= 5; status++)
    stats["status" + status] = Number(
      (await db.get("SELECT COUNT(*) n FROM orders WHERE status=?", [status]))
        .n,
    );
  const [orders, stores, sellerReport, courierReport, promoStats] =
    await Promise.all([
      db.all("SELECT * FROM orders ORDER BY created_at DESC LIMIT 200"),
      db.all(
        "SELECT id,name,address,is_active FROM stores WHERE seller_id IS NOT NULL ORDER BY id DESC",
      ),
      db.all(
        "SELECT s.id,s.name,COUNT(o.id) AS orders,COALESCE(SUM(CASE WHEN o.status=5 THEN o.total ELSE 0 END),0) AS sales FROM stores s LEFT JOIN orders o ON o.store_id=s.id WHERE s.seller_id IS NOT NULL GROUP BY s.id,s.name",
      ),
      db.all(
        "SELECT c.id,c.full_name,COUNT(d.order_id) AS orders,SUM(CASE WHEN d.completed_at IS NOT NULL THEN 1 ELSE 0 END) AS completed FROM courier_accounts c LEFT JOIN order_deliveries d ON d.courier_id=c.id GROUP BY c.id,c.full_name",
      ),
      db.get(
        "SELECT (SELECT COUNT(*) FROM platform_promos) AS codes," +
          " (SELECT COUNT(*) FROM platform_promos WHERE active=1) AS activeCodes," +
          " (SELECT COUNT(*) FROM promo_redemptions) AS redemptions," +
          " (SELECT COALESCE(SUM(discount),0) FROM promo_redemptions) AS promoSpend," +
          " (SELECT COUNT(DISTINCT user_id) FROM orders) AS customersWithOrders",
      ),
    ]);
  const financial = await db.get(
    "SELECT COALESCE(SUM(platform_commission + customer_vat),0) commission,COALESCE(SUM(first_offer_discount + platform_discount),0) subsidy,COALESCE(SUM(delivery),0) delivery FROM orders WHERE status=5",
  );
  const payout = Number(
    (await db.get("SELECT COALESCE(SUM(amount),0) n FROM courier_ledger")).n,
  );
  const expenses = Number(
    (await db.get("SELECT COALESCE(SUM(amount),0) n FROM platform_expenses")).n,
  );
  stats.netProfit =
    Number(financial.commission) +
    Number(financial.delivery) -
    Number(financial.subsidy) -
    payout -
    expenses;
  stats.courierCosts = payout;
  stats.operatingExpenses = expenses;
  stats.commissionRevenue = Number(financial.commission);
  stats.promoCodes = Number(promoStats?.codes ?? 0);
  stats.activePromoCodes = Number(promoStats?.activeCodes ?? 0);
  stats.promoRedemptions = Number(promoStats?.redemptions ?? 0);
  stats.promoSpend = Number(promoStats?.promoSpend ?? 0);
  stats.customersWithOrders = Number(promoStats?.customersWithOrders ?? 0);
  stats.firstTimeCustomers = stats.users - stats.customersWithOrders;
  res.json({
    stats,
    activeDefinition:
      "کاربر فعال: ورود در ۳۰ روز گذشته؛ فروشنده فعال: حساب و فروشگاه فعال. مبنای گزارش روزانه و ماهانه: UTC؛ فروش مربوط به سفارش تکمیل‌شده است. سود عملیاتی فقط براساس مبالغ و هزینه‌های ثبت‌شده، پیش از مالیات و هزینه‌های ثبت‌نشده است؛ سفارش‌های قدیمی نیازمند تطبیق‌اند. کدهای تخفیف به ازای هر حساب یک‌بار مصرف‌اند و یارانهٔ کد نظرآباد شاپ از کارمزد فروشنده کسر نمی‌شود.",
    orders: orders.map(mapOrder),
    stores,
    sellerReport,
    courierReport,
  });
});
fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (_r, _f, cb) => cb(null, crypto.randomUUID() + ".jpg"),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_r, f, cb) =>
    cb(null, ["image/png", "image/jpeg", "image/webp"].includes(f.mimetype)),
});
const categories = [
  "drinks",
  "dairy",
  "snacks",
  "grocery",
  "fresh",
  "protein",
  "bakery",
  "hygiene",
  "other",
];
/** اعداد فارسی/عربی و ممیز ویرگولی را برای Number آماده می‌کند. */
function faNum(v) {
  return String(v ?? "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[،,]/g, ".");
}
function productInput(b) {
  const p = {
    name: String(b.name || "")
      .trim()
      .slice(0, 180),
    description: String(b.description || "")
      .trim()
      .slice(0, 5000),
    category: b.category,
    unit: String(b.unit || "")
      .trim()
      .slice(0, 120),
    base_price: Number(faNum(b.base_price)),
    weight_kg: Number(faNum(b.weight_kg ?? 0.5)),
    max_discount: Number(faNum(b.max_discount)),
  };
  if (
    !p.name ||
    !saleUnits.includes(p.unit) ||
    !categories.includes(p.category) ||
    !Number.isSafeInteger(p.base_price) ||
    p.base_price < 1 ||
    !Number.isFinite(p.weight_kg) ||
    p.weight_kg <= 0 ||
    p.weight_kg > 200 ||
    !Number.isInteger(p.max_discount) ||
    p.max_discount < 0 ||
    p.max_discount > 90
  )
    return null;
  p.weight_kg = unitWeight(p.unit, p.weight_kg);
  return p;
}
router.get("/products", async (_req, res) =>
  res.json({
    products: await db.all("SELECT * FROM master_products ORDER BY id DESC"),
  }),
);
router.post("/products", upload.single("image"), async (req, res) => {
  const p = productInput(req.body || {});
  if (!p || !req.file) {
    if (req.file) fs.unlinkSync(req.file.path);
    return fail(
      res,
      400,
      "نام، دسته، قیمت پایه، وزن، سقف تخفیف و تصویر معتبر الزامی است.",
    );
  }
  try {
    await normalizeImage(req.file, true);
  } catch {
    fs.unlinkSync(req.file.path);
    return fail(res, 400, "فایل تصویر معتبر نیست.");
  }
  const result = await db.run(
    "INSERT INTO master_products (name,category,unit,image_url,active,description,base_price,weight_kg,max_discount,image_normalized) VALUES (?,?,?,?,1,?,?,?,?,1)",
    [
      p.name,
      p.category,
      p.unit,
      `/api/uploads/${req.file.filename}`,
      p.description,
      p.base_price,
      p.weight_kg,
      p.max_discount,
    ],
  );
  res.status(201).json({ id: result.insertId });
});
router.put("/products/:id", upload.single("image"), async (req, res) => {
  const p = productInput(req.body || {}),
    old = await db.get("SELECT * FROM master_products WHERE id=?", [
      req.params.id,
    ]);
  if (!p || !old) {
    if (req.file) fs.unlinkSync(req.file.path);
    return fail(
      res,
      400,
      "اطلاعات محصول معتبر نیست؛ وزن باید عددی بین ۰٫۰۱ تا ۲۰۰ کیلوگرم، قیمت عدد صحیح مثبت و تخفیف بین ۰ تا ۹۰ باشد.",
    );
  }
  try {
    if (req.file) await normalizeImage(req.file, true);
  } catch {
    fs.unlinkSync(req.file.path);
    return fail(res, 400, "تصویر معتبر نیست.");
  }
  const image = req.file ? `/api/uploads/${req.file.filename}` : old.image_url;
  await db.transaction(async (tx) => {
    await tx.run(
      "UPDATE master_products SET name=?,category=?,unit=?,image_url=?,description=?,base_price=?,weight_kg=?,max_discount=?,image_normalized=1 WHERE id=?",
      [
        p.name,
        p.category,
        p.unit,
        image,
        p.description,
        p.base_price,
        p.weight_kg,
        p.max_discount,
        old.id,
      ],
    );
    await tx.run(
      "UPDATE products SET name=?,category=?,image_url=?,price=CASE WHEN old_price IS NOT NULL AND price < CEIL(old_price*(100-?)/100) THEN CEIL(old_price*(100-?)/100) ELSE price END WHERE master_product_id=?",
      [
        p.name,
        p.category,
        image,
        p.max_discount,
        p.max_discount,
        old.id,
      ],
    );
  });
  res.json({ ok: true });
});
router.patch("/products/:id", async (req, res) => {
  if (typeof req.body.active !== "boolean")
    return fail(res, 400, "وضعیت معتبر نیست.");
  await db.transaction(async (tx) => {
    await tx.run("UPDATE master_products SET active=? WHERE id=?", [
      req.body.active ? 1 : 0,
      req.params.id,
    ]);
    await tx.run("UPDATE products SET active=? WHERE master_product_id=?", [
      req.body.active ? 1 : 0,
      req.params.id,
    ]);
  });
  res.json({ ok: true });
});
router.get("/couriers", async (_req, res) =>
  res.json({
    couriers: await db.all(
      "SELECT id,phone,full_name,active,plate,vehicle_info,motor_photos,verification_status,rejection_reason FROM courier_accounts ORDER BY id DESC",
    ),
  }),
);
router.get("/stores/:id/profile", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const row = await db.get("SELECT a.owner_name,a.phone,a.national_id_enc,a.iban_enc,a.created_at,s.name,s.address FROM stores s JOIN seller_accounts a ON a.id=s.seller_id WHERE s.id=?", [req.params.id]);
  if (!row) return fail(res, 404, "فروشنده پیدا نشد.");
  res.json({profile:{fullName:row.owner_name,phone:row.phone,nationalId:decryptSellerValue(row.national_id_enc),iban:decryptSellerValue(row.iban_enc),storeName:row.name,address:row.address,createdAt:row.created_at}});
});
router.get("/couriers/:id/profile", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const row = await db.get(
    "SELECT c.personal_details,c.phone,c.full_name,c.plate,c.vehicle_info,c.created_at,(SELECT w.iban FROM courier_withdrawals w WHERE w.courier_id=c.id ORDER BY w.id DESC LIMIT 1) AS iban FROM courier_accounts c WHERE c.id=?",
    [req.params.id],
  );
  if (!row) return fail(res, 404, "سفیر پیدا نشد.");
  res.json({
    profile: { ...(row.personal_details ? decryptPrivateJSON(row.personal_details) : {}), fullName: row.full_name, phone: row.phone, iban:row.iban, plate: row.plate, vehicleInfo: row.vehicle_info, createdAt: row.created_at },
  });
});
router.get("/couriers/:id/documents/:kind", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const fields = {
    motor: "motor_photo",
    national: "national_photo",
    license: "license_photo",
    plate: "plate_photo",
    portrait: "portrait_photo",
    vehicleDocument: "vehicle_document_photo",
  };
  if (/^motor-[0-3]$/.test(req.params.kind)) {
    const row = await db.get(
      "SELECT motor_photos FROM courier_accounts WHERE id=?",
      [req.params.id],
    );
    let photos = [];
    try {
      photos = JSON.parse(row?.motor_photos || "[]");
    } catch {}
    const filename = photos[Number(req.params.kind.split("-")[1])];
    if (!filename) return res.sendStatus(404);
    const image = await readDocument(filename);
    res.set({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Type": "image/jpeg",
    });
    return res.send(image);
  }
  const field = fields[req.params.kind];
  if (!field) return res.sendStatus(404);
  const row = await db.get(
    `SELECT ${field} AS file FROM courier_accounts WHERE id=?`,
    [req.params.id],
  );
  if (!row?.file) return res.sendStatus(404);
  const image = await readDocument(row.file);
  res.set({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Type": "image/jpeg",
  });
  res.send(image);
});
router.patch("/couriers/:id/review", async (req, res) => {
  const state = req.body.status,
    reason = String(req.body.reason || "")
      .trim()
      .slice(0, 500);
  if (
    !["approved", "rejected", "needs_correction"].includes(state) ||
    (state !== "approved" && !reason)
  )
    return fail(res, 400, "وضعیت و دلیل بررسی را مشخص کنید.");
  const result = await db.run(
    "UPDATE courier_accounts SET active=?,verification_status=?,rejection_reason=? WHERE id=? AND verification_status='pending' AND (?<>'approved' OR (motor_photo IS NOT NULL AND national_photo IS NOT NULL AND license_photo IS NOT NULL AND plate_photo IS NOT NULL AND personal_details IS NOT NULL AND portrait_photo IS NOT NULL AND vehicle_document_photo IS NOT NULL))",
    [
      state === "approved" ? 1 : 0,
      state,
      state === "approved" ? "" : reason,
      req.params.id,
      state,
    ],
  );
  if (!result.affectedRows)
    return fail(
      res,
      409,
      state === "approved"
        ? "پرونده در انتظار بررسی نیست یا اطلاعات و تصاویر تکمیلی آن ناقص است؛ برای پروندهٔ قدیمی درخواست اصلاح مدارک بدهید."
        : "درخواست در حالت انتظار بررسی نیست.",
    );
  await notifyCourier(db, req.params.id, {
    key: "kyc:" + Date.now(),
    kind: "kyc",
    title: "وضعیت مدارک تغییر کرد",
    body:
      state === "approved"
        ? "مدارک شما تأیید شد. می‌توانید آنلاین شوید."
        : reason,
    target: "verify",
  });
  res.json({ ok: true });
});
router.patch("/stores/:id", async (req, res) => {
  if (typeof req.body.active !== "boolean") return res.sendStatus(400);
  await db.run("UPDATE stores SET is_active=? WHERE id=?", [
    req.body.active ? 1 : 0,
    req.params.id,
  ]);
  res.json({ ok: true });
});
router.get("/orders/:id/control",async(req,res)=>{
 const order=await db.get("SELECT * FROM orders WHERE id=?",[req.params.id]);
 if(!order)return fail(res,404,"سفارش پیدا نشد.");
 res.json({order:mapOrder(order),delivery:await db.get("SELECT courier_id,trip_status FROM order_deliveries WHERE order_id=?",[order.id]),couriers:await db.all("SELECT c.id,c.full_name FROM courier_accounts c WHERE c.active=1 AND c.verification_status='approved' AND NOT EXISTS (SELECT 1 FROM order_deliveries d WHERE d.courier_id=c.id AND d.completed_at IS NULL AND d.trip_status NOT IN ('cancelled','failed')) ORDER BY c.full_name LIMIT 300"),audit:await db.all("SELECT action,reason,from_status,to_status,created_at FROM admin_order_actions WHERE order_id=? ORDER BY id DESC LIMIT 100",[order.id])});
});
router.post("/orders/:id/control",async(req,res)=>{
 try{res.json(await db.transaction(tx=>controlOrder(tx,String(req.params.id),req.body||{},bearerToken(req))));}
 catch(e){if(e.status)return fail(res,e.status,e.message);if(e.code==='ER_DUP_ENTRY'||e.code==='ER_LOCK_DEADLOCK'||e.code==='ER_LOCK_WAIT_TIMEOUT')return fail(res,409,"اطلاعات سفارش هم‌زمان تغییر کرده؛ جزئیات را تازه کنید.");throw e;}
});
router.post("/orders/:id/reset-delivery-code", async (req,res)=>{
 try{res.json(await db.transaction(tx=>controlOrder(tx,String(req.params.id),{...req.body,action:"reset_code",expectedStatus:4},bearerToken(req))));}
 catch(e){if(e.status)return fail(res,e.status,e.message);throw e;}
});
router.get("/orders/:id/events", async (req, res) =>
  res.json({
    events: await db.all(
      `SELECT e.*,CASE e.actor_role WHEN 'customer' THEN (SELECT CONCAT(first_name,' ',last_name) FROM users WHERE id=e.actor_id) WHEN 'seller' THEN (SELECT owner_name FROM seller_accounts WHERE id=e.actor_id) WHEN 'courier' THEN (SELECT full_name FROM courier_accounts WHERE id=e.actor_id) WHEN 'admin' THEN 'مدیریت' END AS actor_name FROM order_events e WHERE e.order_id=? ORDER BY e.id`,
      [req.params.id],
    ),
  }),
);
export default router;
