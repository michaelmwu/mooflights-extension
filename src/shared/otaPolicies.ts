export type AgencyRule = {
  action: "change" | "cancel";
  scope: string;
  status: "published" | "booking_specific" | "conflicting" | "amount_unverified";
  amount?: number;
  unit?: string;
  maxPerBooking?: number;
};
export type AgencyPolicy = {
  seller: string;
  market: string;
  checked: string;
  currency?: string;
  rules: AgencyRule[];
  sources: string[];
};
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
function validRule(value: unknown): boolean {
  if (!record(value) || !["change", "cancel"].includes(String(value.action)) || typeof value.scope !== "string")
    return false;
  if (value.status !== "published")
    return (
      ["booking_specific", "conflicting", "amount_unverified"].includes(String(value.status)) &&
      value.amount === undefined
    );
  return (
    typeof value.amount === "number" &&
    Number.isFinite(value.amount) &&
    value.amount >= 0 &&
    typeof value.unit === "string" &&
    (value.maxPerBooking === undefined ||
      (typeof value.maxPerBooking === "number" && Number.isFinite(value.maxPerBooking) && value.maxPerBooking >= 0))
  );
}
export function validCatalog(value: unknown): value is { version: 1; policies: AgencyPolicy[] } {
  return (
    record(value) &&
    value.version === 1 &&
    Array.isArray(value.policies) &&
    value.policies.length > 0 &&
    value.policies.every(
      (p) =>
        record(p) &&
        typeof p.seller === "string" &&
        typeof p.market === "string" &&
        /^[A-Z]{2}$/.test(p.market) &&
        typeof p.checked === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(p.checked) &&
        Array.isArray(p.sources) &&
        p.sources.length &&
        p.sources.every((url) => typeof url === "string" && URL.canParse(url) && /^https:\/\//.test(url)) &&
        Array.isArray(p.rules) &&
        p.rules.length &&
        p.rules.every(validRule) &&
        (!p.rules.some((r) => r.status === "published") ||
          (typeof p.currency === "string" && /^[A-Z]{3}$/.test(p.currency))),
    )
  );
}
