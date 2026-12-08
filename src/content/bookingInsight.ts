import { mooFlightsPanelIconUrl } from "./panelChrome";

export const BOOKING_INSIGHT_ID = "mooflights-booking-insight";

export function removeBookingInsight(): void {
  document.getElementById(BOOKING_INSIGHT_ID)?.remove();
}

const inlineMarkup = new WeakMap<Element, string>();

export function updateBookingInsight(
  pageKey: string,
  label: string,
  status: string,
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
      :host {
        container-type:inline-size;display:block; margin:8px 0; font:inherit; font-size:13px; line-height:1.4; color:inherit;
        --line:color-mix(in srgb,currentColor 22%,transparent);
        --wash:color-mix(in srgb,currentColor 6%,transparent);
        --accent:var(--gm3-sys-color-primary,var(--gm-colortextbutton-ink-color,#1a73e8));
      }
      @media(prefers-color-scheme:dark){:host {--accent:var(--gm3-sys-color-primary,var(--gm-colortextbutton-ink-color,#8ab4f8))}}
      * {box-sizing:border-box}
      details,summary {margin:0}
      summary,button,select {cursor:pointer}
      summary {list-style:none}
      summary::-webkit-details-marker {display:none}
      :focus-visible {outline:2px solid currentColor;outline-offset:1px}
      .editor > summary,button,select {border:1px solid var(--line);border-radius:100px;background:transparent;font:inherit;color:inherit}
      .comparison {border:1px solid var(--line);border-radius:10px}
      .headline {display:flex;align-items:center;gap:10px;padding:10px 16px;border-radius:inherit;font-size:14px;font-weight:500}
      .headline .status {margin-inline-start:auto;font-weight:400}
      .headline img {border-radius:4px}
      summary:hover,button:hover {background:var(--wash)}
      .headline::after,.result > summary::after,.editor > summary::after,.more > summary::after {content:"";width:6px;height:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(45deg);align-self:center;margin:-3px 3px 0}
      details[open] > summary::after {transform:rotate(225deg);margin-top:3px}
      section {padding:0 16px 10px}
      .market-grid {display:grid;gap:0 20px;align-items:start}
      @container (min-width:42rem) {.market-grid {grid-template-columns:repeat(2,minmax(0,1fr))}
        .market-grid:has(> :nth-child(3)) {grid-template-columns:repeat(3,minmax(0,1fr))}
        .market-grid > .result > summary {grid-template-columns:minmax(0,1fr) auto 10px;row-gap:0;padding-block:8px}
        .market-grid .market {grid-area:1/1}.market-grid .result > summary small {grid-area:2/1;padding-inline-start:23px}
        .market-grid .result > summary b {grid-area:1/2}.market-grid .result > summary::after {grid-area:1/3}
      }
      a,a:visited,.fee > summary,.more > summary {color:var(--accent);text-underline-offset:3px}
      button,select,.editor > summary {padding:3px 10px}
      option {color:CanvasText;background:Canvas}
      button:disabled,select:disabled {opacity:.5}
      .tools,.chips,.presets,.comparison-progress-content,.result-actions {display:flex;align-items:center;flex-wrap:wrap;gap:6px}
      .actions .wide {color:var(--accent);font-weight:500}
      .editor > summary,.more > summary {display:inline-flex;align-items:center;gap:6px}
      .editor[open] {width:100%}
      .picker {display:grid;gap:6px;padding:7px 0}.picker select {max-width:100%;width:fit-content}
      .chips button,.presets button,small,.cache-note {font-size:12px}
      .tools {margin-bottom:5px}
      .result {border-top:1px solid var(--line)}
      .result > summary {display:grid;grid-template-columns:minmax(0,8rem) minmax(0,1fr) auto 10px;align-items:center;gap:6px;padding:5px 0}
      .market {display:flex;align-items:center;gap:6px;min-width:0;font-weight:500}
      .market i {font:normal 14px/1 system-ui}
      .market span,.result > summary small {overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      small,.cache-note {opacity:.8}
      .result b,.offer b {font-weight:500;font-variant-numeric:tabular-nums;white-space:nowrap}
      .offer-list {border-inline-start:2px solid var(--line);margin:0 18px 6px 6px;padding-inline-start:10px}
      .offer {display:grid;grid-template-columns:minmax(0,1fr) auto max-content;gap:0 8px;align-items:baseline;padding:2px 0}
      .offer > span {grid-area:1/1;overflow-wrap:anywhere}
      .offer > b {grid-area:1/3;text-align:end}
      .fee {display:contents}
      .fee > summary {grid-area:1/2;font-size:12px;text-decoration:underline}
      .fee-body {grid-column:1/-1;overflow-wrap:anywhere;padding:4px 0}
      .fee:not([open]) > .fee-body {display:none}
      .rule + .rule {margin-top:4px}.rule small {display:block}
      .result-actions,.more > summary {font-size:12px;padding:3px 0}
      .cache-note {margin:3px 0 0}
    </style><details class="comparison"><summary class="headline" title="MooFlights"><img src="${mooFlightsPanelIconUrl()}" alt="MooFlights" width="18" height="18"><span class="title"></span><small class="status"></small></summary><section></section></details>`;
    installActions(root);
  }
  if (host.nextElementSibling !== first) first.before(host);
  const details = host.shadowRoot?.querySelector("details");
  const summary = details?.querySelector(".title");
  const content = details?.querySelector("section");
  if (!details || !summary || !content) return;
  const statusLabel = details.querySelector(".status");
  if (statusLabel && statusLabel.textContent !== status) statusLabel.textContent = status;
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
