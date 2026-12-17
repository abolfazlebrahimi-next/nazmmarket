# Seller multiple stores and location fixes

The seller chip now opens an owned-store list and an Add store form. New stores are created with the existing seller account, initially inactive/closed pending admin approval. The form collects name/type/address; exact coordinates and remaining details are set in store settings. Maximum 20 stores per seller.

The selected store id is saved locally and sent in X-Store-Id; server authentication verifies seller ownership before attaching it to the request. CORS explicitly permits this header. Store-specific handlers resolve the selected store. Product/promotion lists and product counts are scoped, and an additional guard scopes ID mutations to that store. Switching reloads the panel to clear stale store data. The seller's bank details and wallet remain account-wide. Signing out clears the selection.

The map confirmation closes only after a successful location API response, and failures leave it open for retry. The inline location-save button now saves the selected map coordinates instead of overwriting them with GPS. Without coordinates it requests GPS. No live host/geolocation/tile-provider verification was performed.

The account section can fill the full currently available balance; normal server amount/approval/IBAN checks still apply. It does not automatically submit a withdrawal. Product/store category labels are Persian while stored category identifiers stay unchanged. The free-delivery threshold chip is in the customer store's main information chip row.

Not included: recurring withdrawal schedule, referral credit award/redemption and admin free-delivery grants. These require further implementation; referral success trigger and weekly/monthly schedule day have been requested from the user. Existing referral sharing is not a reward ledger.

Deploy updated backend and seller/customer panels together. Repository changes do not deploy the production server.
