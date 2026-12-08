export const BOOKING_INSIGHT_ID = "mooflights-booking-insight";

export function removeBookingInsight(): void {
  document.getElementById(BOOKING_INSIGHT_ID)?.remove();
}

const inlineMarkup = new WeakMap<Element, string>();

export function updateBookingInsight(
  pageKey: string,
  label: string,
  renderContent: () => string,
  installActions: (root: ShadowRoot) => void,
): void {
  const first = Array.from(document.querySelectorAll<HTMLElement>("main .gN1nAc, [role=main] .gN1nAc")).find(
    (row) => row.getClientRects().length && getComputedStyle(row).visibility === "visible",
  );
  if (!first) {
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
      strong { margin-inline-end:8px; color:light-dark(#00695f,#80cbc4); }
      section { padding:0 12px 12px; }
      button { cursor:pointer; font:inherit; }
      .result { border-block-start:1px solid GrayText; padding:8px 0; }
      .result ul { margin:0; padding-inline-start:20px; }
      .result-actions, .comparison-progress-content { display:flex; gap:10px; flex-wrap:wrap; }
    </style><details><summary><strong>MooFlights</strong><span></span></summary><section></section></details>`;
    installActions(root);
  }
  if (host.nextElementSibling !== first) first.before(host);
  const details = host.shadowRoot?.querySelector("details");
  const summary = details?.querySelector("summary span");
  const content = details?.querySelector("section");
  if (!details || !summary || !content) return;
  if (host.dataset.page !== pageKey) details.open = false;
  host.dataset.page = pageKey;
  if (summary.textContent !== label) summary.textContent = label;
  const html = renderContent();
  if (inlineMarkup.get(content) !== html) {
    content.innerHTML = html;
    inlineMarkup.set(content, html);
  }
}
