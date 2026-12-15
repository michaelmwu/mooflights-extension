export const COMPARISON_DIAGNOSTICS_KEY = "mooFlightsComparisonDiagnostics";
const LOCAL_CONSENT_VERSION = "local-comparison-diagnostics-v1";

const REMOTE_CONSENT_VERSION = "remote-comparison-diagnostics-v1";

export function comparisonDiagnosticsChoice(value: unknown, remote = false): boolean | undefined {
  if (value === (remote ? REMOTE_CONSENT_VERSION : LOCAL_CONSENT_VERSION)) return true;
  if (value === false) return false;
}

export async function loadComparisonDiagnosticsChoice(remote = false): Promise<boolean | undefined> {
  const stored = await chrome.storage.local.get(COMPARISON_DIAGNOSTICS_KEY);
  return comparisonDiagnosticsChoice(stored[COMPARISON_DIAGNOSTICS_KEY], remote);
}

export async function saveComparisonDiagnosticsChoice(enabled: boolean, remote = false): Promise<void> {
  await chrome.storage.local.set({
    [COMPARISON_DIAGNOSTICS_KEY]: enabled ? (remote ? REMOTE_CONSENT_VERSION : LOCAL_CONSENT_VERSION) : false,
  });
}
