import {walletContribution} from "../wallet-funding.js";
import {reconcileTopup} from "../wallet-topups.js";
import {activityStart} from "../activity-fees.js";
import {commissionBreakdown} from "../../shared/commission.mjs";
import { Router } from "express";
import { db, mapOrder, walletMovement } from "../db.js";
import { requireAuth } from "../auth.js";
import { recordOrderEvent } from "../order-workflow.js";
import { notifySellerOrder } from "../seller-order-sms.js";
import {
  paymentConfig,
  paymentRequest,
  checkoutUrl,
  validatePayment,
  validWebhook,
} from "../bezanbecard.js";
const router = Router();
const fail = (res, status, message) =>
  res.status(status).json({ error: { message } });
export async function reconcilePayment(attempt) {
  const { live } = paymentConfig();
  const p = await paymentRequest(
    `/payments/${encodeURIComponent(attempt.provider_id)}`,
  );
  validatePayment(p, attempt, live);
  const result = await db.transaction(async (tx) => {
    const o = await tx.get("SELECT * FROM orders WHERE id=? FOR UPDATE", [
      attempt.order_id,
    ]);
    const a = await tx.get(
      "SELECT * FROM online_payments WHERE order_id=? FOR UPDATE",
      [attempt.order_id],
    );
    if (
      !o ||
      !a ||
      a.provider_id !== p.id ||
      o.payment !== "online" ||
      (Number(o.total)-await walletContribution(tx,o.id)) * 10 !== Number(a.amount_rial)
    )
      throw Object.assign(new Error("سفارش پرداخت معتبر نیست."), {
        status: 409,
      });
    await tx.run(
      "UPDATE online_payments SET provider_status=?,updated_at=? WHERE order_id=?",
      [String(p.status).slice(0, 40), new Date().toISOString(), o.id],
    );
    if (p.status !== "succeeded" || a.settled_at)
      return { order: o, activated: false };
    if (Number(o.status) === -1 && o.payment_status === "unpaid") {
      const now = new Date().toISOString();
      const owner=await tx.get("SELECT seller_id FROM stores WHERE id=?",[o.store_id]);
      if(owner?.seller_id){
        const start=await activityStart(tx,"seller",owner.seller_id);
        const fee=commissionBreakdown(Math.max(0,Number(o.subtotal)-Number(o.seller_discount||0)),start);
        await tx.run("UPDATE orders SET platform_commission=?,seller_commission_rate=?,seller_net_amount=? WHERE id=?",[fee.amount,fee.rate,fee.net-Number((typeof o.fare_details === "string" ? JSON.parse(o.fare_details) : o.fare_details)?.sellerShipping || 0),o.id]);
      }
      await tx.run(
        "UPDATE orders SET status=1,payment_status='paid',reassign_started_at=? WHERE id=?",
        [now, o.id],
      );
      await recordOrderEvent(tx, o.id, 1, "payment", null);
      await tx.run("UPDATE online_payments SET settled_at=? WHERE order_id=?", [
        now,
        o.id,
      ]);
      const store = await tx.get("SELECT seller_id FROM stores WHERE id=?", [
        o.store_id,
      ]);
      return {
        order: { ...o, status: 1, payment_status: "paid" },
        activated: true,
        sellerId: store?.seller_id,
      };
    }
    if (Number(o.status) === 0 && o.payment_status === "unpaid") {
      await walletMovement(tx, {
        userId: Number(o.user_id),
        orderId: o.id,
        kind: "late_payment_refund",
        amount: Number(a.amount_rial)/10,
        note: "اعتبار پرداخت آنلاین پس از لغو سفارش",
      });
      await tx.run("UPDATE orders SET payment_status='refunded' WHERE id=?", [
        o.id,
      ]);
      await tx.run("UPDATE online_payments SET settled_at=? WHERE order_id=?", [
        new Date().toISOString(),
        o.id,
      ]);
      return { order: { ...o, payment_status: "refunded" }, activated: false };
    }
    throw Object.assign(new Error("پرداخت نیازمند بررسی پشتیبانی است."), {
      status: 409,
    });
  });
  if (result.activated && result.sellerId)
    await notifySellerOrder(db, result.sellerId, result.order);
  return { order: mapOrder(result.order), paymentStatus: p.status };
}
export async function bezanWebhook(req, res) {
  if (
    !validWebhook(
      req.body,
      req.headers["bezanbecard-signature"],
      process.env.BEZANBECARD_WEBHOOK_SECRET,
    )
  )
    return fail(res, 400, "امضای وب‌هوک معتبر نیست.");
  let event;
  try {
    event = JSON.parse(req.body.toString("utf8"));
  } catch {
    return fail(res, 400, "رویداد معتبر نیست.");
  }
  const id = event?.data?.object?.id;
  if (
    !String(event.type || "").startsWith("payment.") ||
    !/^pay_[A-Za-z0-9]+$/.test(id || "")
  )
    return res.json({ received: true });
  const attempt = await db.get(
    "SELECT * FROM online_payments WHERE provider_id=?",
    [id],
  );
  if (!attempt) {
    const topup=await db.get('SELECT * FROM wallet_topups WHERE provider_id=?',[id]);
    if(topup)await reconcileTopup(topup);
    return res.json({received:true});
  }
  // Never fulfil from event data or URL status. Re-read the authoritative resource.
  await reconcilePayment(attempt);
  res.json({ received: true });
}
router.get("/payments/config", (_req, res) => {
  try {
    paymentConfig();
    res.json({ onlineEnabled: true });
  } catch {
    res.json({ onlineEnabled: false });
  }
});
router.post("/orders/:id/payment", requireAuth, async (req, res) => {
  const id = String(req.params.id),
    config = paymentConfig();
  const attempt = await db.transaction(async (tx) => {
    const o = await tx.get(
      "SELECT * FROM orders WHERE id=? AND user_id=? FOR UPDATE",
      [id, req.user.id],
    );
    if (
      !o ||
      o.payment !== "online" ||
      Number(o.status) !== -1 ||
      o.payment_status !== "unpaid"
    )
      return null;
    const existing = await tx.get(
      "SELECT * FROM online_payments WHERE order_id=? FOR UPDATE",
      [id],
    );
    if (existing) return existing;
    const amount = (Number(o.total)-await walletContribution(tx,o.id)) * 10;
    if (!Number.isSafeInteger(amount) || amount < 10000 || amount > 2000000000)
      throw Object.assign(new Error("مبلغ سفارش خارج از بازهٔ پرداخت است."), {
        status: 400,
      });
    const returnUrl = `${config.origin}/?payment_order=${encodeURIComponent(id)}`;
    await tx.run(
      "INSERT INTO online_payments (order_id,amount_rial,return_url,created_at,updated_at) VALUES (?,?,?,?,?)",
      [
        id,
        amount,
        returnUrl,
        new Date().toISOString(),
        new Date().toISOString(),
      ],
    );
    return { order_id: id, amount_rial: amount, return_url: returnUrl };
  });
  if (!attempt) return fail(res, 409, "این سفارش در انتظار پرداخت نیست.");
  if(!attempt.provider_id && attempt.created_at && Date.now()-Date.parse(attempt.created_at)>23*60*60*1000)
    return fail(res,409,"مهلت ساخت پرداخت گذشته است؛ سفارش را لغو کنید و سفارش جدید بسازید.");
  if (attempt.checkout_url)
    return res.json({ checkoutUrl: checkoutUrl(attempt.checkout_url) });
  const p = await paymentRequest(
    "/payments",
    {
      amount: Number(attempt.amount_rial),
      reference: id,
      return_url: attempt.return_url,
      expires_in: 1800,
      allow_partial: false,
    },
    `naz-order-${id}`,
  );
  validatePayment(p, { ...attempt, provider_id: p?.id }, config.live);
  const url = checkoutUrl(p.checkout_url);
  // Persist before returning the URL. Concurrent retries use the same provider idempotency key.
  await db.transaction(async (tx) => {
    await tx.get("SELECT id FROM orders WHERE id=? FOR UPDATE", [id]);
    await tx.run(
      "UPDATE online_payments SET provider_id=?,checkout_url=?,provider_status=?,updated_at=? WHERE order_id=? AND (provider_id IS NULL OR provider_id=?)",
      [
        p.id,
        url,
        String(p.status).slice(0, 40),
        new Date().toISOString(),
        id,
        p.id,
      ],
    );
  });
  res.json({ checkoutUrl: url });
});
router.post("/orders/:id/payment/verify", requireAuth, async (req, res) => {
  const o = await db.get("SELECT id FROM orders WHERE id=? AND user_id=?", [
    req.params.id,
    req.user.id,
  ]);
  if (!o) return fail(res, 404, "سفارش پیدا نشد.");
  const attempt = await db.get(
    "SELECT * FROM online_payments WHERE order_id=?",
    [o.id],
  );
  if (!attempt?.provider_id)
    return fail(
      res,
      409,
      "پرداخت هنوز ساخته نشده؛ دوباره ادامهٔ پرداخت را بزنید.",
    );
  res.json(await reconcilePayment(attempt));
});
export default router;
