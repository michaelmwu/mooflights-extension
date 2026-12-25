import { type AgencyPolicy, validCatalog } from "../shared/otaPolicies";

const key = "mooAgencyPolicyCacheV1";
const day = 86_400_000;
let pending: Promise<AgencyPolicy[] | null> | undefined;

export function loadAgencyPolicies(): Promise<AgencyPolicy[] | null> {
  pending ??= readOrRefresh().finally(() => {
    pending = undefined;
  });
  return pending;
}

async function readOrRefresh(): Promise<AgencyPolicy[] | null> {
  const stored = await chrome.storage.local.get(key).catch(() => ({ [key]: undefined }));
  const entry = stored[key] as { catalog?: unknown; fetchedAt?: number } | undefined;
  const cached = validCatalog(entry?.catalog) ? entry.catalog.policies : null;
  const age = Date.now() - (entry?.fetchedAt ?? Number.NaN);
  if (cached && age >= 0 && age < day) return cached;
  try {
    const response = await fetch("https://app.mooflights.com/api/extension/v1/ota-policies", {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return cached;
    const catalog: unknown = await response.json();
    if (!validCatalog(catalog)) return cached;
    await chrome.storage.local.set({ [key]: { fetchedAt: Date.now(), catalog } }).catch(() => undefined);
    return catalog.policies;
  } catch {
    return cached;
  }
}
