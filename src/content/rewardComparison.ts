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

import { markets } from "../shared/rewardPresets";

const formats = new Map<string, Intl.NumberFormat>();
export function money(amount: number, currency: string) {
  let format = formats.get(currency);
  if (!format) {
    format = new Intl.NumberFormat("en-US", { style: "currency", currency });
    formats.set(currency, format);
  }
  return format.format(amount);
}

function rewardDisplay({ rule, count, rate, fee }: RewardEstimate) {
  const market = markets[rule.currency];
  const preset = market?.unit === rule.unit && market.cards.find((card) => card.name === rule.label);
  const unit = preset ? preset.shortUnit : rule.unit === "points" ? "pts" : "miles";
  const points = count === null ? "" : `${count.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${unit}`;
  const earn =
    count === null
      ? `${rate}% cash back`
      : rule.currency === "USD" && rule.spend === 1
        ? `${rate}×`
        : `${rate} ${rewardUnit(rule, rate)} / ${rule.spend} ${rule.currency}`;
  const details = [rule.label, earn, points && `${points} × ${displayPointValue(rule)}`].filter(Boolean).join(" · ");
  return {
    points,
    details,
    original: [rule.label, earn].filter(Boolean).join(" · "),
    fx: fee ? `FX +${rule.feePercent}% · ` : "",
  };
}

export function rewardDetail(
  offer: BookingOption,
  estimate: RewardEstimate | undefined,
  escapeText: (text: string) => string,
  showPoints = true,
) {
  if (!estimate) return '<small class="reward-detail">Estimate unavailable</small>';
  const { points, details, original, fx } = rewardDisplay(estimate);
  const amount = money(estimate.cost, offer.currency);
  return `<small class="reward-detail" title="${escapeText(details)}">${escapeText(fx + ((showPoints && points) || original))}</small>
    <strong class="reward-total" aria-label="After rewards ≈${amount}">≈${amount}</strong>`;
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
    root.innerHTML = `<style>:host{display:inline-block;white-space:nowrap;margin-inline-start:8px;font:inherit;letter-spacing:inherit;font-variant-numeric:inherit;color:var(--gm3-sys-color-primary,#1967d2)}@media(prefers-color-scheme:dark){:host{color:var(--gm3-sys-color-primary,#a8c7fa)}}@media(max-width:480px){:host{margin-inline-start:4px}}.points{opacity:.85}@media(max-width:640px){.points{display:none}}</style><span><span class="points"></span><span class="net"></span></span>`;
    price.append(host);
  }
  const amount = money(result.cost, offer.currency);
  const { points, details } = rewardDisplay(result);
  const title = [
    offer.isDirect ? "Airline direct" : "Agency",
    details,
    `−${money(result.value, offer.currency)} rewards`,
    result.fee ? `+${money(result.fee, offer.currency)} FX fee` : chargeScenarios(offer, rule, rates, charge),
    `≈${amount} after rewards`,
  ]
    .filter(Boolean)
    .join(" · ");
  const root = host.shadowRoot;
  if (root) {
    const earned = root.querySelector(".points");
    const label = points && settings.showPoints !== false ? `· ${points} ` : "";
    if (earned && earned.textContent !== label) earned.textContent = label;
    if (host.title !== title) {
      host.title = title;
      root.querySelector("span")?.setAttribute("aria-label", title);
      const net = root.querySelector(".net");
      if (net) net.textContent = `→ ≈${amount}`;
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
    if (effective && market) return { ...result, options: market.sorted, cheapest: market.sorted[0] };
    // Chrome messages and cache reads can deserialize cheapest separately from
    // options. Use the matching row so the summary shares its reward estimate.
    if (!result.cheapest) return result;
    const key = chargeKey(result.country, result.cheapest);
    const cheapest = result.options.find((offer) => chargeKey(result.country, offer) === key);
    return cheapest ? { ...result, cheapest } : result;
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
