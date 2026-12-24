import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { handle } from "../src/index.ts";
import { previousCheckouts } from "../src/inventory.ts";
import { registerWebhook } from "../src/stripe.ts";

// Exercise pricing and inventory independently of the external bot check.
vi.mock("../src/verification.ts", () => ({ verifiedBuyer: () => Promise.resolve(true) }));

const origin = "https://njoyastudios.com";
const endpoint = "https://example.com";
const secret = "whsec_local_fixture";
const bindings = {
	TURNSTILE_SECRET: "fixture",
	STRIPE_SECRET_KEY: "rk_test_example",
	CHECKOUT_LIMIT: { limit: () => Promise.resolve({ success: true }) },
};
const create = () => exports.PackInventory.getByName(crypto.randomUUID());
type Stock = ReturnType<typeof create>;
const order = (packs: number, id = crypto.randomUUID(), region = "UK") =>
	new Request(endpoint + "/checkout/" + region + "/" + packs, {
		method: "POST",
		body: "fixture",
		headers: { Origin: origin, "Idempotency-Key": id },
	});
const read = () => new Request(endpoint + "/stock", { headers: { Origin: origin } });

async function hold(stock: Stock, id: string, packs: number) {
	const result = await stock.reserve(id, "UK", packs);
	if (!result.ok) {
		throw new Error("Cannot reserve");
	}
	expect(await stock.attach(id, result.expires, "cs_test_" + id)).toBe(true);
}

async function signature(body: string, time = Math.floor(Date.now() / 1000)) {
	const encoder = new TextEncoder();
	const key = await crypto.subtle.importKey(
		"raw",
		encoder.encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["sign"],
	);
	const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(time + "." + body));
	return (
		"t=" +
		time +
		",v1=" +
		Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("")
	);
}

const data = (id: string, status = "complete", payment = "paid") => ({
	id: "cs_test_" + id,
	livemode: false,
	status,
	payment_status: payment,
});

async function event(stock: Stock, type: string, session: ReturnType<typeof data>) {
	const body = JSON.stringify({ type: "checkout.session." + type, data: { object: session } });
	const result = await handle(
		new Request(endpoint + "/stripe/webhook", {
			method: "POST",
			body,
			headers: { "Stripe-Signature": await signature(body) },
		}),
		bindings,
		stock,
	);
	expect(result.status).toBe(204);
}

async function signedInventory() {
	const stock = create();
	await runInDurableObject(stock, (_, state) => {
		state.storage.kv.put("webhook", secret);
	});
	return stock;
}

afterEach(() => {
	vi.restoreAllMocks();
});

it("reserves atomically across regions and rejects stale orders before Stripe", async () => {
	const stock = create();
	const response = await handle(read(), bindings, stock);
	expect(response.headers.get("Cache-Control")).toBe("no-store");
	expect(response.headers.get("Access-Control-Allow-Origin")).toBe(origin);
	expect(await response.json()).toEqual({ available: 13, soldOut: false });
	const results = await Promise.all([stock.reserve("a", "UK", 8), stock.reserve("b", "Japan", 8)]);
	expect(results.filter((result) => result.ok)).toHaveLength(1);
	const stripe = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("No checkout expected"));
	const stale = await handle(order(6, crypto.randomUUID(), "Europe"), bindings, stock);
	expect(stale.status).toBe(409);
	expect(await stale.json()).toEqual({ available: 5, soldOut: false });
	expect(stripe).not.toHaveBeenCalled();
	await evictDurableObject(stock);
	expect(await stock.stock()).toEqual({ available: 5, soldOut: false });
});

it("deduplicates retries, counts packs once, and ignores forged, stale or unrelated events", async () => {
	const stock = await signedInventory();
	const id = crypto.randomUUID();
	const url = "https://checkout.stripe.com/c/pay/fixture";
	const stripe = vi.spyOn(globalThis, "fetch");
	const session = data(id.replaceAll("-", ""));
	stripe.mockImplementation((_, init) => {
		const form = new URLSearchParams(String(init?.body));
		return Promise.resolve(
			Response.json({
				...session,
				status: "open",
				payment_status: "unpaid",
				expires_at: Number(form.get("expires_at")),
				url,
				currency: "gbp",
				amount_subtotal: 2400,
				shipping_options: [{ shipping_amount: 600 }],
				automatic_tax: { enabled: false },
			}),
		);
	});
	expect(await (await handle(order(1, id), bindings, stock)).json()).toEqual({ url });
	expect(await (await handle(order(1, id), bindings, stock)).json()).toEqual({ url });
	expect(stripe.mock.calls[0][1]?.body).toBe(stripe.mock.calls[1][1]?.body);
	expect(await stock.stock()).toEqual({ available: 12, soldOut: false });
	expect((await handle(order(2, id), bindings, stock)).status).toBe(409);
	const body = JSON.stringify({
		type: "checkout.session.expired",
		data: { object: { ...session, status: "expired", payment_status: "unpaid" } },
	});
	expect(await stock.notify(body, await signature(body + " "))).toBe(false);
	expect(await stock.notify(body, await signature(body, 1))).toBe(false);
	expect(await stock.notify(body, "t=1,v1=bogus")).toBe(false);
	await event(stock, "expired", {
		...session,
		livemode: true,
		status: "expired",
		payment_status: "unpaid",
	});
	await event(stock, "completed", data("other"));
	await event(stock, "completed", session);
	await event(stock, "completed", session);
	await event(stock, "expired", { ...session, status: "expired", payment_status: "unpaid" });
	expect(await stock.stock()).toEqual({ available: 12, soldOut: false });
	await hold(stock, "rest", 12);
	expect(await stock.stock()).toEqual({ available: 0, soldOut: false });
	await event(stock, "completed", data("rest", "complete", "unpaid"));
	expect(await stock.stock()).toEqual({ available: 0, soldOut: false });
	await event(stock, "async_payment_succeeded", data("rest"));
	expect(await stock.stock()).toEqual({ available: 0, soldOut: true });
	expect((await handle(order(1), bindings, stock)).status).toBe(409);
});

it("returns expired and failed reservations, including delayed payments, exactly once", async () => {
	const stock = await signedInventory();
	await hold(stock, "first", 3);
	await hold(stock, "second", 5);
	expect((await stock.stock()).available).toBe(5);
	await event(stock, "completed", data("first", "complete", "unpaid"));
	await event(stock, "expired", data("second", "expired", "unpaid"));
	await event(stock, "expired", data("second", "expired", "unpaid"));
	expect((await stock.stock()).available).toBe(10);
	await event(stock, "async_payment_failed", data("first", "complete", "unpaid"));
	expect((await stock.stock()).available).toBe(13);
});

it("reconciles missed payments and expirations from Stripe and retains unknown holds", async () => {
	const stock = create();
	await hold(stock, "paid", 3);
	await hold(stock, "expired", 4);
	await hold(stock, "pending", 6);
	vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
		const id = String(input).split("cs_test_")[1];
		if (id === "pending") {
			return Promise.reject(new Error("offline"));
		}
		return Promise.resolve(Response.json(id === "paid" ? data(id) : data(id, "expired", "unpaid")));
	});
	vi.spyOn(console, "error").mockImplementation(() => {});
	expect(await runDurableObjectAlarm(stock)).toBe(true);
	expect(await stock.stock()).toEqual({ available: 4, soldOut: false });
	expect(await runDurableObjectAlarm(stock)).toBe(true);
	expect(await stock.stock()).toEqual({ available: 4, soldOut: false });
});

it("releases a new hold after a rejected checkout and preserves an existing one on retry failure", async () => {
	const stock = create();
	vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Stripe unavailable"));
	expect((await handle(order(4), bindings, stock)).status).toBe(502);
	expect((await stock.stock()).available).toBe(13);
	const id = crypto.randomUUID();
	await hold(stock, id, 3);
	expect((await handle(order(3, id), bindings, stock)).status).toBe(502);
	expect((await stock.stock()).available).toBe(10);
});

it("registers only the checkout events and handles restricted API keys", async () => {
	const stripe = vi
		.spyOn(globalThis, "fetch")
		.mockResolvedValueOnce(Response.json({ secret, livemode: true }))
		.mockResolvedValueOnce(new Response(null, { status: 403 }));
	expect(await registerWebhook("fake")).toBe(secret);
	const [url, init] = stripe.mock.calls[0];
	expect(url).toBe("https://api.stripe.com/v1/webhook_endpoints");
	const params = new URLSearchParams(String(init?.body));
	expect(params.get("url")).toBe("https://njoya-checkout.njoyastudios.workers.dev/stripe/webhook");
	expect(params.getAll("enabled_events[]")).toEqual([
		"checkout.session.completed",
		"checkout.session.async_payment_succeeded",
		"checkout.session.async_payment_failed",
		"checkout.session.expired",
	]);
	expect(await registerWebhook("fake")).toBeNull();
});

it("checks earlier sessions once without charging the opening count for prior sales", async () => {
	const previous = {
		id: "cs_live_first",
		livemode: true,
		created: Date.parse("2026-12-23T15:40:00Z") / 1000,
		expires_at: Date.now() / 1000 + 3600,
		metadata: { packs: "2", shipping_region: "UK" },
		success_url: "https://njoyastudios.com/products/?checkout=returned",
		payment_status: "paid",
		status: "complete",
	};
	const open = { ...previous, id: "cs_live_open", payment_status: "unpaid", status: "open" };
	const recent = {
		...previous,
		id: "cs_live_recent",
		created: Date.parse("2026-12-23T16:11:00Z") / 1000,
	};
	const stripe = vi
		.spyOn(globalThis, "fetch")
		.mockResolvedValueOnce(
			Response.json({
				data: [recent, { ...recent, id: "cs_live_other", success_url: "https://example.com" }],
				has_more: true,
			}),
		)
		.mockResolvedValueOnce(
			Response.json({
				data: [previous, open, { ...open, id: "cs_live_expired", status: "expired" }],
				has_more: false,
			}),
		);
	const prior = await previousCheckouts("fake");
	expect(prior.map((o) => [o.session, o.packs, o.paid])).toEqual([
		["cs_live_recent", 2, true],
		["cs_live_open", 2, false],
	]);
	expect(stripe.mock.calls[1][0]).toContain("starting_after=cs_live_other");
});

it("serves stock through the Worker and refuses unsigned callbacks", async () => {
	const response = await exports.default.fetch(read());
	expect(response.status).toBe(200);
	expect(await response.json()).toEqual({ available: 13, soldOut: false });
	const result = await exports.default.fetch(endpoint + "/stripe/webhook", {
		method: "POST",
		body: "{}",
	});
	expect(result.status).toBe(400);
	expect((await exports.default.fetch(endpoint + "/stock")).status).toBe(403);
});

it("expires only older unpaid sessions without an active payment and waits for Stripe confirmation", async () => {
	const stock = create();
	const ids = [
		"prior-abandoned",
		"prior-young",
		"prior-processing",
		"prior-paid",
		"prior-rejected",
		"new",
	];
	for (const id of ids) {
		const result = await stock.reserve(id, "UK", 1);
		if (!result.ok) {
			throw new Error("Hold failed");
		}
		await stock.attach(id, result.expires, id.replace("prior-", ""));
	}
	const expired: Array<string> = [];
	vi.spyOn(console, "error").mockImplementation(() => {});
	vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
		const [id, action] = String(input).split("sessions/")[1].split("/");
		const session = {
			id,
			livemode: false,
			created: Math.floor(Date.now() / 1000) - (id === "young" ? 120 : 1850),
			status: id === "paid" ? "complete" : "open",
			payment_status: id === "paid" ? "paid" : "unpaid",
			payment_intent: id === "processing" ? { status: "processing" } : null,
		};
		if (action === "expire" && init?.method === "POST") {
			expired.push(id);
			return Promise.resolve(
				id === "rejected"
					? new Response(null, { status: 400 })
					: Response.json({ ...session, status: "expired" }),
			);
		}
		return Promise.resolve(Response.json(session));
	});
	await runDurableObjectAlarm(stock);
	expect(expired.sort()).toEqual(["abandoned", "rejected"]);
	expect((await stock.stock()).available).toBe(8);
});

it("bounds incoming webhook bytes while preserving a signed UTF-8 body split over chunks", async () => {
	const stock = await signedInventory();
	const prefix = '{"type":"ignored","note":"';
	const suffix = '£"}';
	const encoder = new TextEncoder();
	const body = prefix + "x".repeat(262_144 - encoder.encode(prefix + suffix).length) + suffix;
	const send = async (text: string) => {
		const bytes = encoder.encode(text);
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(bytes.slice(0, -3));
				controller.enqueue(bytes.slice(-3));
				controller.close();
			},
		});
		const request = new Request(endpoint + "/stripe/webhook", {
			method: "POST",
			headers: { "Stripe-Signature": await signature(text) },
			body: stream,
		});
		expect(request.headers.has("Content-Length")).toBe(false);
		return handle(request, bindings, stock);
	};
	expect((await send(body)).status).toBe(204);
	expect((await send(body + " ")).status).toBe(400);
});

it("frees the quick checkout slot only on confirmed payment or release", async () => {
	const stock = await signedInventory();
	for (const outcome of ["expired", "completed"]) {
		const holdId = crypto.randomUUID();
		const result = await stock.reserve(holdId, "UK", 1, true);
		if (!result.ok) {
			throw new Error("Expected a quick checkout");
		}
		expect(await stock.attach(holdId, result.expires, "cs_test_" + holdId)).toBe(true);
		await event(stock, "completed", data(holdId, "complete", "unpaid"));
		expect(await stock.reserve("another", "UK", 1, true)).toMatchObject({
			verificationRequired: true,
		});
		await event(
			stock,
			outcome,
			outcome === "expired" ? data(holdId, "expired", "unpaid") : data(holdId),
		);
	}
	expect(await stock.reserve("another", "UK", 1, true)).toMatchObject({ ok: true });
	expect((await stock.stock()).available).toBe(11);
});
