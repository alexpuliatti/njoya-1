import assert from "node:assert/strict";
import test from "node:test";

import { projectCrop } from "../lib/project-crop.mjs";

const card = { left: 20, top: 320, width: 322, height: 448 };
const hero = { left: 28, top: 94, width: 334, height: 267 };

test("the Hermès phone card and hero show different crops of one landscape photo", () => {
  assert.deepEqual(projectCrop(card, card, 1.5, 0), {
    x: -175,
    y: 0,
    width: 672,
    height: 448,
  });
  assert.deepEqual(projectCrop(hero, hero, 1.5, 0), {
    x: -33.25,
    y: 0,
    width: 400.5,
    height: 267,
  });
});

test("portrait covers keep the archive's centre crop and the hero's top crop", () => {
  assert.equal(projectCrop(card, card, 0.5, 0.5).y, -98);
  assert.equal(projectCrop(hero, hero, 0.5, 0).y, 0);
});

test("hover zoom is clipped to the card, including its offset", () => {
  const zoom = { left: 16, top: 314, width: 330, height: 460 };

  assert.deepEqual(projectCrop(card, zoom, 1.5, 0), {
    x: -184,
    y: -6,
    width: 690,
    height: 460,
  });
});

test("uniform movement covers the whole frame even when the limiting axis changes", () => {
  for (const aspect of [0.45, 0.8, 1, 1.5, 2.4]) {
    const from = projectCrop(card, card, aspect, 0.5);
    const to = projectCrop(hero, hero, aspect, 0);

    for (let i = 0; i <= 100; i++) {
      const mix = (a, b) => a + (b - a) * (i / 100);
      const x = mix(from.x, to.x);
      const y = mix(from.y, to.y);
      const width = mix(from.width, to.width);
      const height = mix(from.height, to.height);

      assert.ok(Math.abs(width / height - aspect) < 1e-6);
      assert.ok(x <= 1e-6 && y <= 1e-6);
      assert.ok(x + width >= mix(card.width, hero.width) - 1e-6);
      assert.ok(y + height >= mix(card.height, hero.height) - 1e-6);
    }
  }
});
