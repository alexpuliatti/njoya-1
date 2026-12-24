const siteverify = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export async function verifiedBuyer(token: string, id: string, secret: string) {
	if (!secret || !token || token.length > 2048) {
		return false;
	}
	try {
		const response = await fetch(siteverify, {
			method: "POST",
			body: new URLSearchParams({ secret, response: token }),
			redirect: "error",
			signal: AbortSignal.timeout(5000),
		});
		if (!response.ok) {
			return false;
		}
		const result = await response.json<{
			success: boolean;
			hostname: string;
			action: string;
			cdata: string;
		}>();
		return (
			result.success === true &&
			result.hostname === "njoyastudios.com" &&
			result.action === "checkout" &&
			result.cdata === id
		);
	} catch {
		// Network and parsing failures cannot grant a reservation.
		return false;
	}
}
