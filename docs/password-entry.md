# Password-first entry (current policy)

- Customer, seller and courier start with phone → password. The endpoint `POST /api/auth/password-entry` accepts a role (`customer` by default), normalized Iranian mobile and password. No public phone-existence endpoint is exposed.
- For an existing account, the original password MUST match. The route never updates an existing account's password or converts a failed login into signup. Disabled sellers are rejected. Customer/role tables and sessions stay isolated. Admin is NOT an allowed role and cannot be self-registered here.
- New customer: at least 10 characters (maximum 128); password is hashed, user/session created transactionally, and the customer enters immediately. No SMS call is made. Duplicate-phone races fail with a retry message rather than overwrite credentials.
- New seller/courier: at least 10 characters; receives a 10-minute, hashed, single-use, phone-bound and role-bound **password signup** continuation. Required existing seller/business details or courier name/vehicle form follows, with the chosen password prefilled. Submitting that form creates the account/session without OTP. Approval and KYC requirements remain unchanged: seller store starts inactive, courier starts inactive/unapproved; knowing a password does not grant permission to trade, claim trips, settle funds or access another account.
- Password signup continuation purpose is `seller_password_signup` / `courier_password_signup`, explicitly distinct from SMS signup. It is not evidence of phone ownership. Without SMS verification, anyone can register an unused phone number; the owner requested this availability/security tradeoff. Do not label such a signup as SMS verified or weaken KYC. A rightful number owner can use the existing OTP recovery flow once SMS service is available. Password recovery still requires proof; there is no no-proof password reset for existing accounts.
- Entry has a 30 requests / IP / 15 minute process-local cap, plus existing failed-login throttling. Production multi-instance deployments should enforce shared edge/IP rate limits as well.
- OTP remains an explicit alternative; phone-number editing remains possible. No secret/password is placed in URLs, localStorage, logs or responses. Session tokens use existing protected panel token storage.

## Admin

The owner's latest request removes the SMS second step **from login**. `POST /api/admin/login` now returns a session immediately after verifying configured `ADMIN_USERNAME` / `ADMIN_PASSWORD_HASH`; no provider dependency. No default password or public admin signup was introduced. The old `/login/verify` returns 410 and cannot create a session. Eight-hour idle expiry and failed-login throttle remain. The legacy database `mfa_verified` column is retained for schema compatibility, not a login requirement.

Contact-number changes inside admin settings still require the password and a code to the existing contact number, separately from login. Existing contact-change challenges cannot be used to log in. Use a strong unique admin password, HTTPS, and preferably a private network/IP restriction after removal of login MFA.

## Deployment and checks

Deploy backend + all four rebuilt panels together. No env secret changes or database migration are required for this flow. Signup proofs expire after 10 minutes. Tests use mocked DB/provider calls, not live registrations or SMS. Staging checks must cover new/existing numbers, wrong password, duplicate signup, role isolation, no SMS dependency, role approval gates, and configured-admin-only access.
