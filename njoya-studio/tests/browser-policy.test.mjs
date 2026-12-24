import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import { browserPolicy } from "../scripts/browser-policy.mjs";

test("the Pages policy authorizes only exact inline scripts and the services used by checkout", () => {
  const source = "window.ready = true;\n";
  const hash = createHash("sha256").update(source).digest("base64");
  const policy = browserPolicy(
    `<script src="/_next/foo.js"></script><script>${source}</script><script>${source}</script>`,
  );
  const script = policy.match(/script-src ([^;]+)/)[1];
  assert.equal(script, `'self' https://challenges.cloudflare.com 'sha256-${hash}'`);
  assert.ok(policy.includes("base-uri 'none'"));
  assert.ok(policy.includes("object-src 'none'"));
  assert.ok(policy.includes("form-action 'self'"));
  assert.ok(policy.includes("frame-src https://challenges.cloudflare.com"));
  assert.ok(policy.includes("connect-src 'self' https://njoya-checkout.njoyastudios.workers.dev"));
  assert.ok(policy.includes("media-src 'self' blob:"));
  assert.ok(!browserPolicy("<script>changed()</script>").includes(hash));
});
