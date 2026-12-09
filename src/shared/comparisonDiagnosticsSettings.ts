export const COMPARISON_DIAGNOSTICS_KEY = "mooFlightsComparisonDiagnostics";
const LOCAL_CONSENT_VERSION = "local-comparison-diagnostics-v1";

export function comparisonDiagnosticsChoice(value: unknown): boolean | undefined {
  if (value === LOCAL_CONSENT_VERSION) return true;
  if (value === false) return false;
}

export async function loadComparisonDiagnosticsChoice(): Promise<boolean | undefined> {
  const stored = await chrome.storage.local.get(COMPARISON_DIAGNOSTICS_KEY);
  return comparisonDiagnosticsChoice(stored[COMPARISON_DIAGNOSTICS_KEY]);
}

export async function saveComparisonDiagnosticsChoice(enabled: boolean): Promise<void> {
  await chrome.storage.local.set({ [COMPARISON_DIAGNOSTICS_KEY]: enabled ? LOCAL_CONSENT_VERSION : false });
}
