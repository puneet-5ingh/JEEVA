# Customer storefront upgrade (December 2026)

This PR adds customer-facing product discovery and account workflows on top of the existing catalog, cart, checkout and payment foundations.

## Added in this batch
- Product detail page now presents image gallery with hover zoom, product videos, variant-specific SKU in the purchase selector, stock availability, size guide data, product specifications, wishlist/share controls, customer reviews and related products.
- Wishlist API is customer-session protected and uses the existing WishlistItem model; the wishlist page supports viewing and removing saved products.
- Product reviews are public only after moderation. Submission requires a signed-in customer with a delivered order item for that product; duplicate reviews are rejected.
- Product discovery supports category, brand, size, colour, price range and stock filters, plus relevance, newest, price and best-selling sorts. Matching title suggestions are shown through a datalist.
- Cart supports save-for-later using the existing CartItem.savedForLater field.
- Customer support centre creates authenticated support tickets, records the initial message, notifies the owner in-app and lists ticket status and conversation history.
- Customer account links to wishlist and support.

## Existing foundations retained
- Product media, SKU, variants, stock, category size guides, specifications, discounts, review moderation status, wishlist, product view and search log models.
- Guest cart, cart quantity validation, checkout PIN-code serviceability and ETA quote, COD and Razorpay hosted checkout, server-side Razorpay signature/payment verification, idempotency and stock validation.
- Customer registration/login/session, profile, saved addresses and order history.

## Not represented as complete yet
- Customer OTP/email verification and password-reset flows.
- Stock-back-in-stock subscription and notification workflow.
- Recently viewed and persistent search-history UI.
- Full customer address-book CRUD and cart merge from guest to signed-in account.
- Customer-initiated cancellation/return/exchange actions and invoice PDF download.
- Support ticket reply thread from the customer UI (ticket creation and history are available).
- Live tax/invoice policy, courier tracking and external provider activation must be validated against store configuration.

No database migration was added in this storefront batch. Local uncommitted files are not part of this branch.
