import { type CardRewards, compareRewards, type RewardEstimate } from "../shared/cardRewards";
import type { BookingOption, CountryResult } from "../shared/countryComparison";

const formats = new Map<string, Intl.NumberFormat>();
export function money(amount: number, currency: string) {
  let format = formats.get(currency);
  if (!format) {
    format = new Intl.NumberFormat("en-US", { style: "currency", currency });
    formats.set(currency, format);
  }
  return format.format(amount);
}

export function rewardDetail(
  offer: BookingOption,
  estimate: RewardEstimate | undefined,
  escapeText: (text: string) => string,
) {
  if (!estimate) return '<small class="reward-detail">Estimate unavailable</small>';
  const { rule, cost } = estimate;
  const rate =
    rule.unit === "cash"
      ? `${rule.rate}%`
      : rule.currency === "USD" && rule.spend === 1
        ? `${rule.rate}×`
        : `${rule.rate} ${rule.unit} / ${rule.spend} ${rule.currency}`;
  const label = rule.label ? `${escapeText(rule.label)} · ` : "";
  return `<small class="reward-detail">${label}${rate}</small>
    <strong class="reward-total" aria-label="After rewards ≈${money(cost, offer.currency)}">≈${money(cost, offer.currency)}</strong>`;
}

export function rewardMarkets(
  results: CountryResult[],
  settings: CardRewards,
  rates: Record<string, number>,
  sortByCost: boolean,
) {
  const byCountry = new Map(results.map((result) => [result.country, compareRewards(result.options, settings, rates)]));
  const offers = results.flatMap((r) => r.options);
  const sortable =
    offers.length > 0 &&
    new Set(offers.map((o) => o.currency)).size === 1 &&
    results.every((r) => !r.options.length || byCountry.get(r.country)?.comparable);
  const effective = sortable && sortByCost;
  const display = results.map((result) => {
    const market = byCountry.get(result.country);
    if (!effective || !market) return result;
    return { ...result, options: market.sorted, cheapest: market.sorted[0] };
  });
  function score(result: CountryResult) {
    if (!result.cheapest) return Infinity;
    return effective ? (byCountry.get(result.country)?.cost(result.cheapest) ?? Infinity) : result.cheapest.price;
  }
  const summary = (result: CountryResult, escapeText: (text: string) => string) => {
    const market = byCountry.get(result.country);
    if (!market) return "";
    const math = result.options
      .map((offer) => {
        const estimate = market.estimates.get(offer);
        if (!estimate) return "";
        const { count, rule, value } = estimate;
        const earned =
          count === null
            ? `${rule.rate}% cash back`
            : `${count.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${rule.unit} × ${rule.cents} US¢`;
        return `<div>${escapeText(offer.provider)} · ${rule.label ? `${escapeText(rule.label)} · ` : ""}${earned} ≈ ${money(value, offer.currency)}</div>`;
      })
      .join("");
    if (!math) return "";
    let verdict = "Rewards";
    let threshold = "";
    let shortVerdict = "";
    if (market.comparison) {
      const { direct, agency, difference, breakEven } = market.comparison;
      const format = (amount: number) => money(amount, direct.currency);
      const winner = difference > 0 ? `${escapeText(direct.provider)} direct` : escapeText(agency.provider);
      verdict =
        format(Math.abs(difference)) === format(0)
          ? "Same cost after rewards"
          : `${winner} saves ≈${format(Math.abs(difference))} after rewards`;
      shortVerdict =
        format(Math.abs(difference)) === format(0)
          ? "Tie"
          : `${difference > 0 ? "Direct" : "Agency"} −${format(Math.abs(difference))}`;
      threshold = `<div>Direct breaks even at ≈${format(breakEven)} vs. ${escapeText(agency.provider)}.</div>`;
    }
    return `<details class="reward-summary" data-key="rewards:${escapeText(result.country)}">
      <summary aria-label="Details · ${verdict}"><strong>${shortVerdict || verdict}</strong><span>Details</span></summary>
      <div class="reward-math">${threshold ? `<strong>${verdict}</strong>` : ""}${threshold}${math}<div>Estimates depend on merchant coding and card limits.</div></div></details>`;
  };
  const controls = `<select class="reward-sort" aria-label="Sort by" title="Sort by cash price or estimated cost after rewards" data-role="reward-sort" ${sortable ? "" : "disabled"}><option value="cash">Cash price</option><option value="cost" ${effective ? "selected" : ""}>After rewards</option></select>`;
  return { display, byCountry, score, summary, controls, effective };
}
