import {
  type CardRewards,
  type Charge,
  compareRewards,
  displayPointValue,
  estimateReward,
  type RewardEstimate,
  type RewardRule,
  rewardRule,
  rewardUnit,
} from "../shared/cardRewards";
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
  const { rule, cost, rate: earn, fee } = estimate;
  const rate =
    rule.unit === "cash"
      ? `${earn}%`
      : rule.currency === "USD" && rule.spend === 1
        ? `${earn}×`
        : `${earn} ${rewardUnit(rule, earn)} / ${rule.spend} ${rule.currency}`;
  const label = rule.label ? `${escapeText(rule.label)} · ` : "";
  return `<small class="reward-detail">${fee ? `FX +${rule.feePercent}% · ` : ""}${label}${rate}</small>
    <strong class="reward-total" aria-label="After rewards ≈${money(cost, offer.currency)}">≈${money(cost, offer.currency)}</strong>`;
}

export const chargeKey = (country: string, offer: BookingOption) =>
  JSON.stringify([country, offer.provider, offer.isDirect, offer.price, offer.currency]);

function chargeScenarios(offer: BookingOption, rule: RewardRule, rates: Record<string, number>, charge?: Charge) {
  if (charge || (!rule.feePercent && rule.foreignRate === undefined)) return "";
  const local = estimateReward(offer, rule, rates, "local");
  const foreign = estimateReward(offer, rule, rates, "foreign");
  const cost = (result: RewardEstimate | null) => (result ? money(result.cost, offer.currency) : "unavailable");
  return `${rule.currency} charge ≈${cost(local)} · Other ≈${cost(foreign)}`;
}

// Shadow text stays out of Google's price text and our subsequent fare parses.
export function annotatePrice(
  price: Element,
  offer: BookingOption,
  settings: CardRewards,
  rates: Record<string, number>,
  charge?: Charge,
) {
  const rule = rewardRule(settings, offer);
  const result = estimateReward(offer, rule, rates, charge);
  if (!result) return;
  let host = price.querySelector<HTMLElement>(":scope > .mooflights-net");
  if (!host) {
    host = document.createElement("span");
    host.className = "mooflights-net";
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `<style>:host{display:inline-block;white-space:nowrap;margin-inline-start:8px;font:inherit;letter-spacing:inherit;font-variant-numeric:inherit;color:var(--gm3-sys-color-primary,#1967d2)}@media(prefers-color-scheme:dark){:host{color:var(--gm3-sys-color-primary,#a8c7fa)}}@media(max-width:480px){:host{margin-inline-start:4px}}</style><span></span>`;
    price.append(host);
  }
  const amount = money(result.cost, offer.currency);
  const title = [
    offer.isDirect ? "Airline direct" : "Agency",
    rule.label,
    `−${money(result.value, offer.currency)} rewards`,
    result.fee ? `+${money(result.fee, offer.currency)} FX fee` : chargeScenarios(offer, rule, rates, charge),
    `≈${amount} after rewards`,
  ]
    .filter(Boolean)
    .join(" · ");
  if (host.title !== title) {
    host.title = title;
    const text = host.shadowRoot?.querySelector("span");
    if (text) {
      text.textContent = `→ ≈${amount}`;
      text.setAttribute("aria-label", title);
    }
  }
  return host;
}

export function rewardMarkets(
  results: CountryResult[],
  settings: CardRewards,
  rates: Record<string, number>,
  sortByCost: boolean,
  charges: Map<string, Charge>,
) {
  const byCountry = new Map(
    results.map((result) => [
      result.country,
      compareRewards(result.options, settings, rates, (offer) => charges.get(chargeKey(result.country, offer))),
    ]),
  );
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
    let uncertain = false;
    const math = result.options
      .map((offer) => {
        const estimate = market.estimates.get(offer);
        const rule = estimate?.rule ?? rewardRule(settings, offer);
        const fee = estimate?.fee;
        const id = chargeKey(result.country, offer);
        const charge = charges.get(id);
        if (!charge && (rule.feePercent || rule.foreignRate !== undefined)) uncertain = true;
        const selector =
          rule.feePercent || rule.foreignRate !== undefined
            ? ` <select data-charge="${escapeText(id)}" aria-label="Charge currency for ${escapeText(offer.provider)}">
          <option value="">Charge unknown</option>
          <option value="local" ${charge === "local" ? "selected" : ""}>Charged in ${rule.currency}</option>
          <option value="foreign" ${charge === "foreign" ? "selected" : ""}>Non-${rule.currency} charge</option>
        </select> ${fee ? `+ ${money(fee, offer.currency)} FX fee` : chargeScenarios(offer, rule, rates, charge)}`
            : "";
        if (!estimate)
          return selector ? `<div>${escapeText(offer.provider)} · Estimate unavailable ${selector}</div>` : "";
        const { count, value, rate: earn } = estimate;
        const earned =
          count === null
            ? `${earn}% cash back`
            : `${count.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${rewardUnit(rule, count)} × ${displayPointValue(rule)}`;
        return `<div>${escapeText(offer.provider)} · ${rule.label ? `${escapeText(rule.label)} · ` : ""}${earned} ≈ ${money(value, offer.currency)}${selector}</div>`;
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
      <div class="reward-math">${threshold ? `<strong>${verdict}</strong>` : ""}${threshold}${math}<div>${uncertain ? "Unknown charges use the base rate without fees. Check the currency at checkout." : "Estimates depend on merchant coding and card limits."}</div></div></details>`;
  };
  const controls = `<select class="reward-sort" aria-label="Sort by" title="Sort by cash price or estimated cost after rewards" data-role="reward-sort" ${sortable ? "" : "disabled"}><option value="cash">Cash price</option><option value="cost" ${effective ? "selected" : ""}>After rewards</option></select>`;
  return { display, byCountry, score, summary, controls, effective };
}
