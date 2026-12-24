import { exports } from "cloudflare:workers";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { handle } from "../src/index.ts";
import catalog from "../../njoya-studio/docs/52-plus-2-shipping-rates.json";
import { maxPacksPerOrder } from "../../njoya-studio/lib/52-plus-2-limits.mjs";

// Exercise pricing and inventory independently of the external bot check.
vi.mock("../src/verification.ts", () => ({ verifiedBuyer: () => Promise.resolve(true) }));

// Only explicitly mocked responses may leave this fixture. In particular,
// a timed-out test must never fall back to a real Stripe request.
vi.stubGlobal("fetch", () => Promise.reject(new Error("Unmocked network call")));

const origin = "https://njoyastudios.com";
const endpoint = "https://example.com/checkout/";
const id = crypto.randomUUID();
const checkout = "https://checkout.stripe.com/c/pay/example";
const makeRequest = (path: string, method = "POST", site = origin) =>
	new Request(endpoint + path, {
		method,
		body: method === "POST" ? "fixture" : undefined,
		headers: { Origin: site, "Idempotency-Key": id },
	});
const bindings = (mode = "live", success = true) => ({
	TURNSTILE_SECRET: "fixture",
	STRIPE_SECRET_KEY: mode ? "rk_" + mode + "_fake" : "",
	CHECKOUT_LIMIT: { limit: () => Promise.resolve({ success }) },
});

// Isolate each pricing fixture from the sales made by the others.
const worker = {
	fetch: (request: Request, env: Env) =>
		handle(request, env, exports.PackInventory.getByName(crypto.randomUUID())),
};
function reply<T extends { livemode: boolean }>(session: T) {
	return (_: unknown, init?: RequestInit) => {
		const form = new URLSearchParams(String(init?.body));
		return Promise.resolve(
			Response.json({
				...session,
				id: session.livemode ? "cs_live_example" : "cs_test_example",
				expires_at: Number(form.get("expires_at")),
			}),
		);
	};
}

afterEach(() => {
	vi.restoreAllMocks();
});

it("serves preflight in the Worker runtime without calling Stripe", async () => {
	const result = await exports.default.fetch(makeRequest("Europe/2", "OPTIONS"));
	expect(result.status).toBe(204);
	expect(result.headers.get("Access-Control-Allow-Origin")).toBe(origin);
});

const international = ["Europe", "USA", "China", "Japan"] as const;

it("keeps all 20 international shipping rates distinct across regions", () => {
	const rates = international.flatMap((region) =>
		catalog.regions[region].map((rate) => rate.shippingRateId),
	);
	expect(new Set(rates).size).toBe(20);
});

// Every quantity exercises an independent SQLite-backed inventory instance.
it.each(international)(
	"keeps %s quantities on their product and delivery rates",
	{ timeout: 20_000 },
	async (region) => {
		const stripe = vi.spyOn(globalThis, "fetch");
		const expected = {
			Europe: [
				[1, 1150],
				[3, 1375],
				[6, 1650],
				[10, 2025],
				[15, 2350],
			],
			USA: [
				[1, 1675],
				[3, 2450],
				[6, 3650],
				[10, 5100],
				[15, 6450],
			],
			China: [
				[1, 1350],
				[2, 1425],
				[4, 1750],
				[8, 2025],
				[15, 3050],
			],
			Japan: [
				[2, 1525],
				[4, 2000],
				[8, 2900],
				[11, 3450],
				[15, 4225],
			],
		};
		const allowed = {
			USA: ["US"],
			China: ["CN"],
			Japan: ["JP"],
			Europe:
				"AD AL AT BA BE BG BY CH CZ DE DK EE ES FI FR GR HR HU IE IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS SE SI SK XK".split(
					" ",
				),
		};
		const ids = new Set<string>();
		for (let packs = 1; packs <= maxPacksPerOrder; packs++) {
			const tier = expected[region].findIndex(([max]) => packs <= max);
			const rate = catalog.regions[region][tier];
			const shipping = expected[region][tier][1];
			ids.add(rate.shippingRateId);
			stripe.mockImplementationOnce(
				reply({
					livemode: true,
					currency: "gbp",
					amount_subtotal: packs * 2000,
					shipping_options: [{ shipping_rate: rate.shippingRateId, shipping_amount: shipping }],
					url: checkout,
				}),
			);
			const res = await worker.fetch(makeRequest(region + "/" + packs), bindings());
			expect(await res.json()).toEqual({ url: checkout });
			const call = stripe.mock.lastCall;
			expect(call?.[0]).toBe("https://api.stripe.com/v1/checkout/sessions");
			const body = call?.[1]?.body;
			if (typeof body !== "string") {
				throw new Error("Missing session");
			}
			const form = new URLSearchParams(body);
			expect(form.get("line_items[0][price]")).toBe("price_1Uo2foCGG1l29FkqQARUKi0x");
			expect(form.get("line_items[0][quantity]")).toBe(String(packs));
			expect(form.get("adaptive_pricing[enabled]")).toBe("true");
			expect(form.toString()).not.toMatch(/vat|tax_behavior|automatic_tax|price_data/);
			expect(form.toString()).not.toContain("adjustable_quantity");
			const options = Array.from(form.entries()).filter(([k]) => k.startsWith("shipping_options"));
			expect(options).toEqual([["shipping_options[0][shipping_rate]", rate.shippingRateId]]);
			expect(
				Array.from(form.entries())
					.filter(([k]) => k.startsWith("shipping_address"))
					.map(([, v]) => v)
					.sort(),
			).toEqual(allowed[region]);
			expect(new Headers(call?.[1]?.headers).get("Idempotency-Key")).toBe("njoya-52-" + id);
		}
		expect(ids.size).toBe(5);
		expect(stripe).toHaveBeenCalledTimes(maxPacksPerOrder);
	},
);

function ukSession(packs: number, shipping: number, live = true) {
	return {
		livemode: live,
		currency: "gbp",
		amount_subtotal: packs * 2400,
		automatic_tax: { enabled: false },
		shipping_options: [{ shipping_rate: "shr_inline_gross", shipping_amount: shipping }],
		url: checkout,
	};
}

it(
	"includes 20% UK VAT on each pack and one delivery, and records the split on the payment",
	{ timeout: 20_000 },
	async () => {
		const stripe = vi.spyOn(globalThis, "fetch");
		const deliveries = [
			600, 660, 780, 780, 960, 960, 960, 960, 1320, 1320, 1320, 1320, 1320, 1320, 1320,
		];
		for (const [i, shipping] of deliveries.slice(0, maxPacksPerOrder).entries()) {
			const packs = i + 1;
			const vat = packs * 400 + shipping / 6;
			stripe.mockImplementationOnce(reply(ukSession(packs, shipping)));
			const res = await worker.fetch(makeRequest("UK/" + packs), bindings());
			expect(await res.json()).toEqual({ url: checkout });
			const body = stripe.mock.lastCall?.[1]?.body;
			if (typeof body !== "string") {
				throw new Error("Missing UK session");
			}
			const form = new URLSearchParams(body);
			expect(form.get("shipping_address_collection[allowed_countries][0]")).toBe("GB");
			expect(form.has("shipping_address_collection[allowed_countries][1]")).toBe(false);
			expect(form.get("automatic_tax[enabled]")).toBe("false");
			expect(form.get("adaptive_pricing[enabled]")).toBe("false");
			expect(form.get("metadata[edition]")).toBe("52-plus-2");
			const lifetime = Number(form.get("expires_at")) - Date.now() / 1000;
			expect(lifetime).toBeGreaterThanOrEqual(1800);
			expect(lifetime).toBeLessThan(1810);
			expect(form.get("line_items[0][price_data][unit_amount]")).toBe("2400");
			expect(form.get("line_items[0][quantity]")).toBe(String(packs));
			expect(form.get("line_items[0][price_data][currency]")).toBe("gbp");
			expect(form.get("line_items[0][price_data][tax_behavior]")).toBe("inclusive");
			expect(form.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]")).toBe(
				String(shipping),
			);
			expect(form.get("shipping_options[0][shipping_rate_data][tax_behavior]")).toBe("inclusive");
			expect(form.get("custom_text[submit][message]")).toContain(
				`£${(vat / 100).toFixed(2)} UK VAT (20%)`,
			);
			expect(body).not.toMatch(/shr_|price_1|tax_rates|adjustable_quantity/);
			for (const prefix of ["metadata", "payment_intent_data[metadata]"]) {
				expect(form.get(prefix + "[uk_vat_percent]")).toBe("20");
				expect(form.get(prefix + "[cards_net_pence]")).toBe(String(packs * 2000));
				expect(form.get(prefix + "[delivery_net_pence]")).toBe(String(shipping - shipping / 6));
				expect(form.get(prefix + "[cards_vat_pence]")).toBe(String(packs * 400));
				expect(form.get(prefix + "[delivery_vat_pence]")).toBe(String(shipping / 6));
				expect(form.get(prefix + "[total_vat_pence]")).toBe(String(vat));
			}
		}
	},
);

it("blocks pre-VAT UK amounts and double taxation, including in test mode", async () => {
	const stripe = vi.spyOn(globalThis, "fetch");
	vi.spyOn(console, "error").mockImplementation(() => {});
	const good = ukSession(1, 600, false);
	for (const session of [
		{ ...good, amount_subtotal: 2000 },
		ukSession(1, 500, false),
		{ ...good, automatic_tax: { enabled: true } },
	]) {
		stripe.mockImplementationOnce(reply(session));
		expect((await worker.fetch(makeRequest("UK/1"), bindings("test"))).status).toBe(502);
	}
	stripe.mockImplementationOnce(reply(good));
	expect((await worker.fetch(makeRequest("UK/1"), bindings("test"))).status).toBe(200);
});

it("rejects invalid requests, rate limits and missing credentials before calling Stripe", async () => {
	const stripe = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("unexpected request"));
	for (const path of [
		"UK/0",
		"UK/14",
		"Europe/14",
		"USA/14",
		"China/14",
		"Japan/14",
		"UK/15",
		"UK/16",
		"UK/1.5",
		"UK/01",
		"Japan/-3",
		"USA/1?price=1",
		"constructor/1",
		"Other/1",
	]) {
		expect((await worker.fetch(makeRequest(path), bindings())).status).toBe(400);
	}
	expect((await worker.fetch(makeRequest("UK/1", "GET"), bindings())).status).toBe(405);
	expect(
		(await worker.fetch(makeRequest("UK/1", "POST", "https://example.org"), bindings())).status,
	).toBe(403);
	expect((await worker.fetch(makeRequest("UK/1"), bindings(""))).status).toBe(503);
	expect((await worker.fetch(makeRequest("UK/1"), bindings("test", false))).status).toBe(429);
	expect(stripe).not.toHaveBeenCalled();
});

it("keeps live product and shipping identifiers out of the sandbox", async () => {
	const stripe = vi.spyOn(globalThis, "fetch").mockImplementationOnce(
		reply({
			livemode: false,
			currency: "gbp",
			amount_subtotal: 6000,
			shipping_options: [{ shipping_rate: "test", shipping_amount: 1375 }],
			url: checkout,
		}),
	);
	const res = await worker.fetch(makeRequest("Europe/3"), bindings("test"));
	expect(res.status).toBe(200);
	const body = stripe.mock.lastCall?.[1]?.body;
	if (typeof body !== "string") {
		throw new Error("Missing session");
	}
	const form = new URLSearchParams(body);
	expect(form.get("line_items[0][price_data][unit_amount]")).toBe("2000");
	expect(form.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]")).toBe("1375");
	expect(form.toString()).not.toMatch(/shr_|price_1/);
});

it("withholds the URL on mismatched rates, totals, untrusted redirects and Stripe failures", async () => {
	const good = {
		livemode: true,
		currency: "gbp",
		amount_subtotal: 2000,
		shipping_options: [
			{ shipping_rate: catalog.regions.Europe[0].shippingRateId, shipping_amount: 1150 },
		],
		url: checkout,
	};
	const stripe = vi.spyOn(globalThis, "fetch");
	vi.spyOn(console, "error").mockImplementation(() => {});
	for (const change of [
		{ shipping_options: [] },
		{ shipping_options: [{ shipping_rate: "other", shipping_amount: 1150 }] },
		{ amount_subtotal: 1 },
		{ currency: "eur" },
		{ livemode: false },
		{ url: "https://example.com/" },
	]) {
		stripe.mockImplementationOnce(reply({ ...good, ...change }));
		expect((await worker.fetch(makeRequest("Europe/1"), bindings())).status).toBe(502);
	}
	stripe.mockResolvedValueOnce(new Response("internal details", { status: 400 }));
	const response = await worker.fetch(makeRequest("UK/1"), bindings());
	expect(response.status).toBe(502);
	expect(await response.text()).not.toContain("internal details");
});
