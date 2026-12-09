import { expect, it } from "vitest";
import type { SearchCountryResult } from "../shared/countryComparison";
import { eligible } from "./activity";
import { flightContext } from "./flight";

it("compares observations parsed from Google and Skyscanner in both directions", () => {
  const google =
    "https://www.google.com/travel/flights/search?tfs=CBwQAhoeEgoyMDI2LTA2LTI0agcIARIDQ0pVcgcIARIDTlJUQAFIAXABggELCP___________wGYAQI";
  const sky = "https://www.skyscanner.net/transport/flights/cju/nrt/260624/?adultsv2=1&cabinclass=economy";
  function results(url: string): SearchCountryResult {
    return {
      url,
      country: "US",
      status: "ready",
      results: [
        {
          rowKey: "1",
          matchKey: "1",
          rowIndex: 0,
          price: 485,
          currency: "USD",
          priceText: "$485",
          summaryText: "Nonstop",
          stopsText: "Nonstop",
          matchConfidence: "high",
        },
      ],
    };
  }
  const g = flightContext(google, "US", null, results(google))?.fares[0];
  const s = flightContext(sky, "US", null, results(sky))?.fares[0];
  if (!g || !s) throw new Error("Both providers must expose a complete observation");
  expect(g).toMatchObject({
    origin: "CJU",
    destination: "NRT",
    departure: "2026-06-24",
    passengers: 1,
    cabin: "economy",
    stops: 0,
  });
  expect(eligible(g, s)).toBe(true);
  expect(eligible(s, g)).toBe(true);
});
