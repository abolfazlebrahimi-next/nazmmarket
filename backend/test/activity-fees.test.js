import test from "node:test";
import assert from "node:assert/strict";
import { activityStart } from "../activity-fees.js";
import { commissionRate, GRACE_MS } from "../../shared/commission.mjs";
test("old registration does not consume a role exemption before its first activity", async () => {
  for (const role of ["seller", "courier"]) {
    let writes = 0;
    const tx = {
      get: async () => ({ first_activity_at: null, created_at: "2020-01-01" }),
      run: async (sql) => {
        writes++;
        assert.match(sql, /COALESCE/);
      },
    };
    const start = await activityStart(tx, role, 12);
    assert.equal(writes, 1);
    assert.equal(commissionRate(start), 0);
    assert.equal(commissionRate(start, Date.parse(start) + GRACE_MS), 5);
  }
});
test("later sales or trips never restart the grace period", async () => {
  const start = "2020-01-01T00:00:00.000Z";
  const tx = {
    get: async () => ({ first_activity_at: start }),
    run: () => assert.fail("must not reset activity"),
  };
  assert.equal(await activityStart(tx, "seller", 1), start);
  assert.equal(commissionRate(start), 5);
  await assert.rejects(() => activityStart(tx, "customer", 1));
});
