import test from "node:test";
import assert from "node:assert/strict";

import { archivePosition } from "../lib/archive-position.mjs";

test("the archive follows fractional scroll positions between selections", () => {
  // Fifteen projects, three visible at a time, thirteen possible starts.
  const snaps = Array.from({ length: 13 }, (_, i) => i / 12);

  assert.equal(archivePosition(snaps, 4.25 / 12, false), 4.25);
  assert.equal(archivePosition(snaps, 0.5, false), 6);
  assert.equal(archivePosition(snaps, 1, false), 12);
});

test("the shorter final step on a phone still advances one full tick", () => {
  const snaps = [0, 0.375, 0.75, 1];

  assert.equal(archivePosition(snaps, 0.75, false), 2);
  assert.equal(archivePosition(snaps, 0.875, false), 2.5);
  assert.equal(archivePosition(snaps, 1, false), 3);
});

test("elastic overscroll stops at the edges of a finite archive", () => {
  assert.equal(archivePosition([0, 0.5, 1], -0.1, false), 0);
  assert.equal(archivePosition([0, 0.5, 1], 1.1, false), 2);
  assert.equal(archivePosition([0], 0, false), 0);
});

test("Motion interpolates across the loop boundary in either direction", () => {
  const snaps = [0, 0.25, 0.5, 0.75];

  assert.equal(archivePosition(snaps, -0.125, true), 3.5);
  assert.equal(archivePosition(snaps, 0.875, true), 3.5);
  assert.equal(archivePosition(snaps, 1, true), 0);
  assert.equal(archivePosition(snaps, 1.125, true), 0.5);
});
