# Mixed checkout, wallet topups and financial visibility

All four panels retain same-origin `/api`; development proxies target local port 4000. This does not expose a developer computer through hosted panel domains.

## Checkout

Updated checkout UX: selecting wallet payment with insufficient balance opens the wallet sheet prefilled with the deficit BEFORE creating an order. For a 700,000-toman invoice and 300,000-toman balance, the customer tops up 400,000, returns to checkout, then explicitly confirms an ordinary full-wallet purchase. No order ID is used for this topup. The amount input groups thousands, labels toman, accepts Persian/Arabic digits, and has additive 100k/200k/500k-toman buttons. The existing provider minimum of 1,000 toman still applies and is disclosed.

The older mixed-payment backend remains compatible for previously created orders and clients; the new checkout no longer offers partial debits. Browser navigation hints return a successful topup to checkout but never automatically place the order. If browser storage is blocked/lost, the credited funds remain available and the user can resume checkout manually.

Payment creation and reconciliation derive the external amount from the immutable wallet ledger, not request amounts or quote metadata. Pending/partial payments and return-URL status do not fulfil orders. Customer/admin cancellation returns the unpaid wallet contribution once (`mixed_refund`); late successful provider payment refunds only the external remainder. Cancellation after full settlement continues to refund the full invoice once. Abandoned unpaid orders retain the wallet contribution until cancelled; no automatic expiration/refund scheduler was added. Remainders below the existing provider minimum of 1,000 toman are rejected with an actionable message; no unannounced split changes.

## Topups

Customer wallet now starts topups using the existing provider. A new `wallet_topups` table stores the owner, rial amount, provider ID, checkout URL and settled timestamp. Migration creates it on backend startup. The server validates provider ID, reference, currency, live/test mode and exact amount via the existing provider API before adding `topup` credit. The signed existing webhook also reconciles topups. Browser callbacks are only verification triggers. The wallet lists recent topups and allows resuming/checking them; a retry uses the same provider idempotency key. Amount range is 1,000–200,000,000 toman, matching existing provider constraints.

The topup provider payload now includes a description built from the authenticated customer's server-stored name and phone: «اضافه کردن موجودی کیف پول {name} شماره تماس: {phone}». The reference remains an independent WT-prefixed topup ID, not an order code. Actual rendering/support of the description on the external provider page has not been verified with a live payment.

Use the existing server-side BEZANBECARD settings. PAYMENT_RETURN_ORIGIN must point to the frontend used for testing; in local test mode set it to the appropriate local frontend origin. Never publish secret keys. No SMS integration changes were made.

## Admin and visibility

Customers directory now opens a wallet dialog showing balance and 50 recent ledger rows. The authenticated admin may increase/decrease the customer's shopping wallet with a required reason. Negative resulting balances are rejected; repeated submission IDs do not change balance twice. Adjustments are ledger rows, not direct unaudited balance edits. Merchant/courier earnings and withdrawal accounting are intentionally separate and are not changed by this customer-wallet control. The current admin system uses a shared admin identity; this does not introduce per-employee administrator accounts.

Order history now resolves the recorded actor's name and ID where available, alongside role/time. Admin control shows the invoice breakdown, discounts by funding source, payment split/status, seller goods entitlement and commission. Seller orders add goods subtotal, total discount, seller/platform shares, customer fee, customer shipping and full customer invoice alongside the existing separate seller net amount. Customer order cards show wallet/external portions. Existing historic missing actor/discount data is not fabricated.

## Support launcher

Shared Goftino launcher is initially hidden, animates in on downward scrolling (including nested scrolling containers), and hides on upward scroll/top. Only compact provider iframes are targeted; expanded conversations are not hidden. Reduced-motion preferences are respected. All panels use the shared loader.

## Deployment and verification

Backend and all four frontend builds must be updated together. The backend migration must run before new topup UI is used. API routing remains local, so a hosted build needs an explicit `/api` reverse proxy if used on a server.

Automated coverage includes mocked order placement, 700k/300k payment split, owner/auth checks, provider validation, pending/success/replay topups, admin changes and overdraft prevention, cancellation/late external refunds, local routing, support scroll state and existing delivery accounting. TypeScript and Vite production builds pass for all four panels. Real MySQL transaction concurrency, real provider payments/webhooks, browser rendering and production deployment have not been E2E verified.

## Dedicated admin wallet entry

Admin navigation now includes «مدیریت کیف پول مشتریان». That view uses searchable, paginated customer cards with balance and an explicit management action, instead of hiding the action inside the free-delivery column of a wide table. The normal customer directory also has a management button in its wallet column. The dialog offers separately labelled increase/decrease choices and a positive toman amount, requires a reason, and uses the existing authenticated customer-wallet endpoints. These endpoints must be present in the running backend from the earlier wallet release; a frontend update alone cannot add missing server routes.

`CHROMIUM_PATH=/path/to/chromium node scripts/test-admin-wallet-browser.mjs` checks opening the mobile wallet directory, choosing a decrease, submitting a reason, and seeing the refreshed balance/ledger. Run the admin Vite server first. This uses a mocked financial API, not a real balance adjustment.
