# Local panels, verified signup and online support

All four panel environments now use `VITE_API_URL=/api`. Start the backend on port 4000 and each panel with its Vite development server. Vite proxies /api to the local backend; API_PROXY_TARGET can override the proxy target. Browser code never calls a localhost backend directly. A static production deployment requires a same-origin /api reverse proxy or an explicit VITE_API_URL build override. These changes do not configure the live host.

New customer, seller and courier registration requires SMS OTP. Password entry only authenticates existing accounts; it cannot create users or mint signup proofs. Previously minted password-only seller/courier signup proofs are refused. Existing users may choose password login. OTP registration already collects customer name/password and seller/courier registration details. Admin has no public signup; its login is unchanged.

All panel entrypoints load the Goftino floating widget ttEbyu. The customer online conversation button opens Goftino, queuing opening until goftino_ready when necessary. Requires browser network access to Goftino; delivery/opening was not verified against the live provider.

Customer address selection now has a scrollable outer container. Previous order history shows only status 5 (completed), not canceled or unpaid orders. Other operational order records are not deleted.

Not implemented in this change: revised delivery tariff zones and collection of courier fees at the door. These need a defined near/far distance rule and coordinated payment, courier collection, refund and settlement accounting; they must not be implemented solely by subtracting a frontend amount.
