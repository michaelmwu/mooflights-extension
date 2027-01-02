import { type RewardEstimate, rewardUnit } from "../shared/cardRewards";
import type { BookingOption } from "../shared/countryComparison";
import { type FlightRate, portalUrl, scopes, sellers, storeFor } from "../shared/flightCashback";
import { routeOffers } from "./portalRoute";
import { money } from "./rewardComparison";

function external(url: string, text: string) {
  return `<a href="${url}" target="_blank" rel="noopener noreferrer">${text} ↗</a>`;
}

function eligibleStore(offer: BookingOption) {
  const store = !offer.isDirect && storeFor(offer.provider);
  if (!store || !/^[A-Z]{3}$/.test(offer.currency) || !Number.isFinite(offer.price)) return "";
  return store;
}

export function cashbackButton(
  offer: BookingOption,
  home: string,
  country: string,
  estimate?: RewardEstimate,
  directCost?: number,
) {
  const store = eligibleStore(offer);
  if (!store || home === "off") return "";
  const label = home === "US" ? "US cashback" : "Cashback";
  const earned =
    estimate && estimate.count !== null
      ? `${estimate.count.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${rewardUnit(estimate.rule, estimate.count)} ≈`
      : "";
  const card = estimate
    ? `Card · ${earned}${money(estimate.value, offer.currency)}${estimate.fee ? ` +${money(estimate.fee, offer.currency)} FX` : ""} → ≈${money(estimate.cost, offer.currency)}`
    : "";
  return ` <button type="button" class="portal-toggle" data-store="${store}" data-us="${home === "US"}" data-local="${home === country}" data-currency="${offer.currency}" data-price="${offer.price}" data-direct="${Number.isFinite(directCost) ? directCost : ""}" data-card="${card}" data-net="${estimate?.cost ?? ""}" aria-expanded="false" aria-label="${label} for ${sellers[store]}" title="${label}"><span>${label}</span></button>`;
}

function rateText(rate: FlightRate) {
  return rate.unit === "percent" ? `${rate.amount}%` : money(rate.amount, "USD");
}

// Keep calculations inside the open offer. Closing it or replacing the quote
// discards the inputs. No merchant, itinerary, or entered amounts leave the page.
async function openOffers(button: HTMLButtonElement, box: HTMLElement) {
  const { store, currency, price, net, direct } = button.dataset;
  if (
    !store ||
    !Object.hasOwn(sellers, store) ||
    !currency ||
    !/^[A-Z]{3}$/.test(currency) ||
    !price ||
    !Number.isFinite(Number(price))
  )
    return;
  const us = button.dataset.us === "true";
  box.textContent = "Checking flight offers…";
  const rates: FlightRate[] | null =
    !us || store === "travelokaus"
      ? []
      : await chrome.runtime.sendMessage({ command: "loadFlightCashback" }).catch(() => null);
  if (!box.isConnected) return;
  const { matches: offers, selected } = routeOffers(rates?.filter((r) => r.store === store) ?? [], location.href);
  const source = !us
    ? "Manual estimate"
    : store === "travelokaus"
      ? external(portalUrl({ store, portal: "BeFrugal" }), "Check Traveloka US on BeFrugal")
      : external(`https://www.cashbackhubs.com/stores/${store}`, "CashbackHubs");
  const lines = offers
    .map(
      (r) =>
        `<div class="portal-rate">${external(portalUrl(r), r.portal)}<span>${scopes[r.scope]}</span><strong>${rateText(r)}</strong></div>`,
    )
    .join("");
  const options = offers
    .filter((r) => r.unit === "percent")
    .map(
      (r) =>
        `<option value="${r.amount}">${r.portal} · ${rateText(r)}${offers.length > 1 ? ` · ${scopes[r.scope]}` : ""}</option>`,
    )
    .join("");
  const date = offers[0]?.checked;
  box.innerHTML = `<div class="portal-header"><strong>${us ? "US portal offers" : "Portal cashback"}</strong><span>${date ? `Checked ${date} · ` : ""}${source}</span></div>
    ${lines || (!us || store === "travelokaus" ? "" : rates ? "No verified flight rate." : "Rates unavailable.")}
    <div>${button.dataset.local === "true" ? "Check eligibility and activate one portal." : "Different search country · Check that your portal covers this storefront."}</div>
    <div class="portal-calc">
    <select aria-label="Cashback calculation"><option value="">Fixed amount</option>${options}<option value="custom">Custom %</option></select>
    <label hidden>Rate (%) <input type="number" min="0" max="100" step="any" inputmode="decimal" class="portal-percent"></label>
    <label><span>Expected cashback</span> (${currency}) <input type="number" min="0" max="${Number(price)}" step="any" inputmode="decimal" placeholder="0"></label>
    <div class="portal-summary"><span></span><output aria-live="polite"></output></div></div>`;
  const card = box.querySelector(".portal-summary span");
  if (card) card.textContent = button.dataset.card ?? "";
  const input = box.querySelector<HTMLInputElement>("input:not(.portal-percent)");
  const custom = box.querySelector<HTMLInputElement>(".portal-percent");
  const mode = box.querySelector("select");
  const output = box.querySelector("output");
  const label = box.querySelector("label span");
  if (!input || !output || !label || !mode || !custom?.parentElement) return;
  const rateLabel = custom.parentElement;
  if (selected && button.dataset.local === "true") {
    mode.value = String(selected.amount);
    label.textContent = "Eligible fare";
  }
  mode.addEventListener("change", () => {
    rateLabel.hidden = mode.value !== "custom";
    custom.value = "";
    label.textContent = mode.value ? "Eligible fare" : "Expected cashback";
    input.value = "";
    output.textContent = "";
  });
  box.addEventListener("input", () => {
    const amount = input.valueAsNumber;
    const rate = mode.value === "custom" ? custom.valueAsNumber : Number(mode.value);
    const rebate = mode.value ? (amount * rate) / 100 : amount;
    const cost = Number(net || price);
    output.classList.remove("saving");
    if (!custom.validity.valid || !input.validity.valid || rebate > cost) {
      output.textContent = "Check amount";
      return;
    }
    if (!(rebate > 0)) {
      output.textContent = "";
      return;
    }
    const total = cost - rebate;
    const delta = total - Number(direct);
    const difference = money(Math.abs(delta), currency);
    const tied = difference === money(0, currency);
    output.classList.toggle("saving", Boolean(direct) && !tied && delta < 0);
    const comparison = !direct
      ? ""
      : tied
        ? " · matches direct"
        : ` · ${difference} ${delta < 0 ? "below" : "above"} direct`;
    output.textContent = `Portal if paid · −${money(rebate, currency)} → ≈${money(total, currency)}${comparison}`;
  });
}

export function installCashback(root: ShadowRoot) {
  root.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest(".portal-toggle") : null;
    if (!(button instanceof HTMLButtonElement)) return;
    const offer = button.closest(".offer");
    if (!offer) return;
    const previous = offer.querySelector(".portal-box");
    button.setAttribute("aria-expanded", String(!previous));
    if (previous) {
      previous.remove();
      return;
    }
    const box = document.createElement("div");
    box.className = "portal-box";
    offer.append(box);
    void openOffers(button, box);
  });
}
