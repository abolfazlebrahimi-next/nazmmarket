# Seller panel refresh

- Startup uses an accessible animated loader (respects reduced motion) and nontechnical failure text.
- Orders default to active statuses 1–4, with a separate All/archive view, clearer status cards, progression and larger action targets.
- Mobile More tab, connected-to-server badge, decorative profile avatar and notification button were removed. The header menu still opens the full sidebar so discounts and store settings remain reachable.
- Registration no longer displays the adjacent login/register tabs; desktop fields are larger and more spaced.
- First purchase minimum discount is 15% in both seller form and server validation.
- The ambiguous new self-delivery action is removed; existing seller-delivery orders retain their completion workflow.
- Free shipping is a store-level promotion configured under discounts, not a percentage coupon. Its positive threshold applies to goods after discounts; qualifying shipping is funded by the seller and deducted from seller net entitlement. Customer shipping payment becomes zero; the actual courier fare remains payable to the courier. Existing first-purchase free shipping takes precedence and is not charged again to the seller. The store catalog exposes a free-shipping tag.

Deploy backend migrations (stores.free_delivery_min) before the seller/customer builds. Actual provider payments and live browser UX have not been verified.

Not implemented here: creating and switching multiple stores under one seller account. Current inventory/promotions/wallet queries include account-scoped operations and must be correctly scoped before supporting multiple stores. No fake store switcher was added.
