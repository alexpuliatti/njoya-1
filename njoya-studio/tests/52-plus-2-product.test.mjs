import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { createCardWheel } from "../app/products/card-wheel.mjs";
import { deckSchema } from "../lib/content/schema.mjs";

const deck = deckSchema.parse(
  JSON.parse(
    readFileSync(new URL("../content/52-plus-2-product.json", import.meta.url)),
  ),
);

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
