import { mooFlightsMinimizedIconUrl, mooFlightsPanelIconUrl } from "./panelChrome";

export const BOOKING_INSIGHT_ID = "mooflights-booking-insight";

export function removeBookingInsight(): void {
  document.getElementById(BOOKING_INSIGHT_ID)?.remove();
  for (const host of document.querySelectorAll(".mooflights-net")) host.remove();
}

const inlineMarkup = new WeakMap<Element, string>();

export function updateBookingInsight(
  pageKey: string,
  label: string,
  freshness: string,
  renderContent: () => { controls: string; results: string },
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
  const isNew = !host;
  if (!host) {
    host = document.createElement("div");
    host.id = BOOKING_INSIGHT_ID;
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `<style>
      :host {
        container-type:inline-size;display:block; margin:8px 0 0; font:inherit; font-size:14px; line-height:1.4; color:inherit;
        --lowest:#137333; --line:color-mix(in srgb,currentColor 22%,transparent);
        --wash:color-mix(in srgb,currentColor 6%,transparent);
        --accent:var(--gm3-sys-color-primary,var(--gm-colortextbutton-ink-color,#1a73e8));
      }
      @media(prefers-color-scheme:dark){:host {--lowest:#81c995;--accent:var(--gm3-sys-color-primary,var(--gm-colortextbutton-ink-color,#8ab4f8))}}
      * {box-sizing:border-box}
      details,summary {margin:0}
      summary,button,select {cursor:pointer}
      summary {list-style:none}
      summary::-webkit-details-marker {display:none}
      :focus-visible {outline:2px solid currentColor;outline-offset:1px}
      .editor > summary,button,select {border:1px solid var(--line);border-radius:100px;background:transparent;font:inherit;color:inherit}
      .comparison {border:1px solid var(--booking-outline,var(--line));border-bottom-width:var(--booking-seam,1px);border-radius:12px 12px 0 0}
      header {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 12px;padding:8px 24px}
      .headline {display:inline-flex;align-items:center;gap:27px;padding:4px 0;border:0;font-size:var(--seller-size,16px);font-weight:var(--seller-weight,400);line-height:var(--seller-leading,normal)}
      .headline:disabled {cursor:default;opacity:1}
      .headline img {display:block;object-fit:contain;flex:none}
      summary:hover,button:enabled:hover {background:var(--wash)}
      .headline:enabled::after,.market-toggle::before,.editor > summary::after,.more > summary::after {content:"";width:6px;height:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(45deg);align-self:center;margin:-3px 3px 0}
      .headline[aria-expanded=true]::after,details[open] > summary::after,.result[open] > summary .market-toggle::before {transform:rotate(225deg);margin-top:3px}
      section {padding:0 16px 6px}
      section:empty,section[hidden] {display:none}
      header:has(.editor[open]) .tools {width:100%}
      a,a:visited,.fee > summary,.more > summary {color:var(--accent);text-underline-offset:3px}
      button,select,.editor > summary {padding:3px 10px}
      option {color:CanvasText;background:Canvas}
      button:disabled,select:disabled {opacity:.5}
      .tools,.chips,.presets,.comparison-progress-content,.result-actions {display:flex;align-items:center;flex-wrap:wrap;gap:6px}
      .actions .wide {min-inline-size:154px;min-block-size:32px;padding:3px 16px;border-color:var(--booking-outline,var(--line));color:var(--accent);font-weight:400;letter-spacing:.02em}
      .editor > summary,.more > summary {display:inline-flex;align-items:center;gap:6px}
      .editor[open] {width:100%}
      .picker {display:grid;gap:6px;padding:7px 0}.picker select {max-width:100%;width:fit-content}
      .chips button,.presets button,small,.cache-note {font-size:12px}
      .tools {margin-inline-start:auto}
      @container(max-width:30rem){.headline {gap:10px}.actions .wide {min-inline-size:88px}header {padding-inline:10px}.tools {margin-inline-start:0}section {padding-inline:10px}}
      .result {border-top:1px solid var(--line)}
      .result > summary {display:grid;grid-template-columns:28px minmax(0,1fr);align-items:stretch}
      .market-toggle {display:grid;place-items:center}
      .market-row,.market-row:visited {display:grid;grid-template-columns:fit-content(52%) minmax(0,1fr) auto;align-items:center;gap:9px;min-height:40px;padding:5px 0;color:inherit;text-decoration:none}
      a.market-row .country-name {color:var(--accent)}
      a.market-row:hover .country-name,a.market-row:focus-visible .country-name {text-decoration:underline}
      .market {display:flex;align-items:center;gap:6px;min-width:0;font-size:15px;font-weight:500}
      .market .current-market {font-size:12px;font-weight:400;opacity:.85;flex:none;border:1px solid var(--line);border-radius:4px;padding:0 4px}
      @container(max-width:24rem){
        .market:has(.current-market) {display:grid;grid-template-columns:auto minmax(0,1fr);gap:0 6px}
        .current-market {grid-column:2}
      }
      .market i {font:normal 14px/1 system-ui}
      .market span,.result > summary small {overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      small,.cache-note {opacity:.8}
      .result > summary small {font-size:14px;opacity:.78}
      .market-price,.market-price:visited {color:inherit;text-decoration:none}
      .market-price.lowest,.market-price.lowest:visited {color:var(--lowest)}
      .result b,.offer b,.market-price {font-size:15px;font-weight:500;font-variant-numeric:tabular-nums;white-space:nowrap}
      .offer-list {display:grid;grid-template-columns:fit-content(18rem) max-content minmax(0,1fr);column-gap:12px;border-inline-start:2px solid var(--line);margin:0 0 6px 18px;padding-inline-start:10px}
      .offer {display:grid;grid-column:1/-1;grid-template-columns:subgrid;align-items:baseline;padding:2px 0}
      .offer > span {grid-area:1/1;overflow-wrap:anywhere}
      .offer > b {grid-area:1/2;text-align:end}
      .fee,.fee[open]::details-content {display:contents}
      @container(max-width:30rem){
        .offer-list {grid-template-columns:minmax(0,max-content) max-content}
        .offer .fee > summary {grid-area:2/1/3/-1;justify-self:start}
      }
      .fee > summary {grid-area:1/3;justify-self:start;font-size:14px;text-decoration:underline}
      .reward-math select {font:inherit;max-width:100%;padding:2px 6px}
      .reward-sort {font-size:13px;padding:5px 8px;background:var(--wash);border-color:transparent}
      .result:has(.rewarded) {position:relative}
      .result[open]:has(.rewarded) .market-row > :is(small,b) {display:none}
      .result[open]:has(.rewarded) .market-row {grid-template-columns:1fr}
      .result[open]:has(.reward-summary) > summary {margin-inline-end:13rem}
      .reward-summary > summary {position:absolute;inset-inline-end:0;top:0;height:40px;max-width:13rem;display:flex;align-items:center;gap:10px;padding-inline:5px;white-space:nowrap;font-size:13px}
      .reward-summary > summary strong {overflow:hidden;text-overflow:ellipsis;font-weight:600;color:var(--lowest)}
      .reward-summary > summary span {color:var(--accent)}
      .reward-summary > summary::after {content:"";width:5px;height:5px;flex:none;border:solid var(--accent);border-width:0 1.5px 1.5px 0;transform:rotate(45deg);margin-bottom:3px}
      .reward-math {font-size:13px;line-height:1.55;background:var(--wash);border-radius:8px;padding:6px 10px;margin-bottom:5px;overflow-wrap:anywhere}
      .offer-list.rewarded {grid-template-columns:fit-content(28%) auto minmax(0,1fr) max-content max-content;margin-inline-start:18px;padding:0;border:0;column-gap:10px;font-variant-numeric:tabular-nums}
      .rewarded .offer {padding:2px 8px;border-radius:6px}
      .rewarded .offer a {text-decoration:none}
      .rewarded .offer a:hover {text-decoration:underline}
      .rewarded .offer > span small {font-size:11px;padding:1px 4px;background:var(--wash);border-radius:4px}
      .rewarded .offer > b {grid-area:1/4}
      .rewarded .offer .fee > summary {grid-area:1/2;font-size:13px}
      .rewarded .reward-winner {background:color-mix(in srgb,var(--lowest) 9%,transparent)}
      .reward-total {grid-area:1/5;text-align:end;white-space:nowrap;font-size:15px;font-weight:500}
      .reward-total::before,.market-price .net-price::before {content:"→";margin-inline-end:8px;opacity:.65;font-weight:400}
      .reward-winner .reward-total {color:var(--lowest)}
      .reward-detail {grid-area:1/3;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px}
      .market-price .net-price {font:inherit;margin-inline-start:8px}
      .market-price:has(.net-price) {text-align:end}
      @container(max-width:50rem){
        header:has(.reward-sort) {padding-inline:10px;column-gap:8px}
        header:has(.reward-sort) .headline {gap:10px}
        .tools:has(.reward-sort) {gap:4px;font-size:12px}
        .tools .reward-sort,.tools:has(.reward-sort) .editor > summary {font-size:12px;padding-inline:5px}
        .tools:has(.reward-sort) .wide {min-inline-size:0;padding-inline:9px}
      }
      @container(max-width:40rem){
        header:has(.reward-sort) .headline {font-size:14px}
        .result[open]:has(.reward-summary) > summary {margin-inline-end:8.5rem}
        .reward-summary > summary {max-width:8.5rem;gap:6px}
        .reward-summary > summary span,.rewarded .reward-detail:has(+ .reward-total) {display:none}
        .offer-list.rewarded {grid-template-columns:minmax(0,1fr) max-content max-content;margin-inline-start:0;column-gap:7px}
        .rewarded .offer > b {grid-area:1/2;font-size:13px}
        .rewarded .reward-total {grid-area:1/3;font-size:13px}
        .rewarded .offer .fee > summary,.rewarded .reward-detail {grid-area:auto/1/auto/-1}
        .result:has(.rewarded) .market:has(.current-market) {display:flex;gap:5px}
        .result:not([open]):has(.rewarded) .current-market {display:none}
        .market-row:has(.net-price) {grid-template-columns:minmax(0,1fr) auto}
        .market-row:has(.net-price) > small {display:none}
      }
      @container(max-width:22rem){
        .result[open]:has(.rewarded) .current-market {display:none}
        .tools:has(.reward-sort) .wide {padding-inline:5px}
      }
      .portal-toggle {font-size:12px;white-space:nowrap;color:color-mix(in srgb,currentColor 75%,transparent);padding:1px 6px;border:0;background:var(--wash)}
      @container(max-width:24rem){.portal-toggle span{display:none}.portal-toggle::after{content:"%"}}
      .portal-toggle:hover,.portal-toggle[aria-expanded=true] {color:var(--accent);box-shadow:inset 0 0 0 1px currentColor}
      .portal-box {grid-column:1/-1;min-width:0;background:var(--wash);margin:6px 0;padding:10px 12px;border-radius:10px;font-size:12px;line-height:1.5;display:grid;gap:6px}
      .portal-header,.portal-rate,.portal-calc {display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px}
      .portal-header {justify-content:space-between}
      .portal-rate {border-top:1px solid var(--line);padding-top:5px;font-size:13px}
      .portal-box a {color:var(--accent)}
      .portal-rate strong,.portal-calc output {margin-inline-start:auto;font-variant-numeric:tabular-nums;color:var(--lowest);font-size:14px;font-weight:600}
      .portal-calc output:not(.saving) {color:inherit}
      .portal-summary {display:flex;flex:1 0 100%;min-width:0;flex-wrap:wrap;align-items:center;gap:1px 8px;font-variant-numeric:tabular-nums;font-weight:500}
      .portal-summary span:empty,.portal-summary output:empty,.portal-summary:has(span:empty):has(output:empty) {display:none}
      .portal-summary output {font-size:12px;font-weight:500}
      @container(max-width:40rem){.portal-summary output{margin-inline-start:0}}
      .portal-calc input,.portal-calc select {font:inherit;color:inherit;background:transparent;border-radius:6px;border:1px solid var(--line);padding:4px 6px;max-width:100%}
      .portal-calc input {width:7em}
      .ticket-terms {grid-column:1/-1;padding-block:2px;font-size:12px}
      .fee-body {grid-column:1/-1;display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px 12px;
        min-width:0;max-width:70ch;margin:3px 0 6px 12px;padding:4px 10px;border-inline-start:2px solid var(--line);
        font-size:13px;line-height:1.4;overflow-wrap:anywhere}
      .fee:not([open]) > .fee-body {display:none}
      .rule {grid-column:1/-1;display:grid;grid-template-columns:subgrid;align-items:baseline}
      .rule-action {opacity:.8}.rule strong {font-weight:500;font-variant-numeric:tabular-nums}
      .rule small {grid-column:1/-1;font-size:12px}
      .fee-sources {grid-column:1/-1;font-size:12px}
      .result-actions {font-size:12px;padding:3px 0}
      .more > summary {width:100%;min-height:44px;border-top:1px solid var(--line);padding:6px 0;font-size:14px;font-weight:500}
      .cache-note {margin:3px 0 0}
    </style><div class="comparison"><header><button type="button" class="headline" aria-controls="market-results" aria-expanded="true"><img src="${mooFlightsPanelIconUrl()}" srcset="${mooFlightsMinimizedIconUrl()} 2x" alt="" width="32" height="32"><span></span></button><div class="tools"></div></header><section id="market-results"></section></div>`;
  }
  if (host.nextElementSibling !== first) first.before(host);
  // The seller label can use a different typeface and ink than the list container.
  const labelStyle = getComputedStyle(first.querySelector(".ogfYpf") ?? first);
  const rowStyle = getComputedStyle(first);
  host.style.fontFamily = labelStyle.fontFamily;
  host.style.setProperty("--seller-size", labelStyle.fontSize);
  host.style.setProperty("--seller-weight", labelStyle.fontWeight);
  host.style.setProperty("--seller-leading", labelStyle.lineHeight);
  host.style.color = labelStyle.color;
  host.style.letterSpacing = labelStyle.letterSpacing;
  if (rowStyle.borderInlineStartStyle !== "none") {
    host.style.setProperty("--booking-outline", rowStyle.borderInlineStartColor);
  } else {
    host.style.removeProperty("--booking-outline");
  }
  host.style.setProperty("--booking-seam", rowStyle.borderTopWidth === "0px" ? "1px" : "0px");
  const root = host.shadowRoot;
  const toggle = root?.querySelector<HTMLButtonElement>(".headline");
  const results = root?.querySelector("section");
  const controls = root?.querySelector(".tools");
  if (!root || !toggle || !results || !controls) return;
  if (isNew) {
    toggle.addEventListener("click", () => {
      results.hidden = !results.hidden;
      toggle.setAttribute("aria-expanded", String(!results.hidden));
    });
    root.addEventListener("click", (event) => {
      if (event.target instanceof Element && event.target.closest('[data-action="compare-countries"]')) {
        results.hidden = false;
        toggle.setAttribute("aria-expanded", "true");
      }
    });
    installActions(root);
  }
  const samePage = host.dataset.page === pageKey;
  if (!samePage) results.hidden = false;
  host.dataset.page = pageKey;
  const title = toggle.querySelector("span");
  if (title && title.textContent !== label) title.textContent = label;
  toggle.title = freshness || label;
  if (freshness) toggle.setAttribute("aria-description", freshness);
  else toggle.removeAttribute("aria-description");
  const markup = renderContent();
  toggle.disabled = !markup.results;
  toggle.setAttribute("aria-expanded", String(!results.hidden && !toggle.disabled));
  updateContents(controls, markup.controls, samePage, root);
  updateContents(results, markup.results, samePage, root);
}

// Reuse the live calculator (including pending rate requests) only for the same quote.
function calculatorKey(button: HTMLButtonElement) {
  return JSON.stringify([
    button.closest(".result")?.getAttribute("data-key"),
    button.parentElement?.querySelector("a")?.href,
    button.dataset,
  ]);
}

function updateContents(content: Element, html: string, samePage: boolean, root: ShadowRoot): void {
  if (inlineMarkup.get(content) !== html) {
    const open = samePage
      ? Array.from(content.querySelectorAll<HTMLDetailsElement>("details[open][data-key]"), (el) => el.dataset.key)
      : [];
    const active = root.activeElement;
    const focusKey =
      active instanceof HTMLElement && content.contains(active)
        ? active.closest("[data-key]")?.getAttribute("data-key")
        : null;
    const focusSelector =
      active instanceof HTMLElement && (active.tagName === "SUMMARY" || active.tagName === "SELECT")
        ? active.tagName
        : null;
    const calculators = new Map<string, HTMLElement>();
    if (samePage) {
      for (const box of content.querySelectorAll<HTMLElement>(".portal-box")) {
        const button = box.closest(".offer")?.querySelector<HTMLButtonElement>(".portal-toggle");
        if (button) calculators.set(calculatorKey(button), box);
      }
    }
    content.innerHTML = html;
    for (const item of content.querySelectorAll<HTMLDetailsElement>("details[data-key]")) {
      if (open.includes(item.dataset.key)) item.open = true;
      if (samePage && focusSelector && focusKey === item.dataset.key)
        item.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
    }
    if (calculators.size) {
      for (const button of content.querySelectorAll<HTMLButtonElement>(".portal-toggle")) {
        const key = calculatorKey(button);
        const box = calculators.get(key);
        if (!box) continue;
        calculators.delete(key);
        button.closest(".offer")?.append(box);
        button.setAttribute("aria-expanded", "true");
        if (active instanceof HTMLElement && box.contains(active)) active.focus({ preventScroll: true });
      }
    }
    inlineMarkup.set(content, html);
  }
}
