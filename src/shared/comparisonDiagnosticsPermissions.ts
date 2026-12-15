import { supportsNativeDataConsent } from "./communityPermissions";

const diagnosticsOrigin = "https://app.mooflights.com";
export const COMPARISON_FAILURE_ENDPOINT = "https://app.mooflights.com/api/extension/v1/diagnostics/comparison-failure";

export function comparisonDiagnosticsPermissions(nativeDataConsent: boolean) {
  return {
    origins: [`${diagnosticsOrigin}/*`],
    ...(nativeDataConsent ? { data_collection: ["technicalAndInteraction"] } : {}),
  };
}

export async function hasComparisonDiagnosticsPermission(): Promise<boolean> {
  return chrome.permissions.contains(comparisonDiagnosticsPermissions(await supportsNativeDataConsent()));
}
