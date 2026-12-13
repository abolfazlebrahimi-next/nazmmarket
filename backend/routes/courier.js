import {consumePanelSignup} from "../panel-signup.js";
import { commissionRate } from "../../shared/commission.mjs";
import courierOperations from "./courier-operations.js";
import { distanceKm, validPoint } from "../delivery.js";
import { validateCourierProfile } from "../courier-profile.js";
import { notifyCourier } from "../courier-notifications.js";
import courierTrips from "./courier-trips.js";
import { Router } from "express";
import crypto from "node:crypto";
import { db, mapOrder } from "../db.js";
import {
  bearerToken,
  hashPassword,
  loginThrottle,
  normalizePhone,
  verifyPassword,
} from "../auth.js";

import multer from "multer";
import fs from "node:fs";
import {
  privateDir,
  documentKey,
  secureDocument,
  encryptPrivateJSON,
} from "../private-documents.js";
const router = Router();
fs.mkdirSync(privateDir, { recursive: true, mode: 0o700 });
const documents = multer({
  storage: multer.diskStorage({
    destination: privateDir,
    filename: (_r, _f, cb) => cb(null, crypto.randomUUID() + ".jpg"),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 9 },
  fileFilter: (_r, f, cb) =>
    cb(null, ["image/jpeg", "image/png", "image/webp"].includes(f.mimetype)),
}).fields([
  { name: "motor", maxCount: 4 },
  { name: "national", maxCount: 1 },
  { name: "license", maxCount: 1 },
  { name: "platePhoto", maxCount: 1 },
  { name: "portrait", maxCount: 1 },
  { name: "vehicleDocument", maxCount: 1 },
]);
const fail = (res, status, code, message) =>
  res.status(status).json({ error: { code, message } });
const shapeCourier = (row) => ({
  id: Number(row.id),
  createdAt: row.created_at,
  firstActivityAt: row.first_activity_at,
  fullName: row.full_name,
  phone: row.phone,
  vehicle: row.vehicle,
  active: Boolean(row.active),
  online: Boolean(row.online),
  lat: row.lat == null ? null : Number(row.lat),
  lng: row.lng == null ? null : Number(row.lng),
  verificationStatus: row.verification_status,
  rejectionReason: row.rejection_reason,
  hasPortrait: !!row.portrait_photo,
});

async function requireCourier(req, res, next) {
  try {
    const token = bearerToken(req);
    if (!token)
      return fail(
        res,
        401,
        "courier_unauthorized",
        "برای ادامه وارد پنل سفیر شوید.",
      );
    const row = await db.get(
      `SELECT a.*
      FROM courier_sessions s JOIN courier_accounts a ON a.id=s.courier_id WHERE s.token=?`,
      [token],
    );
    if (!row)
      return fail(
        res,
        401,
        "courier_unauthorized",
        "نشست سفیر معتبر یا فعال نیست.",
      );
    req.courier = shapeCourier(row);
    req.courierToken = token;
    next();
  } catch (error) {
    next(error);
  }
}

router.post("/auth/register", async (req, res) => {
  const phone = normalizePhone(req.body?.phone),
    password = String(req.body?.password ?? "");
  const fullName = String(req.body?.fullName ?? "")
    .trim()
    .slice(0, 120);
  const vehicle = String(req.body?.vehicle ?? "motorcycle");
  if (
    !/^09\d{9}$/.test(phone) ||
    password.length < 10 ||
    !fullName ||
    vehicle !== "motorcycle"
  )
    return fail(
      res,
      400,
      "invalid_registration",
      "نام، شماره موبایل معتبر، رمز حداقل ۱۰ نویسه و وسیلهٔ موتورسیکلت الزامی است.",
    );
  try {
    const result = await db.transaction(async tx=>{
      if(!await consumePanelSignup(tx,req.body?.signupToken,phone,"courier"))throw Object.assign(new Error("مهلت تکمیل ثبت‌نام گذشته است؛ دوباره با رمز عبور یا کد وارد شوید."),{status:401});
      const inserted = await tx.run(
      "INSERT INTO courier_accounts (phone, password_hash, full_name, vehicle, active, created_at) VALUES (?, ?, ?, 'motorcycle', 0, ?)",
      [phone, hashPassword(password), fullName, new Date().toISOString()],
    );
      const token=crypto.randomBytes(32).toString("hex");
      await tx.run("INSERT INTO courier_sessions (token,courier_id,created_at) VALUES (?,?,?)",[token,inserted.insertId,new Date().toISOString()]);
      return {insertId:inserted.insertId,token};
    });
    return res.status(201).json({
      token:result.token,
      courier:shapeCourier(await db.get("SELECT * FROM courier_accounts WHERE id=?",[result.insertId])),
      pendingApproval: true,
      message: "درخواست ثبت شد و پس از بررسی مدارک توسط مدیریت فعال می‌شود.",
      courierId: Number(result.insertId),
    });
  } catch (error) {
    if(error.status)return fail(res,error.status,"signup_verification_required",error.message);
    if (error?.code === "ER_DUP_ENTRY")
      return fail(
        res,
        409,
        "phone_taken",
        "با این شماره قبلاً درخواست سفیر ثبت شده است.",
      );
    throw error;
  }
});

router.post("/auth/login", loginThrottle, async (req, res) => {
  const phone = normalizePhone(req.body?.phone),
    password = String(req.body?.password ?? "");
  if (!/^09\d{9}$/.test(phone) || !password)
    return fail(
      res,
      400,
      "invalid_credentials",
      "شماره موبایل و رمز عبور را وارد کنید.",
    );
  const account = await db.get("SELECT * FROM courier_accounts WHERE phone=?", [
    phone,
  ]);
  if (!account || !verifyPassword(password, account.password_hash))
    return fail(
      res,
      401,
      "invalid_credentials",
      "شماره موبایل یا رمز عبور سفیر نادرست است.",
    );

  const token = crypto.randomBytes(32).toString("hex");
  await db.run(
    "INSERT INTO courier_sessions (token, courier_id, created_at) VALUES (?, ?, ?)",
    [token, account.id, new Date().toISOString()],
  );
  res.json({ token, courier: shapeCourier(account) });
});

router.use(requireCourier);
router.post("/auth/logout", async (req, res) => {
  await db.run("DELETE FROM courier_sessions WHERE token=?", [
    req.courierToken,
  ]);
  res.json({ ok: true });
});
router.get("/auth/me", (req, res) => res.json({ courier: req.courier }));

router.use(courierOperations);
router.post(
  "/verification",
  (req, res, next) => {
    try {
      documentKey();
      next();
    } catch (e) {
      return fail(res, 503, "security_configuration", e.message);
    }
  },
  async (req, res, next) => {
    if (
      await db.get(
        "SELECT order_id FROM order_deliveries WHERE courier_id=? AND completed_at IS NULL AND trip_status NOT IN ('cancelled','failed') LIMIT 1",
        [req.courier.id],
      )
    )
      return fail(
        res,
        409,
        "active_trip",
        "تا پایان سفر فعال امکان تغییر مدارک وجود ندارد.",
      );
    next();
  },
  documents,
  async (req, res) => {
    const files = Object.values(req.files || {}).flat();
    const clean = () =>
      files.forEach((f) => fs.promises.unlink(f.path).catch(() => {}));
    if (
      !req.files?.motor?.[0] ||
      !req.files?.national?.[0] ||
      !req.files?.license?.[0] ||
      !req.files?.platePhoto?.[0] ||
      !req.files?.portrait?.[0] ||
      !req.files?.vehicleDocument?.[0] ||
      !String(req.body.vehicleInfo || "").trim() ||
      !String(req.body.plate || "").trim()
    ) {
      clean();
      return fail(
        res,
        400,
        "required_documents",
        "پلاک، تصویر موتور، کارت ملی و گواهینامه الزامی است.",
      );
    }
    try {
      const personal = validateCourierProfile(req.body);
      // Decode/encrypt one image at a time: nine large photographs in parallel
      // can exhaust memory and kill the process during verification upload.
      for (const file of files) await secureDocument(file);
      const result = await db.transaction(async (tx) => {
        await tx.get("SELECT id FROM courier_accounts WHERE id=? FOR UPDATE", [
          req.courier.id,
        ]);
        if (
          await tx.get(
            "SELECT order_id FROM order_deliveries WHERE courier_id=? AND completed_at IS NULL AND trip_status NOT IN ('cancelled','failed') LIMIT 1",
            [req.courier.id],
          )
        )
          throw Object.assign(
            new Error("تا پایان سفر فعال امکان تغییر مدارک نیست."),
            { status: 409, code: "active_trip" },
          );
        return tx.run(
          "UPDATE courier_accounts SET plate=?,motor_photo=?,national_photo=?,license_photo=?,plate_photo=?,vehicle_info=?,motor_photos=?,personal_details=?,portrait_photo=?,vehicle_document_photo=?,verification_status='pending',active=0,online=0,rejection_reason='' WHERE id=? AND verification_status IN ('unsubmitted','rejected','needs_correction','approved')",
          [
            String(req.body.plate).trim().slice(0, 40),
            req.files.motor[0].filename,
            req.files.national[0].filename,
            req.files.license[0].filename,
            req.files.platePhoto[0].filename,
            String(req.body.vehicleInfo).trim().slice(0, 255),
            JSON.stringify(req.files.motor.map((f) => f.filename)),
            encryptPrivateJSON(personal),
            req.files.portrait[0].filename,
            req.files.vehicleDocument[0].filename,
            req.courier.id,
          ],
        );
      });
      if (!result.affectedRows) {
        clean();
        return fail(
          res,
          409,
          "already_submitted",
          "مدارک در حال بررسی یا تأیید شده‌اند.",
        );
      }
      res.json({
        courier: shapeCourier(
          await db.get("SELECT * FROM courier_accounts WHERE id=?", [
            req.courier.id,
          ]),
        ),
      });
    } catch (e) {
      clean();
      if (!e.code)
        return fail(res, 400, "invalid_image", "مدرک باید تصویر معتبر باشد.");
      throw e;
    }
  },
);
router.use((req, res, next) => {
  if (!req.courier.active || req.courier.verificationStatus !== "approved")
    return fail(
      res,
      403,
      "verification_required",
      "مدرک شما در انتظار تأیید شدن است؛ پس از تأیید مدیریت می‌توانید فعالیت را شروع کنید.",
    );
  next();
});

router.use(courierTrips);
router.get("/orders", async (req, res) => {
  const c = await db.get("SELECT * FROM courier_accounts WHERE id=?", [
    req.courier.id,
  ]);
  // بدون موقعیت هم می‌توان آنلاین بود و سفارش دید؛ اگر موقعیت هست باید تازه باشد.
  const located = validPoint(c.lat, c.lng);
  const fresh =
    c.online &&
    (!located ||
      (c.location_updated_at &&
        Date.now() - new Date(c.location_updated_at).getTime() <
          15 * 60 * 1000));
  const rows = await db.all(
    `SELECT o.*,s.address AS store_address,s.area AS store_area,s.lat AS store_lat,s.lng AS store_lng,d.courier_id,d.claimed_at,d.completed_at,d.trip_status,d.arrived_at,d.picked_up_at,u.phone AS customer_phone,sa.phone AS store_phone,
      EXISTS (SELECT 1 FROM courier_declined_orders declined WHERE declined.order_id COLLATE utf8mb4_unicode_ci=o.id COLLATE utf8mb4_unicode_ci AND declined.courier_id=?) AS declined_by_me
     FROM orders o JOIN stores s ON s.id=o.store_id JOIN users u ON u.id=o.user_id LEFT JOIN seller_accounts sa ON sa.id=s.seller_id LEFT JOIN order_deliveries d ON d.order_id=o.id
     WHERE (o.status=3 AND o.delivery_mode='courier' AND o.dispatch_paused=0 AND (o.address_city='' OR o.address_city='نظرآباد') AND COALESCE(o.dispatch_started_at,o.created_at)>? AND d.order_id IS NULL) OR (d.courier_id=? AND o.status IN (3,4,5))
     ORDER BY o.created_at DESC LIMIT 500`,
    [
      req.courier.id,
      new Date(Date.now() - 15 * 60000).toISOString(),
      req.courier.id,
    ],
  );
  let orders = rows
    .map((r) => {
      const mine = Number(r.courier_id) === req.courier.id;
      const distance = distanceKm(c, { lat: r.store_lat, lng: r.store_lng });
      return {
        ...mapOrder(r),
        pickupKm: distance === null ? null : Math.round(distance * 100) / 100,
        tripStatus: r.trip_status,
        arrivedAt: r.arrived_at,
        pickedUpAt: r.picked_up_at,
        storePhone: mine ? r.store_phone : "",
        grossFare: Number(r.courier_fee ?? r.delivery),
        commission: Math.round(
          (Number(r.courier_fee ?? r.delivery) *
            (mine ? Number(r.courier_commission_rate || 0) : commissionRate(req.courier.firstActivityAt))) /
            100,
        ),
        netEarnings:
          Number(r.courier_fee ?? r.delivery) -
          Math.round(
            (Number(r.courier_fee ?? r.delivery) *
              (mine ? Number(r.courier_commission_rate || 0) : commissionRate(req.courier.firstActivityAt))) /
              100,
          ),
        courierFee: Number(
          r.courier_fee ?? Math.max(50000, Math.min(80000, Number(r.delivery))),
        ),
        fareDetails:
          typeof r.fare_details === "string"
            ? JSON.parse(r.fare_details)
            : r.fare_details,
        storeAddress: r.store_address,
        storeLat: r.store_lat,
        storeLng: r.store_lng,
        storeArea: r.store_area,
        addressText: mine ? r.address_text : r.address_title,
        customerPhone: mine ? r.customer_phone : "",
        destinationLat: mine ? r.destination_lat : null,
        destinationLng: mine ? r.destination_lng : null,
        claimedByMe: mine,
        declinedByMe: Boolean(r.declined_by_me),
        claimedAt: r.claimed_at,
        completedAt: r.completed_at,
      };
    })
    // به کیلومتر/تازگی موقعیت دقت نمی‌شود؛ همهٔ سفارش‌های در جست‌وجو برای سفیر آنلاین می‌آیند.
    .sort(
      (a, b) =>
        Number(b.claimedByMe) - Number(a.claimedByMe) ||
        (a.pickupKm ?? 999) - (b.pickupKm ?? 999),
    );
  const busy = orders.some((o) => o.claimedByMe && o.status !== 5);
  if (busy) orders = orders.filter((o) => o.claimedByMe);
  else {
    const permitted = [];
    for (const o of orders) {
      if (o.claimedByMe) {
        permitted.push(o);
        continue;
      }
      if (o.declinedByMe) {
        await db.run(
          "INSERT INTO courier_offers (courier_id,order_id,expires_at,state) VALUES (?,?,?,'declined') ON DUPLICATE KEY UPDATE state='declined',expires_at=VALUES(expires_at)",
          [req.courier.id, o.id, "9999-12-31T23:59:59.999Z"],
        );
        permitted.push({ ...o, offerExpiresAt: null });
        continue;
      }
      await db.run(
        "INSERT INTO courier_offers (courier_id,order_id,expires_at) VALUES (?,?,?) ON DUPLICATE KEY UPDATE state='pending',expires_at=VALUES(expires_at)",
        [req.courier.id, o.id, "9999-12-31T23:59:59.999Z"],
      );
      const offer = await db.get(
        "SELECT state,expires_at FROM courier_offers WHERE courier_id=? AND order_id=?",
        [req.courier.id, o.id],
      );
      if (offer.state === "pending") {
        permitted.push({ ...o, offerExpiresAt: null });
        await notifyCourier(db, req.courier.id, {
          key: "offer:" + o.id,
          kind: "offer",
          title: "پیشنهاد سفارش جدید",
          body: `سفارش ${o.id} آمادهٔ پذیرش است؛ تا زمان پذیرش یا رد در فهرست می‌ماند.`,
          target: "orders",
        });
      }
    }
    orders = permitted;
  }
  res.json({
    orders,
    online: Boolean(c.online),
    locationFresh: Boolean(fresh),
    dispatchStatus: busy
      ? "active_trip"
      : !c.online
        ? "offline"
        : orders.some((o) => !o.claimedByMe)
          ? "offers_available"
          : "no_nearby_ready",
  });
});

router.post("/orders/:id/decline", async (req, res) => {
  const c = await db.get("SELECT * FROM courier_accounts WHERE id=?", [
    req.courier.id,
  ]);
  const order = await db.get(
    "SELECT o.id,s.lat,s.lng FROM orders o JOIN stores s ON s.id=o.store_id WHERE o.id=? AND o.status=3 AND o.delivery_mode='courier' AND o.dispatch_paused=0 AND COALESCE(o.dispatch_started_at,o.created_at)>? AND NOT EXISTS (SELECT 1 FROM order_deliveries d WHERE d.order_id=o.id)",
    [req.params.id, new Date(Date.now() - 15 * 60000).toISOString()],
  );
  // رد کردن پیشنهاد نباید به موقعیت/فاصله/کلید فعالیت وابسته باشد.
  if (!order)
    return fail(
      res,
      409,
      "order_unavailable",
      "این پیشنهاد دیگر در دسترس نیست.",
    );
  await db.run(
    "INSERT INTO courier_declined_orders (courier_id,order_id,created_at) VALUES (?,?,?) ON DUPLICATE KEY UPDATE created_at=VALUES(created_at)",
    [req.courier.id, req.params.id, new Date().toISOString()],
  );
  await db.run(
    "UPDATE courier_offers SET state='declined' WHERE courier_id=? AND order_id=?",
    [req.courier.id, req.params.id],
  );
  res.json({ ok: true });
});

export default router;
