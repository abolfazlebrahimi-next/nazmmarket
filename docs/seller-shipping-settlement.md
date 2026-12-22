# Seller goods and delivery settlement separation

Findings: the seller dashboard summed completed invoice totals, which include delivery/customer fees, even though the wallet's goods source was seller_net_amount. Self-delivery completion also required only the seller's confirmation, not the recipient's delivery code.

Changes:
- Dashboard sales now sum paid completed goods entitlements, never total invoice amounts.
- Goods entitlement in dashboard/wallet is capped at subtotal minus seller-funded goods discount; platform-funded product promotions remain funded by the platform. Commission and seller-funded free delivery deductions still apply as before.
- Delivery ledger earnings count only paid, completed, seller-delivered orders; courier delivery ledger entries are not seller funds.
- Seller order UI labels goods entitlement separately from the customer's full invoice.
- Starting seller self-delivery generates an encrypted customer code in seller_delivery_proofs (24-hour validity). The authenticated customer may display it from their own shipping order; expired/missing codes are issued under an order lock, covering existing in-flight self-deliveries too. No seller API returns the code.
- Seller completion requires the customer's six-digit code and a paid order. Five wrong attempts lock verification until expiry; failed attempts commit without marking completion or crediting a fee. Correct verification, status change, event and delivery credit run in one transaction. Completed retries do not credit twice.
- Admin cannot bypass customer-code completion for seller delivery; the seller must use the code flow.
- Courier completion retains its separate courier ledger and existing code workflow. Store pickup behavior is unchanged.
- Free shipping still yields zero seller delivery credit. Customer-funded prepaid shipping is separately credited on verified completion; cash already collected at the door is not paid twice.

Deployment: backend migration creates the proof table. Keep the existing SELLER_PII_KEY securely configured (same key as the established delivery-code mechanism); never rotate it casually. Update/restart backend and publish both customer and seller builds together. Older seller frontends cannot complete self-delivery without this code UI. Live MySQL, concurrent browser use and production payments have not been E2E tested.

Historical money: no ledger deletion, balance reversal or external payment was performed. Existing seller-delivery ledger entries are retained; this change does not invent historical recipient confirmations. Already-paid or reserved incorrect withdrawals require a separate reconciliation before payout. The corrected goods cap and delivery-mode filter may lower previously inflated computed availability; pending/paid withdrawals remain subtracted.

Verification: 10 targeted tests passed (mocked endpoint completion/idempotency, code expiry/attempts, fees, wallet accounting and UI wiring); customer/seller TypeScript and production Vite builds passed.
