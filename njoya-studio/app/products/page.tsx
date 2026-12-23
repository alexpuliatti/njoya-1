import type { Metadata } from "next";

import BuyNow from "./buy-now";
import Deck from "./deck";

import { maxPacksPerOrder } from "@/lib/52-plus-2-limits.mjs";
import { quoteOrder } from "@/lib/52-plus-2-pricing";
import { getDeck } from "@/lib/content/repository";

export const metadata: Metadata = {
  title: "52+2 Playing Cards",
  description: "Explore five cards from 52+2 by Ibby Njoya and Julian Song.",
};

export default async function ProductsPage() {
  // Only send the amounts displayed to shoppers, not the Stripe rate catalogue.
  const ukPrices = Array.from({ length: maxPacksPerOrder }, (_, i) => {
    const quote = quoteOrder("UK", i + 1);

    if (!quote) throw new Error(`Missing UK shipping for ${i + 1} packs`);
    const { unitAmount, shippingAmount, total } = quote;

    return { unitAmount, shippingAmount, total };
  });

  return (
    <Deck checkout={<BuyNow ukPrices={ukPrices} />} deck={await getDeck()} />
  );
}
