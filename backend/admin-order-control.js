import {sellerDeliveryFee} from "./seller-delivery-fee.js";
import { courierLedgerAmount } from "./delivery-collection.js";
import {activityStart} from "./activity-fees.js";
import { addressInServiceArea } from "./service-area.js";
import crypto from "node:crypto";
import { recordOrderEvent } from "./order-workflow.js";
import { walletMovement } from "./db.js";
import { releasePromo } from "./promos.js";
import { commissionRate } from "../shared/commission.mjs";
import { createDeliveryCode } from "./trip-security.js";
import { notifyCourier } from "./courier-notifications.js";
const conflict = (message) => {
  throw Object.assign(new Error(message), { status: 409 });
};
export async function controlOrder(tx, id, input, session) {
  const reason = String(input.reason || "")
    .trim()
    .slice(0, 500);
  if (reason.length < 5)
    throw Object.assign(new Error("دلیل مداخله را حداقل در ۵ نویسه بنویسید."), {
      status: 400,
    });
  const action = input.action,
    now = new Date().toISOString();
  const o = await tx.get("SELECT * FROM orders WHERE id=? FOR UPDATE", [id]);
  if (!o) throw Object.assign(new Error("سفارش پیدا نشد."), { status: 404 });
  const from = Number(o.status);
  if(from===-1&&input.action!=="cancel")conflict("سفارش منتظر پرداخت مشتری است؛ قبل از تأیید سرویس، آماده‌سازی مجاز نیست.");
  if (!Number.isInteger(input.expectedStatus) || input.expectedStatus !== from)
    conflict("وضعیت سفارش تغییر کرده؛ جزئیات را دوباره دریافت کنید.");
  if ([0, 5].includes(from))
    conflict("سفارش نهایی شده است؛ تغییر وضعیت و پرداخت دوباره مجاز نیست.");
  if (
    ["assign", "ship", "seller_delivery"].includes(action) &&
    !addressInServiceArea({ lat: o.destination_lat, lng: o.destination_lng })
  )
    conflict("آدرس خارج از محدودهٔ مجاز ارسال است.");
  const d = await tx.get(
    "SELECT * FROM order_deliveries WHERE order_id=? FOR UPDATE",
    [id],
  );
  let to = from;
  if (action === "prepare" || action === "ready") {
    to = action === "prepare" ? 2 : 3;
    if (from !== to - 1) conflict("مراحل آماده‌سازی را به‌ترتیب ثبت کنید.");
    await tx.run(
      "UPDATE orders SET status=?,dispatch_paused=0,dispatch_started_at=CASE WHEN ?=3 THEN ? ELSE dispatch_started_at END WHERE id=?",
      [to, to, now, id],
    );
  } else if (action === "assign") {
    if (from !== 3 || o.delivery_mode !== "courier")
      conflict("تخصیص سفیر فقط برای سفارش آمادهٔ ارسال با پیک مجاز است.");
    const courierId = Number(input.courierId);
    if (!Number.isSafeInteger(courierId) || courierId <= 0)
      conflict("سفیر معتبر انتخاب کنید.");
    const c = await tx.get(
      "SELECT * FROM courier_accounts WHERE id=? FOR UPDATE",
      [courierId],
    );
    if (!c?.active || c.verification_status !== "approved")
      conflict("سفیر فعال و تأییدشده نیست.");
    if (
      await tx.get(
        "SELECT order_id FROM order_deliveries WHERE courier_id=? AND order_id<>? AND completed_at IS NULL AND trip_status NOT IN ('cancelled','failed') LIMIT 1 FOR UPDATE",
        [courierId, id],
      )
    )
      conflict("سفیر سفر فعال دیگری دارد.");
    if (d && Number(d.courier_id) === courierId && !d.completed_at)
      conflict("این سفیر قبلاً تخصیص یافته است.");
    await tx.run(
      "INSERT INTO order_deliveries (order_id,courier_id,claimed_at,trip_status) VALUES (?,?,?,'accepted') ON DUPLICATE KEY UPDATE courier_id=VALUES(courier_id),claimed_at=VALUES(claimed_at),trip_status='accepted',completed_at=NULL,arrived_at=NULL,picked_up_at=NULL,delivery_otp=NULL,otp_attempts=0,otp_expires_at=NULL",
      [id, courierId, now],
    );
    await tx.run(
      "UPDATE orders SET courier_commission_rate=?,dispatch_paused=0,dispatch_started_at=? WHERE id=?",
      [commissionRate(await activityStart(tx,"courier",c.id)), now, id],
    );
    await tx.run(
      "UPDATE courier_offers SET state='cancelled' WHERE order_id=?",
      [id],
    );
    if (d)
      await notifyCourier(tx, d.courier_id, {
        key: `admin-reassign:${id}:${now}`,
        kind: "order",
        title: "تغییر تخصیص سفر",
        body: "مدیریت سفر را به سفیر دیگری واگذار کرد.",
        target: "orders",
      });
    await notifyCourier(tx, courierId, {
      key: `admin-assign:${id}:${now}`,
      kind: "order",
      title: "سفر توسط مدیریت تخصیص یافت",
      body: `سفارش ${id} را در سفرهای فعال بررسی کنید.`,
      target: "active",
    });
  } else if (action === "unassign") {
    if (
      from !== 3 ||
      !d ||
      d.completed_at ||
      !["accepted", "arrived"].includes(d.trip_status)
    )
      conflict("آزادسازی فقط پیش از دریافت بسته توسط سفیر مجاز است.");
    await tx.run("DELETE FROM order_deliveries WHERE order_id=?", [id]);
    await tx.run(
      "UPDATE orders SET dispatch_paused=1,courier_commission_rate=0 WHERE id=?",
      [id],
    );
    await tx.run(
      "UPDATE courier_offers SET state='cancelled' WHERE order_id=?",
      [id],
    );
    await notifyCourier(tx, d.courier_id, {
      key: `admin-unassign:${id}:${now}`,
      kind: "order",
      title: "تخصیص سفر لغو شد",
      body: `سفارش ${id} توسط مدیریت از سفرهای شما خارج شد.`,
      target: "orders",
    });
  } else if (action === "pause" || action === "resume") {
    if (from !== 3 || (d && !d.completed_at))
      conflict("توقف جست‌وجو فقط پیش از تخصیص سفیر مجاز است.");
    await tx.run(
      "UPDATE orders SET dispatch_paused=?,dispatch_started_at=? WHERE id=?",
      [action === "pause" ? 1 : 0, now, id],
    );
  } else if (action === "seller_delivery") {
    if (from !== 3 || o.delivery_mode === "pickup" || (d && !d.completed_at))
      conflict("برای تغییر ارسال، سفارش باید آماده و بدون سفیر فعال باشد.");
    to = 4;
    await tx.run(
      "UPDATE orders SET delivery_mode='seller',status=4,dispatch_paused=1 WHERE id=?",
      [id],
    );
    await tx.run(
      "UPDATE courier_offers SET state='cancelled' WHERE order_id=?",
      [id],
    );
  } else if (action === "ship") {
    if (
      from !== 3 ||
      o.delivery_mode !== "courier" ||
      !d ||
      d.completed_at ||
      !["accepted", "arrived"].includes(d.trip_status)
    )
      conflict("برای ثبت دریافت بسته، سفیر تخصیص‌یافته لازم است.");
    const otp = createDeliveryCode();
    to = 4;
    await tx.run("UPDATE orders SET status=4 WHERE id=?", [id]);
    await tx.run(
      "UPDATE order_deliveries SET trip_status='in_transit',arrived_at=COALESCE(arrived_at,?),picked_up_at=?,delivery_otp=?,otp_attempts=0,otp_expires_at=? WHERE order_id=?",
      [
        now,
        now,
        otp.encrypted,
        new Date(Date.now() + 86400000).toISOString(),
        id,
      ],
    );
  } else if (action === "reset_code") {
    if (
      from !== 4 ||
      o.delivery_mode !== "courier" ||
      !d ||
      d.completed_at ||
      d.trip_status !== "in_transit"
    )
      conflict("سفر در مرحلهٔ تحویل نیست.");
    const otp = createDeliveryCode();
    await tx.run(
      "UPDATE order_deliveries SET delivery_otp=?,otp_attempts=0,otp_expires_at=? WHERE order_id=?",
      [otp.encrypted, new Date(Date.now() + 86400000).toISOString(), id],
    );
  } else if (action === "complete") {
    if (from !== 4 && !(from === 3 && o.delivery_mode === "pickup"))
      conflict(
        "اتمام فقط پس از ثبت ارسال، یا تحویل حضوری سفارش آماده، مجاز است.",
      );
    if (input.confirmDelivered !== true)
      conflict("تحویل واقعی بسته به مشتری را تأیید کنید.");
    if (o.delivery_mode === "courier") {
      if (!d || d.completed_at || d.trip_status !== "in_transit")
        conflict("سفر معتبر در حال ارسال پیدا نشد.");
      const gross = Number(o.courier_fee ?? o.delivery),
        fee = Math.round(
          (gross * Number(o.courier_commission_rate || 0)) / 100,
        );
      if (
        !Number.isSafeInteger(gross) ||
        gross < 0 ||
        !Number.isSafeInteger(fee) ||
        fee < 0 ||
        fee > gross
      )
        conflict("مبالغ سفر معتبر نیست؛ ابتدا بررسی مالی لازم است.");
      await tx.run(
        "INSERT INTO courier_ledger (courier_id,order_id,amount,gross_amount,commission_amount,created_at) VALUES (?,?,?,?,?,?)",
        [d.courier_id, id, courierLedgerAmount(o, gross, fee), gross, fee, now],
      );
      await tx.run(
        "UPDATE order_deliveries SET trip_status='completed',completed_at=?,delivery_otp=NULL WHERE order_id=?",
        [now, id],
      );
      await tx.run(
        "INSERT IGNORE INTO courier_trip_events (order_id,courier_id,stage,created_at) VALUES (?,?,'completed',?)",
        [id, d.courier_id, now],
      );
      await notifyCourier(tx, d.courier_id, {
        key: `delivery:${id}`,
        kind: "finance",
        title: "تحویل توسط مدیر ثبت شد",
        body: `درآمد خالص سفارش ${id} به کیف پول اضافه شد.`,
        target: "wallet",
      });
    } else if (o.delivery_mode === "seller") {
      const store = await tx.get("SELECT seller_id FROM stores WHERE id=?", [
        o.store_id,
      ]);
      if (!store?.seller_id) conflict("فروشندهٔ سفارش پیدا نشد.");
      const fee = sellerDeliveryFee(o);
      if (!Number.isSafeInteger(fee) || fee < 0) conflict("کرایه معتبر نیست.");
      if (fee > 0)
        await tx.run(
          "INSERT INTO seller_ledger (seller_id,order_id,kind,amount,created_at) VALUES (?,?,'delivery_fee',?,?)",
          [store.seller_id, id, fee, now],
        );
    } else if (o.delivery_mode !== "pickup") conflict("روش تحویل معتبر نیست.");
    to = 5;
    await tx.run("UPDATE orders SET status=5,dispatch_paused=1 WHERE id=?", [
      id,
    ]);
  } else if (action === "cancel") {
    if (from === 4 && input.confirmReturned !== true)
      conflict(
        "برای لغو حین ارسال، تعیین تکلیف و بازگشت واقعی بسته را تأیید کنید.",
      );
    const items = typeof o.items === "string" ? JSON.parse(o.items) : o.items;
    if (input.restock === true || from === -1) {
      for (const item of items)
        await tx.run("UPDATE products SET stock=stock+? WHERE id=?", [
          Number(item.qty),
          Number(item.id),
        ]);
    }
    await releasePromo(tx, id);
    if(from===-1)await tx.run("DELETE FROM first_offer_redemptions WHERE order_id=?",[id]);
    if (o.payment_status === "paid") {
      await walletMovement(tx, {
        userId: Number(o.user_id),
        orderId: id,
        kind: "cancel_refund",
        amount: Number(o.total),
        note: "بازگشت مبلغ سفارش لغوشده توسط مدیر",
      });
      await tx.run("UPDATE orders SET payment_status='refunded' WHERE id=?", [
        id,
      ]);
    }
    to = 0;
    await tx.run(
      "UPDATE orders SET status=0,dispatch_paused=1,rejected_by='admin',reject_reason=? WHERE id=?",
      [reason, id],
    );
    if (d && !d.completed_at) {
      await tx.run(
        "UPDATE order_deliveries SET trip_status='cancelled',completed_at=?,delivery_otp=NULL WHERE order_id=?",
        [now, id],
      );
      await notifyCourier(tx, d.courier_id, {
        key: `admin-cancel:${id}`,
        kind: "order",
        title: "سفر توسط مدیریت لغو شد",
        body: `سفارش ${id} لغو شده است.`,
        target: "orders",
      });
    }
  } else
    throw Object.assign(new Error("عملیات مدیریتی معتبر نیست."), {
      status: 400,
    });
  if (to !== from) await recordOrderEvent(tx, id, to, "admin", null);
  if ([0, 4, 5].includes(to))
    await tx.run(
      "UPDATE courier_offers SET state='cancelled' WHERE order_id=?",
      [id],
    );
  await tx.run(
    "INSERT INTO admin_order_actions (order_id,action,reason,from_status,to_status,session_hash,details,created_at) VALUES (?,?,?,?,?,?,?,?)",
    [
      id,
      action,
      reason,
      from,
      to,
      crypto.createHash("sha256").update(session).digest("hex"),
      JSON.stringify({
        previousCourierId: d?.courier_id || null,
        courierId: input.courierId || null,
        restock: input.restock === true,
        confirmDelivered: input.confirmDelivered === true,
        confirmReturned: input.confirmReturned === true,
      }),
      now,
    ],
  );
  return { ok: true, status: to };
}
