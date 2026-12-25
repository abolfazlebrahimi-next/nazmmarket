# Main API routing and invitation removal

The customer account invitation menu, modal, referral code/link generation, copy buttons and external sharing links have been removed. Admin free-delivery gifts remain available.

All four panels use shared/apiBase.ts. Default API: https://37.152.188.177/api. Legacy VITE_API_URL=/api (including trailing slash) is mapped to this main endpoint so older public env configuration cannot send calls to each panel's own origin. Explicit absolute build overrides remain supported. Upload URLs, login, health probes, seller/courier/admin calls and the waitlist relay use the shared resolver. No private env files need publishing. Rebuild and publish all four panels to apply the change.

Verification: 23 targeted tests passed, including compiled config with blank, legacy relative and explicit staging values; authorization, OTP/password entry, deployment CORS, gift accounting and invitation removal. TypeScript and production Vite builds passed for customer, seller, courier and admin.

A read-only request to https://37.152.188.177/api/health failed from the sandbox during TLS connection (SSL_ERROR_SYSCALL, HTTP 000). This environment restricts outbound network access; no live availability, certificate, database, SMS, payment or production-origin browser verification can be claimed. No server deployment was performed. The production server must already allow the four panel origins and serve a browser-trusted HTTPS certificate for this endpoint.
