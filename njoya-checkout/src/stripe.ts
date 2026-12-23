const api = "https://api.stripe.com/v1/";
export const webhookPath = "/stripe/webhook";
export const events = [
	"checkout.session.completed",
	"checkout.session.async_payment_succeeded",
	"checkout.session.async_payment_failed",
	"checkout.session.expired",
];

export function stripe(key: string, path: string, body?: URLSearchParams, idempotency?: string) {
	const headers = new Headers({
		Authorization: "Bearer " + key,
		"Stripe-Version": "2026-09-30.endive",
	});
	if (idempotency) {
		headers.set("Idempotency-Key", idempotency);
	}
	if (body) {
		headers.set("Content-Type", "application/x-www-form-urlencoded");
	}
	return fetch(api + path, {
		method: body ? "POST" : "GET",
		redirect: "error",
		signal: AbortSignal.timeout(10_000),
		headers,
		body: body?.toString(),
	});
}

// Register only the production endpoint. A restricted Checkout key may not
// have webhook write access. In that case the alarm still reconciles sessions.
export async function registerWebhook(key: string) {
	const form = new URLSearchParams({
		url: "https://njoya-checkout.njoyastudios.workers.dev" + webhookPath,
		description: "NJOYA 52+2 pack inventory",
	});
	for (const type of events) {
		form.append("enabled_events[]", type);
	}
	const response = await stripe(key, "webhook_endpoints", form, "njoya-52-inventory-webhook-v1");
	if (response.status === 403) {
		return null;
	}
	if (!response.ok) {
		throw new Error("Cannot register inventory webhook");
	}
	const endpoint = await response.json<{ secret?: string; livemode: boolean }>();
	if (!endpoint.livemode || !endpoint.secret?.startsWith("whsec_")) {
		throw new Error("Invalid endpoint");
	}
	return endpoint.secret;
}

// Stripe signs the raw, unmodified payload and may send two v1 signatures
// during key rotation. Reject stale timestamps even for correctly signed events.
export async function verifySignature(body: string, header: string, secret: string) {
	const fields = header.split(",").map((part) => part.trim());
	const time = fields.find((part) => part.startsWith("t="))?.slice(2);
	if (!time || !/^\d+$/.test(time) || Math.abs(Date.now() / 1000 - Number(time)) > 300) {
		return false;
	}
	const encoder = new TextEncoder();
	const key = await crypto.subtle.importKey(
		"raw",
		encoder.encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["verify"],
	);
	for (const field of fields) {
		if (!/^v1=[a-f0-9]{64}$/i.test(field)) {
			continue;
		}
		const signature = Uint8Array.from(field.slice(3).match(/../g) ?? [], (pair) =>
			Number.parseInt(pair, 16),
		);
		if (await crypto.subtle.verify("HMAC", key, signature, encoder.encode(time + "." + body))) {
			return true;
		}
	}
	return false;
}
