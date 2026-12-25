import { expect, it } from "vitest";
import { compareRewards, DEFAULT_REWARDS, estimateReward, rewardRule, validRewards } from "./cardRewards";

const direct = { price: 1000, priceText: "$1,000", provider: "All Nippon Airways", currency: "USD", isDirect: true };
const agency = { ...direct, provider: "Trip.com", isDirect: false, price: 975 };
const settings = { ...DEFAULT_REWARDS, enabled: true };

it("finds the break-even direct fare and reverses a cash ranking without changing offers", () => {
  const offers = [agency, direct];
  const market = compareRewards(offers, settings, {});
  expect(market.sorted[0]).toBe(direct);
  expect(offers[0]).toBe(agency);
  expect(market.comparison?.difference).toBeCloseTo(6.12);
  expect(market.comparison?.breakEven).toBeCloseTo(1006.62);
  expect(market.estimates.get(direct)).toMatchObject({ count: 5000, value: 75, cost: 925 });
});

it("applies ANA yen miles only to the direct seller and converts back to the quote currency", () => {
  const rule = { ...settings.direct, unit: "miles" as const, rate: 4.5, spend: 100, currency: "JPY", cents: 1 };
  const custom = { ...settings, overrides: [{ id: "1", airline: " ANA ", rule }] };
  expect(validRewards(custom)).toBe(true);
  expect(rewardRule(custom, direct)).toBe(rule);
  expect(rewardRule(custom, { ...direct, provider: "ANA Travel" })).toBe(settings.direct);
  expect(rewardRule(custom, { ...agency, provider: "ANA" })).toBe(settings.agency);
  expect(estimateReward({ ...direct, price: 900, currency: "EUR" }, rule, { JPY: 150, EUR: 0.9 })).toMatchObject({
    count: 6750,
    value: 60.75,
    cost: 839.25,
  });
  expect(validRewards({ ...custom, overrides: [...custom.overrides, { id: "2", airline: "NH", rule }] })).toBe(false);
});

it("handles cash back offline and omits comparisons with incomplete or mixed prices", () => {
  const cash = { ...settings.direct, unit: "cash" as const, rate: 2 };
  const foreign = { ...agency, currency: "JPY" };
  expect(estimateReward({ ...direct, currency: "JPY" }, cash, {})).toMatchObject({ value: 20, count: null });
  expect(compareRewards([direct, foreign], settings, { JPY: 150 }).comparison).toBeNull();
  expect(
    compareRewards([direct, agency], { ...settings, direct: { ...settings.direct, currency: "JPY" } }, {}).comparable,
  ).toBe(false);
  expect(validRewards({ ...settings, direct: { ...cash, rate: 100 } })).toBe(false);
  expect(validRewards({ ...settings, direct: { ...settings.direct, spend: 0 } })).toBe(false);
});
