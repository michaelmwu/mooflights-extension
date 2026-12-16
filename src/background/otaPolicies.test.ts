import { vi } from "vitest";
import { loadAgencyPolicies } from "./otaPolicies";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("shares downloads, refreshes after a day and preserves verified data through malformed or offline updates", async () => {
  vi.useFakeTimers();
  const data: Record<string, unknown> = {};
  vi.stubGlobal("chrome", {
    storage: {
      local: { get: async () => data, set: async (value: Record<string, unknown>) => Object.assign(data, value) },
    },
  });
  const policies = [
    {
      seller: "Agency",
      market: "GB",
      checked: "2026-12-08",
      sources: ["https://example.org/terms"],
      currency: "GBP",
      rules: [{ action: "change", scope: "Standard service", status: "published", unit: "person", amount: 10 }],
    },
  ];
  const fetcher = vi
    .fn()
    .mockRejectedValueOnce(Error("offline"))
    .mockResolvedValueOnce(Response.json({ version: 1, policies }))
    .mockResolvedValueOnce(Response.json({ version: 2, policies: [] }))
    .mockRejectedValue(Error("offline"));
  vi.stubGlobal("fetch", fetcher);
  expect(await loadAgencyPolicies()).toBeNull();
  expect(await Promise.all([loadAgencyPolicies(), loadAgencyPolicies()])).toEqual([policies, policies]);
  expect(await loadAgencyPolicies()).toEqual(policies);
  expect(fetcher).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(86_400_001);
  expect(await loadAgencyPolicies()).toEqual(policies);
  expect(await loadAgencyPolicies()).toEqual(policies);
  expect(fetcher).toHaveBeenCalledTimes(4);
});
