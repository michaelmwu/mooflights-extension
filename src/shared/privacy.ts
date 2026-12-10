export function globalPrivacyControl(): boolean {
  return (
    (globalThis.navigator as (Navigator & { globalPrivacyControl?: boolean }) | undefined)?.globalPrivacyControl ===
    true
  );
}
