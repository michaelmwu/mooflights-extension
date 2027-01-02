import { type FlightRate, freshRates } from "../shared/flightCashback";

const key = "mooFlightCashbackV1";
let pending: Promise<FlightRate[] | null> | undefined;

export function loadFlightCashback() {
  pending ??= refresh().finally(() => {
    pending = undefined;
  });
  return pending;
}

async function refresh() {
  const data = await chrome.storage.local.get(key).catch(() => ({ [key]: undefined }));
  const entry = data[key] as { catalog?: unknown; at?: number } | undefined;
  const cached = freshRates(entry?.catalog);
  const age = Date.now() - (entry?.at ?? Number.NaN);
  if (cached?.length && age >= 0 && age < 3600000) return cached;
  try {
    const response = await fetch("https://app.mooflights.com/api/extension/v1/flight-cashback", {
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return cached;
    const catalog: unknown = await response.json();
    const rates = freshRates(catalog);
    if (!rates) return cached;
    await chrome.storage.local.set({ [key]: { catalog, at: Date.now() } }).catch(() => undefined);
    return rates;
  } catch {
    return cached;
  }
}
