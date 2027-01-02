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
  // A visible ticket disclosure makes the same seller rows available with rewards off.
  await page
    .locator("main .gN1nAc")
    .first()
    .evaluate((el) => el.insertAdjacentHTML("beforeend", "<p>First checked bag included</p>"));
  const market = panel.locator(".result").first();
  const height = () => panel.evaluate((el) => el.getBoundingClientRect().height);
  await expect(market).toBeVisible();
  const collapsed = await height();
  await market.locator(".market-toggle").click();
  await expect(market.locator(".ticket-terms")).toBeVisible();
  const expanded = await height();
  const options = await openExtensionPage("options/index.html");
  const section = options.locator(".reward-settings");
  await section.getByText("Set up", { exact: true }).click();
  const rules = section.locator(".reward-rule");
  await rules.first().locator("summary").click();
  await rules.nth(1).locator("summary").click();
  const cards = section.getByLabel("US card preset");
  await cards.first().selectOption("Chase Sapphire Reserve");
  await expect(section.getByText("6% back")).toBeVisible();
  await cards.last().selectOption("Citi Strata Premier");
  await expect(section.getByText(/An agency charge may not qualify/)).toBeVisible();
  await expect(cards.last().locator('option[value="Amex Platinum"]')).toHaveCount(0);
  await cards.first().selectOption("Amex Platinum");
  await cards.last().selectOption("Chase Ink Business Preferred");
  await expect(section.getByText("Saved locally")).toBeVisible();
  await expect(market.locator(".reward-summary > summary")).toBeVisible();
  const withRewards = await height();
  await market.locator(".market-toggle").click();
  const withRewardsCollapsed = await height();
  expect(withRewardsCollapsed).toBeLessThanOrEqual(collapsed);
  expect(withRewards).toBeLessThanOrEqual(expanded);
  await expect(market.locator(".market-price")).toContainText("$975");
  await page.mouse.move(0, 0);
  await panel.screenshot({ path: ".context/qa/card-reward-collapsed.png" });
  await market.locator(".market-toggle").click();
  await page.locator("main .gN1nAc p").evaluate((el) => el.remove());
  await expect(market.locator(".ticket-terms")).toHaveCount(0);
  await expect(market.locator(".reward-summary")).toContainText("ANA direct saves ≈$6.12");
  await market.getByText("Details").click();
  await expect(market.locator(".reward-math")).toBeVisible();
  await expect(market.locator(".reward-summary")).toContainText("$1,006.62");
  await expect(market.locator(".reward-math")).toContainText("5,000 points");
  await page.mouse.move(0, 0);
  await panel.screenshot({ path: ".context/qa/card-reward-details.png" });
  await market.getByText("Details").click();
  await panel.getByLabel("Sort by").selectOption("cost");
  await expect(market.locator(".offer").first()).toContainText("5,000 MR");
  await expect(market.locator(".market-price")).toContainText("$925.00");
  await panel.getByLabel("Sort by").blur();
  await page.mouse.move(0, 0);
  await panel.screenshot({ path: ".context/qa/card-reward-comparison.png" });
  const estimates = page.locator(".gN1nAc .mooflights-net");
  await expect(estimates.first()).toContainText("$931.12");
  await expect(estimates.last()).toContainText("$925.00");
  await expect(estimates.first()).toContainText("2,925 UR");
  await expect(estimates.last()).toContainText("5,000 MR");
  await expect(estimates.last()).toHaveAttribute("title", /Amex Platinum · 5× · 5,000 MR ×/);
  await page.locator("main").screenshot({ path: ".context/qa/card-reward-native.png" });
  const points = section.getByLabel("Show points and miles beside fares");
  await points.uncheck();
  await expect(estimates.last()).toHaveText("→ ≈$925.00");
  await expect(market.locator(".offer").first()).toContainText("Amex Platinum");
  await expect(section.getByText("Saved locally")).toBeVisible();
  await options.reload();
  await expect(points).not.toBeChecked();
  await points.check();
  await expect(estimates.last()).toContainText("5,000 MR");

  await options.reload();
  await expect(rules.first().locator("summary")).toContainText("Amex Platinum");
  await section.getByText("+ Add airline").click();
  const override = rules.nth(2);
  await override.getByLabel("Direct airline name").fill("ANA");
  await override.getByLabel("Earn as").selectOption("cash");
  await override.getByLabel("Cash back %").fill("2");
  await expect(market.locator(".reward-summary")).toContainText("Trip.com saves ≈$48.88");
  await expect(estimates.last()).toHaveText("→ ≈$980.00");
  await extensionServiceWorker.evaluate(async () =>
    chrome.storage.local.set({
      muTravelUsdCurrencyRates: { base: "USD", rates: { USD: 1, JPY: 150 }, fetchedAt: Date.now(), source: "fixture" },
    }),
  );
  await override.getByLabel("Earn as").selectOption("miles");
  await override.getByText("More options").click();
  await override.getByLabel("Earn", { exact: true }).fill("4.5");
  await override.getByLabel("Per spend").fill("100");
  await override.getByLabel("Currency", { exact: true }).fill("JPY");
  await override.getByLabel("US ¢ / mile").fill("1");
  await override.getByLabel("Label (optional)").fill("ANA card");
  await expect(market.locator(".reward-math")).toContainText("6,750 miles");
  await expect(estimates.last().locator(".points")).toHaveText("· 6,750 miles");
  await expect(section.getByText("Saved locally")).toBeVisible();
  await section.screenshot({ path: ".context/qa/card-reward-editor.png" });
  await override.locator("summary").click();
  await page.mouse.move(0, 0);
  await options.mouse.move(0, 0);
  await section.screenshot({ path: ".context/qa/card-reward-rules.png" });
  await page.setViewportSize({ width: 390, height: 840 });
  await expect(estimates.last().locator(".points")).toBeHidden();
  await expect.poll(() => panel.locator("section").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await panel.screenshot({ path: ".context/qa/card-reward-narrow.png" });
  for (const width of [320, 390, 640, 720, 840]) {
    await page.setViewportSize({ width, height: 840 });
    await expect.poll(() => panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(
      await market
        .locator(".offer")
        .first()
        .evaluate((el) => el.clientHeight),
    ).toBeLessThanOrEqual(26);
  }
  await options.setViewportSize({ width: 390, height: 840 });
  await expect.poll(() => section.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await override.locator("summary").click();
  await override.getByText("Remove", { exact: true }).click();
  await expect(market.locator(".reward-summary")).toContainText("ANA direct saves ≈$6.12");
  await section.getByLabel("Show on Google Flights").uncheck();
  await expect(estimates).toHaveCount(0);
  await expect(panel.locator(".reward-sort")).toHaveCount(0);
});

test("offers regional setup, keeps fees opt-in and remembers dismissal", async ({ page, extensionServiceWorker }) => {
  await page.route("https://www.google.com/travel/flights/booking**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<style>body{font:16px Arial;color:#202124}main{max-width:810px;margin:48px auto}a.gN1nAc{display:flex;padding:22px 24px;border:1px solid #dadce0;justify-content:space-between;color:inherit;text-decoration:none}.EA71Tc{margin-right:auto;padding-left:12px}</style><main><h2>Booking options</h2><a class="gN1nAc" href="https://example.org/agency"><span class="ogfYpf">Book with Trip.com</span><span aria-label="975 US dollars">$975</span></a><a class="gN1nAc" href="https://example.org/ana"><span class="ogfYpf">Book with ANA</span><span class="EA71Tc">Direct</span><span aria-label="1000 US dollars">$1,000</span></a></main>`,
    }),
  );
  await page.goto("https://www.google.com/travel/flights/booking?tfs=abc&curr=USD&gl=US");
  const panel = page.locator("#mooflights-booking-insight");
  const overlay = page.locator("#mooflights-google-flights-panel");
  const hint = overlay.getByRole("button", { name: /Review settings/ });
  await expect(hint).toBeVisible();
  await overlay.locator(".panel").screenshot({ path: ".context/qa/card-reward-hint.png" });
  await overlay.getByLabel("Dismiss setup").click();
  await expect(hint).toHaveCount(0);
  await page.reload();
  await expect(panel).toBeAttached();
  await expect(hint).toHaveCount(0);
  await extensionServiceWorker.evaluate(async () => {
    await chrome.storage.local.set({ mooFlightsSetupHint: "old-setup" });
    await chrome.storage.local.set({
      muTravelUsdCurrencyRates: { base: "USD", rates: { USD: 1, JPY: 150 }, fetchedAt: Date.now(), source: "fixture" },
    });
  });
  await page.reload();
  const opened = page.context().waitForEvent("page");
  await hint.click();
  const options = await opened;
  const section = options.locator(".reward-settings");
  await expect(section.getByText("Calculate card rewards")).toBeVisible();
  await expect(options.getByRole("checkbox", { name: "Allow error reporting" })).not.toBeChecked();
  await expect(options.getByRole("checkbox", { name: "Help improve MooFlights" })).not.toBeChecked();
  await section.getByLabel("Card market").selectOption("JPY");
  await section.screenshot({ path: ".context/qa/card-reward-setup.png" });
  await section.getByText("Set up", { exact: true }).click();
  const ana = section.locator(".reward-rule").last();
  await expect(ana).toContainText("ANA direct");
  await ana.locator("summary").click();
  await expect(ana.getByLabel("FX fee %")).toHaveValue("3.5");
  await expect(section.getByText("Saved locally")).toBeVisible();
  await section.screenshot({ path: ".context/qa/card-reward-japan.png" });
  await panel.locator(".market-toggle").first().click();
  await panel.getByText("Details").click();
  const charge = panel.getByLabel("Charge currency for ANA");
  await expect(panel.locator(".offer").last()).toContainText("$910.00");
  await expect(panel.locator(".reward-math")).toContainText("JPY charge ≈$910.00 · Other ≈$945.00");
  await expect(page.locator(".mooflights-net").last()).toHaveAttribute("title", /Other ≈\$945.00/);
  await page.mouse.move(0, 0);
  await panel.screenshot({ path: ".context/qa/card-reward-scenarios.png" });
  await charge.selectOption("foreign");
  await expect(panel.locator(".reward-math")).toContainText("$35.00 FX fee");
  await expect(panel.locator(".offer").last()).toContainText("$945.00");
  await expect(page.locator(".mooflights-net").last()).toContainText("$945.00");
  await charge.blur();
  await panel.screenshot({ path: ".context/qa/card-reward-fees.png" });
  const showPoints = section.getByLabel("Show points and miles beside fares");
  await showPoints.uncheck();
  await expect(page.locator(".mooflights-net").last()).toHaveText("→ ≈$945.00");
  await expect(charge).toHaveValue("foreign");
  await showPoints.check();
  await expect(page.locator(".mooflights-net").last()).toContainText("ANA miles");
  await expect(charge).toHaveValue("foreign");
  await charge.selectOption("local");
  await expect(panel.locator(".offer").last()).toContainText("$910.00");
  await charge.selectOption("foreign");
  await page.reload();
  await expect(panel.locator(".offer").last()).toContainText("$910.00");
  await expect(hint).toHaveCount(0);
  await ana.getByLabel("Direct airline name").fill("All Nippon Airways");
  await ana.getByLabel("Card preset").selectOption("");
  await ana.getByLabel("Card preset").selectOption("ANA Amex Premium");
  await expect(ana.getByLabel("Earn", { exact: true })).toHaveValue("4.5");
  await ana.getByLabel("Point value in").selectOption("USD");
  await ana.getByLabel("Foreign earn").fill("100");
  await panel.locator(".market-toggle").first().click();
  await panel.getByText("Details").click();
  await charge.selectOption("foreign");
  await expect(panel.locator(".reward-math")).toContainText("Estimate unavailable");
  await charge.blur();
  await panel.screenshot({ path: ".context/qa/card-reward-recovery.png" });
  await charge.selectOption("local");
  await expect(panel.locator(".reward-math")).toContainText("6,750 miles");
});

test("skips setup without enabling comparisons", async ({ openExtensionPage }) => {
  const options = await openExtensionPage("options/index.html");
  const section = options.locator(".reward-settings");
  await section.getByText("Skip", { exact: true }).click();
  await expect(section.getByText("Skip", { exact: true })).toHaveCount(0);
  await options.reload();
  await expect(section.getByRole("checkbox")).toBeEnabled();
  await expect(section.getByRole("checkbox")).not.toBeChecked();
  await expect(section.getByText("Skip", { exact: true })).toHaveCount(0);
});

test("switching markets applies the card immediately and autosaves only valid edits", async ({ openExtensionPage }) => {
  const options = await openExtensionPage("options/index.html");
  const section = options.locator(".reward-settings");
  await section.getByText("Set up", { exact: true }).click();
  const direct = section.locator(".reward-rule").first();
  await direct.locator("summary").click();
  await direct.getByLabel("Card market").selectOption("JPY");
  await expect(direct.getByLabel("Earn as")).toHaveValue("miles");
  await expect(direct.getByLabel("Earn per 100 JPY")).toHaveValue("1");
  await expect(direct.getByLabel("¥ / mile")).toHaveValue("2");
  await expect(section.getByText("Saved locally")).toBeVisible();
  await section.screenshot({ path: ".context/qa/card-reward-market.png" });
  await direct.getByLabel("¥ / mile").fill("1.8");
  await expect(section.getByText("Saved locally")).toBeVisible();
  await direct.getByLabel("¥ / mile").fill("");
  await expect(section.getByRole("status")).toContainText("Not saved");
  await options.reload();
  await expect(direct.locator("summary")).toContainText("¥1.8");
  await direct.locator("summary").click();
  await expect(direct.getByLabel("FX fee %")).toHaveValue("3.5");
});

test("keeps booking startup compact and matches the native price typography", async ({
  page,
  extensionServiceWorker,
}) => {
  const rule = { label: "", unit: "cash", currency: "USD", spend: 1, cents: 1, rate: 5.7 };
  await extensionServiceWorker.evaluate(async (rule) => {
    await chrome.storage.local.set({
      mooFlightsCardRewards: { enabled: true, direct: rule, agency: rule, overrides: [] },
    });
  }, rule);
  await page.route("https://www.google.com/travel/flights/booking**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<style>body{font:16px Arial;color:#202124}main{max-width:810px;margin:48px auto}a.gN1nAc{display:flex;align-items:center;padding:22px 24px;border:1px solid #dadce0;justify-content:space-between;color:inherit;text-decoration:none}.price{font:600 18px/24px system-ui;letter-spacing:-.3px;font-variant-numeric:tabular-nums}</style><main><h2>Booking options</h2></main>`,
    }),
  );
  await page.goto(
    "https://www.google.com/travel/flights/booking?tfs=CBwQAhpfEgoyMDI3LTA3LTAxIh8KA01FTBIKMjAyNy0wNy0wMRoDQ05TKgJKUTIDOTQ4Ih4KA0NOUxIKMjAyNy0wNy0wMRoDTlJUKgJKUTICMjVqBwgBEgNNRUxyBwgBEgNOUlRAAUgDmAEC&curr=USD&gl=US",
  );
  const panel = page.locator("#mooflights-google-flights-panel");
  const compact = panel.locator(".booking-hint");
  await expect(compact).toBeVisible();
  await expect(panel.locator(".country-select")).toHaveCount(0);
  await expect(panel.locator(".setup-hint")).toBeVisible();
  await panel.locator(".panel").screenshot({ path: ".context/qa/booking-startup.png" });
  const row =
    '<a class="gN1nAc" href="https://example.org"><span class="ogfYpf">Book with Trip.com</span><span class="price" aria-label="164 US dollars">$164</span></a>';
  await page.locator("main").evaluate((el, html) => el.insertAdjacentHTML("beforeend", html), row);
  const net = page.locator(".mooflights-net");
  await expect(net).toContainText("$154.65");
  await expect(compact).toBeVisible();
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    const styles = await net.evaluate((el) => {
      function typography(node: Element) {
        const css = getComputedStyle(node);
        return [
          css.fontFamily,
          css.fontWeight,
          css.fontSize,
          css.lineHeight,
          css.letterSpacing,
          css.fontVariantNumeric,
        ];
      }
      const estimate = el.shadowRoot?.querySelector("span");
      if (!el.parentElement || !estimate) throw new Error("Price or estimate missing");
      return [typography(el.parentElement), typography(estimate)];
    });
    expect(styles[1]).toEqual(styles[0]);
    const prices = await page
      .locator(".market-price .net-price")
      .evaluate((el) => [el.parentElement, el].map((node) => node && getComputedStyle(node).font));
    expect(prices[0]).toEqual(prices[1]);
    await page.locator("main").screenshot({ path: `.context/qa/booking-font-${width}.png` });
  }
  await page.locator(".gN1nAc").evaluate((el) => el.remove());
  await expect(page.locator("#mooflights-booking-insight")).toHaveCount(0);
  await expect(compact).toBeVisible();
  await compact.click();
  await expect(panel.locator(".country-select")).toBeVisible();
});
