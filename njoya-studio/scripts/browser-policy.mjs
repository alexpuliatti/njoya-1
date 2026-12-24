import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

// Pages serves files directly. Authorize the exact inline Next bootstrap and
// hydration scripts in each finished document without permitting inline JS.
const challenges = "https://challenges.cloudflare.com";
const checkout = "https://njoya-checkout.njoyastudios.workers.dev";
const charset = /<head><meta charset="utf-8"\s*\/?>/i;

export function browserPolicy(html) {
  const hashes = new Set();

  for (const [, attributes, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\ssrc\s*=/i.test(attributes) || !body) continue;
    const digest = createHash("sha256").update(body.replace(/\r\n?/g, "\n")).digest("base64");
    hashes.add(`'sha256-${digest}'`);
  }
  const policy = [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "form-action 'self'",
    `script-src 'self' ${challenges} ${[...hashes].join(" ")}`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    `connect-src 'self' ${checkout} ${challenges}`,
    `frame-src ${challenges}`,
  ].join("; ");

  return `<meta http-equiv="Content-Security-Policy" content="${policy}"/><meta name="referrer" content="strict-origin-when-cross-origin"/>`;
}

export async function protectPages(output, verify = false) {
  const files = await fs.readdir(output, { recursive: true });
  const pages = files.filter((file) => file.endsWith(".html"));

  if (!pages.length) throw new Error("Missing HTML export");
  for (const name of pages) {
    const file = path.join(output, name);
    const html = await fs.readFile(file, "utf8");
    const start = html.match(charset)?.[0];

    if (!start) throw new Error(`Unexpected head in ${name}`);
    const protectedHead = start + browserPolicy(html);
    if (verify) {
      if (!html.includes(protectedHead)) throw new Error(`Incorrect browser policy in ${name}`);
    } else {
      await fs.writeFile(file, html.replace(charset, () => protectedHead));
    }
  }
  console.log(`${verify ? "Verified" : "Added"} browser policies on ${pages.length} pages.`);
}
