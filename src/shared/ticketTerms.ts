// Quote complete English disclosures verbatim. A price without an explicit currency
// and unit cannot be compared across storefronts.
const cost = "(?:USD|EUR|GBP|CAD|AUD|NZD|HKD|SGD|JPY|TWD|THB|INR|CNY)\\s?\\d+(?:[.,]\\d{2})?";
const bag = new RegExp(
  `^(?:(?:first|1st) checked bag(?:gage)?[: ]+(?:included|not included|${cost} per (?:direction|flight|segment|passenger))|(?:1|one) checked bag included)(?: \\(\\d{1,2} kg\\))?$`,
  "i",
);
const rules = [
  bag,
  new RegExp(
    `^(?:change fee[: ]+${cost} per (?:ticket|passenger|booking)(?: plus (?:the )?fare difference)?|changes not permitted)$`,
    "i",
  ),
  new RegExp(
    `^(?:cancellation fee[: ]+${cost} per (?:ticket|passenger|booking)|(?:ticket |fare is )?non-refundable|refund as (?:travel|flight) credit only)$`,
    "i",
  ),
];

export function ticketDisclosures(statements: string[]): string[] {
  const lines = statements.map((text) => text.replace(/\s+/g, " ").trim()).filter(Boolean);
  // Suppress a category if a second disclosure qualifies or contradicts it.
  const subjects = [/checked (?:bag|baggage)/i, /\bchang(?:e|es)\b/i, /cancel|refund/i];
  return rules.flatMap((rule, i) => {
    const relevant = [...new Set(lines.filter((line) => subjects[i].test(line)))];
    return relevant.length === 1 && rule.test(relevant[0]) ? relevant : [];
  });
}

// This function is also serialized by scripting.executeScript. Keep it self-contained.
// Only read displayed, discrete rule statements within one fare, never the whole checkout.
export function visibleFareStatements(scope?: HTMLElement): string[] {
  if (!scope) {
    if (
      location.protocol !== "https:" ||
      !/(^|\.)trip\.com$/.test(location.hostname) ||
      !location.pathname.startsWith("/flights/")
    )
      return [];
    const selection = window.getSelection();
    const fareSelectors = '[role="radio"][aria-checked="true"],[role="option"][aria-selected="true"]';
    const selected = [...document.querySelectorAll<HTMLElement>(fareSelectors)].filter(
      (el) => el.getClientRects().length && !el.closest("[hidden],[aria-hidden=true]"),
    );
    if (selected.length === 1 && /\b(fare|economy|business|first class)\b/i.test(selected[0].innerText))
      scope = selected[0];
    // A highlighted complete rule block is an explicit fallback for sellers without semantic fare selection.
    if (selection?.rangeCount === 1 && !selection.isCollapsed) {
      const range = selection.getRangeAt(0);
      const node = range.commonAncestorContainer;
      const block = (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>("li,p,[role=listitem]");
      if (!block?.getClientRects().length || selection.toString().trim() !== block.innerText.trim()) return [];
      scope = block;
    }
  }
  if (
    !scope ||
    scope.closest("[hidden],[aria-hidden=true]") ||
    !scope.getClientRects().length ||
    scope.querySelector("[role=radio],[role=option],select")
  )
    return [];
  // Footnotes, exceptions, or multiple fare families need a human to interpret the quote.
  if (
    /\b(?:except|unless|subject to|conditions apply|only if|after departure|before departure|for members|depending on|may apply)\b|[*†‡]/i.test(
      scope.innerText,
    )
  )
    return [];
  // Keep inline children and their qualifications together. Splitting every span
  // could turn "First checked bag included for members" into an unconditional rule.
  const statement = "li,p,[role=listitem]";
  const blocks = scope.matches(statement)
    ? [scope]
    : [...scope.querySelectorAll<HTMLElement>(`${statement},div`)].filter(
        (el) => el.matches(statement) || (!el.closest(statement) && !el.querySelector(`div,${statement}`)),
      );
  return blocks
    .filter(
      (el) =>
        el.getClientRects().length &&
        getComputedStyle(el).visibility === "visible" &&
        !el.closest("[hidden],[aria-hidden=true]"),
    )
    .map((el) => el.innerText.trim())
    .filter((line) => line.length <= 160 && /checked bag|change|cancel|refund/i.test(line));
}
