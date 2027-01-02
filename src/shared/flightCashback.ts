// Portal destinations stay in the extension. The catalog can only supply numbers and known offer types.
export const sellers = {
  tripcom: "Trip.com",
  onetravel: "OneTravel",
  priceline: "Priceline",
  expedia: "Expedia",
  orbitz: "Orbitz",
  cheapoair: "CheapOair",
  agoda: "Agoda",
  travelocity: "Travelocity",
  kiwicom: "Kiwi.com",
  travelokaus: "Traveloka",
} as const;

export type Store = keyof typeof sellers;
export function storeFor(provider: string) {
  const name = provider.trim().toLowerCase();
  return (Object.keys(sellers) as Store[]).find((k) => {
    const seller = sellers[k].toLowerCase();
    return name === seller || (!seller.endsWith(".com") && name === `${seller}.com`);
  });
}

export const scopes = {
  standard: "Flights",
  "per-ticket": "Per ticket",
  "china-domestic": "China domestic",
  "except-china-domestic": "Excludes China domestic",
  express: "Express Deal flights",
  "regular-per-traveler": "Other flights · per traveler",
};
export type FlightRate = {
  store: Store;
  portal: "BeFrugal" | "TopCashback" | "Rakuten";
  scope: keyof typeof scopes;
  amount: number;
  unit: "USD" | "percent";
  checked: string;
};

export function portalUrl({ store, portal }: Pick<FlightRate, "store" | "portal">) {
  if (portal === "BeFrugal") return `https://www.befrugal.com/store/${store === "kiwicom" ? "kiwi" : store}/`;
  if (portal === "Rakuten")
    return `https://www.rakuten.com/shop/${store === "tripcom" ? "trip" : store === "kiwicom" ? "kiwi" : store}`;
  return `https://www.topcashback.com/${store === "tripcom" ? "trip-com" : store}/`;
}

export function freshRates(value: unknown, now = Date.now()): FlightRate[] | null {
  const catalog = value as { version?: unknown; market?: unknown; offers?: unknown };
  if (
    catalog?.version !== 1 ||
    catalog.market !== "US" ||
    !Array.isArray(catalog.offers) ||
    catalog.offers.length > 150
  )
    return null;
  const fresh: FlightRate[] = [];
  for (const row of catalog.offers) {
    if (
      !row ||
      typeof row.store !== "string" ||
      !Object.hasOwn(sellers, row.store) ||
      typeof row.scope !== "string" ||
      !Object.hasOwn(scopes, row.scope) ||
      !["BeFrugal", "TopCashback", "Rakuten"].includes(row.portal) ||
      !["USD", "percent"].includes(row.unit) ||
      !Number.isFinite(row.amount) ||
      row.amount <= 0 ||
      row.amount > (row.unit === "USD" ? 100 : 30) ||
      typeof row.checked !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(row.checked)
    )
      return null;
    const age = now - Date.parse(row.checked);
    if (age >= 0 && age < 3 * 86400000) fresh.push(row);
  }
  return fresh;
}

export const PORTAL_HOME_KEY = "mooPortalHome";
export function portalHome(value: unknown, agencyCurrency: string | undefined, locale: string) {
  if (value === "off" || (typeof value === "string" && /^[A-Z]{2}$/.test(value))) return value;
  const markets: Record<string, string> = {
    USD: "US",
    JPY: "JP",
    TWD: "TW",
    GBP: "GB",
    CAD: "CA",
    AUD: "AU",
    HKD: "HK",
    SGD: "SG",
  };
  const region = new Intl.Locale(locale).region;
  if (agencyCurrency) return markets[agencyCurrency] ?? (region === "US" ? undefined : region) ?? "";
  return region ?? "";
}
