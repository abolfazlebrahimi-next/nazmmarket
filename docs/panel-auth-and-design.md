> Current update: admin login MFA has been removed at the owner’s request. Admin phone-change verification remains a separate protected action. The historical OTP/MFA details below do not override `password-entry.md`.

# Panel authentication and courier layout

## Login and registration

Seller and courier entry now share `shared/RoleLogin.tsx` and `shared/authShell.*`:
customer-style two-column blue identity panel / compact white form on desktop,
one form on mobile, bundled Vazirmatn, phone-first flow, one visible login method
at a time. Password is now the default for login AND registration in all customer/role panels; OTP remains optional. See `password-entry.md` for the current flow.

A verified phone belonging to an existing role receives that role's session.
A new number receives only a 10-minute, role-bound registration proof and then
sees the full registration form. Seller multipart registration and courier JSON
registration consume that proof inside their account-creation transactions.
Codes and proofs cannot be reused across roles or for customer/admin access.
After courier registration a session opens the document-verification page;
this does NOT approve the courier or permit delivery work.

## Courier workspace

`courier-frontend/src/workspace.css` provides a scoped layout contract after the
legacy styles: readable typography, consistent spacing/cards, full-width active
trip, aligned location controls, responsive map, wallet/settlement grids and
settings. At mobile widths navigation stays in a horizontal scrollable header,
not the legacy fixed overlapping bottom bar. The duplicate resume-trip banner
is hidden where the active trip is already visible. Existing map/provider and
operational behavior remain intact.

## Administrator MFA — important before deployment

1. Configure real `ADMIN_USERNAME` and `ADMIN_PASSWORD_HASH`. The publicly-known
   fallback admin password has been removed. No password or OTP bypass exists.
2. Configure the existing `MELIPAYAMAK_OTP_URL` server-side. Confirm real delivery
   to `09935377426` BEFORE deploying this requirement; provider acceptance alone
   does not prove delivery. There is no local fake successful SMS mode.
3. Start the backend to migrate: new `admin_security`, `admin_mfa_challenges`,
   and `admin_sessions.mfa_verified`. Back up and validate on isolated staging.
4. Username/password create only an expiring challenge, not a session. A valid
   code is required to mint a session. Existing password-only sessions are
   intentionally refused and must log in again.
5. Challenges expire in 5 minutes, allow at most 5 guesses, and are consumed
   atomically. Requests have a database-backed 60-second SMS cooldown. Codes
   are hashed and are never sent to the browser or logged.
6. Inside administrator **operations / settlement settings**, the security card
   shows the current number. Changing it requires the admin credentials plus
   a code sent to the CURRENT number. That proof is bound to the requesting
   session and the new number. Confirmation invalidates all administrator
   sessions/challenges and requires login to the new number. Check the new
   number carefully: automatic carrier ownership lookup is not implemented.

## Validation and limitations

Four TypeScript checks and four Vite builds passed. Backend unit/HTTP tests use
stubbed DB/provider calls: password alone cannot log in, expiry/replay/guess
limits, unavailable provider, cross-session phone-change protection, old-session
rejection, and new-role registration proofs are covered. No live SMS was sent.
Local MySQL is still unavailable; real database concurrency and authenticated
browser workflows remain staging acceptance work. A local courier Vite preview
can display the login, but its API operations require the local backend/MySQL.
The source is authoritative; previously uploaded ZIP/RAR/dist files are not
rebuilt release packages.
