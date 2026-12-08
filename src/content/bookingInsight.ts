import { flagEmoji } from "../shared/flags";
import { mooFlightsPanelIconUrl } from "./panelChrome";

export const BOOKING_INSIGHT_ID = "mooflights-booking-insight";

export function removeBookingInsight(): void {
  document.getElementById(BOOKING_INSIGHT_ID)?.remove();
}

const inlineMarkup = new WeakMap<Element, string>();

export function updateBookingInsight(
  pageKey: string,
  label: string,
  countries: string[],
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
      :host {display:block; width:min(100%,28rem); margin:10px 0; color:#192c36; font:normal 13px/1.4 system-ui,sans-serif; --ink:#192c36; --muted:#465e68; --line:#cddbdc; --accent:#11675e; --wash:#edf6f3; --paper:#fff}
      @media(prefers-color-scheme:dark){:host {color:#edf6f4;--ink:#edf6f4;--muted:#baccca;--line:#49635e;--accent:#93ddcc;--wash:#233b36;--paper:#192724}}
      * {box-sizing:border-box} details,summary {margin:0} summary,button,select {cursor:pointer} summary {list-style:none} summary::-webkit-details-marker {display:none}
      :focus-visible {outline:2px solid var(--accent);outline-offset:-2px}
      .card {background:var(--paper);border:1px solid var(--line);border-radius:13px;overflow:hidden;box-shadow:0 2px 6px #112f3014}
      .headline {display:flex;align-items:center;gap:10px;padding:10px 12px;background:#173d43;color:#fff}.headline:hover {background:#204b50}
      .headline img {flex:none;border-radius:8px;background:white}.heading {flex:1;min-width:0}.heading strong {display:block;font-size:11px;font-weight:600;color:#bce5dc}.title {font-size:15px;font-weight:650;line-height:1.25}
      .flags {white-space:nowrap;font-size:15px;letter-spacing:1px}.headline::after,.result > summary::after,.editor > summary::after,.more > summary::after {content:"";width:6px;height:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(45deg);align-self:center;margin:-3px 3px 0}
      details[open] > :is(.headline,summary)::after {transform:rotate(225deg);margin-top:3px}
      section {padding:0 12px 7px} a,a:visited {color:var(--accent);text-underline-offset:3px} button,select {font:inherit;color:inherit;background:var(--paper);border:1px solid var(--line);border-radius:7px;padding:4px 8px} option {color:CanvasText;background:Canvas}
      button:hover,.editor > summary:hover,.result > summary:hover,.more > summary:hover {background:var(--wash)} button:disabled,select:disabled {opacity:.5}
      .tools,.chips,.presets,.comparison-progress-content,.result-actions {display:flex;align-items:center;flex-wrap:wrap;gap:6px}.tools {padding:8px 0 2px}.actions .wide {border-color:transparent;background:var(--accent);color:var(--paper);font-weight:650}
      .editor > summary,.more > summary {display:inline-flex;align-items:center;gap:6px;padding:4px 8px}.editor > summary {border:1px solid var(--line);border-radius:7px}.editor[open] {width:100%}.picker {display:grid;gap:6px;padding:7px 0}.picker select {max-width:100%;width:fit-content}.chips button {background:var(--wash)}.chips button,.presets button {font-size:12px}
      .result {border-top:1px solid var(--line)}.tools + .result {margin-top:5px}.result > summary {display:grid;grid-template-columns:minmax(0,8.25rem) minmax(0,1fr) auto 10px;align-items:center;gap:8px;padding:6px 0}.market {display:flex;align-items:center;gap:6px;min-width:0;font-weight:600}.market i {font:normal 17px/1 system-ui}.market span,.result > summary small {overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      small,.cache-note {font-size:12px;color:var(--muted)}.result b,.offer b {font-variant-numeric:tabular-nums;white-space:nowrap}.offer-list {background:var(--wash);border-radius:7px;padding:4px 9px;margin:0 0 5px}
      .offer {display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:0 8px;align-items:baseline;padding:2px 0}.offer span,.rule {overflow-wrap:anywhere}.fee {display:contents}.fee > summary,.more > summary {font-size:12px;color:var(--accent);font-weight:600}.fee > summary {text-decoration:underline;text-underline-offset:3px}
      .fee-body {grid-column:1/-1;background:var(--paper);border-radius:5px;padding:5px 8px;margin:3px 0}.fee:not([open]) > .fee-body {display:none}.rule + .rule {margin-top:4px}.rule small {display:block}
      .result-actions {font-size:12px;margin:4px 0}.cache-note {margin:4px 0 0}.more > summary {padding-inline:0}
      @media(max-width:480px){.flags {display:none}.result > summary {gap:5px}.headline {padding:9px}.title {font-size:14px}}
    </style><details class="card"><summary class="headline"><img src="${mooFlightsPanelIconUrl()}" alt="" width="32" height="32"><span class="heading"><strong>MooFlights</strong><span class="title"></span></span><span class="flags" aria-hidden="true"></span></summary><section></section></details>`;
    installActions(root);
  }
  if (host.nextElementSibling !== first) first.before(host);
  const details = host.shadowRoot?.querySelector("details");
  const summary = details?.querySelector(".title");
  const content = details?.querySelector("section");
  if (!details || !summary || !content) return;
  const preview = details.querySelector(".flags");
  const flags = countries.slice(0, 3).map(flagEmoji).join(" ");
  if (preview && preview.textContent !== flags) preview.textContent = flags;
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
