# Audited administrator order recovery and mobile navigation

In administrator **Orders → Manage order**, authorized MFA-verified admins can:

- Confirm a placed order on behalf of an unavailable seller, then mark it ready.
- Assign/change an approved, active, non-busy courier before pickup, or release the assignment before physical pickup.
- Pause/restart courier search before assignment, or select seller self-delivery.
- Record actual pickup on behalf of a courier; a customer delivery code is created.
- Reset the delivery code or complete a real delivery without requiring the customer's code.
- Complete pickup/self-delivery with the appropriate ledger (not a courier payout).
- Cancel an unfinished order, refund only captured payment to the buyer wallet,
  release promo reservations, close the courier trip and explicitly choose whether
  physically returned/saleable goods should return to stock. In-transit cancellation
  requires an explicit confirmation that the package has been returned/resolved.

Every operation requires a reason, the exact current status and a confirmation in
the UI. Manual completion additionally requires confirmation of actual delivery.
A new `admin_order_actions` table stores operation, reason, before/after status,
session fingerprint (never the bearer token) and relevant confirmations. This
history is visible inside the order-management dialog. Status changes also appear
in the existing order timeline as administrator events. Code resets use the same
audited path, including the legacy reset endpoint.

Writes happen inside a database transaction with order/delivery locks. The frozen
courier commission determines earnings. Already-completed/cancelled orders cannot
be reopened or paid twice. No arbitrary editing of totals, fake external bank
payments or retroactive rewriting of completed financial records is provided.
Automatic store reassignment remains the existing workflow; this dialog does not
implement arbitrary transfer of a confirmed order between stores. Platform
courier assignment/pickup cannot override the approved delivery coverage polygon.
No cancellation/rejection SMS is sent.

Migrations must run on an isolated staging MySQL database before deployment. Unit
and HTTP suites run locally, including mocked transaction tests for payouts,
refunds, duplicate completion, stale status, skipped stages and coverage guards.
Real MySQL concurrency/end-to-end financial testing remains blocked here by the
absence of local MySQL. Never test these mutations on production customer data.

## App-style navigation

Seller and courier panels share `shared/MobileNav.tsx`: five labeled destinations,
active state, seller pending-order badge, safe-area bottom padding and keyboard
focus. It appears only at widths up to 767px; desktop keeps side navigation.
Seller's More opens the existing drawer (store information/discounts remain
available). Courier history and identity verification remain reachable in the
account/settings page. Login screens do not render operational navigation.
