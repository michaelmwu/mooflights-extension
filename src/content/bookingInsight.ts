import type { createContentTranslator } from "../shared/contentI18n";
import { normalizeGoogleFlightsCurrency, parseGoogleFlightsBookingOption } from "../shared/googleFlightsBooking";

export const BOOKING_INSIGHT_ID = "mooflights-booking-insight";

export function removeBookingInsight(): void {
  document.getElementById(BOOKING_INSIGHT_ID)?.remove();
}

export function updateBookingInsight(language: string, t: ReturnType<typeof createContentTranslator>): void {
  // Scope the comparison to sibling seller rows on the selected itinerary.
  const rows = Array.from(document.querySelectorAll<HTMLElement>("main .gN1nAc, [role=main] .gN1nAc")).filter(
    (row) => row.getClientRects().length && getComputedStyle(row).visibility === "visible",
  );
  const first = rows[0];
  if (!first || rows.length < 2 || !rows.every((row) => row.parentElement === first.parentElement)) {
    removeBookingInsight();
    return;
  }
  const offers = rows
    .flatMap((row) => parseGoogleFlightsBookingOption(row, location.href) ?? [])
    .sort((a, b) => a.price - b.price);

  const direct = offers.find((offer) => offer.isDirect);
  const alternative = offers.find((offer) => offer.provider !== direct?.provider);
  const currency = normalizeGoogleFlightsCurrency(direct?.currency);
  const requestedCurrency = normalizeGoogleFlightsCurrency(new URL(location.href).searchParams.get("curr"));
  if (
    !direct ||
    !alternative ||
    !currency ||
    (requestedCurrency && requestedCurrency !== currency) ||
    offers.length !== rows.length ||
    offers.some((offer) => offer.currency !== currency || offer.price <= 0)
  ) {
    removeBookingInsight();
    return;
  }

  let host = document.getElementById(BOOKING_INSIGHT_ID);
  if (!host) {
    host = document.createElement("div");
    host.id = BOOKING_INSIGHT_ID;
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `<style>
      :host { display:block; color-scheme:light dark; margin:6px 0 10px; }
      details { font: 14px/1.5 system-ui,sans-serif; color:CanvasText; background:Canvas;
        border:1px solid color-mix(in srgb,CanvasText 24%,Canvas); border-radius:10px; }
      summary { cursor:pointer; padding:9px 12px; }
      summary:focus-visible { outline:2px solid Highlight; outline-offset:2px; }
      strong { margin-inline-end:8px; color:light-dark(#00695f,#80cbc4); }
      p { margin:2px 12px 8px; }
      small { display:block; margin:4px 12px 10px; }
    </style><details><summary><strong>MooFlights</strong><span></span></summary><p></p><small></small></details>`;
  }
  if (host.nextElementSibling !== first) first.before(host);
  const root = host.shadowRoot;
  if (!root) return;
  const signature = JSON.stringify([
    location.href,
    language,
    direct.provider,
    direct.price,
    alternative.provider,
    alternative.price,
    currency,
  ]);
  if (host.dataset.snapshot === signature) return;
  const details = root.querySelector("details");
  const summary = root.querySelector("summary span");
  const pair = root.querySelector("p");
  const observed = root.querySelector("small");
  if (!details || !summary || !pair || !observed) return;
  if (host.dataset.page !== location.href) details.open = false;
  host.dataset.page = location.href;
  host.dataset.snapshot = signature;
  const money = new Intl.NumberFormat(language, { style: "currency", minimumFractionDigits: 0, currency });
  const delta = direct.price - alternative.price;
  const headlineKey = delta > 0 ? "bookingDirectExtra" : delta < 0 ? "bookingDirectLess" : "bookingEqual";
  summary.textContent = t(headlineKey, {
    airline: direct.provider,
    seller: alternative.provider,
    amount: money.format(Math.abs(delta)),
  });
  pair.textContent = t("bookingOfferPair", {
    airline: direct.provider,
    direct: money.format(direct.price),
    seller: alternative.provider,
    other: money.format(alternative.price),
  });
  const time = new Intl.DateTimeFormat(language, { hour: "numeric", minute: "2-digit" }).format(new Date());
  observed.textContent = t("bookingObserved", { time });
}
