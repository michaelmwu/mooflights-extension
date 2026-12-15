import type { ComparisonFailureObservation } from "./comparisonDiagnostics";

export function createComparisonSentrySink() {
  const config = typeof __MOOFLIGHTS_COMPARISON_SENTRY__ === "undefined" ? null : __MOOFLIGHTS_COMPARISON_SENTRY__;
  if (!config) return undefined;

  return (record: ComparisonFailureObservation) => {
    // Build an error-only envelope from the reporter's fixed classification.
    const event = {
      event_id: crypto.randomUUID().replaceAll("-", ""),
      platform: "javascript",
      level: "error",
      environment: record.environment,
      exception: { values: [{ type: record.class }] },
      tags: { surface: record.surface, outcome: record.outcome },
    };
    const body = [
      JSON.stringify({ event_id: event.event_id }),
      JSON.stringify({ type: "event" }),
      JSON.stringify(event),
    ].join("\n");

    void fetch(config.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${config.publicKey}`,
      },
      body,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    }).catch(() => undefined);
  };
}
