# 52+2 checkout

The static site sends a destination, a pack count and a random
request ID to `https://njoya-checkout.njoyastudios.workers.dev`. The Worker
uses the £20 base price and one delivery tier from
[`52-plus-2-shipping-rates.json`](../njoya-studio/docs/52-plus-2-shipping-rates.json).
Stripe collects the shipping address, accepts only the selected destination's
countries and keeps the quantity fixed. Check payment status in Stripe before
fulfilling an order. The return URL alone cannot confirm payment.

## Inventory

The [per-order limit](../njoya-studio/lib/52-plus-2-limits.mjs) caps pricing
and shipping calculations. For this edition the studio confirmed 13 packs
left after two sales. The SQLite-backed `PackInventory` Durable Object shares
that opening balance across all destinations. Keep the class and object name
stable across deploys. The live and test objects have separate storage.

- The site reads `GET /stock` on load, on return and every 15 seconds while
  visible. It disables checkout if the stock check fails. The Worker checks
  stock again and reserves the full quantity before contacting Stripe.
  HTTP 409 returns the current availability so the buyer can select again.
- Opening Stripe reserves the packs for about 30 minutes. Paid sessions keep
  their allocation permanently. Only confirmed expirations and failed
  delayed payments release published reservations. A pending payment keeps
  its hold. The picker distinguishes temporary reservations from sold out.
- At launch the Worker checks earlier site sessions and registers
  `POST /stripe/webhook` for Checkout completion, expiry, delayed success and
  delayed failure. It verifies the signature and matches the stored Stripe
  session ID, so repeated events cannot double count. The signing secret stays
  in the Durable Object. Keep database exports private. A Worker secret named
  `STRIPE_WEBHOOK_SECRET` can override it for manual configuration or rotation.
- While reservations are outstanding, an alarm checks Stripe every minute
  as a fallback. For earlier site checkouts that predate automatic expiry,
  it asks Stripe to expire open unpaid sessions older than 30 minutes only
  after checking for an active payment. An API error leaves the hold intact.
- To check quantities, filter the checkout Worker's logs for
  `inventory_balance`. The latest record shows `available`, `held` and
  `paid` in packs since the 13-pack opening balance. It excludes the first
  two sales. Verify payments in Stripe before dispatch.
- Off-site sales, old standalone Payment Links and refunds do not automatically
  adjust stock. Direct buyers to the product page. Check actual returned
  stock before restocking. Never reset storage to clear a reservation.

## UK pricing

The site and Worker share [the pricing calculation](../njoya-studio/lib/52-plus-2-pricing.ts).
UK catalogue amounts are net. The Worker adds 20% VAT to each £20 pack and
to one shipment. The buyer pays £24 per pack, plus £6, £6.60, £7.80, £9.60
or £13.20 delivery depending on quantity. UK Checkout uses inline GBP
amounts. The original UK Price, shipping rate IDs and Payment Link would
charge the old net amounts. International orders keep the existing IDs.

Stripe Tax is off. The UK Checkout payment message shows the included VAT.
For reconciliation, use the successful payment's metadata fields
`cards_net_pence`, `delivery_net_pence`, `cards_vat_pence`,
`delivery_vat_pence`, `total_vat_pence` and `uk_vat_percent`.
These fields describe the original charge. Account for refunds separately.
Stripe's automatic tax reports do not capture this manual breakdown.

## Configuration

- In Cloudflare, go to **Workers & Pages → njoya-checkout → Settings → Runtime
  variables and secrets → Production**. Edit the existing **Secret** named
  `STRIPE_SECRET_KEY` and deploy. Keep this value out of Git, the site build and
  logs. A missing or invalid key disables checkout.
- All regions use the Worker. It accepts storefront requests from
  `https://njoyastudios.com` only. Run `npm run dev` in
  `njoya-studio/` to preview shipping totals locally without calling Stripe.
- The production key needs Checkout Session read and write access. Webhook
  creation also needs webhook write permission at setup. `GET /health`
  reports webhook readiness and the outcome of the initial session check.
  A restricted key can use a manually configured endpoint with the four
  [Checkout events](src/stripe.ts) and signing secret. Do not use a live
  Stripe secret in development or previews.
- The site and Worker deploy separately. After a rate change, verify the pence
  amount and any relevant Stripe ID, update the catalog and tests, then
  deploy the Worker and rebuild the site. The existing Japan 1–2 pack Royal
  Mail rate covers both quantities.

## Checks

Run these commands from `njoya-checkout/` with the full repository present.

```sh
npm run check
npm test -- --run
cf deploy --dry-run
```

Tests use mocked Stripe responses and need no keys. The live endpoint creates
real checkout sessions. Use `GET /health` for connectivity checks. Use a
separate test environment with a sandbox key for payment tests. Sandbox mode
uses the corresponding inline GBP amounts because live IDs are unavailable
in a sandbox. For an approved Worker release, run `cf deploy` in this directory.

## Checkout verification

One unpaid single-pack checkout across all destinations can proceed without
a challenge if at least one other pack will remain. The inventory object checks
and records this atomically. Paid orders stop occupying that slot. Unresolved
payments keep it. A retry reuses its order ID. If the slot is busy, the Worker
returns 428 before contacting Stripe, and the buyer can verify with Turnstile.

Larger orders and the last pack require verification. The managed widget loads
only at checkout and sends a single-use token in the POST body. The Worker
checks the hostname, checkout action and order UUID with Siteverify. Invalid
tokens never fall back to the single-pack exception. A failed verification
leaves stock untouched. Stock polling, Stripe notifications and
the reconciliation alarm work independently of the widget.

The public sitekey belongs in `app/products/checkout-check.tsx` in the website.
Keep the corresponding `TURNSTILE_SECRET` in the production Worker secret
store. Use separate credentials for testing. Never log tokens or request
bodies. The verification tests simulate Cloudflare and Stripe locally.

For the initial rollout publish the token-sending site first and check it in
a browser before enabling enforcement on the Worker. A buyer with an older
tab can refresh the product page. Keep the Durable Object class and instance
names stable. If verification breaks checkout, restore the previous known
working Worker version with the same storage and secret bindings, then
recheck health and stock. Never reset inventory as part of a rollback.
