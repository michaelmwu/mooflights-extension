import type { BookingOption } from "./countryComparison";
import { normalizeGoogleFlightsCurrency } from "./googleFlightsBooking";

export const REWARDS_KEY = "mooFlightsCardRewards";

export type Charge = "local" | "foreign";
export type RewardRule = {
  label: string;
  unit: "points" | "miles" | "cash";
  rate: number;
  spend: number;
  currency: string;
  // Hundredths of the valuation currency. Legacy rules used USD.
  cents: number;
  valueCurrency?: string;
  feePercent?: number;
  foreignRate?: number;
};

export type CardRewards = {
  enabled: boolean;
  showPoints?: boolean;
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

export function valueUnit(currency = "USD") {
  return (
    ({ USD: "US ¢", GBP: "p", JPY: "¥", SGD: "SG ¢", HKD: "HK ¢", AUD: "AU ¢", CAD: "CA ¢" } as Record<string, string>)[
      currency
    ] ?? currency
  );
}

export function pointValue(rule: RewardRule) {
  return rule.valueCurrency === "JPY" ? rule.cents / 100 : rule.cents;
}

export function displayPointValue(rule: RewardRule) {
  return rule.valueCurrency === "JPY" ? `¥${pointValue(rule)}` : `${pointValue(rule)} ${valueUnit(rule.valueCurrency)}`;
}
export function rewardUnit(rule: RewardRule, count: number) {
  return count === 1 ? rule.unit.slice(0, -1) : rule.unit;
}
// Older ANA presets omitted the fee. An explicit zero is a user override.
export const ANA_PREMIUM_FEE = 3.5;
export function withPresetFees(settings: CardRewards): CardRewards {
  function update(rule: RewardRule) {
    return rule.currency === "JPY" && rule.label === "ANA Amex Premium" && rule.feePercent === undefined
      ? { ...rule, feePercent: ANA_PREMIUM_FEE }
      : rule;
  }
  return {
    ...settings,
    direct: update(settings.direct),
    agency: update(settings.agency),
    overrides: settings.overrides.map((entry) => ({ ...entry, rule: update(entry.rule) })),
  };
}

export function airlineKey(name: string): string {
  const key = name.trim().replace(/\s+/g, " ").toLowerCase();
  if (["qf", "qantas airways"].includes(key)) return "qantas";
  if (key === "ac") return "air canada";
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
    Boolean(rule.currency) &&
    normalizeGoogleFlightsCurrency(rule.currency) === rule.currency &&
    (rule.valueCurrency === undefined ||
      (Boolean(rule.valueCurrency) && normalizeGoogleFlightsCurrency(rule.valueCurrency) === rule.valueCurrency)) &&
    (rule.feePercent === undefined ||
      (Number.isFinite(rule.feePercent) && rule.feePercent >= 0 && rule.feePercent < 100)) &&
    (rule.foreignRate === undefined || (Number.isFinite(rule.foreignRate) && rule.foreignRate >= 0)) &&
    (rule.unit === "cash"
      ? Math.max(rule.rate, rule.foreignRate ?? 0) < 100
      : (rule.unit === "points" || rule.unit === "miles") &&
        Number.isFinite(rule.spend) &&
        rule.spend > 0 &&
        Number.isFinite(rule.cents) &&
        rule.cents >= 0 &&
        (rule.currency !== (rule.valueCurrency ?? "USD") ||
          Math.max(rule.rate, rule.foreignRate ?? 0) * rule.cents < 100 * rule.spend))
  );
}

export function validRewards(value: unknown): value is CardRewards {
  if (!value || typeof value !== "object") return false;
  const settings = value as CardRewards;
  const seen = new Set<string>();
  return (
    typeof settings.enabled === "boolean" &&
    (settings.showPoints === undefined || typeof settings.showPoints === "boolean") &&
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
  fee: number;
  rate: number;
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
  charge?: Charge,
): RewardEstimate | null {
  const currency = normalizeGoogleFlightsCurrency(offer.currency);
  if (!currency || !Number.isFinite(offer.price) || offer.price <= 0) return null;
  let count: number | null = null;
  const foreign = charge === "foreign";
  const rate = foreign ? (rule.foreignRate ?? rule.rate) : rule.rate;
  const feeFraction = foreign ? (rule.feePercent ?? 0) / 100 : 0;
  let fraction = rate / 100;
  if (rule.unit !== "cash") {
    const fx = (code: string) => (code === "USD" ? 1 : rates[code]);
    const ratio = (from: string, to: string) =>
      from === to ? 1 : fx(from) > 0 && fx(to) > 0 ? fx(to) / fx(from) : NaN;
    count = (offer.price * ratio(currency, rule.currency) * rate) / rule.spend;
    fraction = (ratio(rule.valueCurrency ?? "USD", rule.currency) * rate * rule.cents) / (100 * rule.spend);
  }
  if (!(fraction >= 0 && fraction < 1)) return null;
  if (count !== null && !Number.isFinite(count)) return null;
  const value = roundedValue(offer.price * fraction, currency);
  if (!Number.isFinite(value)) return null;
  const fee = roundedValue(offer.price * feeFraction, currency);
  return {
    rule,
    count,
    rate,
    fraction: fraction - feeFraction,
    value,
    fee,
    cost: roundedValue(offer.price + fee - value, currency),
  };
}

export function compareRewards(
  options: BookingOption[],
  settings: CardRewards,
  rates: Record<string, number>,
  chargeFor?: (offer: BookingOption) => Charge | undefined,
) {
  const estimates = new Map<BookingOption, RewardEstimate>();
  const currencies = new Set<string>();
  for (const offer of options) {
    const estimate = estimateReward(offer, rewardRule(settings, offer), rates, chargeFor?.(offer));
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
