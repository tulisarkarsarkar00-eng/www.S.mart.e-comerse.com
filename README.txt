S.mart delivery and payment settings update

Replace the matching existing website files with the files in this ZIP:
- admin.html (from admin(1).html)
- admin.js (from admin(2).js)
- admin.css (from admin(1).css)
- index.html (from index(7).html)
- storefront.js (from storefront(2).js)
- styles.css (from styles(4).css)
- checkout.html
- checkout.js
- checkout.css

The tracking files are included unchanged as part of the current replace-only file set:
- track-order.html
- track-order.js

No SQL migration is required for these settings because the existing site_settings table already has key/value text columns, a unique key index, and the described admin management policy. New settings are stored as rows in site_settings.

Initial payment method: Prepaid via bKash. The admin can change the global method to Cash on Delivery. Select COD only after confirming courier support for the relevant delivery area.

Delivery charge and estimated delivery time are intentionally left as confirmation messages. No courier rates or timelines have been invented. Admin can update these text fields after confirming the details with Sundarban Courier Service.

Important: No payment is collected by the checkout page. Prepaid orders remain requests until S.mart verifies details, provides payment instructions, and confirms payment.


PRODUCT DELIVERY CHARGES
------------------------
Admin Dashboard > Products > Product Delivery Charge lets the admin enable/disable product delivery charges and set a BDT amount for each active product. The charge is added once per product in the cart, regardless of that product's quantity. If two different products are in the cart, each product's configured charge is added once. The checkout total shows product subtotal, delivery charges, and the combined estimated total.

The configuration is saved in the existing site_settings table under the key product_delivery_charge_settings. No new SQL migration is required, provided the existing site_settings table and its admin upsert/public read policies are already working.

PRODUCT CATEGORIES
------------------
The storefront category filters always include Individual Cards, Booster Packs, Card Collection, and Handmade Products, plus any additional active database categories and categories currently used by products. “Live catalogue connected” is a Supabase connection status message, not a product category.
