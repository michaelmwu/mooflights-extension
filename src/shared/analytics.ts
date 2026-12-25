import { type FeeCoverage, validFeeCoverage } from "./feeCoverage";
export const ANALYTICS_CONSENT_VERSION = "analytics-v1";
export type ComparisonSurface =
  | "google-flights-search"
  | "google-flights-booking"
  | "skyscanner-search"
  | "skyscanner-booking";
export type PreviewEvent =
  | "fare-preview.opened"
  | "fare-preview.class-changed"
  | "fare-preview.program-changed"
  | "fare-preview.verify-clicked";
export type ItaCaptureEvent = "ita-capture.ready" | "ita-capture.stalled" | "ita-capture.invalid";
export type UsageSignal =
  | { eventName: ItaCaptureEvent; surface: "ita-itinerary" }
  | { eventName: "comparison.stalled"; surface: ComparisonSurface }
  | { eventName: "fee-coverage.observed"; surface: "google-flights-booking"; coverage: FeeCoverage }
  | { eventName: PreviewEvent; surface: "google-flights-search" }
  | { eventName: "comparison.started"; surface: ComparisonSurface; runId: string; requestedCountryCount: number }
  | {
      eventName: "comparison.completed";
      surface: ComparisonSurface;
      runId: string;
      requestedCountryCount: number;
      completedCountryCount: number;
      readyCountryCount: number;
      durationMs: number;
      outcome: "completed" | "cancelled" | "error";
    };
export type UsageEvent = UsageSignal & {
  contractVersion: "v1";
  idempotencyKey: string;
  extensionVersion: string;
  browser: "chrome" | "firefox";
  occurredAt: string;
};
const PREVIEW_EVENTS = new Set([
  "fare-preview.opened",
  "fare-preview.class-changed",
  "fare-preview.program-changed",
  "fare-preview.verify-clicked",
]);
const SURFACES = new Set([
  "google-flights-search",
  "google-flights-booking",
  "skyscanner-search",
  "skyscanner-booking",
]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Runtime allowlist: arbitrary properties, account IDs, URLs and flight data are rejected. */
export function validatedUsageSignal(value: unknown): UsageSignal | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const signal = value as Record<string, unknown>;
  if (typeof signal.eventName !== "string" || typeof signal.surface !== "string") return null;
  const keys = ["eventName", "surface"];
  if (signal.surface === "ita-itinerary") {
    if (!["ita-capture.ready", "ita-capture.invalid", "ita-capture.stalled"].includes(signal.eventName)) return null;
  } else if (!SURFACES.has(signal.surface)) return null;
  else if (signal.eventName === "fee-coverage.observed") {
    if (signal.surface !== "google-flights-booking" || !validFeeCoverage(signal.coverage)) return null;
    keys.push("coverage");
  } else if (PREVIEW_EVENTS.has(signal.eventName)) {
    if (signal.surface !== "google-flights-search") return null;
  } else if (signal.eventName !== "comparison.stalled") {
    if (signal.eventName !== "comparison.started" && signal.eventName !== "comparison.completed") return null;
    keys.push("runId", "requestedCountryCount");
    if (typeof signal.runId !== "string" || !UUID.test(signal.runId) || !count(signal.requestedCountryCount, 250))
      return null;
    if (signal.eventName === "comparison.completed") {
      keys.push("completedCountryCount", "readyCountryCount", "durationMs", "outcome");
      if (
        !count(signal.completedCountryCount, signal.requestedCountryCount as number) ||
        !count(signal.readyCountryCount, signal.completedCountryCount as number) ||
        !count(signal.durationMs, 86400000) ||
        !["completed", "cancelled", "error"].includes(String(signal.outcome))
      )
        return null;
    }
  }
  if (Object.keys(signal).some((key) => !keys.includes(key))) return null;
  return { ...signal } as UsageSignal;
}
function count(value: unknown, maximum: number): boolean {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= maximum;
}
