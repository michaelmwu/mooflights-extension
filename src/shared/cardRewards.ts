import type { BookingOption } from "./countryComparison";
import { normalizeGoogleFlightsCurrency } from "./googleFlightsBooking";

export const REWARDS_KEY = "mooFlightsCardRewards";

export type RewardRule = {
  label: string;
  unit: "points" | "miles" | "cash";
  rate: number;
  spend: number;
  currency: string;
  cents: number;
};

export type CardRewards = {
  enabled: boolean;
  direct: RewardRule;
  agency: RewardRule;
  overrides: { id: string; airline: string; rule: RewardRule }[];
};

const example: RewardRule = { label: "", unit: "points", rate: 5, spend: 1, currency: "USD", cents: 1.5 };
export const DEFAULT_REWARDS: CardRewards = {
  enabled: false,
  direct: example,
  agency: { ...example, rate: 3 },
  overrides: [],
};

function airlineKey(name: string): string {
  const key = name.trim().replace(/\s+/g, " ").toLowerCase();
  if (["nh", "ana", "all nippon airways", "ana (all nippon airways)"].includes(key)) return "ana";
  if (["aa", "american", "american airlines"].includes(key)) return "american airlines";
  return key;
}

function isRule(value: unknown): value is RewardRule {
  if (!value || typeof value !== "object") return false;
  const rule = value as RewardRule;
  return (
    typeof rule.label === "string" &&
    rule.label.length <= 60 &&
    Number.isFinite(rule.rate) &&
    rule.rate >= 0 &&
    (rule.unit === "cash"
      ? rule.rate < 100
      : (rule.unit === "points" || rule.unit === "miles") &&
        Number.isFinite(rule.spend) &&
        rule.spend > 0 &&
        Number.isFinite(rule.cents) &&
        rule.cents >= 0 &&
        Boolean(rule.currency) &&
        normalizeGoogleFlightsCurrency(rule.currency) === rule.currency &&
        (rule.currency !== "USD" || rule.rate * rule.cents < 100 * rule.spend))
  );
}

export function validRewards(value: unknown): value is CardRewards {
  if (!value || typeof value !== "object") return false;
  const settings = value as CardRewards;
  const seen = new Set<string>();
  return (
    typeof settings.enabled === "boolean" &&
    isRule(settings.direct) &&
    isRule(settings.agency) &&
    Array.isArray(settings.overrides) &&
    settings.overrides.every((entry) => {
      if (!entry || typeof entry.id !== "string" || typeof entry.airline !== "string" || !isRule(entry.rule))
        return false;
      const key = airlineKey(entry.airline);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
  );
}

export function rewardRule(settings: CardRewards, offer: BookingOption): RewardRule {
  if (!offer.isDirect) return settings.agency;
  return (
    settings.overrides.find(({ airline }) => airlineKey(airline) === airlineKey(offer.provider))?.rule ??
    settings.direct
  );
}

export type RewardEstimate = {
  rule: RewardRule;
  count: number | null;
  value: number;
  cost: number;
  fraction: number;
};

const precision = new Map<string, number>();
function roundedValue(amount: number, currency: string) {
  let digits = precision.get(currency);
  if (digits === undefined) {
    digits =
      new Intl.NumberFormat("en-US", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
    precision.set(currency, digits);
  }
  const scale = 10 ** digits;
  return Math.round(amount * scale) / scale;
}

export function estimateReward(
  offer: BookingOption,
  rule: RewardRule,
  rates: Record<string, number>,
): RewardEstimate | null {
  const currency = normalizeGoogleFlightsCurrency(offer.currency);
  if (!currency || !Number.isFinite(offer.price) || offer.price <= 0) return null;
  let count: number | null = null;
  let fraction = rule.rate / 100;
  if (rule.unit !== "cash") {
    const quoteRate = currency === "USD" ? 1 : rates[currency];
    const spendRate = rule.currency === "USD" ? 1 : rates[rule.currency];
    if (!(quoteRate > 0 && spendRate > 0)) return null;
    count = ((offer.price / quoteRate) * spendRate * rule.rate) / rule.spend;
    fraction = (spendRate * rule.rate * rule.cents) / (100 * rule.spend);
  }
  if (!(fraction >= 0 && fraction < 1)) return null;
  if (count !== null && !Number.isFinite(count)) return null;
  const value = roundedValue(offer.price * fraction, currency);
  if (!Number.isFinite(value)) return null;
  return { rule, count, fraction, value, cost: offer.price - value };
}

export function compareRewards(options: BookingOption[], settings: CardRewards, rates: Record<string, number>) {
  const estimates = new Map<BookingOption, RewardEstimate>();
  const currencies = new Set<string>();
  for (const offer of options) {
    const estimate = estimateReward(offer, rewardRule(settings, offer), rates);
    if (estimate) estimates.set(offer, estimate);
    currencies.add(offer.currency);
  }
  const comparable = currencies.size === 1 && estimates.size === options.length;
  const cost = (offer: BookingOption) => estimates.get(offer)?.cost ?? offer.price;
  const sorted = comparable ? [...options].sort((a, b) => cost(a) - cost(b) || a.price - b.price) : options;
  const direct = sorted.find((o) => o.isDirect);
  const agency = sorted.find((o) => !o.isDirect);
  const comparison =
    comparable && direct && agency
      ? {
          direct,
          agency,
          difference: cost(agency) - cost(direct),
          breakEven: cost(agency) / (1 - (estimates.get(direct)?.fraction ?? 0)),
        }
      : null;
  return { estimates, comparable, sorted, comparison, cost };
}
