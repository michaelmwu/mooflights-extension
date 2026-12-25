import { expect, test } from "./fixtures";

test("compares cash and effective fares with saved presets and an airline override", async ({
  page,
  openExtensionPage,
  extensionServiceWorker,
}) => {
  await page.route("https://www.google.com/travel/flights/booking**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<style>body{font:16px Arial;color:#202124}main{max-width:810px;margin:48px auto}a.gN1nAc{display:flex;padding:22px 24px;border:1px solid #dadce0;justify-content:space-between;color:inherit;text-decoration:none}.EA71Tc{margin-right:auto;padding-left:12px}</style><main><h2>Booking options</h2>
    <a class="gN1nAc" href="https://example.org/agency"><span class="ogfYpf">Book with Trip.com</span><span aria-label="975 US dollars">$975</span></a>
    <a class="gN1nAc" href="https://example.org/airline"><span class="ogfYpf">Book with ANA</span><span class="EA71Tc">Direct</span><span aria-label="1000 US dollars">$1,000</span></a></main>`,
    }),
  );
  await page.goto("https://www.google.com/travel/flights/booking?tfs=abc&curr=USD&gl=US");
  const panel = page.locator("#mooflights-booking-insight");
  await expect(panel).toBeAttached();
  await expect(panel.locator(".reward-sort")).toHaveCount(0);
  const options = await openExtensionPage("options/index.html");
  const section = options.locator(".reward-settings");
  await section.getByRole("checkbox").check();
  const cards = section.getByLabel("US card preset");
  await cards.first().selectOption("Chase Sapphire Reserve");
  await expect(section.getByText("6% back")).toBeVisible();
  await cards.last().selectOption("Citi Strata Premier");
  await expect(section.getByText(/An agency charge may not qualify/)).toBeVisible();
  await expect(cards.last().locator('option[value="Amex Platinum"]')).toHaveCount(0);
  await cards.first().selectOption("Amex Platinum");
  await cards.last().selectOption("Chase Ink Business Preferred");
  await section.getByText("Save rewards").click();
  await expect(section.getByText("Saved on this device")).toBeVisible();
  const market = panel.locator(".result").first();
  await expect(market.locator(".market-price")).toContainText("$975");
  await market.locator(".market-toggle").click();
  await expect(market.locator(".reward-summary")).toContainText("ANA direct saves $6.12");
  await expect(market.locator(".reward-summary")).toContainText("$1,006.62");
  await panel.getByLabel("Sort by").selectOption("cost");
  await expect(market.locator(".offer").first()).toContainText("5,000 points");
  await expect(market.locator(".market-price")).toContainText("$925.00");
  await page.mouse.move(0, 0);
  await panel.screenshot({ path: ".context/qa/card-reward-comparison.png" });

  await options.reload();
  await expect(cards.first()).toHaveValue("Amex Platinum");
  await section.getByText("+ Add airline override").click();
  const override = section.locator(".airline-rule");
  await override.getByLabel("Direct airline name").fill("ANA");
  await override.getByLabel("Earn as").selectOption("cash");
  await override.getByLabel("Cash back %").fill("2");
  await section.getByText("Save rewards").click();
  await expect(market.locator(".reward-summary")).toContainText("Trip.com saves $48.88");
  await extensionServiceWorker.evaluate(async () =>
    chrome.storage.local.set({
      muTravelUsdCurrencyRates: { base: "USD", rates: { USD: 1, JPY: 150 }, fetchedAt: Date.now(), source: "fixture" },
    }),
  );
  await override.getByLabel("Earn as").selectOption("miles");
  await override.getByText("Customize").click();
  await override.getByLabel("Earn", { exact: true }).fill("4.5");
  await override.getByLabel("Per spend").fill("100");
  await override.getByLabel("Currency", { exact: true }).fill("JPY");
  await override.getByLabel("US ¢ / mile").fill("1");
  await override.getByLabel("Label (optional)").fill("ANA card");
  await section.getByText("Save rewards").click();
  await expect(market.locator(".offer").last()).toContainText("6,750 miles");
  await expect(section.getByText("Saved on this device")).toBeVisible();
  await section.screenshot({ path: ".context/qa/card-reward-rules.png" });
  await page.setViewportSize({ width: 390, height: 840 });
  await expect.poll(() => panel.locator("section").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await panel.screenshot({ path: ".context/qa/card-reward-narrow.png" });
  await options.setViewportSize({ width: 390, height: 840 });
  await expect.poll(() => section.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await override.getByText("Remove override").click();
  await section.getByText("Save rewards").click();
  await expect(market.locator(".reward-summary")).toContainText("ANA direct saves $6.12");
  await section.getByRole("checkbox").uncheck();
  await section.getByText("Save rewards").click();
  await expect(panel.locator(".reward-sort")).toHaveCount(0);
});
