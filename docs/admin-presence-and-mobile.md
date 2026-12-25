# Mobile admin and customer UI updates

- Admin mobile bottom navigation links dashboard, orders, sellers and couriers; More opens the existing full navigation drawer.
- Seller identity is fetched on demand through authenticated GET /api/admin/stores/:id/profile with Cache-Control: no-store. Only explicit contact, store, identity and bank fields are returned, never account passwords or encrypted source values. Decryption failures appear as unavailable, not invented data.
- Courier profile includes stored identity/vehicle data, contact details, registration time and the most recent withdrawal IBAN (if supplied previously). An absent bank account is shown as unregistered/unavailable. All couriers, including unsubmitted profiles, have a details button.
- Startup migrations add nullable users.last_seen_at and users.last_login_at. Historical timestamps are not backfilled with guesses. Password and OTP login update last-login; authenticated customer API requests update last-seen at most once per minute via a conditional SQL update.
- Customer directory online status means authenticated activity within five minutes and at least one existing session. It is an activity estimate, not a live socket or proof that the user is looking at the screen. Open pages without API activity eventually appear offline. Refresh the directory to see current timestamps.
- Customer search history stays in localStorage, scoped to customer id/phone (or the browser's guest profile). A term is recorded after 1.2 seconds without input; suggestions rank frequency then recency. No search history is sent to a provider. Existing unrecorded searches cannot be recovered.
- Product unit stays seller-specified; inventory count comes from product.stock.
- Goftino's native launcher is offset above mobile navigation; no custom FAB is added. Live provider DOM/positioning still requires browser verification.

Deployment requires updated backend startup migrations plus rebuilding/publishing panels. No production server is configured by these repository changes.
