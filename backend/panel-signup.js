import crypto from "node:crypto";
export async function consumePanelSignup(tx, token, phone, role) {
  if (!/^[a-f0-9]{64}$/.test(String(token || ""))) return false;
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  const row = await tx.get(
    "SELECT * FROM auth_otp_challenges WHERE token_hash = ? FOR UPDATE",
    [hash],
  );
  if (
    !row ||
    row.phone !== phone ||
    ![`${role}_signup`,`${role}_password_signup`].includes(row.purpose) ||
    Number(row.expires_at) <= Date.now()
  )
    return false;
  await tx.run("DELETE FROM auth_otp_challenges WHERE token_hash = ?", [hash]);
  return true;
}
