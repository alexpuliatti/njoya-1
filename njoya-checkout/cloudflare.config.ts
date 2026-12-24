import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "njoya-checkout",
		workersDev: true,
		previewUrls: false,
		compatibilityDate: "2026-12-23",
		entrypoint,
		exports: {
			PackInventory: exports.durableObject({ storage: "sqlite" }),
		},
		observability: {
			enabled: true,
			logs: { enabled: true },
			traces: { enabled: true, headSamplingRate: 0.05 },
			issues: { enabled: true },
		},
		env: {
			STRIPE_SECRET_KEY: bindings.secret(),
			TURNSTILE_SECRET: bindings.secret(),
			CHECKOUT_LIMIT: bindings.rateLimit({
				namespace: "5252",
				simple: { limit: 15, period: 60 },
			}),
		},
	},
});
