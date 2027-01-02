import { DEFAULT_REWARDS } from "../../src/shared/cardRewards";
import { expect, test } from "./fixtures";

test("checks flight cashback only on request and calculates against eligible spend", async ({
  page,
  extensionServiceWorker,
  openExtensionPage,
}) => {
  await extensionServiceWorker.evaluate(async (defaults) => {
    const common = { store: "tripcom", portal: "BeFrugal", checked: new Date().toISOString().slice(0, 10) };
    await chrome.storage.local.set({
      mooFlightCashbackV1: {
        catalog: {
          version: 1,
          market: "US",
          offers: [
            { ...common, scope: "except-china-domestic", amount: 2, unit: "percent" },
            { ...common, scope: "china-domestic", amount: 0.5, unit: "USD" },
          ],
        },
        at: Date.now(),
      },
      mooFlightsCardRewards: { ...defaults, agency: { ...defaults.agency, unit: "miles" }, enabled: true },
    });
  }, DEFAULT_REWARDS);
  await page.route("https://www.google.com/travel/flights/booking**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<style>body{font:16px Arial;color:#202124}main{max-width:810px;margin:48px auto}a.gN1nAc{display:flex;padding:22px 24px;border:1px solid #dadce0;justify-content:space-between;color:inherit;text-decoration:none}</style><main><h2>Booking options</h2>
<a class="gN1nAc" href="https://example.org/agency"><span class="ogfYpf">Book with Trip.com</span><span aria-label="975 US dollars">$975</span></a>
<a class="gN1nAc" href="https://example.org/travel"><span class="ogfYpf">Book with Traveloka</span><span aria-label="985 US dollars">$985</span></a>
<a class="gN1nAc" href="https://example.org/airline"><span class="ogfYpf">Book with ANA</span><span class="EA71Tc">Direct</span><span aria-label="1000 US dollars">$1,000</span></a></main>`,
    }),
  );
  await page.goto(
    "https://www.google.com/travel/flights/booking?tfs=CBwQAhpFEgoyMDI3LTAxLTA1Ih8KA0RQUxIKMjAyNy0wMS0wNRoDSEtUKgJRWjIDMjQ2ag0IAhIJL20vMDJuYmgxcgcIARIDSEtUQAFIAXABggELCP___________wGYAQI&curr=USD&gl=US",
  );
  const panel = page.locator("#mooflights-booking-insight");
  await panel.locator(".market-toggle").first().click();
  const trip = panel.getByRole("button", { name: "US cashback for Trip.com" });
  await expect(panel.locator(".portal-toggle")).toHaveCount(2);
  await trip.click();
  const calc = panel.locator(".portal-calc");
  await expect(calc.locator(".portal-summary span")).toHaveText("Card · 2,925 miles ≈$43.88 → ≈$931.12");
  await expect(calc.locator("output")).toBeEmpty();
  await expect(calc.locator("select")).toHaveValue("2");
  await expect(panel.locator(".portal-rate")).toHaveCount(1);
  await expect(panel.locator(".portal-box")).not.toContainText("$0.50");
  const winner = panel.locator(".reward-winner .reward-total");
  await expect(winner).toHaveCSS("color", "rgb(19, 115, 51)");
  await calc.locator("input:visible").fill("800");
  await expect(calc.locator("output")).toContainText("≈$915.1");
  await expect(calc.locator("output")).toContainText("Portal if paid · −$16.00");
  await expect(calc.locator("output")).toContainText("below direct");
  expect(await calc.locator(".portal-summary").evaluate((el) => el.clientHeight)).toBeLessThanOrEqual(22);
  await panel.screenshot({ path: ".context/qa/cashback.png" });
  await panel.getByLabel("Sort by").selectOption("cost");
  await expect(panel.locator(".offer").first()).toContainText("ANA");
  await expect(trip).toHaveAttribute("aria-expanded", "true");
  await expect(calc.locator("input:visible")).toHaveValue("800");
  await expect(calc.locator("output")).toContainText("below direct");
  await panel.getByLabel("Sort by").selectOption("cash");
  await trip.click();
  await expect(calc).toHaveCount(0);
  await page.setViewportSize({ width: 420, height: 900 });
  await panel.getByRole("button", { name: "US cashback for Traveloka" }).click();
  await expect(panel.locator(".portal-box a")).toHaveAttribute("href", "https://www.befrugal.com/store/travelokaus/");
  await calc.locator("input:visible").fill("1000");
  await expect(calc.locator("output")).toHaveText("Check amount");
  await calc.locator("input:visible").fill("10");
  await expect(calc.locator("output")).toContainText("≈$930.6");
  await calc.locator("select").selectOption("custom");
  await calc.getByLabel("Rate (%)").fill("2");
  await calc.getByLabel("Eligible fare").fill("500");
  await expect(calc.locator("output")).toContainText("≈$930.6");
  await panel.screenshot({ path: ".context/qa/cashback-small.png" });
  await page.setViewportSize({ width: 320, height: 800 });
  await expect.poll(() => panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const options = await openExtensionPage("options/index.html");
  const select = options.getByLabel("Cashback portals");
  await select.selectOption("JP");
  await expect(panel.locator(".portal-toggle").first()).toHaveText("Cashback");
  await options.reload();
  await expect(select).toHaveValue("JP");
  await options.locator(".reward-settings").screenshot({ path: ".context/qa/cashback-options.png" });
  await panel.getByRole("button", { name: "Cashback for Trip.com", exact: true }).click();
  await expect(panel.locator(".portal-box")).toContainText("Manual estimate");
  await expect(panel.locator(".portal-box a")).toHaveCount(0);
  await expect(panel.locator(".portal-box")).toContainText("Different search country");
  await select.selectOption("US");
  await page.goto(page.url().replace("gl=US", "gl=JP"));
  const market = panel.locator(".result").first();
  if (!(await market.evaluate((el) => el.hasAttribute("open")))) await market.locator(".market-toggle").click();
  await trip.click();
  await expect(calc.locator("select")).toHaveValue("");
  await expect(panel.locator(".portal-box")).toContainText("Different search country");
  await panel.screenshot({ path: ".context/qa/cashback-abroad.png" });
  await select.selectOption("off");
  await expect(panel.locator(".portal-toggle")).toHaveCount(0);
  await expect(winner).toBeVisible();
});

test("Traveloka calculator works without card setup or a backend", async ({ page }) => {
  await page.route("https://www.google.com/travel/flights/booking**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<main><h2>Booking options</h2><a class="gN1nAc" href="https://example.org/travel"><span class="ogfYpf">Book with Traveloka</span><p>First checked bag included</p><span aria-label="185 US dollars">$185</span></a></main>`,
    }),
  );
  await page.goto("https://www.google.com/travel/flights/booking?tfs=abc&curr=USD&gl=US");
  const panel = page.locator("#mooflights-booking-insight");
  await panel.locator(".market-toggle").first().click();
  const button = panel.getByRole("button", { name: "US cashback for Traveloka" });
  await button.click();
  await panel.getByLabel("Expected cashback").fill("5");
  await expect(panel.locator(".portal-calc output")).toHaveText("Portal if paid · −$5.00 → ≈$180.00");
  await button.click();
  await button.click();
  await expect(panel.getByLabel("Expected cashback")).toHaveValue("");
});
