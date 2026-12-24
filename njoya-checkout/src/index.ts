import { exports } from "cloudflare:workers";
import { verifiedBuyer } from "./verification.ts";
import type { PackInventory } from "./inventory.ts";
import { stripe, webhookPath } from "./stripe.ts";
export { PackInventory } from "./inventory.ts";
import rates from "../../njoya-studio/docs/52-plus-2-shipping-rates.json";
import type { Region } from "../../njoya-studio/lib/52-plus-2-pricing.ts";
import { quoteOrder, ukVatPercent } from "../../njoya-studio/lib/52-plus-2-pricing.ts";

const origin = "https://njoyastudios.com";
const price = "price_1Uo2foCGG1l29FkqQARUKi0x";

// Keep Europe aligned with the existing Stripe payment link. The browser's
// time zone is only a suggestion; Stripe must enforce the shipping address.
const countries: Record<Region, Array<string>> = {
	UK: ["GB"],
	Europe:
		"AL AD AT BY BE BA BG HR CZ DK EE FI FR DE GR HU IS IE IT JE XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RS SK SI ES SE CH".split(
			" ",
		),
	USA: ["US"],
	China: ["CN"],
	Japan: ["JP"],
};

const securityHeaders = {
	"Cache-Control": "no-store",
	"Content-Security-Policy":
		"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
	"Strict-Transport-Security": "max-age=31536000",
	"X-Content-Type-Options": "nosniff",
	"X-Frame-Options": "DENY",
	"Referrer-Policy": "no-referrer",
	"Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

const headers = {
	...securityHeaders,
	"Access-Control-Allow-Origin": origin,
	"Access-Control-Allow-Headers": "Idempotency-Key",
	"Access-Control-Allow-Methods": "GET, POST",
};

function fail(status: number) {
	return Response.json({ error: "Checkout unavailable" }, { status, headers });
}

function isRegion(value: string): value is Region {
	return Object.hasOwn(countries, value);
}

function orderFrom(url: URL) {
	const match = /^\/checkout\/([A-Za-z]+)\/([1-9]\d*)$/.exec(url.pathname);
	if (!match || url.search || !isRegion(match[1])) {
		return;
	}
	return quoteOrder(match[1], Number(match[2]));
}

type Order = NonNullable<ReturnType<typeof orderFrom>>;

function parameters(order: Order, live: boolean) {
	const { region, quantity, unitAmount, shippingRateId, shippingAmount } = order;
	const uk = region === "UK";
	const form = new URLSearchParams({
		mode: "payment",
		success_url: origin + "/products/?checkout=returned",
		cancel_url: origin + "/products/",
		"line_items[0][quantity]": String(quantity),
		"phone_number_collection[enabled]": "true",
		"name_collection[individual][enabled]": "true",
		"adaptive_pricing[enabled]": String(!uk),
		"metadata[shipping_region]": region,
		"metadata[packs]": String(quantity),
	});
	countries[region].forEach((country, i) =>
		form.set(`shipping_address_collection[allowed_countries][${i}]`, country),
	);
	// Existing UK Stripe IDs charge net prices. Supply gross amounts inline
	// for the UK, and use inline amounts in test mode for every destination.
	if (live && shippingRateId) {
		form.set("line_items[0][price]", price);
		form.set("shipping_options[0][shipping_rate]", shippingRateId);
	} else {
		form.set("line_items[0][price_data][currency]", rates.currency);
		form.set("line_items[0][price_data][unit_amount]", String(unitAmount));
		form.set("line_items[0][price_data][product_data][name]", "52+2 PLAYING CARDS");
		const prefix = "shipping_options[0][shipping_rate_data]";
		form.set(
			prefix + "[display_name]",
			uk ? "UK delivery (incl. VAT)" : region + " shipping (test)",
		);
		form.set(prefix + "[type]", "fixed_amount");
		form.set(prefix + "[fixed_amount][currency]", rates.currency);
		form.set(prefix + "[fixed_amount][amount]", String(shippingAmount));
	}
	if (uk) {
		const vat = order.cardsVat + order.shippingVat;
		form.set("automatic_tax[enabled]", "false");
		form.set("line_items[0][price_data][tax_behavior]", "inclusive");
		form.set("shipping_options[0][shipping_rate_data][tax_behavior]", "inclusive");
		form.set(
			"custom_text[submit][message]",
			`Includes £${(vat / 100).toFixed(2)} UK VAT (${ukVatPercent}%) on cards and delivery.`,
		);
		// A Checkout Session's metadata does not propagate to its payment.
		const accounting = {
			shipping_region: region,
			packs: quantity,
			uk_vat_percent: ukVatPercent,
			cards_net_pence: unitAmount * quantity - order.cardsVat,
			delivery_net_pence: shippingAmount - order.shippingVat,
			cards_vat_pence: order.cardsVat,
			delivery_vat_pence: order.shippingVat,
			total_vat_pence: vat,
		};
		for (const [field, value] of Object.entries(accounting)) {
			form.set(`metadata[${field}]`, String(value));
			form.set(`payment_intent_data[metadata][${field}]`, String(value));
		}
	}
	return form;
}

type Session = {
	id: string;
	expires_at: number;
	livemode: boolean;
	currency: string;
	amount_subtotal: number;
	automatic_tax?: { enabled: boolean };
	shipping_options: Array<{ shipping_rate: string; shipping_amount: number }>;
	url: string;
};

function matches(session: Session, order: Order, live: boolean) {
	const shipping = session.shipping_options?.[0];
	return (
		/^cs_(test|live)_[A-Za-z0-9]+$/.test(session.id) &&
		session.livemode === live &&
		session.currency === rates.currency &&
		session.amount_subtotal === order.quantity * order.unitAmount &&
		session.shipping_options?.length === 1 &&
		shipping?.shipping_amount === order.shippingAmount &&
		(!live || !order.shippingRateId || shipping.shipping_rate === order.shippingRateId) &&
		(order.region !== "UK" || session.automatic_tax?.enabled === false) &&
		typeof session.url === "string" &&
		session.url.startsWith("https://checkout.stripe.com/")
	);
}

type Inventory = Pick<
	DurableObjectStub<PackInventory>,
	"prepare" | "reserve" | "attach" | "notify" | "stock" | "status"
>;

const webhookByteLimit = 262_144;

// Bound the actual bytes read, including requests without a declared length.
// Preserve split UTF-8 characters and any BOM for signature verification.
async function readBounded(request: Request, limit: number) {
	if (!request.body || Number(request.headers.get("Content-Length")) > limit) {
		return null;
	}
	const stream: ReadableStream<unknown> = request.body;
	const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
	let size = 0;
	let body = "";
	try {
		for await (const chunk of stream) {
			if (!ArrayBuffer.isView(chunk)) {
				return null;
			}
			size += chunk.byteLength;
			if (size > limit) {
				return null;
			}
			body += decoder.decode(chunk, { stream: true });
		}
		return body + decoder.decode();
	} catch {
		return null;
	}
}

export async function handle(request: Request, env: Env, inventory: Inventory) {
	const url = new URL(request.url);
	if (url.pathname === "/health" && request.method === "GET") {
		return Response.json(
			{ service: "njoya-checkout", ...(await inventory.status()) },
			{ headers: securityHeaders },
		);
	}
	if (url.pathname === webhookPath && request.method === "POST") {
		const signature = request.headers.get("Stripe-Signature");
		if (!signature) {
			return fail(400);
		}
		const body = await readBounded(request, webhookByteLimit);
		if (!body || !(await inventory.notify(body, signature))) {
			return fail(400);
		}
		return new Response(null, { status: 204, headers: securityHeaders });
	}
	if (request.headers.get("Origin") !== origin) {
		return fail(403);
	}
	if (url.pathname === "/stock" && request.method === "GET") {
		await inventory.prepare();
		return Response.json(await inventory.stock(), { headers });
	}
	const order = orderFrom(url);
	if (!order) {
		return fail(400);
	}
	if (request.method === "OPTIONS") {
		return new Response(null, { headers, status: 204 });
	}
	if (request.method !== "POST") {
		return fail(405);
	}
	const id = request.headers.get("Idempotency-Key");
	if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)) {
		return fail(400);
	}
	const key = env.STRIPE_SECRET_KEY;
	if (!key || !/^[rs]k_(test|live)_[A-Za-z0-9]+$/.test(key)) {
		return fail(503);
	}
	const live = key.startsWith("rk_live_") || key.startsWith("sk_live_");
	const limit = await env.CHECKOUT_LIMIT.limit({
		key: request.headers.get("CF-Connecting-IP") ?? "unknown",
	});
	if (!limit.success) {
		return fail(429);
	}
	// The inventory object arbitrates the single challenge-free hold.
	// Never downgrade an invalid proof or a failed verification to a quick order.
	const token = request.body ? await readBounded(request, 2048) : "";
	const quick = order.quantity === 1 && token === "";
	if (!quick && (!token || !(await verifiedBuyer(token, id, env.TURNSTILE_SECRET)))) {
		return fail(403);
	}
	await inventory.prepare();
	const hold = await inventory.reserve(id, order.region, order.quantity, quick);
	if (!hold.ok) {
		if (hold.verificationRequired) {
			return Response.json({ verificationRequired: true }, { status: 428, headers });
		}
		if (hold.busy) {
			return fail(429);
		}
		return Response.json(await inventory.stock(), { status: 409, headers });
	}
	let attached = Boolean(hold.session);
	try {
		const form = parameters(order, live);
		form.set("expires_at", String(hold.expires));
		form.set("metadata[edition]", "52-plus-2");
		const response = await stripe(key, "checkout/sessions", form, "njoya-52-" + id);
		if (!response.ok) {
			// Log only field names and error codes. Messages can include sensitive values.
			const result = await response
				.json<{ error?: { code?: string; param?: string; type?: string } }>()
				.catch(() => null);
			console.error({
				status: response.status,
				code: result?.error?.code,
				param: result?.error?.param,
				type: result?.error?.type,
				stripeRequest: response.headers.get("request-id"),
			});
			return fail(502);
		}
		const session = await response.json<Session>();
		if (!matches(session, order, live) || session.expires_at !== hold.expires) {
			console.error({
				reason: "unexpected_checkout",
				stripeRequest: response.headers.get("request-id"),
			});
			return fail(502);
		}
		if (!(await inventory.attach(id, hold.expires, session.id))) {
			return fail(503);
		}
		attached = true;
		return Response.json({ url: session.url }, { headers });
	} catch {
		return fail(502);
	} finally {
		if (!attached) {
			await inventory.attach(id, hold.expires, null);
		}
	}
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const mode = env.STRIPE_SECRET_KEY?.includes("_live_") ? "live" : "test";
		try {
			return await handle(request, env, exports.PackInventory.getByName("52-plus-2-" + mode));
		} catch {
			return fail(503);
		}
	},
} satisfies ExportedHandler<Env>;
