import test from "node:test";
import assert from "node:assert/strict";
import { controlOrder } from "../admin-order-control.js";
import { pool } from "../db.js";
function fixture(overrides = {}) {
  const order = {
    id: "O1",
    status: 1,
    delivery_mode: "courier",
    destination_lat: 35.967,
    destination_lng: 50.605,
    courier_fee: 50000,
    courier_commission_rate: 5,
    user_id: 7,
    total: 155000,
    payment_status: "unpaid",
    store_id: 1,
    items: JSON.stringify([{ id: 9, qty: 2 }]),
    ...overrides,
  };
  let delivery = null;
  const queries = [];
  const tx = {
    get: async (sql, v) => {
      if (sql.includes("FROM orders")) return order;
      if (sql.includes("FROM wallet_transactions")) return null;
      if (sql.includes("FROM order_deliveries WHERE order_id=?"))
        return delivery;
      if (sql.includes("FROM courier_accounts"))
        return {
          id: v[0],
          active: 1,
          verification_status: "approved",
          created_at: "2020-01-01T00:00:00Z",
          first_activity_at: "2020-02-01T00:00:00Z",
        };
      if (sql.includes("FROM order_deliveries WHERE courier_id")) return null;
      if (sql.includes("FROM stores")) return { seller_id: 12 };
      throw new Error(`Unexpected read ${sql}`);
    },
    all: async (sql) => {
      assert.match(sql, /promo_redemptions/);
      return [];
    },
    run: async (sql, v = []) => {
      queries.push({ sql, v });
      return { affectedRows: 1 };
    },
  };
  return {
    order,
    tx,
    queries,
    setDelivery: (d) => {
      delivery = d;
    },
  };
}
const input = (action, status, extras = {}) => ({
  action,
  expectedStatus: status,
  reason: "پیگیری تلفنی و تأیید مدیریت",
  ...extras,
});
test("admin interventions require reason, exact status and reject terminal orders", async () => {
  const f = fixture();
  await assert.rejects(
    () =>
      controlOrder(
        f.tx,
        "O1",
        { ...input("prepare", 1), reason: "" },
        "session",
      ),
    (e) => e.status === 400,
  );
  await assert.rejects(
    () => controlOrder(f.tx, "O1", input("prepare", 2), "session"),
    (e) => e.status === 409,
  );
  f.order.status = 5;
  await assert.rejects(
    () =>
      controlOrder(
        f.tx,
        "O1",
        input("complete", 5, { confirmDelivered: true }),
        "session",
      ),
    (e) => e.status === 409,
  );
  assert.equal(f.queries.length, 0);
});
test("seller confirmation can be advanced by admin with an audit trail", async () => {
  const f = fixture();
  assert.equal(
    (await controlOrder(f.tx, "O1", input("prepare", 1), "secret-session"))
      .status,
    2,
  );
  const audit = f.queries.find((q) =>
    q.sql.includes("INSERT INTO admin_order_actions"),
  );
  assert.ok(audit);
  assert.equal(audit.v[1], "prepare");
  assert.equal(audit.v[5].length, 64);
  assert.notEqual(audit.v[5], "secret-session");
  assert.ok(
    f.queries.some(
      (q) => q.sql.includes("INSERT INTO order_events") && q.v[2] === "admin",
    ),
  );
});
test("stages cannot be skipped", async () => {
  const f = fixture();
  await assert.rejects(
    () => controlOrder(f.tx, "O1", input("ready", 1), "s"),
    (e) => e.status === 409,
  );
  assert.equal(f.queries.length, 0);
});
test("manual courier completion without OTP requires real-delivery attestation and uses the frozen rate", async () => {
  const f = fixture({ status: 4 });
  f.setDelivery({
    courier_id: 15,
    trip_status: "in_transit",
    completed_at: null,
  });
  await assert.rejects(
    () => controlOrder(f.tx, "O1", input("complete", 4), "s"),
    (e) => e.status === 409,
  );
  assert.equal(f.queries.length, 0);
  const r = await controlOrder(
    f.tx,
    "O1",
    input("complete", 4, { confirmDelivered: true }),
    "s",
  );
  assert.equal(r.status, 5);
  const ledger = f.queries.filter((q) =>
    q.sql.includes("INSERT INTO courier_ledger"),
  );
  assert.equal(ledger.length, 1);
  assert.deepEqual(ledger[0].v.slice(0, 5), [15, "O1", 47500, 50000, 2500]);
  f.order.status = 5;
  await assert.rejects(() =>
    controlOrder(
      f.tx,
      "O1",
      input("complete", 5, { confirmDelivered: true }),
      "s",
    ),
  );
  assert.equal(
    f.queries.filter((q) => q.sql.includes("INSERT INTO courier_ledger"))
      .length,
    1,
  );
});
test("an absent or finished courier trip cannot earn a new payout", async () => {
  const f = fixture({ status: 4 });
  await assert.rejects(() =>
    controlOrder(
      f.tx,
      "O1",
      input("complete", 4, { confirmDelivered: true }),
      "s",
    ),
  );
  assert.equal(f.queries.length, 0);
  f.setDelivery({
    courier_id: 1,
    completed_at: "yesterday",
    trip_status: "completed",
  });
  await assert.rejects(() =>
    controlOrder(
      f.tx,
      "O1",
      input("complete", 4, { confirmDelivered: true }),
      "s",
    ),
  );
  assert.equal(f.queries.length, 0);
});
test("seller delivery and pickup completion do not pay a platform courier", async () => {
  for (const mode of ["seller", "pickup"]) {
    const f = fixture({
      status: mode === "seller" ? 4 : 3,
      delivery_mode: mode,
    });
    if(mode==='seller'){
      await assert.rejects(()=>controlOrder(f.tx,'O1',input('complete',4,{confirmDelivered:true}),'s'),e=>e.status===409);
      assert.equal(f.queries.some(q=>q.sql.includes('ledger')),false);continue;
    }
    assert.equal(
      (
        await controlOrder(
          f.tx,
          "O1",
          input("complete", f.order.status, { confirmDelivered: true }),
          "s",
        )
      ).status,
      5,
    );
    assert.equal(
      f.queries.some((q) => q.sql.includes("courier_ledger")),
      false,
    );
    assert.equal(
      f.queries.some((q) => q.sql.includes("INSERT INTO seller_ledger")),
      mode === "seller",
    );
  }
});
test("cancellation refunds only captured payment, stock restoration is explicit", async () => {
  for (const paid of [true, false]) {
    const f = fixture({ payment_status: paid ? "paid" : "unpaid" });
    assert.equal(
      (
        await controlOrder(
          f.tx,
          "O1",
          input("cancel", 1, { restock: paid }),
          "s",
        )
      ).status,
      0,
    );
    const refunds = f.queries.filter((q) =>
      q.sql.includes("INSERT INTO wallet_transactions"),
    );
    assert.equal(refunds.length, paid ? 1 : 0);
    if (paid) assert.equal(refunds[0].v[3], 155000);
    assert.equal(
      f.queries.some((q) => q.sql.includes("stock=stock+")),
      paid,
    );
  }
});
test("cancelling in-transit goods requires confirmation of return and releases the trip", async () => {
  const f = fixture({ status: 4 });
  f.setDelivery({ courier_id: 3, trip_status: "in_transit" });
  await assert.rejects(() => controlOrder(f.tx, "O1", input("cancel", 4), "s"));
  assert.equal(f.queries.length, 0);
  await controlOrder(
    f.tx,
    "O1",
    input("cancel", 4, { confirmReturned: true }),
    "s",
  );
  assert.ok(f.queries.some((q) => q.sql.includes("trip_status='cancelled'")));
  assert.equal(
    f.queries.some((q) => q.sql.includes("INSERT INTO courier_ledger")),
    false,
  );
});
test("administrator cannot bypass delivery coverage to assign a courier", async () => {
  const f = fixture({ status: 3, destination_lat: 35, destination_lng: 51 });
  await assert.rejects(
    () => controlOrder(f.tx, "O1", input("assign", 3, { courierId: 10 }), "s"),
    (e) => e.status === 409,
  );
  assert.equal(f.queries.length, 0);
});
test("assignment records the actual courier commission and audit", async () => {
  const f = fixture({ status: 3 });
  await controlOrder(f.tx, "O1", input("assign", 3, { courierId: 10 }), "s");
  assert.ok(
    f.queries.some((q) => q.sql.includes("INSERT INTO order_deliveries")),
  );
  assert.ok(
    f.queries.some(
      (q) => q.sql.includes("courier_commission_rate=?") && q.v[0] === 5,
    ),
  );
});
test.after(async () => {
  await pool.end();
});
test("unassignment is allowed only before physical pickup and never pays earnings", async()=>{
 const f=fixture({status:3});f.setDelivery({courier_id:3,trip_status:"accepted",completed_at:null});
 await controlOrder(f.tx,"O1",input("unassign",3),"s");assert.ok(f.queries.some(q=>q.sql.includes("DELETE FROM order_deliveries")));assert.equal(f.queries.some(q=>q.sql.includes("courier_ledger")),false);
 const shipped=fixture({status:4});shipped.setDelivery({courier_id:3,trip_status:"in_transit"});await assert.rejects(()=>controlOrder(shipped.tx,"O1",input("unassign",4),"s"),e=>e.status===409);assert.equal(shipped.queries.length,0);
});
