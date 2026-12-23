# 52+2 checkout

The static site sends a destination, a pack count from 1 to 15 and a random
request ID to `https://njoya-checkout.njoyastudios.workers.dev`. The Worker
chooses the £20 Stripe Price and one matching shipping rate from
[`52-plus-2-shipping-rates.json`](../njoya-studio/docs/52-plus-2-shipping-rates.json).
Stripe collects the shipping address, accepts only the selected destination's
countries and keeps the quantity fixed. Check payment status in Stripe before
fulfilling an order. The return URL alone cannot confirm payment.

## Configuration

- In Cloudflare, go to **Workers & Pages → njoya-checkout → Settings → Runtime
  variables and secrets → Production**. Edit the existing **Secret** named
  `STRIPE_SECRET_KEY` and deploy. Keep this value out of Git, the site build and
  logs. A missing or invalid key disables checkout.
- The [Pages workflow](../.github/workflows/pages.yml) sets
  `NEXT_PUBLIC_AUTOMATIC_SHIPPING=true` for the site build. Remove that flag
  and rebuild to restore the five Stripe Payment Links and manual shipping
  notice. The Worker accepts browser requests from `https://njoyastudios.com`
  only. Run `NEXT_PUBLIC_AUTOMATIC_SHIPPING=true npm run dev` in
  `njoya-studio/` to preview shipping totals locally without calling Stripe.
- The site and Worker deploy separately. After a rate change, verify the Stripe
  ID and pence amount, update the catalog and the Worker tests, then deploy the
  Worker. The existing Japan 1–2 pack Royal Mail rate covers both quantities.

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
