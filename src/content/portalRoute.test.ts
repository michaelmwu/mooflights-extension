import { portalHome } from "../shared/cashbackPreferences";
import type { FlightRate } from "../shared/flightCashback";
import { routeOffers, routeScope } from "./portalRoute";

const leg = (origin: string, destination: string) => ({
  origin,
  destination,
  departureDate: "2027-01-05",
  flightNumber: "123",
});
it("uses flight airports and keeps mixed or incomplete itineraries undecided", () => {
  expect(routeScope([leg("PEK", "SHA"), leg("SHA", "CAN")])).toBe("china-domestic");
  expect(routeScope([leg("HKG", "PEK")])).toBe("except-china-domestic");
  expect(routeScope([leg("DPS", "HKT")])).toBe("except-china-domestic");
  expect(routeScope([leg("DPS", "CAN"), leg("CAN", "PEK")])).toBeUndefined();
  expect(routeScope([leg("ZZZ", "PEK")])).toBeUndefined();
  expect(routeScope([{ ...leg("CAN", "PEK"), flightNumber: undefined }])).toBeUndefined();
  expect(routeScope([])).toBeUndefined();
});
it("does not infer fare products or passenger eligibility", () => {
  const express: FlightRate = {
    store: "priceline",
    portal: "TopCashback",
    scope: "express",
    unit: "percent",
    amount: 4,
    checked: "2027-01-01",
  };
  for (const scope of [
    "express",
    "regular-per-traveler",
    "per-ticket",
    "china-domestic",
    "except-china-domestic",
  ] as const) {
    const offer = { ...express, scope };
    expect(routeOffers([offer], "https://www.google.com/travel/flights/booking?gl=CN")).toEqual({
      matches: [offer],
      selected: undefined,
    });
  }
});
it("honors the home override independently of card currency and browser region", () => {
  expect(portalHome("US", "JPY", "ja-JP")).toBe("US");
  expect(portalHome("off", "USD", "en-US")).toBe("off");
  expect(portalHome("auto", "JPY", "en-US")).toBe("JP");
  expect(portalHome(undefined, undefined, "zh-TW")).toBe("TW");
  expect(portalHome("auto", "EUR", "de-DE")).toBe("DE");
  expect(portalHome("auto", "EUR", "en-US")).not.toBe("US");
});
