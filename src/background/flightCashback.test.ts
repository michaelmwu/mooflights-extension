import { vi } from "vitest";
import { freshRates, portalUrl, storeFor } from "../shared/flightCashback";
import { loadFlightCashback } from "./flightCashback";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const now = Date.parse("2027-01-02T00:00:00Z");
const offer = {
  store: "tripcom",
  portal: "BeFrugal",
  scope: "except-china-domestic",
  unit: "percent",
  amount: 2,
  checked: "2027-01-01",
};
const catalog = { version: 1, market: "US", offers: [offer] };
it("matches exact sellers and keeps links under extension control", () => {
  expect(storeFor("Trip.com")).toBe("tripcom");
  expect(storeFor("Trip")).toBeUndefined();
  expect(storeFor("AGODA.com")).toBe("agoda");
  expect(storeFor("Traveloka.com.example")).toBeUndefined();
  expect(portalUrl({ store: "kiwicom", portal: "BeFrugal" })).toBe("https://www.befrugal.com/store/kiwi/");
  expect(freshRates({ ...catalog, market: "UK" }, now)).toBeNull();
  for (const bad of [
    { scope: "hotel" },
    { store: "constructor" },
    { portal: "fake" },
    { amount: 500 },
    { amount: -1 },
    { unit: "points" },
  ]) {
    expect(freshRates({ ...catalog, offers: [{ ...offer, ...bad }] }, now)).toBeNull();
  }
  expect(freshRates(catalog, now - 2 * 86400000)).toEqual([]);
});
it("shares one anonymous catalog request and expires offline rates by source date", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  const data: Record<string, unknown> = {};
  vi.stubGlobal("chrome", {
    storage: {
      local: { get: async () => data, set: async (value: Record<string, unknown>) => Object.assign(data, value) },
    },
  });
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json(catalog)).mockRejectedValue(Error("offline"));
  vi.stubGlobal("fetch", fetcher);
  await Promise.all([loadFlightCashback(), loadFlightCashback()]);
  expect(await loadFlightCashback()).toEqual([offer]);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher).toHaveBeenCalledWith(
    "https://app.mooflights.com/api/extension/v1/flight-cashback",
    expect.objectContaining({ credentials: "omit", redirect: "error", referrerPolicy: "no-referrer" }),
  );
  vi.setSystemTime(now + 3600001);
  expect(await loadFlightCashback()).toEqual([offer]);
  vi.setSystemTime(now + 2 * 86400000);
  expect(await loadFlightCashback()).toEqual([]);
  expect(fetcher).toHaveBeenCalledTimes(3);
});
