# Panel and finance rollout checkpoint

## Implemented in this working-tree change

- Blue branding and PNG logos for administrator, seller and courier panels; blue courier illustration.
- Month/year selectors in panel Persian date fields; clearer courier review validation; buyer address-map header back control.
- Additional SMS login for existing seller and courier accounts. Admin now requires a second SMS factor; see `panel-auth-and-design.md`. OTP consumption is role-specific; a seller code cannot create a courier/customer/admin session. Password login remains available as fallback during the SMS delivery incident.
- Fixed 5% policy after exactly 30 × 24 hours: seller from first paid sale, courier from first accepted trip, customer from registration. The customer's first purchase also waives both shipping and customer fees regardless of registration age. See `sms-and-checkout-rollout.md` for the current authoritative rules and historical activity backfill.
- Buyer fee labelled «ارزش افزوده», charged on discounted goods, excluding delivery. Seller «درصد» applies to goods less seller-funded discount (platform subsidies do not reduce seller entitlement). Courier rate is fixed when claiming a trip, on gross fare. Integer-toman fees round to nearest toman.
- New order snapshots preserve rates and amounts; seller reassignment updates only the seller share. Existing rows are not retroactively charged. Refund paths continue using the frozen order total.
- Seller withdrawal requests reserve pending/paid amounts, with account-row locking. Only completed platform-paid goods with new snapshots and platform-paid self-delivery credits are withdrawable. Historical/cash goods are deliberately excluded to avoid double payment; reconciliation needs an explicit migration before including them.
- Courier IBAN checksum validation; administrator settlement requires an explicit manual ownership-match attestation and a payment reference. This is NOT bank-backed automatic owner verification. Admin must check ownership before making the external transfer; recording settlement does not initiate a bank transfer.
- SMS logs distinguish provider acceptance from confirmed delivery. New-order SMS acceptance retains the provider receipt ID; neither phone, code, message nor secret endpoint is logged. No delivery receipt integration is claimed.

## Still outstanding / not acceptance-complete

- Production SMS incident: obtain sanitized server logs and provider delivery report for affected timestamps/receipt IDs. No production SMS sent or server configuration accessed here.
- Seller verification workflow and admin order approve/reject controls require further implementation/audit. Existing store activation is not a substitute for a complete seller verification workflow.
- Phone-shopping button needs the single support number from the owner.
- Bank-backed IBAN owner lookup is not configured. Manual attestation is the implemented safeguard, not proof from a bank.
- MySQL end-to-end financial/concurrency tests and browser acceptance tests are still required in an ISOLATED staging environment. Do not test financial mutations against production.
- Seller/courier now use phone-first login and verified role-bound signup proofs; see `panel-auth-and-design.md`. Password remains an alternative for existing accounts. Buyer OTP UI's pre-existing fixed code length still needs comparison against the configured provider's actual code length.

## Deployment precautions

Back up the database and test migrations (`backend/db.js`) on staging. New order columns and the seller withdrawal table must exist before serving the new API. Deploy the backend and rebuild all four frontends together to avoid displaying an old total before a new fee is applied. API pricing is authoritative; the frontend is an estimate. At the exact grace-period boundary a re-quote/confirmation flow should be tested before rollout. Do not treat passing unit tests as production reconciliation or SMS delivery verification.

## Local checks

- Four TypeScript projects passed after these changes.
- Four Vite builds passed (seller UI received a small additional typed commission display afterwards).
- Backend suite: 85 tests, 84 passing, 1 skipped (isolated database integration unavailable).
- Focused frontend branding/backend/coverage checks: 7 passing.
- No live SMS, payment, bank transfer, or production financial database test was run.
