import { exports } from "cloudflare:workers";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { handle } from "../src/index.ts";

const site = "https://njoyastudios.com";
const endpoint = "https://example.com";
const verify = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const id = crypto.randomUUID();
const env = {
	STRIPE_SECRET_KEY: "rk_test_fixture",
	TURNSTILE_SECRET: "local-only",
	CHECKOUT_LIMIT: { limit: () => Promise.resolve({ success: true }) },
};
const makeInventory = () => exports.PackInventory.getByName(crypto.randomUUID());
const proof = { success: true, action: "checkout", hostname: "njoyastudios.com", cdata: id };
const request = (body?: string) =>
	new Request(endpoint + "/checkout/UK/13", {
		method: "POST",
		headers: { Origin: site, "Idempotency-Key": id },
		body,
	});

afterEach(() => {
	vi.restoreAllMocks();
});

it("keeps all packs available when verification is absent, invalid or unavailable", async () => {
	const inventory = makeInventory();
	const api = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
	for (const body of [undefined, "", "£".repeat(1025)]) {
		expect((await handle(request(body), env, inventory)).status).toBe(403);
	}
	expect((await handle(request("proof"), { ...env, TURNSTILE_SECRET: "" }, inventory)).status).toBe(
		403,
	);
	expect(api).not.toHaveBeenCalled();
	for (const result of [
		{ ...proof, success: false },
		{ ...proof, hostname: "localhost" },
		{ ...proof, action: "another" },
		{ ...proof, cdata: crypto.randomUUID() },
		{},
	]) {
		api.mockResolvedValueOnce(Response.json(result));
		expect((await handle(request("invalid"), env, inventory)).status).toBe(403);
	}
	api.mockResolvedValueOnce(new Response("offline", { status: 503 }));
	api.mockResolvedValueOnce(new Response("not JSON"));
	for (let i = 0; i < 3; i++) {
		expect((await handle(request("proof"), env, inventory)).status).toBe(403);
	}
	expect(api.mock.calls.every(([url]) => url === verify)).toBe(true);
	expect(await inventory.stock()).toEqual({ available: 13, soldOut: false });
});

it("honors a verified bulk checkout, rejects a replay and reuses the same hold on a fresh retry", async () => {
	const inventory = makeInventory();
	const used = new Set<string>();
	const stripeCalls: Array<string> = [];
	vi.spyOn(globalThis, "fetch").mockImplementation((url, init) => {
		const params = new URLSearchParams(String(init?.body));
		if (url === verify) {
			expect(params.get("secret")).toBe(env.TURNSTILE_SECRET);
			const token = params.get("response") ?? "";
			if (used.has(token)) {
				return Promise.resolve(Response.json({ success: false }));
			}
			used.add(token);
			return Promise.resolve(Response.json(proof));
		}
		expect(url).toBe("https://api.stripe.com/v1/checkout/sessions");
		stripeCalls.push(new Headers(init?.headers).get("Idempotency-Key") ?? "");
		return Promise.resolve(
			Response.json({
				id: "cs_test_order",
				livemode: false,
				currency: "gbp",
				amount_subtotal: 31_200,
				shipping_options: [{ shipping_amount: 1320 }],
				automatic_tax: { enabled: false },
				expires_at: Number(params.get("expires_at")),
				url: "https://checkout.stripe.com/c/pay/fixture",
			}),
		);
	});
	const result = await handle(request("first"), env, inventory);
	expect(result.status).toBe(200);
	expect((await handle(request("first"), env, inventory)).status).toBe(403);
	expect((await handle(request("second"), env, inventory)).status).toBe(200);
	expect(stripeCalls).toEqual(["njoya-52-" + id, "njoya-52-" + id]);
	expect(await inventory.stock()).toEqual({ available: 0, soldOut: false });
});

it("applies response protections without changing stock, preflight or webhook access", async () => {
	const api = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("unexpected network call"));
	const inventory = makeInventory();
	for (const [path, method, status] of [
		["/health", "GET", 200],
		["/stock", "GET", 200],
		["/checkout/UK/1", "OPTIONS", 204],
		["/stripe/webhook", "POST", 400],
	] as const) {
		const response = await handle(
			new Request(endpoint + path, { method, headers: { Origin: site } }),
			env,
			inventory,
		);
		expect(response.status).toBe(status);
		expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
		expect(response.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
		expect(response.headers.get("Cache-Control")).toBe("no-store");
		if (method === "OPTIONS") {
			expect(response.headers.get("Access-Control-Allow-Origin")).toBe(site);
		}
	}
	expect(api).not.toHaveBeenCalled();
});

it("allows only one unverified single across regions and preserves the last pack", async () => {
	const inventory = makeInventory();
	const a = crypto.randomUUID();
	const b = crypto.randomUUID();
	const results = await Promise.all([
		inventory.reserve(a, "UK", 1, true),
		inventory.reserve(b, "Europe", 1, true),
	]);
	expect(results.filter((item) => item.ok)).toHaveLength(1);
	expect(results.find((item) => !item.ok)).toMatchObject({ verificationRequired: true });
	expect((await inventory.stock()).available).toBe(12);
	expect(await inventory.reserve("bulk", "USA", 2, true)).toMatchObject({
		verificationRequired: true,
	});
	const last = makeInventory();
	await last.reserve("verified", "UK", 12);
	expect(await last.reserve("final", "UK", 1, true)).toMatchObject({ verificationRequired: true });
	expect(await last.reserve("final", "UK", 1)).toMatchObject({ ok: true });
});

const quick = (key: string, body?: string) =>
	new Request(endpoint + "/checkout/UK/1", {
		method: "POST",
		headers: { Origin: site, "Idempotency-Key": key },
		body,
	});

it("keeps a quick checkout working without Turnstile, escalating another buyer before Stripe", async () => {
	const inventory = makeInventory();
	const api = vi.spyOn(globalThis, "fetch").mockImplementation((url, init) => {
		if (url === verify) {
			return Promise.resolve(Response.json(proof));
		}
		const params = new URLSearchParams(String(init?.body));
		return Promise.resolve(
			Response.json({
				id:
					"cs_test_" +
					String(new Headers(init?.headers).get("Idempotency-Key")).replaceAll("-", ""),
				livemode: false,
				currency: "gbp",
				amount_subtotal: 2400,
				shipping_options: [{ shipping_amount: 600 }],
				automatic_tax: { enabled: false },
				expires_at: Number(params.get("expires_at")),
				url: "https://checkout.stripe.com/c/pay/fixture",
			}),
		);
	});
	const first = crypto.randomUUID();
	const unavailable = { ...env, TURNSTILE_SECRET: "" };
	expect((await handle(quick(first, "invalid"), unavailable, inventory)).status).toBe(403);
	expect((await handle(quick(first), unavailable, inventory)).status).toBe(200);
	expect((await handle(quick(first), unavailable, inventory)).status).toBe(200);
	expect((await handle(quick(id), unavailable, inventory)).status).toBe(428);
	expect(api).toHaveBeenCalledTimes(2);
	expect(
		api.mock.calls.every(([url]) => url === "https://api.stripe.com/v1/checkout/sessions"),
	).toBe(true);
	expect((await inventory.stock()).available).toBe(12);
	expect((await handle(quick(id, "valid"), env, inventory)).status).toBe(200);
	expect((await inventory.stock()).available).toBe(11);
	expect((await handle(quick(id), env, inventory)).status).toBe(428);
});
