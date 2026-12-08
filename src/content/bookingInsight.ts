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
      :host {display:block; margin:5px 0 8px; color:inherit; font:normal 13px/1.35 system-ui,sans-serif; --line:color-mix(in srgb,currentColor 18%,transparent); --wash:color-mix(in srgb,currentColor 6%,transparent)}
      * {box-sizing:border-box} summary,button,select {cursor:pointer} summary {list-style:none} summary::-webkit-details-marker {display:none}
      summary:focus-visible,button:focus-visible,a:focus-visible,select:focus-visible {outline:2px solid currentColor;outline-offset:-2px}
      :host > details {border-block:1px solid var(--line)}
      :host > details > summary {display:flex;gap:7px;align-items:center;min-height:30px}
      summary::before {content:"▸";font-size:10px;opacity:.68}
      details[open] > summary::before {content:"▾"}
      strong,b {font-weight:600} small,.cache-note {font-size:12px;opacity:.82}
      a,a:visited,button,select {color:inherit;font:inherit} a {text-underline-offset:2px}
      button,select {background:transparent;border:1px solid var(--line);border-radius:5px;padding:2px 7px}
      option {color:CanvasText;background:Canvas} button:hover,summary:hover {background:var(--wash)} button:disabled,select:disabled {opacity:.55}
      section {padding-bottom:4px}.tools,.comparison-progress-content,.chips,.presets,.result-actions {display:flex;gap:5px;align-items:center;flex-wrap:wrap}
      .tools {margin:2px 0 4px}.editor > summary,.more > summary,.fee > summary {display:inline-flex;align-items:center;gap:4px;padding:3px 4px}
      .editor > summary {border:1px solid var(--line);border-radius:5px;padding:2px 7px}.result-actions a+a::before {content:"·";display:inline-block;padding-inline-end:5px}.editor[open] {flex-basis:100%}.picker {padding:4px;display:grid;gap:5px}.picker select {width:min(100%,22em)}.chips button {font-size:12px}
      .result > summary {display:grid;grid-template-columns:9px minmax(0,1fr) minmax(0,1.3fr) auto;gap:6px;align-items:baseline;padding:3px 4px;border-top:1px solid var(--line)}
      .result > summary span,.result > summary small {overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .result b,.offer b {font-variant-numeric:tabular-nums;white-space:nowrap}
      .offer-list {padding:2px 4px 5px 16px;background:var(--wash)}.offer {display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:0 8px;align-items:baseline}
      .offer span,.rule {overflow-wrap:anywhere}.fee {display:contents}.fee > summary {font-size:12px;text-decoration:underline;text-underline-offset:2px}.fee-body {grid-column:1/-1;padding:3px 6px;border-inline-start:2px solid var(--line)}
      .fee:not([open]) > .fee-body {display:none}.rule {margin:2px 0}.rule summary {display:flex;align-items:baseline;gap:6px}.rule small {display:block;max-width:75ch}
      .result-actions {font-size:12px;margin-top:4px}.cache-note {margin:3px 0}.more > summary {font-size:12px}
    </style><details><summary><strong>MooFlights</strong><span></span></summary><section></section></details>`;
    installActions(root);
  }
  if (host.nextElementSibling !== first) first.before(host);
  const details = host.shadowRoot?.querySelector("details");
  const summary = details?.querySelector("summary span");
  const content = details?.querySelector("section");
  if (!details || !summary || !content) return;
  const samePage = host.dataset.page === pageKey;
  if (!samePage) details.open = false;
  host.dataset.page = pageKey;
  if (summary.textContent !== label) summary.textContent = label;
  const html = renderContent();
  if (inlineMarkup.get(content) !== html) {
    const open = samePage
      ? Array.from(content.querySelectorAll<HTMLDetailsElement>("details[open][data-key]"), (el) => el.dataset.key)
      : [];
    const active = host.shadowRoot?.activeElement;
    const focusKey =
      active instanceof HTMLElement && content.contains(active)
        ? active.closest("[data-key]")?.getAttribute("data-key")
        : null;
    const focusSelector =
      active instanceof HTMLElement && (active.tagName === "SUMMARY" || active.tagName === "SELECT")
        ? active.tagName
        : null;
    content.innerHTML = html;
    for (const item of content.querySelectorAll<HTMLDetailsElement>("details[data-key]")) {
      if (open.includes(item.dataset.key)) item.open = true;
      if (samePage && focusSelector && focusKey === item.dataset.key)
        item.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
    }
    inlineMarkup.set(content, html);
  }
}
