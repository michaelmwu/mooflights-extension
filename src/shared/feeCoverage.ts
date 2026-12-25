import { parseBookingOption } from "./googleFlightsBooking";
import { ticketDisclosures, visibleFareStatements } from "./ticketTerms";

export const feeCategories = ["bag", "change", "cancel"] as const;
export const feeOutcomes = ["amount", "rule", "unresolved", "noSignal"] as const;
type Category = (typeof feeCategories)[number];
type Outcome = (typeof feeOutcomes)[number];
export type FeeCoverage = Record<Category, Record<Outcome, number>>;

export function validFeeCoverage(value: unknown): value is FeeCoverage {
  if (!value || typeof value !== "object" || Object.keys(value).length !== feeCategories.length) return false;
  let denominator = 0;
  for (const category of feeCategories) {
    const counts = (value as FeeCoverage)[category];
    if (!counts || typeof counts !== "object" || Object.keys(counts).length !== feeOutcomes.length) return false;
    const numbers = feeOutcomes.map((key) => counts[key]);
    if (numbers.some((n) => !Number.isInteger(n) || n < 0)) return false;
    const total = numbers.reduce((a, b) => a + b, 0);
    if (!total || total > 250 || (denominator && denominator !== total)) return false;
    denominator = total;
  }
  return true;
}

const subject = { bag: /checked (?:bag|luggage)/i, change: /\bchanges?\b/i, cancel: /cancel|refund/i };
const amount = /\b[A-Z]{3}\s?\d/i;
export function measureFeeCoverage(root: ParentNode, url: string): FeeCoverage | null {
  const counts = () => ({ amount: 0, rule: 0, unresolved: 0, noSignal: 0 });
  const result: FeeCoverage = { bag: counts(), change: counts(), cancel: counts() };
  const offers = new Map<string, HTMLElement[]>();
  for (const row of root.querySelectorAll<HTMLElement>("main .gN1nAc,[role=main] .gN1nAc")) {
    if (
      !row.getClientRects().length ||
      getComputedStyle(row).visibility !== "visible" ||
      row.closest("[hidden],[aria-hidden=true]")
    )
      continue;
    const offer = parseBookingOption(row, url);
    if (!offer) continue;
    const key = JSON.stringify([offer.provider, offer.price, offer.currency, offer.bookingUrl ?? ""]);
    const rows = offers.get(key);
    if (rows) rows.push(row);
    else offers.set(key, [row]);
  }
  if (!offers.size || offers.size > 250) return null;
  for (const rows of offers.values()) {
    const disclosures = rows.length === 1 ? ticketDisclosures(visibleFareStatements(rows[0])) : [];
    const text = rows.map((row) => row.innerText).join("\n");
    for (const category of feeCategories) {
      const match = disclosures.find((line) => subject[category].test(line));
      const outcome = match
        ? amount.test(match)
          ? "amount"
          : "rule"
        : subject[category].test(text)
          ? "unresolved"
          : "noSignal";
      result[category][outcome]++;
    }
  }
  return result;
}
