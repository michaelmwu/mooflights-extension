import {
  COMPARISON_FAILURE_ENDPOINT,
  hasComparisonDiagnosticsPermission,
} from "../shared/comparisonDiagnosticsPermissions";
import { COMPARISON_DIAGNOSTICS_KEY, loadComparisonDiagnosticsChoice } from "../shared/comparisonDiagnosticsSettings";
import { globalPrivacyControl } from "../shared/privacy";

export type ComparisonFailureObservation = {
  readonly class: "search_comparison_failed";
  readonly surface: "google-flights-search";
  readonly environment: "test";
  readonly outcome: "terminal_failure";
};

export function isGoogleFlightsSearchSource(value: string | undefined): boolean {
  if (!value) return false;
  try {
    const { origin, pathname, searchParams } = new URL(value);
    return (
      (origin === "https://www.google.com" || origin === "https://google.com") &&
      (pathname === "/travel/flights" || pathname.startsWith("/travel/flights/")) &&
      !pathname.startsWith("/travel/flights/booking") &&
      searchParams.get("source") !== "ita_matrix"
    );
  } catch {
    return false;
  }
}

export function createComparisonFailureReporter(sink?: (record: ComparisonFailureObservation) => void, remote = false) {
  if (!sink) return undefined;

  let revision = 0;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && COMPARISON_DIAGNOSTICS_KEY in changes) revision++;
  });

  return async () => {
    const currentRevision = revision;
    try {
      const allowed = await loadComparisonDiagnosticsChoice(remote);
      if (allowed !== true || revision !== currentRevision || globalPrivacyControl()) return;
      if (remote && !(await hasComparisonDiagnosticsPermission())) return;
      if (revision !== currentRevision || globalPrivacyControl()) return;
      sink({
        class: "search_comparison_failed",
        surface: "google-flights-search",
        environment: "test",
        outcome: "terminal_failure",
      });
    } catch {
      // A preference read or sink failure must not affect the comparison.
    }
  };
}

export function postComparisonFailure(): void {
  void fetch(COMPARISON_FAILURE_ENDPOINT, {
    method: "POST",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  }).catch(() => undefined);
}
