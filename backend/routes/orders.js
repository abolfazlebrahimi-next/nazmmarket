import { saleUnit, unitWeight } from '../product-units.js';
import {splitOrderPayment,refundUnpaidWallet} from "../wallet-funding.js";
import {ensureSellerDeliveryProof} from "../seller-delivery-proof.js";
import { freeDeliveryBalance, reserveFreeDelivery } from "../free-deliveries.js";
import { sellerShippingDiscount } from "../shipping-promotion.js";
import {checkoutBenefits} from "../checkout-benefits.js";
import {activityStart} from "../activity-fees.js";
import {paymentConfig} from "../bezanbecard.js";
import { commissionBreakdown } from "../../shared/commission.mjs";
import { deliveryQuote, platformSettings } from "../delivery.js";
import { notifySellerOrder } from "../seller-order-sms.js";
import { readDeliveryCode } from "../trip-security.js";
import { firstOffer } from "../product-rules.js";
import { recordOrderEvent } from "../order-workflow.js";
import { serviceCity, addressInServiceArea } from "../service-area.js";
import { Router } from "express";
import crypto from "node:crypto";
import { db, mapOrder, walletMovement } from "../db.js";
import {
  CUSTOMER_REASSIGN_AFTER_MS,
  reassignUnconfirmedOrder,
} from "../reassign.js";
import { requireAuth } from "../auth.js";
import {
  alreadyRedeemed,
  consumePromo,
  findPromo,
  promoDiscount,
  promoExhausted,
  releasePromo,
} from "../promos.js";
const router = Router();
/* requireAuth is attached per route, not to the whole router: mounted at
   "/api", a router-wide guard answers 401 for any path this file does not
   know, which hides a genuinely missing route behind a fake login error. */
const orderTime = () =>
  new Date().toLocaleTimeString("fa-IR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Tehran",
  });
const error = (status, code, message) =>
  Object.assign(new Error(message), { status, code });
router.get("/orders", requireAuth, async (req, res) => {
  const rows = await db.all(
    "SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC",
    [req.user.id],
  );
  res.json({ orders: rows.map(mapOrder) });
});
router.get("/orders/:id/delivery-code", requireAuth, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const sellerProof=await db.transaction(async tx=>{
    const order=await tx.get("SELECT id,delivery_mode FROM orders WHERE id=? AND user_id=? AND status=4 FOR UPDATE",[req.params.id,req.user.id]);
    if(order?.delivery_mode!=='seller')return null;
    return ensureSellerDeliveryProof(tx,order.id);
  });
  if(sellerProof)return res.json({code:readDeliveryCode(sellerProof.code_encrypted),expiresAt:sellerProof.expires_at});
  const row = await db.get(
    "SELECT d.delivery_otp,d.otp_expires_at FROM orders o JOIN order_deliveries d ON d.order_id=o.id WHERE o.id=? AND o.user_id=? AND o.status=4",
    [req.params.id, req.user.id],
  );
  if (!row?.delivery_otp)
    return res
      .status(404)
      .json({ error: { message: "کد تحویل برای این سفارش در دسترس نیست." } });
  res.json({
    code: readDeliveryCode(row.delivery_otp),
    expiresAt: row.otp_expires_at,
  });
});
router.get("/orders/:id/events", requireAuth, async (req, res) => {
  const order = await db.get("SELECT id FROM orders WHERE id=? AND user_id=?", [
    req.params.id,
    req.user.id,
  ]);
  if (!order) return res.sendStatus(404);
  res.json({
    events: await db.all(
      "SELECT status,actor_role,created_at FROM order_events WHERE order_id=? ORDER BY id",
      [order.id],
    ),
  });
});
router.get("/orders/:id", requireAuth, async (req, res) => {
  const row = await db.get(
    "SELECT * FROM orders WHERE id = ? AND user_id = ?",
    [req.params.id, req.user.id],
  );
  if (!row)
    return res
      .status(404)
      .json({ error: { code: "not_found", message: "سفارش پیدا نشد." } });
  res.json({ order: mapOrder(row) });
});
router.post("/delivery/quote", requireAuth, async (req, res) => {
  const store = await db.get(
    "SELECT * FROM stores WHERE id=? AND is_active=1",
    [Number(req.body.storeId) || 0],
  );
  if (!store)
    return res
      .status(400)
      .json({ error: { message: "فروشگاه معتبر انتخاب کنید." } });
  const address = await db.get(
    "SELECT * FROM addresses WHERE id=? AND user_id=?",
    [Number(req.body.addressId) || 0, req.user.id],
  );
  if (!addressInServiceArea(address))
    return res.status(422).json({ error: { code: "out_of_zone", message: "نشانی خارج از محدوده است؛ موقعیت معتبر روی نقشه انتخاب کنید." } });
  let weightKg = 0;
  for (const [id, qty] of Object.entries(req.body.items || {})) {
    const p = await db.get(
      "SELECT p.unit,m.weight_kg FROM products p JOIN master_products m ON m.id=p.master_product_id WHERE p.id=? AND p.store_id=?",
      [Number(id) || 0, store.id],
    );
    if (p)
      weightKg +=
        unitWeight(p.unit,p.weight_kg) * Math.max(0, Math.min(99, Number(qty) || 0));
  }
  const settings = await platformSettings(db);
  const previous=await db.get("SELECT id FROM orders WHERE user_id=? AND status<>0 LIMIT 1",[req.user.id]);
  const quote=deliveryQuote({
      from: store,
      to: address,
      weightKg,
      weather: settings.weather,
    });
  const freeCredits=await freeDeliveryBalance(db,req.user.id);
  res.json({quote:{...quote,fee:previous && freeCredits===0 ? quote.fee : 0,freeDeliveryCredits:freeCredits,firstPurchaseFree:!previous}});
});
router.post("/orders", requireAuth, async (req, res) => {
  try {
    const body = req.body ?? {},
      storeId = Number(body.storeId);
    const storeRow = Number.isInteger(storeId)
      ? await db.get(
          "SELECT * FROM stores WHERE id = ? AND seller_id IS NOT NULL AND is_active=1",
          [storeId],
        )
      : null;
    if (!storeRow)
      return res.status(400).json({
        error: {
          code: "store_required",
          message: "فروشگاه فعال و واقعی انتخاب نشده است.",
        },
      });
    const requested = Object.entries(body.items ?? {})
      .map(([id, qty]) => [Number(id), Math.floor(Number(qty))])
      .filter(
        ([id, qty]) =>
          Number.isInteger(id) && id > 0 && Number.isInteger(qty) && qty > 0,
      );
    if (!requested.length)
      return res
        .status(400)
        .json({ error: { code: "empty_cart", message: "سبد خرید خالی است." } });
    const items = [];
    for (const [productId, qty] of requested) {
      if (qty > 99)
        return res.status(400).json({
          error: {
            code: "quantity_too_large",
            message: "تعداد یک کالا نمی‌تواند بیشتر از ۹۹ باشد.",
          },
        });
      const product = await db.get(
        "SELECT products.*, (SELECT weight_kg FROM master_products m WHERE m.id=products.master_product_id) AS weight_kg FROM products WHERE id=? AND store_id=? AND seller_id=? AND active=1 AND master_product_id IN (SELECT id FROM master_products WHERE active=1)",
        [productId, storeId, storeRow.seller_id],
      );
      if (!product)
        return res.status(400).json({
          error: {
            code: "product_unavailable",
            message: "یکی از کالاها دیگر در این فروشگاه موجود نیست.",
          },
        });
      if (Number(product.stock) < qty)
        return res.status(409).json({
          error: {
            code: "out_of_stock",
            message: `موجودی «${product.name}» کافی نیست.`,
          },
        });
      items.push({
        id: Number(product.id),
        masterId: Number(product.master_product_id),
        name: product.name,
        category: product.category,
        qty,
        unit: saleUnit(product.unit),
        weightKg: unitWeight(product.unit,product.weight_kg),
        price: Number(product.price),
      });
    }
    const subtotal = items.reduce(
      (sum, item) => sum + item.price * item.qty,
      0,
    );
    if (!Number.isSafeInteger(subtotal))
      return res.status(400).json({
        error: {
          code: "basket_too_large",
          message: "مبلغ سبد خرید معتبر نیست.",
        },
      });
    if (subtotal < Number(storeRow.min_basket ?? 0))
      return res.status(400).json({
        error: {
          code: "minimum_basket",
          message: `حداقل مبلغ سفارش این فروشگاه ${Number(storeRow.min_basket).toLocaleString("fa-IR")} تومان است.`,
        },
      });
    const promoCode = body.promoCode
      ? String(body.promoCode).trim().toUpperCase()
      : null;
    const promo = promoCode
      ? await findPromo(db, {
          code: promoCode,
          userId: req.user.id,
          storeId,
        })
      : null;
    if (promoCode && !promo)
      return res.status(400).json({
        error: { code: "invalid_promo", message: "کد تخفیف معتبر نیست." },
      });
    if (promo && promoExhausted(promo))
      return res.status(409).json({
        error: {
          code: "promo_exhausted",
          message: "ظرفیت این کد تخفیف تکمیل شده است.",
        },
      });
    if (promo && (await alreadyRedeemed(db, promo, req.user.id)))
      return res.status(409).json({
        error: {
          code: "promo_used",
          message: "این کد تخفیف یک‌بارمصرف است و قبلاً استفاده شده.",
        },
      });
    if (promo && subtotal < Number(promo.min_subtotal))
      return res.status(400).json({
        error: {
          code: "minimum_not_met",
          message: "مبلغ سبد خرید به حداقل استفاده از کد تخفیف نرسیده است.",
        },
      });
    const codeDiscount = promo ? promoDiscount(promo, subtotal) : 0;
    const sellerDiscount = promo?.scope === "store" ? codeDiscount : 0;
    const platformDiscount = promo?.scope === "platform" ? codeDiscount : 0;
    const firstOrderProductId =
      body.firstOrderProductId == null
        ? null
        : Number(body.firstOrderProductId);
    // «دریافت حضوری» یا «ارسال با پیک»؛ در حالت حضوری، نشانی تحویل همان
    // فروشگاه است و هزینه‌ای برای ارسال گرفته نمی‌شود.
    const deliveryMode = body.deliveryMode === "pickup" ? "pickup" : "courier";
    const addressId = Number(body.addressId);
    const addressRow = Number.isInteger(addressId)
      ? await db.get("SELECT * FROM addresses WHERE id=? AND user_id=?", [
          addressId,
          req.user.id,
        ])
      : null;
    const addressTitle =
      deliveryMode === "pickup"
        ? "دریافت حضوری"
        : String(
            body.addressTitle ?? addressRow?.title ?? "آدرس انتخابی",
          ).slice(0, 60);
    const addressText =
      deliveryMode === "pickup"
        ? String(storeRow.address || storeRow.area || "فروشگاه").slice(0, 240)
        : addressRow
          ? `${addressRow.address}، ${addressRow.detail}`
          : String(body.addressText ?? "").slice(0, 240);
    if (deliveryMode !== "pickup" && !addressText.trim())
      return res.status(400).json({
        error: {
          code: "address_required",
          message: "نشانی تحویل سفارش لازم است.",
        },
      });
    // Only the approved polygon is accepted, regardless of the typed city name.
    const addressCity = deliveryMode === "pickup" ? "" : serviceCity(addressRow?.lat, addressRow?.lng) || "";
    if (deliveryMode !== "pickup" && !addressInServiceArea(addressRow))
      return res.status(422).json({
        error: {
          code: "out_of_zone",
          message: "این نقطه خارج از محدودهٔ پوشش نظرآباد است؛ آدرس را تغییر دهید.",
        },
      });
    if(body.payment && !["online","wallet"].includes(body.payment))return res.status(400).json({error:{code:"invalid_payment_method",message:"فقط پرداخت آنلاین یا کیف پول مجاز است."}});
    if((body.payment ?? "online") === "online"){
      try{paymentConfig();}catch{return res.status(503).json({error:{code:"payment_gateway_unavailable",message:"پرداخت بزن‌به‌کارت هنوز در تنظیمات سرور فعال نشده است."}});}
    }
    let payment = body.payment === "wallet" ? "wallet" : "online",
      id = `NM-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const createdAt = new Date().toISOString(),
      slot = deliveryMode === "pickup" ? "دریافت حضوری" : "ارسال فوری";
    const row = await db.transaction(async (tx) => {
      // Serialize simultaneous first orders for this account so the one-time offer cannot be redeemed twice.
      const account = await tx.get(
        "SELECT id, wallet, created_at FROM users WHERE id=? FOR UPDATE",
        [req.user.id],
      );
      const liveStore = await tx.get(
        "SELECT id FROM stores WHERE id=? AND is_active=1 FOR UPDATE",
        [storeId],
      );
      if (!liveStore)
        throw error(409, "store_unavailable", "فروشگاه دیگر فعال نیست.");
      // Deterministic lock order prevents overselling across different sellers of a central product.
      for (const item of [...items].sort((a, b) => a.masterId - b.masterId)) {
        const master = await tx.get(
          "SELECT id,active FROM master_products WHERE id=? FOR UPDATE",
          [item.masterId],
        );
        if (!master?.active)
          throw error(409, "out_of_stock", "کالا توسط مدیریت غیرفعال شده است.");
        const live = await tx.get(
          "SELECT price,category,active,stock,unit FROM products WHERE id=? FOR UPDATE",
          [item.id],
        );
        if (
          !live?.active ||
          Number(live.stock) < item.qty ||
          Number(live.price) !== item.price ||
          saleUnit(live.unit) !== item.unit ||
          live.category !== item.category
        )
          throw error(
            409,
            "price_changed",
            "اطلاعات کالا تغییر کرده؛ سبد را به‌روز کنید.",
          );
      }
      const priorOrder = await tx.get(
        "SELECT id FROM orders WHERE user_id=? AND status<>0 LIMIT 1",
        [req.user.id],
      );
      const redeemed = await tx.get(
        "SELECT user_id FROM first_offer_redemptions WHERE user_id=?",
        [req.user.id],
      );
      // پیشنهاد «خرید اول» از پیکربندیِ فروشگاهِ همین سفارش می‌آید: فروشنده
      // چند کالا با درصد تخفیف و حداقل مبلغ سبد معرفی کرده و مشتری فقط یک
      // واحد از یکی از آن‌ها را تخفیف می‌گیرد.
      const offerRow = firstOrderProductId
        ? await tx.get(
            `SELECT COALESCE(f.percent,o.percent) AS percent, o.min_basket FROM store_first_offers o
               JOIN store_first_offer_products f ON f.offer_id=o.id
              WHERE o.store_id=? AND o.active=1 AND f.product_id=?`,
            [storeId, firstOrderProductId],
          )
        : null;
      const firstOrderDiscount = firstOffer(
        items,
        firstOrderProductId,
        Boolean(priorOrder || redeemed),
        offerRow
          ? {
              percent: Number(offerRow.percent),
              minBasket: Number(offerRow.min_basket),
            }
          : null,
      );
      const discount = Math.min(
        subtotal,
        sellerDiscount + platformDiscount + firstOrderDiscount,
      );
      const settings = await platformSettings(tx);
      const quote =
        deliveryMode === "pickup"
          ? { fee: 0, mode: "pickup" }
          : deliveryQuote({
              from: storeRow,
              to: addressRow,
              weightKg: items.reduce(
                (sum, item) => sum + item.weightKg * item.qty,
                0,
              ),
              weather: settings.weather,
            });
      let {delivery,customerFee}=checkoutBenefits({goods:Math.max(0,subtotal-discount),quotedDelivery:quote.fee,hasPriorOrder:Boolean(priorOrder),registeredAt:account?.created_at});
      const sellerShipping = sellerShippingDiscount(storeRow, subtotal-discount, delivery, deliveryMode);
      if(sellerShipping>0) delivery=0;
      quote.sellerShipping = sellerShipping;
      const giftedShipping=deliveryMode === "courier" && delivery>0 && await freeDeliveryBalance(tx,req.user.id)>0 ? delivery : 0;
      if(giftedShipping>0) delivery=0;
      quote.giftedShipping=giftedShipping;
      const sellerStart = payment === "wallet" ? await activityStart(tx,"seller",storeRow.seller_id) : null;
      // Platform-funded promotions do not reduce the seller's entitlement.
      let sellerFee = commissionBreakdown(Math.max(0, subtotal - sellerDiscount), sellerStart);
      const payDeliveryAtDoor = deliveryMode === "courier" && body.deliveryPayment === "door" && delivery > 0;
      quote.deliveryPayment = payDeliveryAtDoor ? "door" : "prepaid";
      quote.collectAtDoor = payDeliveryAtDoor ? delivery : 0;
      const prepaidDelivery = payDeliveryAtDoor ? 0 : delivery;
      const total = Math.max(0, subtotal - discount + prepaidDelivery + customerFee.amount);
      const split=payment==='online'?splitOrderPayment(total,account?.wallet,body.useWallet===true):{contribution:0,remaining:0};
      if(payment==='online'&&split.remaining===0){payment='wallet';sellerFee=commissionBreakdown(Math.max(0,subtotal-sellerDiscount),await activityStart(tx,'seller',storeRow.seller_id));}
      quote.walletContribution=payment==='wallet'?total:split.contribution;
      if(payment==='online'&&(!Number.isSafeInteger(split.remaining*10)||split.remaining*10<10000||split.remaining*10>2000000000))throw error(400,'invalid_payment_amount','مبلغ باقی‌مانده خارج از بازهٔ پرداخت است.');
      // Wallet payment settles the order up-front: the balance is debited in
      // this same transaction (the account row is already locked above) and the
      // order is marked paid. If the store later cancels, the money is credited
      // back to the wallet and stays there until the customer spends it.
      if (payment === "wallet") {
        if (Number(account?.wallet ?? 0) < total)
          throw error(
            409,
            "insufficient_wallet",
            "موجودی کیف پول برای پرداخت این سفارش کافی نیست.",
          );
        await walletMovement(tx, {
          userId: req.user.id,
          orderId: id,
          kind: "order_payment",
          amount: -total,
          note: `پرداخت سفارش ${id} از کیف پول`,
        });
      }
      if(payment==='online'&&split.contribution>0)await walletMovement(tx,{userId:req.user.id,orderId:id,kind:'mixed_payment',amount:-split.contribution,note:`سهم کیف پول سفارش ${id}`});
      for (const item of items) {
        const changed = await tx.run(
          "UPDATE products SET stock=stock-? WHERE id=? AND seller_id=? AND stock>=?",
          [item.qty, item.id, storeRow.seller_id, item.qty],
        );
        if (!changed.affectedRows)
          throw error(409, "out_of_stock", "موجودی فروشنده تغییر کرده است.");
      }
      await tx.run(
        `INSERT INTO orders (id, user_id, store_id, store_name, items, subtotal, discount, delivery, total,
          address_title, address_text, address_city, slot, payment, payment_status, promo_code, status, time, created_at,
          reassign_started_at, reassign_count, reassign_history, delivery_mode)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        [
          id,
          req.user.id,
          storeId,
          storeRow.name,
          JSON.stringify(items),
          subtotal,
          discount,
          prepaidDelivery,
          total,
          addressTitle,
          addressText,
          addressCity,
          slot,
          payment,
          payment === "wallet" ? "paid" : "unpaid",
          promoCode,
          payment === "online" ? -1 : 1,
          orderTime(),
          createdAt,
          createdAt,
          JSON.stringify([
            { storeId, storeName: storeRow.name, at: createdAt, by: "customer" },
          ]),
          deliveryMode,
        ],
      );
      await tx.run(
        "UPDATE orders SET destination_lat=?,destination_lng=?,fare_details=?,courier_fee=?,courier_commission_rate=?,platform_commission=?,first_offer_discount=?,seller_discount=?,platform_discount=?,customer_vat=?,customer_commission_rate=?,seller_commission_rate=?,seller_net_amount=? WHERE id=?",
        [
          deliveryMode === "pickup"
            ? storeRow.lat ?? null
            : addressRow?.lat ?? null,
          deliveryMode === "pickup"
            ? storeRow.lng ?? null
            : addressRow?.lng ?? null,
          JSON.stringify(quote),
          Number(quote.fee || 0),
          0, // The actual courier rate is fixed when that courier claims the trip.
          sellerFee.amount,
          firstOrderDiscount,
          sellerDiscount,
          platformDiscount,
          customerFee.amount,
          customerFee.rate,
          sellerFee.rate,
          sellerFee.net - sellerShipping,
          id,
        ],
      );
      if(giftedShipping>0) await reserveFreeDelivery(tx,req.user.id,id);
      await recordOrderEvent(tx, id, payment === "online" ? -1 : 1, "customer", req.user.id);
      if (promo)
        await consumePromo(tx, {
          promo,
          userId: req.user.id,
          orderId: id,
          discount: codeDiscount,
          createdAt,
        });
      if (firstOrderDiscount > 0)
        await tx.run(
          "INSERT INTO first_offer_redemptions (user_id,order_id,product_id,discount,created_at) VALUES (?,?,?,?,?)",
          [req.user.id, id, firstOrderProductId, firstOrderDiscount, createdAt],
        );
      await tx.run(
        `INSERT INTO carts (user_id, store_id, items, updated_at) VALUES (?, NULL, '{}', ?)
        ON DUPLICATE KEY UPDATE store_id=NULL, items='{}', updated_at=VALUES(updated_at)`,
        [req.user.id, createdAt],
      );
      return tx.get("SELECT * FROM orders WHERE id=?", [id]);
    });
    if(payment!=="online")await notifySellerOrder(db, storeRow.seller_id, row);
    res.status(201).json({ order: mapOrder(row) });
  } catch (err) {
    if (err?.code === "ER_DUP_ENTRY" && promoCode)
      return res.status(409).json({
        error: {
          code: "promo_used",
          message: "این کد تخفیف هم‌زمان روی این حساب استفاده شده است.",
        },
      });
    if (err.status)
      return res
        .status(err.status)
        .json({ error: { code: err.code, message: err.message } });
    throw err;
  }
});
/* تغییر فروشگاه توسط مشتری: بیست دقیقه پس از ثبت سفارش، تا وقتی فروشگاه
   تایید نکرده، مشتری می‌تواند سفارش را به فروشگاه دیگری با همان کالاها بسپارد. */
router.patch("/orders/:id/reassign", requireAuth, async (req, res) => {
  const row = await db.get("SELECT * FROM orders WHERE id=? AND user_id=?", [
    req.params.id,
    req.user.id,
  ]);
  if (!row)
    return res
      .status(404)
      .json({ error: { code: "not_found", message: "سفارش پیدا نشد." } });
  if (Number(row.status) !== 1)
    return res.status(409).json({
      error: {
        code: "not_reassignable",
        message: "این سفارش دیگر قابل تغییر فروشگاه نیست.",
      },
    });
  const age = Date.now() - Date.parse(row.created_at);
  if (Number.isFinite(age) && age < CUSTOMER_REASSIGN_AFTER_MS)
    return res.status(409).json({
      error: {
        code: "too_early",
        message:
          "تغییر فروشگاه از بیست دقیقه پس از ثبت سفارش ممکن است؛ فروشگاه هنوز فرصت تایید دارد.",
      },
    });
  try {
    const moved = await reassignUnconfirmedOrder(row, "customer");
    if (!moved)
      return res.status(409).json({
        error: {
          code: "no_other_store",
          message:
            "فعلا فروشگاه دیگری با همین کالاها آماده تحویل نیست؛ کمی بعد دوباره تلاش کنید.",
        },
      });
    const fresh = await db.get("SELECT * FROM orders WHERE id=?", [row.id]);
    res.json({ order: mapOrder(fresh) });
  } catch (err) {
    if (err?.code === "reassign_stock_race")
      return res.status(409).json({
        error: {
          code: "no_other_store",
          message: "موجودی فروشگاه مقصد تغییر کرد؛ کمی بعد دوباره تلاش کنید.",
        },
      });
    throw err;
  }
});
router.patch("/orders/:id/cancel", requireAuth, async (req, res) => {
  let row = await db.get("SELECT * FROM orders WHERE id=? AND user_id=?", [
    req.params.id,
    req.user.id,
  ]);
  if (!row)
    return res
      .status(404)
      .json({ error: { code: "not_found", message: "سفارش پیدا نشد." } });
  if (![1,-1].includes(Number(row.status)))
    return res.status(409).json({
      error: {
        code: "not_cancelable",
        message: "این سفارش دیگر قابل لغو نیست.",
      },
    });
  await db.transaction(async (tx) => {
    row=await tx.get("SELECT * FROM orders WHERE id=? AND user_id=? FOR UPDATE",[req.params.id,req.user.id]);
    if(!row||![1,-1].includes(Number(row.status)))throw error(409,"not_cancelable","وضعیت سفارش تغییر کرده است.");
    const changed = await tx.run(
      "UPDATE orders SET status=0 WHERE id=? AND user_id=? AND status IN (-1,1)",
      [row.id, req.user.id],
    );
    if (!changed.affectedRows)
      throw error(
        409,
        "not_cancelable",
        "وضعیت سفارش تغییر کرده و دیگر قابل لغو نیست.",
      );
    await recordOrderEvent(tx, row.id, 0, "customer", req.user.id);
    // A cancelled order returns its single-use discount code to the account.
    await releasePromo(tx, row.id);
    if(Number(row.status)===-1)await tx.run("DELETE FROM first_offer_redemptions WHERE order_id=?",[row.id]);
    const items = Array.isArray(row.items)
      ? row.items
      : JSON.parse(row.items || "[]");
    for (const item of items)
      await tx.run("UPDATE products SET stock=stock+? WHERE id=?", [
        Number(item.qty),
        Number(item.id),
      ]);
    // Money already captured for this order (wallet payment) is credited back
    // to the wallet and stays there until the customer spends it again.
    await refundUnpaidWallet(tx,row);
    if (row.payment_status === "paid") {
      await walletMovement(tx, {
        userId: req.user.id,
        orderId: row.id,
        kind: "cancel_refund",
        amount: Number(row.total),
        note: "بازگشت مبلغ سفارش لغوشده به کیف پول",
      });
      await tx.run("UPDATE orders SET payment_status='refunded' WHERE id=?", [
        row.id,
      ]);
    }
  });
  res.json({ order: mapOrder({ ...row, status: 0 }) });
});
export default router;
