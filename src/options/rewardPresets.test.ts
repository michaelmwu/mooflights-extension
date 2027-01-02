import { expect, it } from "vitest";
import { estimateReward, rewardRule, validRewards, withPresetFees } from "../shared/cardRewards";
import { examples, markets } from "../shared/rewardPresets";

it.each(Object.keys(markets))("builds editable %s examples with offline domestic values", (currency) => {
  const settings = examples(currency);
  expect(validRewards(settings)).toBe(true);
  const offer = { price: 1000, priceText: "1000", currency, provider: "Other", isDirect: true };
  expect(estimateReward(offer, settings.direct, {})?.value).toBeGreaterThan(0);
  expect(rewardRule(settings, offer)).toBe(settings.direct);
  for (const entry of settings.overrides) {
    const airline = { ...offer, provider: entry.airline };
    expect(rewardRule(settings, airline).rate).toBeGreaterThan(settings.direct.rate);
    expect(rewardRule(settings, { ...airline, isDirect: false })).toBe(settings.agency);
  }
});

it("backfills missing ANA fees while preserving explicit overrides", () => {
  const japan = examples("JPY");
  expect(japan.direct.feePercent).toBe(3.5);
  const old = withPresetFees({
    ...japan,
    direct: { ...japan.direct, feePercent: undefined },
    agency: { ...japan.agency, feePercent: 0 },
  });
  expect(old.direct.feePercent).toBe(3.5);
  expect(old.agency.feePercent).toBe(0);
  expect(old.overrides[0].rule.feePercent).toBe(3.5);
});
