import { DurableObject } from "cloudflare:workers";
import { events, registerWebhook, stripe, verifySignature } from "./stripe.ts";

const initialStock = 13;
const minute = 60_000;
const holdSeconds = 30 * 60 + 5;
const confirmedAt = Date.parse("2026-12-23T16:10:00Z") / 1000;
const prefix = "order:";
type Reservation = {
	id: string;
	region: string;
	packs: number;
	expires: number;
	session?: string;
	paid?: boolean;
	quick?: boolean;
};
type Session = {
	created?: number;
	id: string;
	livemode: boolean;
	status: string;
	payment_status: string;
	payment_intent?: { status?: string } | string | null;
};
type Notification = { type: string; data: { object: Session } };
type Start =
	| { ok: true; expires: number; session?: string }
	| { ok: false; busy: boolean; verificationRequired?: boolean };

type PreviousSession = Session & {
	created: number;
	expires_at: number;
	metadata?: { packs?: string; shipping_region?: string; edition?: string };
	success_url?: string;
};

// One-time cutover from the old Worker. Its Checkout Sessions can remain open
// for 24 hours. Never subtract the two packs already counted by the studio.
export async function previousCheckouts(key: string) {
	const orders: Array<Reservation> = [];
	const params = new URLSearchParams({
		"created[gte]": String(confirmedAt - 86_400),
		limit: "100",
	});
	for (;;) {
		const response = await stripe(key, "checkout/sessions?" + params.toString());
		if (!response.ok) {
			throw new Error("Cannot list Checkout Sessions");
		}
		const page = await response.json<{ data: Array<PreviousSession>; has_more: boolean }>();
		for (const session of page.data) {
			const packs = Number(session.metadata?.packs);
			const region = session.metadata?.shipping_region;
			if (
				!session.livemode ||
				!session.id.startsWith("cs_live_") ||
				session.metadata?.edition ||
				session.success_url !== "https://njoyastudios.com/products/?checkout=returned" ||
				!region ||
				!Number.isInteger(packs) ||
				packs < 1 ||
				(session.status !== "open" && session.status !== "complete") ||
				(session.payment_status === "paid" && session.created < confirmedAt)
			) {
				continue;
			}
			orders.push({
				id: "prior-" + session.id,
				session: session.id,
				region,
				packs,
				expires: session.expires_at,
				paid: session.payment_status === "paid",
			});
		}
		const last = page.data.at(-1);
		if (!last || !page.has_more) {
			return orders;
		}
		params.set("starting_after", last.id);
	}
}

// Exactly one SQLite-backed object for this edition in each Stripe mode.
// Only active holds and sales are retained.
// Never store a checkout URL, payment details, address, name or customer email.
export class PackInventory extends DurableObject<Env> {
	private get kv() {
		return this.ctx.storage.kv;
	}

	private orders() {
		return Array.from(this.kv.list<Reservation>({ prefix }), ([, order]) => order);
	}

	private get live() {
		return this.env.STRIPE_SECRET_KEY?.includes("_live_") ?? false;
	}

	private get signingSecret() {
		return (
			(this.env as Env & { STRIPE_WEBHOOK_SECRET?: string }).STRIPE_WEBHOOK_SECRET ??
			this.kv.get<string>("webhook")
		);
	}

	private setup?: Promise<void>;

	// The production rollout reads only sessions that could still affect this
	// edition. Concurrent requests await the same cutover before reserving.
	async prepare() {
		if (!this.live || this.kv.get("initialized")) {
			return;
		}
		this.setup ??= this.initialize().finally(() => {
			this.setup = undefined;
		});
		await this.setup;
	}

	private async initialize() {
		if (!this.signingSecret && !this.kv.get("registration")) {
			try {
				const secret = await registerWebhook(this.env.STRIPE_SECRET_KEY);
				if (secret) {
					this.kv.put("webhook", secret);
				}
				this.kv.put("registration", secret ? "ready" : "restricted");
			} catch {
				this.kv.put("registration", "unavailable");
				console.error({ reason: "inventory_webhook_unavailable" });
			}
		}
		try {
			const prior = await previousCheckouts(this.env.STRIPE_SECRET_KEY);
			if (prior.some((item) => !item.paid)) {
				await this.ctx.storage.setAlarm(Date.now() + minute);
			}
			for (const item of prior) {
				this.kv.put(prefix + item.id, item);
			}
			this.kv.put("initialized", "checked");
		} catch {
			console.error({ reason: "inventory_cutover_unavailable" });
			if (!this.signingSecret) {
				throw new Error("Cannot verify payments");
			}
			this.kv.put("initialized", "webhook-only");
		}
	}

	status() {
		return {
			webhook: Boolean(this.signingSecret),
			registration: this.kv.get<string>("registration"),
			cutover: this.kv.get<string>("initialized"),
		};
	}

	// Give the studio a private tally in Workers Logs without exposing order
	// details or sales figures to the public stock endpoint.
	private lastBalance?: string;
	stock() {
		const orders = this.orders();
		const paid = orders.reduce((n, item) => n + (item.paid ? item.packs : 0), 0);
		const held = orders.reduce((n, item) => n + (item.paid ? 0 : item.packs), 0);
		const available = Math.max(0, initialStock - held - paid);
		const balance = [paid, held].join("/");
		if (this.live && this.lastBalance !== balance) {
			this.lastBalance = balance;
			console.log({ message: "inventory_balance", available, held, paid });
		}
		return { available, soldOut: paid >= initialStock };
	}

	async reserve(id: string, region: string, packs: number, quick = false): Promise<Start> {
		// No await between checking stock and saving the hold. A second request
		// for the last pack sees this write before either request contacts Stripe.
		const existing = this.kv.get<Reservation>(prefix + id);
		if (existing) {
			if (
				existing.paid ||
				existing.region !== region ||
				existing.packs !== packs ||
				existing.expires * 1000 <= Date.now()
			) {
				return { ok: false, busy: false };
			}
			if (quick && !existing.quick) {
				return { ok: false, busy: false, verificationRequired: true };
			}
			if (!existing.session) {
				return { ok: false, busy: true };
			}
			return { ok: true, expires: existing.expires, session: existing.session };
		}
		const available = this.stock().available;
		if (!Number.isInteger(packs) || packs < 1 || packs > available) {
			return { ok: false, busy: false };
		}
		// One outstanding single-pack checkout can skip the challenge across
		// all regions, and only while another pack remains. No network calls
		// between checking this condition and persisting the reservation.
		if (
			quick &&
			(packs !== 1 || available <= 1 || this.orders().some((order) => order.quick && !order.paid))
		) {
			return { ok: false, busy: false, verificationRequired: true };
		}
		// Stripe requires a minimum of 30 minutes from receipt of the API call.
		const expires = Math.ceil(Date.now() / 1000) + holdSeconds;
		this.kv.put(prefix + id, { id, region, packs, expires, quick });
		if ((await this.ctx.storage.getAlarm()) === null) {
			await this.ctx.storage.setAlarm(Date.now() + minute);
		}
		return { ok: true, expires };
	}

	// The Worker must attach a session before disclosing its URL to a buyer.
	// An unsuccessful retry must never release the original customer's hold.
	attach(id: string, expires: number, session: string | null) {
		const order = this.kv.get<Reservation>(prefix + id);
		if (!order || order.expires !== expires || order.paid) {
			return false;
		}
		if (order.session) {
			return order.session === session;
		}
		if (!session) {
			this.kv.delete(prefix + id);
			return false;
		}
		this.kv.put(prefix + id, { ...order, session });
		this.stock();
		return true;
	}

	private settle(session: Session, failed = false) {
		if (session?.livemode !== this.live || !session.id) {
			return;
		}
		const order = this.orders().find((item) => item.session === session.id);
		// Terminal states are idempotent, including reordered deliveries, and
		// other Stripe products cannot affect this edition.
		if (!order || order.paid) {
			return;
		}
		if (session.payment_status === "paid") {
			this.kv.put(prefix + order.id, { ...order, paid: true });
		} else if (session.payment_status === "unpaid" && (session.status === "expired" || failed)) {
			this.kv.delete(prefix + order.id);
		}
		this.stock();
	}

	async notify(body: string, signature: string) {
		const secret = this.signingSecret;
		if (!secret || !(await verifySignature(body, signature, secret))) {
			return false;
		}
		let event: Notification;
		try {
			event = await new Response(body).json<Notification>();
		} catch {
			return false;
		}
		if (events.includes(event.type)) {
			this.settle(event.data.object, event.type === "checkout.session.async_payment_failed");
		}
		return true;
	}

	// Reconcile missed webhooks. Never free a published session based solely
	// on wall time: an asynchronous payment may still be processing.
	async alarm() {
		const active = this.orders().filter((item) => !item.paid);
		if (!active.length) {
			return;
		}
		await this.ctx.storage.setAlarm(Date.now() + minute);
		for (const order of active) {
			if (!order.session) {
				// Worker failed before it could return a URL. Ignore late attaches.
				if (Date.now() > (order.expires - holdSeconds) * 1000 + minute) {
					this.attach(order.id, order.expires, null);
				}
				continue;
			}
			try {
				const path = "checkout/sessions/" + encodeURIComponent(order.session);
				const result = await stripe(this.env.STRIPE_SECRET_KEY, path);
				if (!result.ok) {
					throw new Error("Cannot read Checkout Session");
				}
				const session = await result.json<Session>();
				if (session.id !== order.session) {
					continue;
				}
				const earlier = order.id === "prior-" + session.id;
				if (session.payment_status !== "unpaid" || (session.status !== "complete" && !earlier)) {
					this.settle(session);
					continue;
				}
				let current = session;
				if (typeof session.payment_intent === "string") {
					const expanded = await stripe(
						this.env.STRIPE_SECRET_KEY,
						path + "?expand[]=payment_intent",
					);
					if (!expanded.ok) {
						throw new Error("Cannot verify pending payment");
					}
					current = await expanded.json<Session>();
					if (current.id !== order.session) {
						continue;
					}
				}
				const intent = current.payment_intent;
				const failed = Boolean(
					intent &&
					typeof intent !== "string" &&
					(intent.status === "canceled" || intent.status === "requires_payment_method"),
				);
				// Only the previous Worker's open, unpaid sessions need manual expiry.
				// Confirm the actual state at Stripe and let Stripe arbitrate any race.
				if (
					earlier &&
					current.livemode === this.live &&
					current.status === "open" &&
					current.payment_status === "unpaid" &&
					(intent === null || failed) &&
					current.created &&
					current.created * 1000 <= Date.now() - 30 * minute
				) {
					const expired = await stripe(
						this.env.STRIPE_SECRET_KEY,
						path + "/expire",
						new URLSearchParams(),
						"njoya-expire-" + order.session,
					);
					if (!expired.ok) {
						throw new Error("Cannot expire previous session");
					}
					current = await expired.json<Session>();
					if (current.id !== order.session) {
						continue;
					}
				}
				this.settle(current, current.status === "complete" && failed);
			} catch {
				console.error({ reason: "inventory_reconciliation_failed" });
			}
		}
	}
}
