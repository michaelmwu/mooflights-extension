import { validatedUsageSignal } from "./analytics";

const completed = {
  eventName: "comparison.completed",
  surface: "google-flights-booking",
  runId: "8a126f0a-f42d-40c2-a757-69da874fb9a3",
  requestedCountryCount: 3,
  completedCountryCount: 2,
  readyCountryCount: 1,
  durationMs: 1200,
  outcome: "cancelled",
};
it("accepts bounded completion metrics with a per-run identifier", () => {
  expect(validatedUsageSignal(completed)).toEqual(completed);
  for (const patch of [
    { durationMs: -1 },
    { readyCountryCount: 3 },
    { completedCountryCount: 4 },
    { outcome: "unknown" },
    { runId: "route-and-date" },
  ])
    expect(validatedUsageSignal({ ...completed, ...patch })).toBeNull();
});
it("keeps preview telemetry free of class choices, program names, routes and account IDs", () => {
  const signal = { eventName: "fare-preview.opened", surface: "google-flights-search" };
  expect(validatedUsageSignal(signal)).toEqual(signal);
  for (const extra of [
    { bookingClass: "V" },
    { program: "United MileagePlus" },
    { userId: "claimed" },
    { url: "https://example.com" },
    { runId: completed.runId },
  ])
    expect(validatedUsageSignal({ ...signal, ...extra })).toBeNull();
});

it("accepts only anonymous bounded fee counts with equal offer denominators", () => {
  const group = { amount: 1, rule: 2, unresolved: 3, noSignal: 4 };
  const coverage = { bag: group, change: group, cancel: group };
  const signal = { eventName: "fee-coverage.observed", surface: "google-flights-booking", coverage };
  expect(validatedUsageSignal(signal)).toEqual(signal);
  for (const invalid of [
    { ...coverage, seller: "X" },
    { ...coverage, bag: { ...group, amount: 2 } },
    { ...coverage, change: { ...group, quote: "secret" } },
  ])
    expect(validatedUsageSignal({ ...signal, coverage: invalid })).toBeNull();
});

it("limits integration health signals to a known surface and no page data", () => {
  for (const signal of [
    { eventName: "ita-capture.invalid", surface: "ita-itinerary" },
    { eventName: "comparison.stalled", surface: "skyscanner-booking" },
  ]) {
    expect(validatedUsageSignal(signal)).toEqual(signal);
    expect(validatedUsageSignal({ ...signal, url: "private" })).toBeNull();
  }
  expect(validatedUsageSignal({ eventName: "ita-capture.ready", surface: "google-flights-booking" })).toBeNull();
});
