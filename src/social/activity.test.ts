import { expect, it } from "vitest";
import { consider, eligible } from "./activity";
import type { Fare } from "./api";

const fare: Fare = {
  origin: "LOND",
  destination: "HND",
  departure: "2027-05-01",
  returning: "2027-05-14",
  cabin: "economy",
  passengers: 1,
  stops: 0,
  currency: "USD",
  price: 499,
  provider: "Skyscanner",
  seller: "",
  market: "US",
  url: "https://www.skyscanner.net/transport/flights/lond/hnd/",
  seen: "2026-12-08T16:00:00Z",
};
it("matches the route observed on either provider and requires compatible fare criteria", () => {
  for (const provider of ["Google Flights", "Skyscanner"] as const) {
    const seen = { ...fare, provider };
    expect(eligible({ ...fare, price: 500 }, seen)).toBe(true);
    for (const mismatch of [
      { origin: "LHR" },
      { destination: "NRT" },
      { departure: "2027-05-02" },
      { returning: null },
      { passengers: 2 },
      { cabin: "business" },
      { currency: "CAD" },
      { price: 450 },
    ]) {
      expect(eligible({ ...fare, ...mismatch }, seen)).toBe(false);
    }
  }
});
it("queues three distinct searches spanning ten minutes and freezes the audience during undo", () => {
  const settings = { paused: false, audience: ["a"], never: [] };
  let state = consider(undefined, "a", settings, 0);
  state = consider(state, "a", settings, 300000);
  expect(state.days).toHaveLength(1);
  state = consider(state, "b", settings, 500000);
  state = consider(state, "c", settings, 600000);
  expect(state.due).toBe(2400000);
  settings.audience.push("new");
  expect(state.audience).toEqual(["a"]);
  expect(consider(undefined, "c", { ...settings, paused: true }, 600000).days).toEqual([]);
});
