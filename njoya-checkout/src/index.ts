import rates from "../../njoya-studio/docs/52-plus-2-shipping-rates.json";

const origin = "https://njoyastudios.com";
const price = "price_1Uo2foCGG1l29FkqQARUKi0x";
const unitAmount = 2000;
type Region = keyof typeof rates.regions;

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

const headers = {
	"Access-Control-Allow-Origin": origin,
	"Access-Control-Allow-Headers": "Idempotency-Key",
	"Access-Control-Allow-Methods": "POST",
	"Cache-Control": "no-store",
};

function fail(status: number) {
	return Response.json({ error: "Checkout unavailable" }, { status, headers });
}

function isRegion(value: string): value is Region {
	return Object.hasOwn(countries, value);
}

function orderFrom(url: URL) {
	const match = /^\/checkout\/([A-Za-z]+)\/([1-9]|1[0-5])$/.exec(url.pathname);
	if (!match || url.search || !isRegion(match[1])) {
		return;
	}
	const region = match[1];
	const quantity = Number(match[2]);
	const rate = rates.regions[region].find((r) => r.minPacks <= quantity && quantity <= r.maxPacks);
	if (rate) {
		return { region, quantity, rate };
	}
}

type Order = NonNullable<ReturnType<typeof orderFrom>>;

function parameters({ region, quantity, rate }: Order, live: boolean) {
	const form = new URLSearchParams({
		mode: "payment",
		success_url: origin + "/products/?checkout=returned",
		cancel_url: origin + "/products/",
		"line_items[0][quantity]": String(quantity),
		"phone_number_collection[enabled]": "true",
		"name_collection[individual][enabled]": "true",
		"adaptive_pricing[enabled]": "true",
		"metadata[shipping_region]": region,
		"metadata[packs]": String(quantity),
	});
	countries[region].forEach((country, i) =>
		form.set(`shipping_address_collection[allowed_countries][${i}]`, country),
	);
	// A sandbox cannot reference live Stripe objects. Use equivalent test amounts.
	if (live) {
		form.set("line_items[0][price]", price);
		form.set("shipping_options[0][shipping_rate]", rate.shippingRateId);
	} else {
		form.set("line_items[0][price_data][currency]", rates.currency);
		form.set("line_items[0][price_data][unit_amount]", String(unitAmount));
		form.set("line_items[0][price_data][product_data][name]", "52+2 PLAYING CARDS");
		const prefix = "shipping_options[0][shipping_rate_data]";
		form.set(prefix + "[display_name]", region + " shipping (test)");
		form.set(prefix + "[type]", "fixed_amount");
		form.set(prefix + "[fixed_amount][currency]", rates.currency);
		form.set(prefix + "[fixed_amount][amount]", String(rate.amountPence));
	}
	return form;
}

type Session = {
	livemode: boolean;
	currency: string;
	amount_subtotal: number;
	shipping_options: Array<{ shipping_rate: string; shipping_amount: number }>;
	url: string;
};

function matches(session: Session, { quantity, rate }: Order, live: boolean) {
	const shipping = session.shipping_options?.[0];
	return (
		session.livemode === live &&
		session.currency === rates.currency &&
		session.amount_subtotal === quantity * unitAmount &&
		session.shipping_options?.length === 1 &&
		shipping?.shipping_amount === rate.amountPence &&
		(!live || shipping.shipping_rate === rate.shippingRateId) &&
		typeof session.url === "string" &&
		session.url.startsWith("https://checkout.stripe.com/")
	);
}

export default {
	async fetch(request: Request, env: Env) {
		const url = new URL(request.url);
		if (url.pathname === "/health" && request.method === "GET") {
			return Response.json(
				{ service: "njoya-checkout" },
				{ headers: { "Cache-Control": "no-store" } },
			);
		}
		if (request.headers.get("Origin") !== origin) {
			return fail(403);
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
		try {
			const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
				method: "POST",
				redirect: "error",
				signal: AbortSignal.timeout(10_000),
				headers: {
					Authorization: "Bearer " + key,
					"Idempotency-Key": "njoya-52-" + id,
					"Stripe-Version": "2026-09-30.endive",
					"Content-Type": "application/x-www-form-urlencoded",
				},
				body: parameters(order, live).toString(),
			});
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
			if (!matches(session, order, live)) {
				console.error({
					reason: "unexpected_checkout",
					stripeRequest: response.headers.get("request-id"),
				});
				return fail(502);
			}
			return Response.json({ url: session.url }, { headers });
		} catch {
			return fail(502);
		}
	},
} satisfies ExportedHandler<Env>;
