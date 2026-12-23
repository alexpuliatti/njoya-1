# 52+2 checkout

The static site sends a destination, a pack count and a random
request ID to `https://njoya-checkout.njoyastudios.workers.dev`. The Worker
uses the £20 base price and one delivery tier from
[`52-plus-2-shipping-rates.json`](../njoya-studio/docs/52-plus-2-shipping-rates.json).
Stripe collects the shipping address, accepts only the selected destination's
countries and keeps the quantity fixed. Check payment status in Stripe before
fulfilling an order. The return URL alone cannot confirm payment.

The [per-order limit](../njoya-studio/lib/52-plus-2-limits.mjs) applies to all
destinations. It is updated manually after sales. Deploy both the Worker and
the site when it changes. Shipping tiers describe the carrier rates and can
extend beyond the current limit.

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
- The [Pages workflow](../.github/workflows/pages.yml) sets
  `NEXT_PUBLIC_AUTOMATIC_SHIPPING=true` for the site build. Remove that flag
  and rebuild to restore manual links for non-UK destinations only. UK orders
  always use the Worker. It accepts browser requests from `https://njoyastudios.com`
  only. Run `NEXT_PUBLIC_AUTOMATIC_SHIPPING=true npm run dev` in
  `njoya-studio/` to preview shipping totals locally without calling Stripe.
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
