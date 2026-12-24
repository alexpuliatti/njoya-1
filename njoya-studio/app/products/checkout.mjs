import { maxPacksPerOrder } from "../../lib/52-plus-2-limits.mjs";

const service = "https://njoya-checkout.njoyastudios.workers.dev";
export const destinations = ["UK", "Europe", "USA", "China", "Japan"].map(
  (name) => ({ name }),
);

async function readStock(response) {
  const { available, soldOut } = await response.json();
  if (
    !Number.isInteger(available) ||
    available < 0 ||
    available > maxPacksPerOrder ||
    typeof soldOut !== "boolean" ||
    (soldOut && available !== 0)
  )
    throw new Error("Invalid stock");
  return { available, soldOut };
}

export async function fetchStock(signal) {
  const response = await fetch(service + "/stock", {
    signal,
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) throw new Error("Stock unavailable");
  return readStock(response);
}

export class VerificationRequired extends Error {}

export class StockChanged extends Error {
  constructor(stock) {
    super("Stock changed");
    this.stock = stock;
  }
}

export function checkoutFor(region) {
  return destinations.find(({ name }) => name === region);
}

export async function createCheckout(region, packs, id, signal, token) {
  if (
    !checkoutFor(region) ||
    !Number.isInteger(packs) ||
    packs < 1 ||
    packs > maxPacksPerOrder
  ) {
    throw new Error("Invalid order");
  }
  if (!(packs === 1 && token === undefined) &&
      (typeof token !== "string" || !token || token.length > 2048))
    throw new Error("Verification required");
  const response = await fetch(`${service}/checkout/${region}/${packs}`, {
    method: "POST",
    headers: { "Idempotency-Key": id },
    body: token,
    redirect: "error",
    signal,
  });

  if (response.status === 428) throw new VerificationRequired();
  if (response.status === 409)
    throw new StockChanged(await readStock(response));
  if (!response.ok) throw new Error("Checkout unavailable");
  const { url } = await response.json();

  if (
    typeof url !== "string" ||
    !url.startsWith("https://checkout.stripe.com/")
  ) {
    throw new Error("Invalid checkout URL");
  }

  return url;
}

// Match named zones and their legacy spellings, never offsets or language.
// The device suggests a checkout. Only a shipping choice determines the URL.
const zonesByRegion = {
  UK: ["Europe/London", "Europe/Belfast", "GB", "GB-Eire"],
  Europe: [
    "Europe/Amsterdam",
    "Europe/Andorra",
    "Europe/Athens",
    "Europe/Belgrade",
    "Europe/Berlin",
    "Europe/Bratislava",
    "Europe/Brussels",
    "Europe/Bucharest",
    "Europe/Budapest",
    "Europe/Busingen",
    "Europe/Chisinau",
    "Europe/Copenhagen",
    "Europe/Dublin",
    "Europe/Gibraltar",
    "Europe/Helsinki",
    "Europe/Kiev",
    "Europe/Kyiv",
    "Europe/Lisbon",
    "Europe/Ljubljana",
    "Europe/Luxembourg",
    "Europe/Madrid",
    "Europe/Malta",
    "Europe/Mariehamn",
    "Europe/Monaco",
    "Europe/Nicosia",
    "Europe/Oslo",
    "Europe/Paris",
    "Europe/Podgorica",
    "Europe/Prague",
    "Europe/Riga",
    "Europe/Rome",
    "Europe/San_Marino",
    "Europe/Sarajevo",
    "Europe/Skopje",
    "Europe/Sofia",
    "Europe/Stockholm",
    "Europe/Tallinn",
    "Europe/Tirane",
    "Europe/Vaduz",
    "Europe/Vatican",
    "Europe/Vienna",
    "Europe/Vilnius",
    "Europe/Warsaw",
    "Europe/Zagreb",
    "Europe/Zurich",
    "Europe/Tiraspol",
    "Europe/Uzhgorod",
    "Europe/Zaporozhye",
    "Atlantic/Azores",
    "Atlantic/Canary",
    "Atlantic/Faroe",
    "Atlantic/Faeroe",
    "Atlantic/Madeira",
    "Atlantic/Reykjavik",
    "Asia/Nicosia",
    "Asia/Famagusta",
    "Africa/Ceuta",
    "Eire",
    "Iceland",
    "Poland",
    "Portugal",
  ],
  USA: [
    "America/Adak",
    "America/Anchorage",
    "America/Boise",
    "America/Chicago",
    "America/Denver",
    "America/Detroit",
    "America/Indianapolis",
    "America/Juneau",
    "America/Kentucky/Louisville",
    "America/Kentucky/Monticello",
    "America/Indiana/Indianapolis",
    "America/Indiana/Knox",
    "America/Indiana/Marengo",
    "America/Indiana/Petersburg",
    "America/Indiana/Tell_City",
    "America/Indiana/Vevay",
    "America/Indiana/Vincennes",
    "America/Indiana/Winamac",
    "America/Los_Angeles",
    "America/Louisville",
    "America/Menominee",
    "America/Metlakatla",
    "America/New_York",
    "America/Nome",
    "America/North_Dakota/Beulah",
    "America/North_Dakota/Center",
    "America/North_Dakota/New_Salem",
    "America/Phoenix",
    "America/Sitka",
    "America/Yakutat",
    "Pacific/Honolulu",
    "America/Atka",
    "America/Fort_Wayne",
    "America/Knox_IN",
    "America/Shiprock",
    "US/Alaska",
    "US/Aleutian",
    "US/Arizona",
    "US/Central",
    "US/East-Indiana",
    "US/Eastern",
    "US/Hawaii",
    "US/Indiana-Starke",
    "US/Michigan",
    "US/Mountain",
    "US/Pacific",
    "Navajo",
  ],
  China: [
    "Asia/Shanghai",
    "Asia/Urumqi",
    "Asia/Chongqing",
    "Asia/Chungking",
    "Asia/Harbin",
    "Asia/Kashgar",
    "PRC",
  ],
  Japan: ["Asia/Tokyo", "Japan"],
};

export function regionForZone(timeZone) {
  return (
    Object.entries(zonesByRegion).find(([, zones]) =>
      zones.includes(timeZone),
    )?.[0] ?? ""
  );
}

export function deviceRegion() {
  try {
    return regionForZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return "";
  }
}
