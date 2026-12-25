# Admin waitlist: main API relay to PHP

Current routing supersedes the earlier direct-PHP and Vite-proxy configurations.
See `remote-backend.md` for all deployment domains and rollout steps.

The browser uses the shared main API base `https://37.152.188.177/api` for
`/v1/admin/auth/login`, `/auth/refresh`, `/auth/logout`, `/waitlist`,
`/waitlist/:id`, `/stats` and `/export`. The Node backend's narrow relay forwards
them to the existing fixed `https://nazarabadshop.ir/api/v1/admin` upstream.
Deploy the new backend BEFORE the rebuilt admin frontend.

The PHP account, access/refresh tokens, independent sessionStorage keys and
success envelope remain unchanged. This does not merge users into Node or
migrate data. The PHP server remains authoritative for its own authentication,
permissions, rows and status changes. The main API does not grant PHP access
merely because someone has a Node administrator token. Only PHP tokens are
used by this client. CSV and JSON exports still contain private contact data.

Only documented path/method pairs are relayed, with no arbitrary URL parameter,
no redirects, no forwarded cookies/Origin/Referer, a 20-second timeout and a
10 MiB response cap. JSON/CSV content types are accepted; upstream HTML is not
shown as a successful response. Query filters are preserved. The body forwards
only the documented login/refresh or editable waitlist fields. Failed login
throttling and a per-IP transport cap apply. Production reverse-proxy IP
handling and shared multi-instance throttles need deployment configuration.

Browser CORS now applies only to the main API and the four approved panel
origins. The old `VITE_WAITLIST_API_BASE_URL` and development-only
`/waitlist-api` route are no longer used. TLS validation is not disabled.
A PHP outage, certificate error, bad PHP credentials or changed PHP contract
still needs correction on the service/host; this relay cannot fabricate data
or successful logins. No live account credentials were used in local tests.
