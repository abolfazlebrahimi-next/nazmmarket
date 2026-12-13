// Call within the order/claim transaction. A role's first commercial activity,
// not registration, starts its non-renewing 30-day exemption.
export async function activityStart(tx, role, id) {
  if (!["seller", "courier"].includes(role)) throw new Error("Invalid role");
  const table = role === "seller" ? "seller_accounts" : "courier_accounts";
  const row = await tx.get(
    `SELECT first_activity_at FROM ${table} WHERE id=? FOR UPDATE`,
    [id],
  );
  if (row?.first_activity_at) return row.first_activity_at;
  const at = new Date().toISOString();
  await tx.run(
    `UPDATE ${table} SET first_activity_at=COALESCE(first_activity_at,?) WHERE id=?`,
    [at, id],
  );
  return at;
}
