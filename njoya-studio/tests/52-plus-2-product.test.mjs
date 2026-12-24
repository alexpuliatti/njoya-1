import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { createCardWheel } from "../app/products/card-wheel.mjs";
import {
  checkoutFor,
  createCheckout,
  destinations,
  deviceRegion,
  fetchStock,
  StockChanged,
  VerificationRequired,
  regionForZone,
} from "../app/products/checkout.mjs";
import { deckSchema } from "../lib/content/schema.mjs";

const deck = deckSchema.parse(
  JSON.parse(
    readFileSync(new URL("../content/52-plus-2-product.json", import.meta.url)),
  ),
);

test("52+2 submits the region and pack count and accepts only Stripe Checkout URLs", async (t) => {
  const stripe = "https://checkout.stripe.com/c/pay/example";
  const request = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ url: stripe }),
  );
  const id = "11bca142-6528-4d7b-bc64-af63d9329716";

  for (const [region, count] of [
    ["Other", 1],
    ["UK", 0],
    ["Europe", 1.5],
    ["UK", 14],
    ["Japan", 15],
    ["USA", 16],
  ]) {
    await assert.rejects(createCheckout(region, count, id), /Invalid order/);
  }
  assert.equal(request.mock.callCount(), 0);
  await assert.rejects(createCheckout("Japan", 13, id), /Verification required/);
  assert.equal(request.mock.callCount(), 0);
  assert.equal(await createCheckout("Japan", 13, id, undefined, "proof"), stripe);
  const [url, options] = request.mock.calls[0].arguments;

  assert.equal(
    url,
    "https://njoya-checkout.njoyastudios.workers.dev/checkout/Japan/13",
  );
  assert.equal(options.method, "POST");
  assert.equal(options.headers["Idempotency-Key"], id);
  assert.equal(options.redirect, "error");
  assert.equal(options.body, "proof");
  request.mock.mockImplementation(async () =>
    Response.json({ url: "https://checkout.stripe.com.example.org/" }),
  );
  await assert.rejects(createCheckout("UK", 2, id, undefined, "proof"), /Invalid checkout URL/);
  request.mock.mockImplementation(
    async () => new Response(null, { status: 503 }),
  );
  await assert.rejects(createCheckout("Europe", 3, id, undefined, "proof"), /Checkout unavailable/);
});

test("52+2 reads fresh stock and rejects contradictory or stale checkout data", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ available: 12, soldOut: false }),
  );
  assert.deepEqual(await fetchStock(), { available: 12, soldOut: false });
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url, "https://njoya-checkout.njoyastudios.workers.dev/stock");
  assert.equal(options.cache, "no-store");
  for (const available of [14, -1, 0.1, "1", null]) {
    request.mock.mockImplementation(async () =>
      Response.json({ available, soldOut: false }),
    );
    await assert.rejects(fetchStock(), /Invalid stock/);
  }
  request.mock.mockImplementation(async () =>
    Response.json({ available: 1, soldOut: true }),
  );
  await assert.rejects(fetchStock(), /Invalid stock/);
  for (const soldOut of [true, false]) {
    const stock = { available: 0, soldOut };
    request.mock.mockImplementation(async () =>
      Response.json(stock, { status: 409 }),
    );
    await assert.rejects(createCheckout("UK", 1, "id", undefined, "proof"), (error) => {
      assert.ok(error instanceof StockChanged);
      assert.deepEqual(error.stock, stock);
      return true;
    });
  }
});

test("52+2 leaves checkout unset for unknown and nearby unsupported zones", () => {
  for (const zone of [
    "",
    undefined,
    "UTC",
    "Etc/GMT+5",
    "Europe/Unknown",
    "America/Toronto",
    "America/Vancouver",
    "America/Mexico_City",
    "America/Sao_Paulo",
    "Asia/Hong_Kong",
    "Asia/Macau",
    "Asia/Taipei",
    "Asia/Seoul",
    "Asia/Singapore",
    "Australia/Sydney",
    "US/Samoa",
  ]) {
    assert.equal(regionForZone(zone), "", zone);
    assert.equal(checkoutFor(regionForZone(zone)), undefined);
  }
});

test("52+2 maps all five device regions and manual choices to inventory-controlled checkout", () => {
  const examples = [
    ["Europe/London", "UK"],
    ["Europe/Rome", "Europe"],
    ["America/New_York", "USA"],
    ["Asia/Shanghai", "China"],
    ["Asia/Tokyo", "Japan"],
  ];

  assert.equal(destinations.length, examples.length);
  const previous = process.env.TZ;
  try {
    for (const [zone, name] of examples) {
      process.env.TZ = zone;
      const expected = { name };

      assert.deepEqual(checkoutFor(deviceRegion()), expected, zone);
      assert.deepEqual(checkoutFor(name), expected, name);
    }
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test("52+2 includes regional time zones and older browser names", () => {
  const zones = {
    UK: ["GB", "Europe/Belfast"],
    Europe: [
      "Europe/Dublin",
      "Europe/Paris",
      "Europe/Berlin",
      "Europe/Zurich",
      "Europe/Kyiv",
      "Europe/Kiev",
      "Atlantic/Canary",
      "Atlantic/Azores",
      "Asia/Nicosia",
      "Atlantic/Reykjavik",
    ],
    USA: [
      "America/Los_Angeles",
      "America/Chicago",
      "America/Phoenix",
      "America/Denver",
      "America/Indiana/Indianapolis",
      "America/Indianapolis",
      "America/Kentucky/Louisville",
      "America/Louisville",
      "America/Anchorage",
      "America/Adak",
      "Pacific/Honolulu",
      "US/Eastern",
    ],
    China: ["Asia/Urumqi", "Asia/Chongqing", "PRC"],
    Japan: ["Japan"],
  };
  for (const [name, group] of Object.entries(zones)) {
    for (const zone of group) assert.equal(regionForZone(zone), name, zone);
  }
});

test("52+2 card targets follow the artwork in the rendered fan", () => {
  assert.deepEqual(
    deck.cards.map(({ name }) => name),
    [
      "Nine of clubs",
      "Queen of hearts",
      "Five of spades",
      "King of diamonds",
      "Joker",
    ],
  );
  assert.equal(new Set(deck.cards.map(({ image }) => image.src)).size, 5);
  for (const { image } of deck.cards) {
    assert.ok(Math.abs(image.width / image.height - 5 / 7) < 0.001);
  }
});

test("the 52+2 opening and film are separate, fast-start H.264 files", () => {
  assert.equal(deck.poster.width, deck.poster.height);
  assert.notEqual(deck.opening, deck.film);
  for (const src of [deck.opening, deck.film]) {
    const bytes = readFileSync(new URL(`../public${src}`, import.meta.url));
    const header = bytes.indexOf("moov");

    assert.ok(header > 0 && header < bytes.indexOf("mdat"), src);
    assert.ok(
      bytes.subarray(header, bytes.indexOf("mdat")).includes("avc1"),
      src,
    );
  }
});

test("one trackpad flick advances one card, even with a long momentum tail", () => {
  const step = createCardWheel();
  const turns = [4, 13, 29, 52, 43, 30, 24, 15, 7, 3, 1].map((deltaY, i) =>
    step({ deltaMode: 0, deltaX: 0, deltaY, timeStamp: i * 55 }),
  );

  assert.deepEqual(turns.filter(Boolean), [1]);
  assert.equal(
    step({ deltaMode: 0, deltaX: -36, deltaY: 3, timeStamp: 560 }),
    -1,
  );
  assert.equal(
    step({ deltaMode: 0, deltaX: -28, deltaY: 0, timeStamp: 850 }),
    -1,
  );
});

test("a steady mouse wheel can keep browsing and change direction", () => {
  const step = createCardWheel();
  const turns = [1, 1, 1, 1, 1, -1].map((deltaY, i) =>
    step({ deltaMode: 1, deltaX: 0, deltaY, timeStamp: i * 85 }),
  );

  assert.deepEqual(turns, [1, 0, 0, 0, 1, -1]);
});

test("a single pack can proceed directly or request verification with the same attempt ID", async (t) => {
  const url = "https://checkout.stripe.com/c/pay/fixture";
  const request = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ verificationRequired: true }, { status: 428 }),
  );

  await assert.rejects(createCheckout("UK", 1, "same"), VerificationRequired);
  request.mock.mockImplementation(async () => Response.json({ url }));
  assert.equal(await createCheckout("UK", 1, "same", undefined, "token"), url);
  assert.equal(await createCheckout("UK", 1, "another"), url);
  const calls = request.mock.calls.map((call) => call.arguments[1]);

  assert.deepEqual(calls.map((options) => options.body), [undefined, "token", undefined]);
  assert.equal(calls[0].headers["Idempotency-Key"], calls[1].headers["Idempotency-Key"]);
});
