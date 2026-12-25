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
  if (!estimate) return '<small class="reward-detail">Rewards unavailable · check currency or rate</small>';
  const { rule, count, value, cost } = estimate;
  const earned =
    count === null
      ? `${rule.rate}% cash back`
      : `${count.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${rule.unit} × ${rule.cents} US¢`;
  const label = rule.label ? `${escapeText(rule.label)} · ` : "";
  return `<small class="reward-detail">${label}${earned} (≈${money(value, offer.currency)}) · <strong>${money(cost, offer.currency)} after rewards</strong></small>`;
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
    const comparison = byCountry.get(result.country)?.comparison;
    if (!comparison) return "";
    const { direct, agency, difference, breakEven } = comparison;
    const format = (amount: number) => money(amount, direct.currency);
    const winner = difference > 0 ? `${escapeText(direct.provider)} direct` : escapeText(agency.provider);
    const other = difference > 0 ? escapeText(agency.provider) : `${escapeText(direct.provider)} direct`;
    const verdict =
      format(Math.abs(difference)) === format(0)
        ? "Same estimated cost after rewards"
        : `${winner} saves ${format(Math.abs(difference))} vs. ${other} after rewards`;
    const premium = direct.price - agency.price;
    const tradeoff =
      premium > 0 && difference > 0
        ? `Pay ${format(premium)} more up front for ≈${format(premium + difference)} more in rewards. `
        : "";
    return `<div class="reward-summary"><strong>${verdict}</strong><span>${tradeoff}Direct breaks even at ≈${format(breakEven)}.</span></div>`;
  };
  const controls = `<div class="reward-sort"><small>Estimated card rewards · merchant coding may vary</small><label>Sort by <select data-role="reward-sort" ${sortable ? "" : "disabled"}><option value="cash">Cash price</option><option value="cost" ${effective ? "selected" : ""}>Cost after rewards</option></select></label></div>`;
  return { display, byCountry, score, summary, controls, effective };
}
