import catalog from "../docs/52-plus-2-shipping-rates.json";

import { maxPacksPerOrder } from "./52-plus-2-limits.mjs";

export type Region = keyof typeof catalog.regions;

const packPence = 2000;

export const ukVatPercent = 20;

// The catalogue contains pre-VAT delivery costs. Calculate in pence, once
// per pack and once per shipment, for both the site and the checkout Worker.
export function quoteOrder(region: Region, quantity: number) {
  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > maxPacksPerOrder
  )
    return;
  const rate = catalog.regions[region].find(
    ({ minPacks, maxPacks }) => minPacks <= quantity && quantity <= maxPacks,
  );

  if (!rate) return;
  const percent = region === "UK" ? ukVatPercent : 0;
  const packVat = Math.round((packPence * percent) / 100);
  const shippingVat = Math.round((rate.amountPence * percent) / 100);
  const unitAmount = packPence + packVat;
  const shippingAmount = rate.amountPence + shippingVat;

  return {
    region,
    quantity,
    unitAmount,
    shippingAmount,
    shippingRateId: region === "UK" ? undefined : rate.shippingRateId,
    cardsVat: packVat * quantity,
    shippingVat,
    total: unitAmount * quantity + shippingAmount,
  };
}
