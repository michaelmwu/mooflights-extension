import { readFileSync } from "node:fs";
import type { BrowserContext, Page, Worker } from "@playwright/test";
import { DEFAULT_REWARDS, REWARDS_KEY } from "../../src/shared/cardRewards";
import { ticketDisclosures, visibleFareStatements } from "../../src/shared/ticketTerms";
import { expect, test } from "./fixtures";
import {
  MOOFLIGHTS_GOOGLE_FLIGHTS_RESULTS_STORAGE_KEY,
  MOOFLIGHTS_SETTINGS_STORAGE_KEY,
  setGoogleFlightsCountries,
  waitForComparisonTab,
} from "./helpers";

const itaFixtureJson = readFileSync("src/shared/fixtures/itaRoundTrip.json", "utf8");

test.beforeEach(async ({ context }) => {
  await routeOptionalExtensionNetwork(context);
});

test("injects the ITA Matrix airport helper on routed search pages", async ({ page }) => {
  await routeItaFixture(page, matrixSearchFixture());

  await page.goto("https://matrix.itasoftware.com/search");

  const panel = page.locator("#mooflights-panel");
  await expect(panel).toBeAttached();
  await expect(panel.getByText("Airport helper")).toBeVisible();
  await expect(panel.getByLabel("Area")).toBeVisible();

  await panel.locator("summary[aria-label='Panel actions']").click();
  await panel.getByRole("button", { name: "Minimize" }).click();
  await expect(panel.getByLabel("Expand MooFlights panel")).toBeVisible();

  await panel.getByLabel("Expand MooFlights panel").click();
  await expect(panel.getByText("Airport helper")).toBeVisible();
});

test("parses pasted ITA itinerary JSON on routed itinerary pages", async ({ page }) => {
  await routeItaFixture(page, matrixItineraryFixture());

  await page.goto("https://matrix.itasoftware.com/itinerary");

  const panel = page.locator("#mooflights-panel");
  await expect(panel.getByText("Itinerary", { exact: true })).toBeVisible();

  await panel.getByText("Itinerary", { exact: true }).click();
  await expect(panel.getByText("Advanced fallback")).toBeVisible();
  await panel.getByText("Advanced fallback").click();
  await panel.getByPlaceholder("Paste ITA Matrix Copy as JSON output here").fill(itaFixtureJson);
  await panel.getByRole("button", { name: "Parse pasted JSON" }).click();

  await expect(panel.getByText("JFK-LHR AA100 I // LHR-JFK BA117 R")).toBeVisible();
  await expect(panel.getByText("round-trip")).toBeVisible();
  await expect(panel.getByText("USD 1234.56")).toBeVisible();
  await expect(panel.getByRole("link", { name: /Where to Credit/i })).toBeVisible();
});

test("automatically captures the direct ITA summarize response on an itinerary deep link", async ({ page }) => {
  const endpoint = "https://content-alkalimatrix-pa.googleapis.com/v1/summarize";
  await routeItaFixture(page, matrixItineraryFixture());
  await page.route(endpoint, (route) => route.fulfill({ json: { bookingDetails: JSON.parse(itaFixtureJson) } }));
  await page.goto("https://matrix.itasoftware.com/itinerary?search=fixture");
  const panel = page.locator("#mooflights-panel");
  await expect(panel.getByText("Waiting for ITA itinerary data...")).toBeVisible();
  await page.evaluate((url) => fetch(url).then((response) => response.json()), endpoint);
  await expect(panel.getByText("JFK-LHR AA100 I // LHR-JFK BA117 R")).toBeVisible();
});

test("compares the selected itinerary across country markets and sellers inline", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  await setGoogleFlightsCountries(extensionServiceWorker, ["US", "ZA"]);
  await routeGoogleFlightsBookingFixtures(context);
  await page.goto("https://www.google.com/travel/flights/booking?tfs=e2e-fixture&curr=USD&gl=US");
  await page.addStyleTag({
    content: ".gN1nAc { display:block; border:1px solid #888 } .ogfYpf {font-family:Arial,sans-serif}",
  });
  const insight = page.locator("main #mooflights-booking-insight");
  await expect(insight.getByRole("button", { name: "Compare with MooFlights", exact: true })).toBeVisible();
  const editor = insight.locator(".editor");
  await editor.locator("summary").press("Enter");
  await editor.getByLabel("Add a country").selectOption("CA");
  await expect(editor.getByRole("button", { name: /Canada/ })).toBeVisible();
  await editor.getByRole("button", { name: /Canada/ }).click();
  await editor.locator("summary").press("Enter");
  const tab = waitForComparisonTab(context, "ZA");
  await insight.getByRole("button", { name: "Compare", exact: true }).click();
  expect(new URL((await tab).url()).searchParams.get("tfs")).toBe("e2e-fixture");
  const za = insight.locator('[data-key="market:ZA"]');
  await expect(za.locator("summary").first()).toContainText("South Africa Deals");
  await expect(insight.locator(".current-market")).toHaveCount(1);
  await expect(insight.locator('[data-key="market:US"] .current-market')).toContainText("current");
  const joined = await insight.evaluate((host) => {
    const row = host.nextElementSibling;
    const seller = row?.querySelector(".ogfYpf");
    const title = host.shadowRoot?.querySelector(".headline");
    return Boolean(
      row &&
        seller &&
        title &&
        Math.abs(row.getBoundingClientRect().top - host.getBoundingClientRect().bottom) < 1 &&
        getComputedStyle(title).fontFamily === getComputedStyle(seller).fontFamily,
    );
  });
  expect(joined).toBe(true);
  await expect(za.locator(".offer-list")).toBeHidden();
  const countryLink = za.getByRole("link", { name: /Open country page.*South Africa.*\$870/ });
  for (const label of ["South Africa", "South Africa Deals", "$870"]) {
    const countryTab = context.waitForEvent("page");
    await countryLink.getByText(label, { exact: true }).click();
    const destination = await countryTab;
    await destination.waitForLoadState();
    expect(new URL(destination.url()).searchParams.get("gl")).toBe("ZA");
    await destination.close();
    await expect(za.locator(".offer-list")).toBeHidden();
  }
  await za.locator("summary").first().press("Enter");
  await expect(za.locator(".offer-list")).toContainText("$1,300");
  await expect(za.getByRole("link", { name: "South Africa Deals", exact: true })).toHaveAttribute("href", /cheap/);
  await insight.locator(".headline").click();
  await expect(za).toBeHidden();
  await expect(editor.locator("summary")).toBeVisible();
  await insight.locator(".headline").click();
  await expect(za).toBeVisible();
});

test("keeps after-rewards prices on collapsed country rows across comparison tabs", async ({
  context,
  page,
  extensionServiceWorker,
}) => {
  await setGoogleFlightsCountries(extensionServiceWorker, ["ID", "MY", "JP"]);
  await extensionServiceWorker.evaluate((settings) => chrome.storage.local.set(settings), {
    [REWARDS_KEY]: { ...DEFAULT_REWARDS, enabled: true, agency: { ...DEFAULT_REWARDS.agency, cents: 1.9 } },
  });
  await routeGoogleFlightsBookingFixtures(context);
  await page.goto("https://www.google.com/travel/flights/booking?tfs=e2e-fixture&gl=ID&curr=USD");
  await page.addStyleTag({
    content:
      "main{max-width:810px;margin:auto;font:16px Arial;color:#202124} .gN1nAc{display:block;border:1px solid #dadce0;color:inherit}",
  });
  const panel = page.locator("main #mooflights-booking-insight");
  await panel.getByRole("button", { name: "Compare", exact: true }).click();
  for (const [country, price] of [
    ["MY", "≈$137.68"],
    ["JP", "≈$138.62"],
    ["ID", "≈$139.56"],
  ]) {
    const row = panel.locator(`[data-key="market:${country}"]`);
    await expect(row.locator(".net-price")).toHaveText(price, { timeout: 15000 });
    await expect(row.locator(".reward-total").first()).toHaveText(price);
  }
  await panel.screenshot({ path: ".context/qa/card-reward-countries.png" });
});

for (const tied of [true, false]) {
  test(`limits the default inline result list (${tied ? "matching" : "different"} prices)`, async ({
    context,
    extensionServiceWorker,
    page,
  }) => {
    await setGoogleFlightsCountries(extensionServiceWorker, tied ? ["US", "TW", "GB", "HK"] : ["US", "TW", "CA", "ZA"]);
    await routeGoogleFlightsBookingFixtures(context);
    await page.goto("https://www.google.com/travel/flights/booking?tfs=e2e-fixture&curr=USD&gl=US");
    const insight = page.locator("#mooflights-booking-insight");
    const compare = insight.getByRole("button", { name: "Compare", exact: true });
    await compare.click();
    await expect(insight.locator(".result")).toHaveCount(4);
    await expect(compare).toBeVisible();
    await expect(insight.locator(".market-price.lowest")).toHaveCount(tied ? 0 : 1);
    if (!tied) await expect(insight.locator(".market-price.lowest")).toHaveText("$870");
    const extra = insight.locator(".more > summary");
    await expect(extra).toHaveText(tied ? "Same lowest price · $950 in 4 markets" : "Show all 4 countries");
    await expect(insight.locator(".result:visible")).toHaveCount(tied ? 1 : 3);
    await expect(insight.locator(".result:visible .country-name")).toHaveText(
      tied ? ["United States"] : ["South Africa", "Canada", "United States"],
    );
    await expect(insight.locator(".more .current-market")).toHaveCount(0);
    if (!tied) {
      const rows = insight.locator(".result:visible > summary");
      const positions = () => rows.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top));
      expect(new Set(await positions()).size).toBe(3);
      await page.setViewportSize({ width: 390, height: 800 });
      expect(new Set(await positions()).size).toBe(3);
    }
    expect(await extra.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    await extra.press("Enter");
    await expect(insight.locator(".result:visible")).toHaveCount(4);
  });
}

test("reads an offline agency policy only for its seller and market", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  await setGoogleFlightsCountries(extensionServiceWorker, ["US", "ZA"]);
  await extensionServiceWorker.evaluate(async () => {
    const policy = {
      seller: "Example Travel",
      market: "US",
      currency: "USD",
      checked: "2026-12-08",
      sources: ["https://example.org/terms"],
      rules: [
        { action: "change", status: "published", amount: 25, unit: "booking", scope: "Standard service" },
        { action: "cancel", status: "booking_specific", scope: "Check fare" },
      ],
    };
    await chrome.storage.local.set({
      mooAgencyPolicyCacheV1: {
        fetchedAt: Date.now(),
        catalog: {
          version: 1,
          policies: [policy, { ...policy, market: "ZA", seller: "South Africa Deals", rules: [policy.rules[1]] }],
        },
      },
    });
  });
  await routeGoogleFlightsBookingFixtures(context);
  await page.goto("https://www.google.com/travel/flights/booking?tfs=e2e-fixture&curr=USD&gl=US");
  const insight = page.locator("#mooflights-booking-insight");
  await insight.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(insight.locator('[data-key="market:ZA"]')).toBeVisible();
  const market = insight.locator('[data-key="market:US"]');
  await market.locator(".market-toggle").click();
  await market.getByLabel("Agency fee policies · Example Travel").click();
  await expect(market.locator(".fee > summary")).toHaveText("Agency change fee USD 25");
  const priceEdges = await market
    .locator(".offer > b")
    .evaluateAll((prices) => prices.map((price) => price.getBoundingClientRect().right));
  const widestSellerEdge = await market
    .locator(".offer > span")
    .evaluateAll((labels) => Math.max(...labels.map((label) => label.getBoundingClientRect().right)));
  const priceStart = await market
    .locator(".offer > b")
    .first()
    .evaluate((el) => el.getBoundingClientRect().left);
  expect(priceStart - widestSellerEdge).toBeCloseTo(12, 0);
  expect(priceEdges).toHaveLength(2);
  expect(Math.abs(priceEdges[0] - priceEdges[1])).toBeLessThan(1);
  await expect(market.locator(".rule")).toContainText("USD 25");
  await expect(market.locator(".fee-body")).not.toContainText(/Check fare|2026-12-08/);
  await expect(market.getByText("Standard service")).toBeVisible();
  await expect(market.getByRole("link", { name: "Source" })).toHaveAttribute("href", "https://example.org/terms");
  const other = insight.locator('[data-key="market:ZA"]');
  await other.locator(".market-toggle").click();
  await expect(other.locator(".offer-list")).toBeVisible();
  await expect(other.locator(".fee")).toHaveCount(0);
});

test("opens Google Flights country comparison tabs from a routed US booking page", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  const pageUrl =
    "https://www.google.com/travel/flights/booking?tfs=CBwQAhpfEgoyMDI3LTA3LTAxIh8KA01FTBIKMjAyNy0wNy0wMRoDQ05TKgJKUTIDOTQ4Ih4KA0NOUxIKMjAyNy0wNy0wMRoDTlJUKgJKUTICMjVqBwgBEgNNRUxyBwgBEgNOUlRAAUgDmAEC&curr=USD&gl=US";
  await setGoogleFlightsCountries(extensionServiceWorker, ["US", "CA", "ZA"]);
  await routeGoogleFlightsBookingFixtures(context);

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel).toBeAttached();
  const insight = page.locator("#mooflights-booking-insight");
  const hint = panel.getByRole("link", { name: "Compare country prices in the booking options" });
  await expect(hint).toBeVisible();
  await expect(panel.locator('[data-action="compare-countries"], [data-role="country-search"], .result')).toHaveCount(
    0,
  );
  const ita = panel.getByRole("link", { name: "Search ITA Matrix" });
  await expect(ita).toHaveAttribute("href", /matrix\.itasoftware\.com\/search\?search=/);
  const itaUrl = new URL((await ita.getAttribute("href")) || "");
  const matrixQuery = JSON.parse(atob(itaUrl.searchParams.get("search") || ""));
  expect(matrixQuery).toMatchObject({
    type: "one-way",
    slices: [{ origin: ["MEL"], dest: ["NRT"], routing: "JQ948 JQ25", dates: { departureDate: "2027-07-01" } }],
    options: { cabin: "BUSINESS", currency: { code: "USD" } },
  });
  await expect(panel.getByText("Miles earning")).toBeVisible();
  const skyscannerSearchLink = panel.getByRole("link", { name: "Search Skyscanner" });
  await expect(skyscannerSearchLink).toBeVisible();
  const skyscannerSearchHref = await skyscannerSearchLink.getAttribute("href");
  expect(skyscannerSearchHref).toEqual(expect.any(String));
  const skyscannerSearchUrl = new URL(skyscannerSearchHref as string);
  expect(skyscannerSearchUrl.hostname).toBe("www.skyscanner.com");
  expect(skyscannerSearchUrl.pathname).toBe("/transport/flights/mel/nrt/270701/");
  expect(skyscannerSearchUrl.searchParams.get("cabinclass")).toBe("business");
  expect(skyscannerSearchUrl.searchParams.get("currency")).toBe("USD");
  expect(skyscannerSearchUrl.searchParams.get("market")).toBe("US");
  const compare = insight.getByRole("button", { name: "Compare", exact: true });
  await hint.press("Enter");
  await expect(compare).toBeFocused();
  expect(page.url()).toBe(pageUrl);

  const comparisonTabsPromise = Promise.all(["CA", "ZA"].map((country) => waitForComparisonTab(context, country)));
  await compare.click();

  const comparisonTabs = await comparisonTabsPromise;
  expect(comparisonTabs.map((comparisonPage) => new URL(comparisonPage.url()).searchParams.get("gl")).sort()).toEqual([
    "CA",
    "ZA",
  ]);
});

test("moves the comparison as booking rows appear and disappear", async ({ context, page }) => {
  await routeGoogleFlightsBookingFixtures(context, { withoutMainLandmark: true });
  await page.goto("https://www.google.com/travel/flights/booking?tfs=e2e-fixture&curr=USD&gl=US");
  const panel = page.locator("#mooflights-google-flights-panel");
  const fallback = panel.locator('[data-action="compare-countries"]');
  const hint = panel.locator('[data-action="show-booking-options"]');
  const options = page
    .locator("section")
    .filter({ has: page.locator(".gN1nAc") })
    .first();
  await expect(fallback).toBeVisible();
  await expect(hint).toHaveCount(0);
  await options.evaluate((el) => {
    const main = document.createElement("main");
    el.before(main);
    main.append(el);
  });
  await expect(hint).toBeVisible();
  await expect(fallback).toHaveCount(0);
  await options.evaluate((el) => {
    el.closest("main")?.replaceWith(el);
  });
  await expect(fallback).toBeVisible();
  await expect(hint).toHaveCount(0);
});

test("stops an in-progress Google Flights comparison and retains partial results", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  const pageUrl = "https://www.google.com/travel/flights/booking?tfs=e2e-fixture&curr=USD&gl=US";
  await setGoogleFlightsCountries(extensionServiceWorker, ["US", "CA", "ZA"]);
  await routeGoogleFlightsBookingFixtures(context, {
    comparisonDelayForCountry: (country) => (country === "ZA" ? 10_000 : 0),
  });

  await page.goto(pageUrl);

  const insight = page.locator("#mooflights-booking-insight");
  await insight.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(insight.getByText("Canada", { exact: true })).toBeVisible({ timeout: 20_000 });
  await insight.getByRole("button", { name: "Stop" }).click();

  await expect(insight.getByText("Stopped after 1 of 2 countries. Partial results shown.")).toBeVisible();
  await expect(insight.getByText("Canada", { exact: true })).toBeVisible();
  await expect(insight.getByRole("button", { name: "Compare", exact: true })).toBeEnabled();
});

test("shows the current Google Flights country in the selector comparison count", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  const pageUrl = "https://www.google.com/travel/flights/booking?tfs=e2e-fixture&curr=USD&gl=US";
  await setGoogleFlightsCountries(extensionServiceWorker, ["CA", "ZA"]);
  await routeGoogleFlightsBookingFixtures(context, { withoutMainLandmark: true });

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel).toBeAttached();
  await expect(panel.getByText("3 compared")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Compare (3)" })).toBeEnabled();

  await panel.getByRole("button", { name: "Clear" }).click();
  await expect(panel.getByText("0 compared")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Compare (0)" })).toBeDisabled();
});

test("does not count the current country when currency is unavailable", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  const pageUrl = "https://www.google.com/travel/flights/booking?tfs=e2e-fixture&gl=US&barePriceFixture=1";
  await setGoogleFlightsCountries(extensionServiceWorker, ["CA", "ZA"]);
  await routeGoogleFlightsBookingFixtures(context, { withoutMainLandmark: true });

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel).toBeAttached();
  await expect(panel.getByText("2 compared")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Compare (2)" })).toBeEnabled();
  await expect(panel.getByRole("button", { name: "Compare (3)" })).not.toBeAttached();
});

test("does not count a non-country baseline when currency is available", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  const pageUrl = "https://www.google.com/travel/flights/booking?tfs=e2e-fixture&curr=USD";
  await setGoogleFlightsCountries(extensionServiceWorker, ["CA", "ZA"]);
  await routeGoogleFlightsBookingFixtures(context, { withoutMainLandmark: true });

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel).toBeAttached();
  await expect(panel.getByText("2 compared")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Compare (2)" })).toBeEnabled();
  await expect(panel.getByRole("button", { name: "Compare (3)" })).not.toBeAttached();
});

test("orders the current Google Flights country before tied comparison countries", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  const pageUrl = "https://www.google.com/travel/flights/booking?tfs=e2e-fixture&curr=USD&gl=US&tieFixture=1";
  await setGoogleFlightsCountries(extensionServiceWorker, ["US", "ZA"]);
  await routeGoogleFlightsBookingFixtures(context);

  await page.goto(pageUrl);

  const insight = page.locator("#mooflights-booking-insight");
  await expect(insight.getByRole("button", { name: "Compare", exact: true })).toBeEnabled();

  const comparisonTabPromise = waitForComparisonTab(context, "ZA");
  await insight.getByRole("button", { name: "Compare", exact: true }).click();
  await comparisonTabPromise;

  await insight.locator(".more > summary").click();
  await expect(insight.getByText("South Africa", { exact: true })).toBeVisible({ timeout: 20_000 });
  const resultHeadings = await insight.locator(".result .market").allTextContents();
  expect(resultHeadings[0]).toContain("United States");
  expect(resultHeadings[0]).toContain("current");
  expect(resultHeadings[1]).toContain("South Africa");
});

test("keeps Google Flights comparison state through transient unresolved URLs", async ({
  context,
  extensionServiceWorker,
  page,
}, testInfo) => {
  testInfo.setTimeout(45_000);
  const pageUrl = "https://www.google.com/travel/flights/booking?tfs=e2e-fixture&curr=USD&gl=US";
  const transientUrl = "https://www.google.com/travel/flights?tfs=e2e-fixture&curr=USD&gl=US";
  await setGoogleFlightsCountries(extensionServiceWorker, ["US", "CA", "ZA"]);
  await routeGoogleFlightsBookingFixtures(context);

  await page.goto(pageUrl);
  await enableGoogleFlightsDebugLog(page);

  const panel = page.locator("#mooflights-google-flights-panel");
  const insight = page.locator("#mooflights-booking-insight");
  const compare = insight.getByRole("button", { name: "Compare", exact: true });
  await expect(compare).toBeEnabled();
  await page.waitForTimeout(10_100);

  const comparisonTabsPromise = Promise.all(["CA", "ZA"].map((country) => waitForComparisonTab(context, country)));
  await compare.click();
  await replaceGoogleFlightsHistory(page, transientUrl);
  await waitForGoogleFlightsDebugEvent(page, "keep-state-during-transient-empty-page-key");
  await expect(panel.getByRole("button", { name: "Stop" })).toBeVisible();
  await replaceGoogleFlightsHistory(page, pageUrl);

  await comparisonTabsPromise;
  await expect(insight.getByText("South Africa", { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(insight.getByText("Canada", { exact: true })).toBeVisible();
  await expect(insight.getByText(/United States/)).toBeVisible();
  await expect(insight.locator(".headline")).toHaveAttribute("title", /Cached country comparison/);
});

test("keeps Google Flights completed results through transient unresolved URLs", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  const pageUrl = "https://www.google.com/travel/flights/booking?tfs=e2e-fixture&curr=USD&gl=US";
  const transientUrl = "https://www.google.com/travel/flights?tfs=e2e-fixture&curr=USD&gl=US";
  await setGoogleFlightsCachedResults(extensionServiceWorker, pageUrl);
  await routeGoogleFlightsBookingFixtures(context, { withoutMainLandmark: true });

  await page.goto(pageUrl);
  await enableGoogleFlightsDebugLog(page);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel.getByText("Cached country comparison from just now.")).toBeVisible();
  await expect(panel.getByText("South Africa", { exact: true })).toBeVisible({ timeout: 20_000 });
  await replaceGoogleFlightsHistory(page, transientUrl);
  await waitForGoogleFlightsDebugEvent(page, "keep-state-during-transient-empty-page-key");

  await expect(panel.getByText("South Africa", { exact: true })).toBeVisible();
  await expect(panel.getByText("Canada", { exact: true })).toBeVisible();
  await expect(panel.getByText("Cached country comparison from just now.")).toBeVisible();
});

test("uses newly rendered Google Flights JPY prices when booking URL omits currency", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  const pageUrl =
    "https://www.google.com/travel/flights/booking?tfs=CDIQAho_EgoyMDI2LTA4LTI3Ih8KA0hLRxIKMjAyNi0wOC0yNxoDVFBFKgJKWDIDMjM2agcIARIDSEtHcgcIARIDVFBFQAFIAZgBAg&gl=JP&noPriceFixture=1";
  await setGoogleFlightsCountries(extensionServiceWorker, ["CA"]);
  await routeGoogleFlightsBookingFixtures(context);

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  const insight = page.locator("#mooflights-booking-insight");
  await expect(panel).toBeAttached();
  await insight.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(
    insight.getByText("Google Flights prices are still loading. Try again when prices appear."),
  ).toBeVisible();
  await page.evaluate(() => {
    const prices = [
      { label: "21,000 Japanese yen", text: "¥21,000" },
      { label: "24,000 Japanese yen", text: "¥24,000" },
    ];
    document.querySelectorAll(".gN1nAc").forEach((anchor, index) => {
      const price = prices[index] || prices[0];
      const span = document.createElement("span");
      span.setAttribute("aria-label", price.label);
      span.setAttribute("role", "text");
      span.textContent = price.text;
      anchor.append(span);
    });
  });

  const skyscannerSearchLink = panel.getByRole("link", { name: "Search Skyscanner" });
  await expect(skyscannerSearchLink).toHaveAttribute("href", /currency=JPY/);
  const comparisonTabPromise = waitForComparisonTab(context, "CA");
  await insight.getByRole("button", { name: "Compare", exact: true }).click();

  const comparisonTab = await comparisonTabPromise;
  expect(new URL(comparisonTab.url()).searchParams.get("curr")).toBe("JPY");
});

test("resets Google Flights comparison state for explicit currency changes", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  const pageUrl = "https://www.google.com/travel/flights/booking?tfs=e2e-fixture&curr=USD&gl=US";
  const nextCurrencyUrl = "https://www.google.com/travel/flights/booking?tfs=e2e-fixture&curr=JPY&gl=US";
  await setGoogleFlightsCachedResults(extensionServiceWorker, pageUrl);
  await routeGoogleFlightsBookingFixtures(context, { withoutMainLandmark: true });

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel.getByText("Cached country comparison from just now.")).toBeVisible();
  await expect(panel.getByText("South Africa", { exact: true })).toBeVisible();
  await replaceGoogleFlightsHistory(page, nextCurrencyUrl);

  await expect(panel.getByText("Cached country comparison from just now.")).not.toBeVisible();
  await expect(panel.getByText("South Africa", { exact: true })).not.toBeVisible();
});

test("does not show the Google Flights comparison panel on unresolved top-level tfs pages", async ({
  context,
  page,
}) => {
  const pageUrl =
    "https://www.google.com/travel/flights?tfs=CBwQARoeEgoyMDI2LTA2LTI0agcIARIDQ0pVcgcIARIDTlJUGh4SCjIwMjYtMDYtMzBqBwgBEgNOUlRyBwgBEgNDSlVAAUgBcAGCAQsI____________AZgBAQ&tfu=KgIIAw";
  await routeGoogleFlightsBookingFixtures(context);

  await page.goto(pageUrl);

  await expect(page.locator("#mooflights-google-flights-panel")).not.toBeAttached();
});

test("explains when Search Skyscanner cannot open a Google city search", async ({ context, page }) => {
  const pageUrl =
    "https://www.google.com/travel/flights/search?tfs=CBwQAhojEgoyMDI2LTA3LTA4agwIAhIIL20venp6enp6BwgBEgNOUlRAAUgBcAGCAQsI____________AZgBAg&tfu=EgoIABAAGAAgAigB";
  await routeGoogleFlightsBookingFixtures(context);

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel).toBeAttached();
  await expect(panel.getByRole("link", { name: "Search Skyscanner" })).not.toBeVisible();
  await expect(panel.getByRole("button", { name: "Search Skyscanner" })).toBeDisabled();
  await expect(panel.getByText("Unsupported route.")).toBeVisible();
});

test("opens Search Skyscanner for mapped Google city searches", async ({ context, page }) => {
  const pageUrl =
    "https://www.google.com/travel/flights/search?tfs=CBwQAhojEgoyMDI2LTA3LTA4agwIAhIIL20vMGZ0a3hyBwgBEgNOUlRAAUgBcAGCAQsI____________AZgBAg&tfu=EgoIABAAGAAgAigB&curr=TWD&gl=TW&hl=en-US";
  await routeGoogleFlightsBookingFixtures(context);

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  const skyscannerSearchLink = panel.getByRole("link", { name: "Search Skyscanner" });
  await expect(skyscannerSearchLink).toBeVisible();
  const skyscannerSearchHref = await skyscannerSearchLink.getAttribute("href");
  expect(skyscannerSearchHref).toEqual(expect.any(String));
  const skyscannerSearchUrl = new URL(skyscannerSearchHref as string);
  expect(skyscannerSearchUrl.hostname).toBe("www.skyscanner.com.tw");
  expect(skyscannerSearchUrl.pathname).toBe("/transport/flights/tpet/nrt/260708/");
  expect(skyscannerSearchUrl.searchParams.get("currency")).toBe("TWD");
  expect(skyscannerSearchUrl.searchParams.get("market")).toBe("TW");
});

test("opens Skyscanner country comparison tabs from a routed final compare page", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  const pageUrl =
    "https://www.skyscanner.com/transport/flights/cju/tyoa/260624/config/10562-2606241255--32128-0-14788-2606241525?adultsv2=1&cabinclass=economy";
  await setGoogleFlightsCountries(extensionServiceWorker, ["US", "KR"]);
  await routeSkyscannerPricingFixtures(context);

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel).toBeAttached();
  const matrixSearchLink = panel.getByRole("link", { name: "Search ITA Matrix" });
  await expect(matrixSearchLink).toBeVisible();
  const matrixSearchUrl = new URL((await matrixSearchLink.getAttribute("href")) || "");
  const matrixSearch = JSON.parse(atob(matrixSearchUrl.searchParams.get("search") || ""));
  expect(matrixSearch).toMatchObject({
    type: "one-way",
    slices: [{ origin: ["CJU"], dest: ["TYO"], dates: { departureDate: "2026-06-24" } }],
  });
  await expect(panel.getByText("Compare country pricing")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Compare (2)" })).toBeEnabled();

  const comparisonTabPromise = waitForSkyscannerComparisonTab(context, "KR");
  await panel.getByRole("button", { name: "Compare (2)" }).click();

  const comparisonTab = await comparisonTabPromise;
  const comparisonUrl = skyscannerTargetUrl(new URL(comparisonTab.url()));
  expect(comparisonUrl.hostname).toBe("www.skyscanner.co.kr");
  expect(comparisonUrl.searchParams.get("currency")).toBe("USD");
});

test("shows Skyscanner country comparison on routed multi-city final compare pages", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  const pageUrl =
    "https://www.skyscanner.com/transport/d/cju/2026-06-24/tyoa/tyoa/2026-06-27/sela/config/10562-2606241255--32128-0-14788-2606241525%7C14788-2606271400--32128-0-12409-2606271630?adultsv2=1&cabinclass=economy&childrenv2=";
  await setGoogleFlightsCountries(extensionServiceWorker, ["US", "KR"]);
  await routeSkyscannerPricingFixtures(context);

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel).toBeAttached();
  await expect(panel.getByText("Compare country pricing")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Compare (2)" })).toBeEnabled();
});

test("carries localized Skyscanner display currency into country comparison tabs", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  const pageUrl =
    "https://www.skyscanner.com/transport/flights/cju/tyoa/260624/config/10562-2606241255--32128-0-14788-2606241525?adultsv2=1&cabinclass=economy&locale=ja-JP";
  await setGoogleFlightsCountries(extensionServiceWorker, ["US", "KR"]);
  await routeSkyscannerPricingFixtures(context);

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel).toBeAttached();
  await expect(panel.getByText("Compare country pricing")).toBeVisible();

  const comparisonTabPromise = waitForSkyscannerComparisonTab(context, "KR");
  await panel.getByRole("button", { name: "Compare (2)" }).click();

  const comparisonUrl = skyscannerTargetUrl(new URL((await comparisonTabPromise).url()));
  expect(comparisonUrl.searchParams.get("currency")).toBe("JPY");
  expect(comparisonUrl.searchParams.get("locale")).toBe("ja-JP");
});

test("infers Skyscanner display currency from RM fare text", async ({ context, page }) => {
  const pageUrl =
    "https://www.skyscanner.com.my/transport/flights/cju/nrt/260624/config/10562-2606241255--32128-0-14788-2606241525?adultsv2=1&cabinclass=economy&locale=en-US&market=MY";
  await routeSkyscannerPricingFixtures(context, {
    currencyLabel: null,
    hiddenCurrencyName: null,
    pricePrefix: "RM ",
  });

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  const googleFlightsSearchLink = panel.getByRole("link", { name: "Search Google Flights" });
  await expect(googleFlightsSearchLink).toBeVisible();
  const googleFlightsSearchHref = await googleFlightsSearchLink.getAttribute("href");
  expect(googleFlightsSearchHref).toEqual(expect.any(String));
  expect(new URL(googleFlightsSearchHref as string).searchParams.get("curr")).toBe("MYR");
});

test("infers Skyscanner display currency from R$ fare text", async ({ context, page }) => {
  const pageUrl =
    "https://www.skyscanner.com.br/transport/flights/cju/nrt/260624/config/10562-2606241255--32128-0-14788-2606241525?adultsv2=1&cabinclass=economy&locale=en-US&market=BR";
  await routeSkyscannerPricingFixtures(context, {
    currencyLabel: null,
    hiddenCurrencyName: null,
    pricePrefix: "R$ ",
  });

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  const googleFlightsSearchLink = panel.getByRole("link", { name: "Search Google Flights" });
  await expect(googleFlightsSearchLink).toBeVisible();
  const googleFlightsSearchHref = await googleFlightsSearchLink.getAttribute("href");
  expect(googleFlightsSearchHref).toEqual(expect.any(String));
  expect(new URL(googleFlightsSearchHref as string).searchParams.get("curr")).toBe("BRL");
});

test("infers Skyscanner display currency from MX$ fare text", async ({ context, page }) => {
  const pageUrl =
    "https://www.skyscanner.com.mx/transport/flights/cju/nrt/260624/config/10562-2606241255--32128-0-14788-2606241525?adultsv2=1&cabinclass=economy&locale=en-US&market=MX";
  await routeSkyscannerPricingFixtures(context, {
    currencyLabel: null,
    hiddenCurrencyName: null,
    pricePrefix: "MX$ ",
  });

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  const googleFlightsSearchLink = panel.getByRole("link", { name: "Search Google Flights" });
  await expect(googleFlightsSearchLink).toBeVisible();
  const googleFlightsSearchHref = await googleFlightsSearchLink.getAttribute("href");
  expect(googleFlightsSearchHref).toEqual(expect.any(String));
  expect(new URL(googleFlightsSearchHref as string).searchParams.get("curr")).toBe("MXN");
});

test("keeps the current Skyscanner price visible when comparing other countries", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  const pageUrl =
    "https://www.skyscanner.com/transport/flights/cju/tyoa/260624/config/10562-2606241255--32128-0-14788-2606241525?adultsv2=1&cabinclass=economy";
  await setGoogleFlightsCountries(extensionServiceWorker, ["KR"]);
  await routeSkyscannerPricingFixtures(context);

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel).toBeAttached();
  await expect(panel.getByText("2 compared")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Compare (2)" })).toBeEnabled();

  await panel.getByRole("button", { name: "Compare (2)" }).click();

  await expect(panel.getByText("United States")).toBeVisible();
  await expect(panel.getByText("current", { exact: true })).toBeVisible();
  await expect(panel.getByText("$210")).toBeVisible();
  await expect(panel.getByText("South Korea", { exact: true })).toBeVisible({ timeout: 25_000 });
});

test("renders Skyscanner search row comparison badges from captured API responses", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  const pageUrl =
    "https://www.skyscanner.co.za/transport/flights/cju/nrt/260624/?adultsv2=1&cabinclass=economy&childrenv2=&rtn=0&outboundaltsenabled=false&inboundaltsenabled=false&currency=USD&locale=en-US&market=ZA&userSessionDataId=37a758a6-28c6-4733-ab8d-4501a8b360e8&preferdirects=false";
  await setGoogleFlightsCountries(extensionServiceWorker, ["US", "KR"]);
  await routeSkyscannerSearchFixtures(context);

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel).toBeAttached();
  await expect(panel.getByText("Compare visible flight rows")).toBeVisible();
  const googleFlightsSearchLink = panel.getByRole("link", { name: "Search Google Flights" });
  await expect(googleFlightsSearchLink).toBeVisible();
  const googleFlightsSearchHref = await googleFlightsSearchLink.getAttribute("href");
  expect(googleFlightsSearchHref).toEqual(expect.any(String));
  const googleFlightsSearchUrl = new URL(googleFlightsSearchHref as string);
  expect(googleFlightsSearchUrl.hostname).toBe("www.google.com");
  expect(googleFlightsSearchUrl.searchParams.get("curr")).toBe("USD");
  expect(googleFlightsSearchUrl.searchParams.get("gl")).toBe("ZA");
  expect(googleFlightsSearchUrl.searchParams.get("hl")).toBe("en-US");
  expect(googleFlightsSearchUrl.searchParams.get("q")).toBe("Flights from CJU to NRT on 2026-06-24 one way");
  await panel.getByRole("button", { name: "Clear" }).click();
  await expect(panel.getByText("0 compared")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Compare rows (0)" })).toBeDisabled();
  const countrySearch = panel.locator('[data-role="country-search"]');
  await countrySearch.fill("US");
  await countrySearch.press("Enter");
  await countrySearch.fill("KR");
  await countrySearch.press("Enter");
  await expect(panel.getByText("3 compared")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Compare rows (3)" })).toBeEnabled();

  await panel.getByRole("button", { name: "Compare rows (3)" }).click();
  await expect(page.locator("[data-moo-flights-search-badge]", { hasText: "South Korea $180" })).toBeVisible();

  const koreanAirCard = page.locator('[data-testid="itinerary-card"]', { hasText: "Korean Air" });
  const twayCard = page.locator('[data-testid="itinerary-card"]', { hasText: "Tway" });
  await expect(koreanAirCard.locator("[data-moo-flights-search-badge]", { hasText: "South Korea $180" })).toBeVisible();
  await expect(twayCard.locator("[data-moo-flights-search-badge]", { hasText: "Cheapest" })).toBeVisible();

  await page.locator('[data-action="sort-cheapest"]').click();
  await expect(page.locator('[data-testid="itinerary-card"]').first()).toContainText("Tway");
  await expect(koreanAirCard.locator("[data-moo-flights-search-badge]", { hasText: "South Korea $180" })).toBeVisible();
  await expect(twayCard.locator("[data-moo-flights-search-badge]", { hasText: "Cheapest" })).toBeVisible();

  const directPagePromise = context.waitForEvent("page");
  await koreanAirCard.locator("button[data-moo-flights-search-badge]").click();
  const directPage = await directPagePromise;
  await directPage.waitForURL(/\/transport\/flights\/cju\/nrt\/260624\/config\//);
  const directUrl = skyscannerTargetUrl(new URL(directPage.url()));
  expect(directUrl.hostname).toBe("www.skyscanner.co.kr");
  expect(directUrl.pathname).toBe(
    "/transport/flights/cju/nrt/260624/config/10562-2606241255--32128-0-14788-2606241525",
  );
  await directPage.close();
});

test("stops an in-progress Skyscanner search comparison", async ({ context, extensionServiceWorker, page }) => {
  const pageUrl =
    "https://www.skyscanner.co.za/transport/flights/cju/nrt/260624/?adultsv2=1&cabinclass=economy&childrenv2=&rtn=0&outboundaltsenabled=false&inboundaltsenabled=false&currency=USD&locale=en-US&market=ZA&userSessionDataId=37a758a6-28c6-4733-ab8d-4501a8b360e8&preferdirects=false";
  await setGoogleFlightsCountries(extensionServiceWorker, ["KR", "US"]);
  await routeSkyscannerSearchFixtures(context, {
    apiDelayForMarket: (market) => (market === "US" ? 1000 : 0),
  });

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel.getByRole("button", { name: "Compare rows (3)" })).toBeEnabled();
  await panel.getByRole("button", { name: "Compare rows (3)" }).click();
  await expect(panel.getByRole("progressbar", { name: "1 of 2 countries checked." })).toBeVisible();
  await expect(page.locator("[data-moo-flights-search-badge]", { hasText: "South Korea $180" })).toBeVisible();
  await panel.getByRole("button", { name: "Stop" }).click();

  await expect(panel.getByText("Stopped after 1 of 2 countries. Partial results shown.")).toBeVisible();
  await expect(page.locator("[data-moo-flights-search-badge]", { hasText: "South Korea $180" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Compare rows (3)" })).toBeEnabled();
});

test("shows the Skyscanner search panel before an API response is captured", async ({ context, page }) => {
  const pageUrl =
    "https://www.skyscanner.co.za/transport/flights/cju/nrt/260624/?adultsv2=1&cabinclass=economy&childrenv2=&rtn=0&outboundaltsenabled=false&inboundaltsenabled=false&currency=USD&locale=en-US&market=ZA&userSessionDataId=37a758a6-28c6-4733-ab8d-4501a8b360e8&preferdirects=false";
  await routeSkyscannerSearchFixtures(context, { includeApiFetch: false });

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel).toBeAttached();
  await expect(panel.getByText("Compare visible flight rows")).toBeVisible();
  await expect(panel.getByRole("button", { name: /Compare rows/ })).toBeDisabled();
});

test("updates Skyscanner search links after delayed currency text appears", async ({ context, page }) => {
  const pageUrl =
    "https://www.skyscanner.com/transport/flights/cju/nrt/260624/?adultsv2=1&cabinclass=economy&locale=ja-JP&market=US";
  await routeSkyscannerSearchFixtures(context, {
    includeApiFetch: false,
    delayedCurrencyLabel: "JPYでの価格",
  });

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  const googleFlightsSearchLink = panel.getByRole("link", { name: "Search Google Flights" });
  await expect(googleFlightsSearchLink).toBeVisible();
  await expect
    .poll(async () => new URL((await googleFlightsSearchLink.getAttribute("href")) || "").searchParams.get("curr"), {
      timeout: 4_000,
    })
    .toBe("JPY");
});

test("ignores stale Skyscanner search captures from the previous route", async ({ context, page }) => {
  const firstUrl =
    "https://www.skyscanner.co.za/transport/flights/cju/nrt/260624/?adultsv2=1&cabinclass=economy&currency=USD&locale=en-US&market=ZA";
  const secondUrl =
    "https://www.skyscanner.co.za/transport/flights/tpe/nrt/260707/?adultsv2=1&cabinclass=economy&currency=USD&locale=en-US&market=ZA";
  await routeSkyscannerSearchFixtures(context, {
    apiDelayMs: 800,
    includeApiFetchForUrl: (url) => url.includes("/transport/flights/cju/nrt/260624/"),
  });

  await page.goto(firstUrl);
  await page.goto(secondUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel).toBeAttached();
  await expect(panel.getByRole("button", { name: /Compare rows/ })).toBeDisabled({ timeout: 2_000 });
});

test("renders Skyscanner row comparison on routed multi-city search pages", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  const pageUrl =
    "https://www.skyscanner.com/transport/d/cju/2026-06-24/tyoa/tyoa/2026-06-27/sela/?adultsv2=1&cabinclass=economy&childrenv2=";
  await setGoogleFlightsCountries(extensionServiceWorker, ["US", "KR"]);
  await routeSkyscannerSearchFixtures(context);

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel).toBeAttached();
  await expect(panel.getByText("Compare visible flight rows")).toBeVisible();
  await panel.getByRole("button", { name: "Clear" }).click();
  const countrySearch = panel.locator('[data-role="country-search"]');
  await countrySearch.fill("US");
  await countrySearch.press("Enter");
  await countrySearch.fill("KR");
  await countrySearch.press("Enter");
  await expect(panel.getByRole("button", { name: "Compare rows (2)" })).toBeEnabled();

  await panel.getByRole("button", { name: "Compare rows (2)" }).click();
  await expect(page.locator("[data-moo-flights-search-badge]", { hasText: "South Korea $180" })).toBeVisible();
});

test("renders Google Flights cached country comparison prices on routed booking pages", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  const pageUrl = "https://www.google.com/travel/flights/booking?tfs=e2e-fixture&curr=USD&gl=US";
  await setGoogleFlightsCachedResults(extensionServiceWorker, pageUrl);
  await routeGoogleFlightsBookingFixtures(context, { withoutMainLandmark: true, comparisonDelayMs: 1000 });

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel).toBeAttached();
  await expect(panel.getByText("Compare country pricing")).toBeVisible();

  await expect(panel.getByText("South Africa", { exact: true })).toBeVisible();
  await expect(panel.getByText("$870")).toBeVisible();
  await expect(panel.getByText("Canada", { exact: true })).toBeVisible();
  await expect(panel.getByText("$900")).toBeVisible();
  await expect(panel.getByText(/United States/)).toBeVisible();
  await expect(panel.getByText("$950")).toBeVisible();
  await expect(panel.getByText(/2 option\(s\)/)).toHaveCount(3);
});

test("keeps the Google Flights panel scroll position while comparison results arrive", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  const pageUrl = "https://www.google.com/travel/flights/booking?tfs=e2e-fixture&curr=USD&gl=US";
  await setGoogleFlightsCachedResults(extensionServiceWorker, pageUrl);
  await routeGoogleFlightsBookingFixtures(context, { withoutMainLandmark: true });

  await page.goto(pageUrl);

  const panel = page.locator("#mooflights-google-flights-panel");
  await expect(panel.getByText("South Africa", { exact: true })).toBeVisible();
  const comparisonTabsPromise = Promise.all(["CA", "ZA"].map((country) => waitForComparisonTab(context, country)));
  await panel.getByRole("button", { name: "Compare (3)" }).click();
  await expect(panel.getByRole("button", { name: "Stop" })).toBeVisible();

  const initialScroll = await panel.evaluate((host) => {
    const shadow = host.shadowRoot;
    const panelElement = shadow?.querySelector<HTMLElement>(".panel");
    const anchor = panelElement?.querySelector<HTMLElement>(".country-chip");
    if (!shadow || !panelElement || !anchor) throw new Error("MooFlights panel was not rendered.");

    const sheet = new CSSStyleSheet();
    sheet.replaceSync(".panel { max-height: 140px !important; }");
    shadow.adoptedStyleSheets = [...shadow.adoptedStyleSheets, sheet];
    panelElement.scrollTop = 80;
    return {
      anchorTop: anchor.getBoundingClientRect().top - panelElement.getBoundingClientRect().top,
      clientHeight: panelElement.clientHeight,
      scrollHeight: panelElement.scrollHeight,
      scrollTop: panelElement.scrollTop,
    };
  });
  expect(initialScroll.scrollHeight).toBeGreaterThan(initialScroll.clientHeight);
  expect(initialScroll.scrollTop).toBeGreaterThan(0);

  await comparisonTabsPromise;
  await expect(panel.getByText("Cached country comparison from just now.")).toBeVisible({ timeout: 20_000 });

  const finalScroll = await panel.evaluate((host) => {
    const panelElement = host.shadowRoot?.querySelector<HTMLElement>(".panel");
    const anchor = panelElement?.querySelector<HTMLElement>(".country-chip");
    if (!panelElement || !anchor) throw new Error("MooFlights panel was not rendered.");
    return {
      anchorTop: anchor.getBoundingClientRect().top - panelElement.getBoundingClientRect().top,
      scrollTop: panelElement.scrollTop,
    };
  });
  expect(finalScroll.anchorTop).toBeCloseTo(initialScroll.anchorTop, 0);
  expect(finalScroll.scrollTop).toBe(initialScroll.scrollTop);
});

async function routeOptionalExtensionNetwork(context: BrowserContext): Promise<void> {
  const fixtureDate = new Date().toISOString().slice(0, 10);
  await context.route("https://cdn.jsdelivr.net/**", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ date: fixtureDate, usd: { eur: 0.92, gbp: 0.78, jpy: 156, usd: 1 } }),
    });
  });
  await context.route("https://api.fxratesapi.com/**", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ date: fixtureDate, rates: { EUR: 0.92, GBP: 0.78, JPY: 156, USD: 1 } }),
    });
  });
}

async function routeItaFixture(page: Page, body: string): Promise<void> {
  await page.route("https://matrix.itasoftware.com/**", async (route) => {
    await route.fulfill({
      contentType: "text/html",
      body,
    });
  });
}

async function routeGoogleFlightsBookingFixtures(
  context: BrowserContext,
  options: {
    withoutMainLandmark?: boolean;
    comparisonDelayMs?: number;
    comparisonDelayForCountry?: (country: string) => number;
  } = {},
): Promise<void> {
  await context.route("https://www.google.com/travel/flights**", async (route) => {
    const url = new URL(route.request().url());
    const country = url.searchParams.get("gl") || "";
    const delayMs =
      country === "US" ? 0 : (options.comparisonDelayForCountry?.(country) ?? options.comparisonDelayMs ?? 0);
    if (delayMs) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    await route.fulfill({
      contentType: "text/html",
      body: googleFlightsBookingFixture(url.toString(), options.withoutMainLandmark),
    });
  });
}

async function routeSkyscannerPricingFixtures(
  context: BrowserContext,
  options: { currencyLabel?: string | null; hiddenCurrencyName?: string | null; pricePrefix?: string } = {},
): Promise<void> {
  await context.route(/https:\/\/(?:[^/]+\.)?skyscanner\.[^/]+(?:\.[^/]+)?\/.*/, async (route) => {
    const url = new URL(route.request().url());
    if (!isSkyscannerTransportPath(url.pathname)) {
      await route.continue();
      return;
    }
    await route.fulfill({ contentType: "text/html", body: skyscannerPricingFixture(url.toString(), options) });
  });
}

async function routeSkyscannerSearchFixtures(
  context: BrowserContext,
  options: {
    includeApiFetch?: boolean;
    includeApiFetchForUrl?: (url: string) => boolean;
    apiDelayMs?: number;
    apiDelayForMarket?: (market: string) => number;
    delayedCurrencyLabel?: string;
  } = {},
): Promise<void> {
  await context.route(/https:\/\/(?:[^/]+\.)?skyscanner\.[^/]+(?:\.[^/]+)?\/.*/, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/g/radar/api/v2/web-unified-search/") {
      const requestBody = jsonObject(route.request().postData() || "");
      const market = route.request().headers()["x-skyscanner-market"] || String(requestBody.market || "");
      const delayMs = options.apiDelayForMarket?.(market) ?? options.apiDelayMs ?? 0;
      if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(
          skyscannerSearchApiFixture(
            url.toString(),
            route.request().headers()["x-skyscanner-market"],
            route.request().postData() || "",
          ),
        ),
      });
      return;
    }
    if (!isSkyscannerTransportPath(url.pathname)) {
      await route.continue();
      return;
    }
    await route.fulfill({
      contentType: "text/html",
      body: skyscannerSearchFixture(url.toString(), options),
    });
  });
}

async function setGoogleFlightsCachedResults(extensionServiceWorker: Worker, pageUrl: string): Promise<void> {
  const cacheKey = "/travel/flights/booking?tfs=e2e-fixture&curr=USD";
  await extensionServiceWorker.evaluate(
    async (fixtureState) => {
      await chrome.storage.local.set({
        [fixtureState.settingsStorageKey]: {
          googleFlights: {
            countryCodes: ["US", "CA", "ZA"],
          },
        },
        [fixtureState.googleFlightsResultsStorageKey]: {
          [fixtureState.cacheKey]: {
            cachedAt: Date.now(),
            results: ["US", "CA", "ZA"].map((country) => {
              const countryFixture = fixtureState.fixtures[country];
              return {
                country,
                url: fixtureState.urls[country],
                status: "ready",
                options: [
                  {
                    provider: countryFixture.provider,
                    price: countryFixture.cheapest,
                    currency: "USD",
                    priceText: `$${countryFixture.cheapest.toLocaleString()}`,
                    isDirect: false,
                    bookingUrl: `https://book.example/${country.toLowerCase()}/cheap`,
                  },
                  {
                    provider: "American",
                    price: countryFixture.direct,
                    currency: "USD",
                    priceText: `$${countryFixture.direct.toLocaleString()}`,
                    isDirect: true,
                    bookingUrl: `https://airline.example/${country.toLowerCase()}`,
                  },
                ],
              };
            }),
          },
        },
      });
    },
    {
      cacheKey,
      googleFlightsResultsStorageKey: MOOFLIGHTS_GOOGLE_FLIGHTS_RESULTS_STORAGE_KEY,
      settingsStorageKey: MOOFLIGHTS_SETTINGS_STORAGE_KEY,
      fixtures: {
        US: googleFlightsCountryFixture("US"),
        CA: googleFlightsCountryFixture("CA"),
        ZA: googleFlightsCountryFixture("ZA"),
      },
      urls: {
        US: countryUrl(pageUrl, "US"),
        CA: countryUrl(pageUrl, "CA"),
        ZA: countryUrl(pageUrl, "ZA"),
      },
    },
  );
}

async function enableGoogleFlightsDebugLog(page: Page): Promise<void> {
  await page.evaluate(() => {
    localStorage.setItem("mooFlightsDebug", "1");
    sessionStorage.removeItem("mooFlightsGoogleFlightsDebugLog");
  });
}

async function replaceGoogleFlightsHistory(page: Page, url: string): Promise<void> {
  await page.evaluate((nextUrl) => {
    history.replaceState(null, "", nextUrl);
    // Playwright runs this in the page world, while the content script wraps history in its isolated world.
    // Emit the event the content script observes so the test exercises the debounced navigation path.
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, url);
}

async function waitForGoogleFlightsDebugEvent(page: Page, eventName: string): Promise<void> {
  await expect
    .poll(async () => {
      return page.evaluate((event) => {
        try {
          const log = JSON.parse(sessionStorage.getItem("mooFlightsGoogleFlightsDebugLog") || "[]");
          return Array.isArray(log) && log.some((entry) => entry?.event === event);
        } catch {
          return false;
        }
      }, eventName);
    })
    .toBe(true);
}

function countryUrl(pageUrl: string, country: string): string {
  const url = new URL(pageUrl);
  url.searchParams.set("gl", country);
  return url.toString();
}

function matrixSearchFixture(): string {
  return htmlFixture(`
    <main>
      <h1>ITA Matrix search</h1>
      <form aria-label="Search flights">
        <input aria-label="Origin" value="">
        <input aria-label="Destination" value="">
      </form>
    </main>
  `);
}

function matrixItineraryFixture(): string {
  return htmlFixture(`
    <main>
      <h1>ITA Matrix itinerary</h1>
      <button type="button">Share & Export</button>
    </main>
  `);
}

function googleFlightsBookingFixture(url: string, withoutMainLandmark = false): string {
  const parsedUrl = new URL(url);
  const country = parsedUrl.searchParams.get("gl") || "US";
  const countryFixture = googleFlightsCountryFixture(country, parsedUrl.searchParams.get("tieFixture") === "1");
  const barePriceFixture = parsedUrl.searchParams.get("barePriceFixture") === "1";
  const noPriceFixture = parsedUrl.searchParams.get("noPriceFixture") === "1";
  const priceText = (value: number): string =>
    noPriceFixture
      ? ""
      : barePriceFixture
        ? `<span role="text">${value.toLocaleString()}</span>`
        : `<span aria-label="${value} US dollars">$${value.toLocaleString()}</span>`;

  return htmlFixture(`
    <${withoutMainLandmark ? "section" : "main"}>
      <h1>Google Flights booking fixture</h1>
      <a class="gN1nAc" href="https://book.example/${country.toLowerCase()}/cheap">
        <span class="ogfYpf">Book with ${countryFixture.provider}</span>
        ${priceText(countryFixture.cheapest)}
      </a>
      <a class="gN1nAc" href="https://airline.example/${country.toLowerCase()}">
        <span class="ogfYpf">Book with American</span>
        <span class="EA71Tc">Direct</span>
        ${priceText(countryFixture.direct)}
      </a>
    </${withoutMainLandmark ? "section" : "main"}>
  `);
}

function googleFlightsCountryFixture(
  country: string,
  tieFixture = false,
): { cheapest: number; direct: number; provider: string } {
  if (["ID", "MY", "JP"].includes(country))
    return { cheapest: country === "MY" ? 146 : country === "JP" ? 147 : 148, direct: 179, provider: "Agoda" };
  if (country === "CA") return { cheapest: 900, direct: 1120, provider: "Canada Deals" };
  if (tieFixture && country === "ZA") return { cheapest: 950, direct: 1300, provider: "South Africa Deals" };
  if (country === "ZA") return { cheapest: 870, direct: 1300, provider: "South Africa Deals" };
  return { cheapest: 950, direct: 1050, provider: "Example Travel" };
}

function isSkyscannerTransportPath(pathname: string): boolean {
  return pathname.startsWith("/transport/flights") || pathname.startsWith("/transport/d/");
}

function skyscannerPricingFixture(
  url: string,
  options: { currencyLabel?: string | null; hiddenCurrencyName?: string | null; pricePrefix?: string } = {},
): string {
  const parsedUrl = new URL(url);
  const country =
    parsedUrl.hostname === "www.skyscanner.co.kr" || parsedUrl.searchParams.get("market") === "KR"
      ? "KR"
      : parsedUrl.hostname === "www.skyscanner.com.my" || parsedUrl.searchParams.get("market") === "MY"
        ? "MY"
        : parsedUrl.hostname === "www.skyscanner.com.br" || parsedUrl.searchParams.get("market") === "BR"
          ? "BR"
          : "US";
  const displayCurrency = skyscannerFixtureDisplayCurrency(parsedUrl);
  const cheapest = country === "KR" ? 180 : 210;
  const second = cheapest + 12;
  const currency =
    options.hiddenCurrencyName === undefined
      ? country === "KR"
        ? "Korean won"
        : "US dollars"
      : options.hiddenCurrencyName;
  const symbol = options.pricePrefix ?? (country === "KR" ? "KRW " : "$");
  const currencyLabel =
    options.currencyLabel === undefined
      ? skyscannerFixtureCurrencyLabel(displayCurrency, parsedUrl)
      : options.currencyLabel;
  const hiddenPriceText = (price: number): string =>
    currency === null ? `${symbol}${price.toLocaleString()} total.` : `${price} ${currency} total.`;
  return htmlFixture(`
    <main>
      <h1>Skyscanner pricing fixture</h1>
      ${
        currencyLabel === null
          ? ""
          : `<div class="ProviderListTitle_header__N2IzY">
              <span class="ProviderListTitle_visuallyHidden__Mzg5M">${currencyLabel}</span>
              <p class="ProviderListTitle_subHeaderContainer__OGY4N">
                <span class="ProviderListTitle_subHeaderText__MmM2O">${currencyLabel}</span>
              </p>
            </div>`
      }
      <ol role="list" class="PricingOptions_list__YTlkY">
        <li>
          <div data-testid="PricingItem" class="PricingItem_pricingItemContainer__Y2YwO">
            <div class="AgentDetails_agentDetails__MGEyM">
              <p class="BpkText_bpk-text__ZWFlO">Flightnetwork ${country}</p>
              <h3 class="AgentDetails_visuallyHidden__MmJhM">Option 1: Flightnetwork ${country}</h3>
            </div>
            <div data-testid="CtaSection">
              <div class="TotalPrice_totalPrice__ZGMwZ">
                <p class="TotalPrice_visuallyHidden__NmEzM">${hiddenPriceText(cheapest)}</p>
                <div class="Price_pricingItemPrice__ZjBkZ" aria-hidden="true">
                  <span>${symbol}${cheapest.toLocaleString()}</span>
                </div>
              </div>
              <a href="/transport_deeplink/${country.toLowerCase()}/cheap" aria-label="Select Flightnetwork ${country}." data-testid="pricing-item-redirect-button">Select</a>
            </div>
          </div>
        </li>
        <li>
          <div data-testid="PricingItem" class="PricingItem_pricingItemContainer__Y2YwO">
            <div class="AgentDetails_agentDetails__MGEyM">
              <p>Booking.com ${country}</p>
              <h3>Option 2: Booking.com ${country}</h3>
            </div>
            <div data-testid="CtaSection">
              <p class="TotalPrice_visuallyHidden__NmEzM">${hiddenPriceText(second)}</p>
              <a href="/transport_deeplink/${country.toLowerCase()}/booking" aria-label="Select Booking.com ${country}." data-testid="pricing-item-redirect-button">Select</a>
            </div>
          </div>
        </li>
      </ol>
    </main>
  `);
}

function skyscannerFixtureDisplayCurrency(url: URL): string {
  return url.searchParams.get("currency") || (url.searchParams.get("locale") === "ja-JP" ? "JPY" : "USD");
}

function skyscannerFixtureCurrencyLabel(currency: string, url: URL): string {
  return url.searchParams.get("locale") === "ja-JP" ? `${currency}での価格` : `Prices in ${currency}`;
}

function skyscannerSearchFixture(
  url: string,
  options: {
    includeApiFetch?: boolean;
    includeApiFetchForUrl?: (url: string) => boolean;
    delayedCurrencyLabel?: string;
  } = {},
): string {
  const parsedUrl = new URL(url);
  const country =
    parsedUrl.hostname === "www.skyscanner.co.kr" || parsedUrl.searchParams.get("market") === "KR" ? "KR" : "US";
  const firstPrice = country === "KR" ? 180 : 210;
  const secondPrice = country === "KR" ? 220 : 170;
  const includeApiFetch =
    options.includeApiFetch !== false && (options.includeApiFetchForUrl ? options.includeApiFetchForUrl(url) : true);
  return htmlFixture(`
    <main>
      <h1>Skyscanner search fixture</h1>
      <nav aria-label="Sort results">
        <button type="button" data-action="sort-best">Best</button>
        <button type="button" data-action="sort-cheapest">Cheapest</button>
        <button type="button" data-action="sort-fastest">Fastest</button>
      </nav>
      <section>
        <div data-testid="itinerary-card" class="ItineraryCard" data-sort-price="${firstPrice}" data-sort-best="1">
          <h2>Korean Air</h2>
          <p>12:55 - 15:25</p>
          <p>Nonstop · 2 hr 30 min</p>
          <div class="PriceSection"><span>$${firstPrice}</span></div>
          <a href="/transport/flights/cju/tyoa/260624/config/10562-2606241255--32128-0-14788-2606241525">Select</a>
        </div>
        <div data-testid="itinerary-card" class="ItineraryCard" data-sort-price="${secondPrice}" data-sort-best="2">
          <h2>Tway</h2>
          <p>8:30 - 11:10</p>
          <p>Nonstop · 2 hr 40 min</p>
          <div class="PriceSection"><span>$${secondPrice}</span></div>
          <a href="/transport/flights/cju/tyoa/260624/config/10562-2606240830--12345-0-14788-2606241110">Select</a>
        </div>
      </section>
      <script>
        const resultSection = document.querySelector("section");
        function sortCards(compare) {
          const cards = Array.from(document.querySelectorAll('[data-testid="itinerary-card"]'));
          cards.sort(compare).forEach((card) => resultSection.append(card));
        }
        document.querySelector('[data-action="sort-best"]').addEventListener("click", () => {
          sortCards((left, right) => Number(left.dataset.sortBest) - Number(right.dataset.sortBest));
        });
        document.querySelector('[data-action="sort-cheapest"]').addEventListener("click", () => {
          sortCards((left, right) => Number(left.dataset.sortPrice) - Number(right.dataset.sortPrice));
        });
        document.querySelector('[data-action="sort-fastest"]').addEventListener("click", () => {
          sortCards((left, right) => Number(left.dataset.sortBest) - Number(right.dataset.sortBest));
        });
      </script>
      ${
        includeApiFetch
          ? `<script>
              fetch("/g/radar/api/v2/web-unified-search/", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  fixture: true,
                  market: "${country}",
                  query: {
                    originPlace: { id: "CJU", countryCode: "KR" },
                    destinationPlace: { id: "NRT", countryCode: "JP" },
                    passengerMetadata: { country: "ZA" }
                  }
                })
              }).catch(() => {});
            </script>`
          : ""
      }
      ${
        options.delayedCurrencyLabel
          ? `<script>
              window.setTimeout(() => {
                const label = document.createElement("div");
                label.className = "ProviderListTitle_header__N2IzY";
                label.textContent = ${JSON.stringify(options.delayedCurrencyLabel)};
                document.body.append(label);
              }, 1000);
            </script>`
          : ""
      }
    </main>
  `);
}

function skyscannerSearchApiFixture(url: string, marketHeader = "", requestBodyText = ""): unknown {
  const parsedUrl = new URL(url);
  const requestBody = jsonObject(requestBodyText);
  const hasSafeMarketBody =
    requestBody.market === "KR" &&
    jsonObject(jsonObject(requestBody.query).originPlace).countryCode === "KR" &&
    jsonObject(jsonObject(requestBody.query).destinationPlace).countryCode === "JP" &&
    jsonObject(jsonObject(requestBody.query).passengerMetadata).country === "ZA";
  const requestedKrMarket =
    marketHeader === "KR" ||
    parsedUrl.hostname === "www.skyscanner.co.kr" ||
    parsedUrl.searchParams.get("market") === "KR";
  const country = requestedKrMarket && hasSafeMarketBody ? "KR" : "US";
  const firstPrice = country === "KR" ? 180 : 210;
  const secondPrice = country === "KR" ? 220 : 170;
  return {
    itineraries: {
      context: {
        status: "complete",
        totalResults: 1,
      },
      results: [
        {
          id: "10562-2606241255--32128-0-14788-2606241525",
          price: {
            raw: firstPrice,
            formatted: `$${firstPrice}`,
          },
          legs: [
            {
              id: "10562-2606241255--32128-0-14788-2606241525",
              durationInMinutes: 150,
              stopCount: 0,
              departure: "2026-06-24T12:55:00",
              arrival: "2026-06-24T15:25:00",
              carriers: {
                marketing: [{ name: "Korean Air", alternateId: "KE" }],
              },
              segments: [
                {
                  origin: { displayCode: "CJU" },
                  destination: { displayCode: "NRT" },
                  departure: "2026-06-24T12:55:00",
                  flightNumber: "2125",
                  marketingCarrier: {
                    name: "Korean Air",
                    alternateId: "KE",
                  },
                },
              ],
            },
          ],
        },
        {
          id: "10562-2606240830--12345-0-14788-2606241110",
          price: {
            raw: secondPrice,
            formatted: `$${secondPrice}`,
          },
          legs: [
            {
              id: "10562-2606240830--12345-0-14788-2606241110",
              durationInMinutes: 160,
              stopCount: 0,
              departure: "2026-06-24T08:30:00",
              arrival: "2026-06-24T11:10:00",
              carriers: {
                marketing: [{ name: "Tway", alternateId: "TW" }],
              },
              segments: [
                {
                  origin: { displayCode: "CJU" },
                  destination: { displayCode: "NRT" },
                  departure: "2026-06-24T08:30:00",
                  flightNumber: "123",
                  marketingCarrier: {
                    name: "Tway",
                    alternateId: "TW",
                  },
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

function jsonObject(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      return jsonObject(JSON.parse(value));
    } catch {
      return {};
    }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

async function waitForSkyscannerComparisonTab(
  context: BrowserContext,
  country: string,
  timeout = 15_000,
): Promise<Page> {
  const deadline = Date.now() + timeout;
  const expectedMarket = skyscannerMarketForCountry(country);

  return new Promise<Page>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(
      () => fail(new Error(`Timed out waiting for ${country} Skyscanner comparison tab.`)),
      timeout,
    );

    function resolveOnce(page: Page): void {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      context.off("page", onPage);
      resolve(page);
    }

    function fail(error: Error): void {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      context.off("page", onPage);
      reject(error);
    }

    function watchPage(page: Page): void {
      const remaining = Math.max(1, deadline - Date.now());
      void page
        .waitForURL(
          (candidateUrl) => {
            return skyscannerMarketFromUrl(candidateUrl) === expectedMarket;
          },
          { timeout: remaining },
        )
        .then(() => resolveOnce(page))
        .catch(() => {});
    }

    function onPage(page: Page): void {
      watchPage(page);
    }

    context.on("page", onPage);
    for (const page of context.pages()) watchPage(page);
  });
}

function skyscannerMarketForCountry(country: string): string {
  const normalizedCountry = country.trim().toUpperCase();
  return normalizedCountry === "GB" ? "UK" : normalizedCountry;
}

function skyscannerMarketFromUrl(url: URL): string {
  const targetUrl = skyscannerTargetUrl(url);
  if (targetUrl !== url) return skyscannerMarketFromUrl(targetUrl);
  const market = url.searchParams.get("market");
  if (market) return skyscannerMarketForCountry(market);
  const hostname = url.hostname.toLowerCase();
  if (hostname === "www.skyscanner.com") return "US";
  if (hostname === "www.skyscanner.net" || hostname === "www.skyscanner.co.uk") return "UK";
  if (hostname === "cn.skyscanner.com") return "CN";
  if (hostname === "gr.skyscanner.com") return "GR";
  if (hostname === "ro.skyscanner.com") return "RO";
  const countryHostMatch = hostname.match(/^www\.skyscanner\.(?:co|com)\.([a-z]{2})$/);
  if (countryHostMatch) return skyscannerMarketForCountry(countryHostMatch[1]);
  const tldHostMatch = hostname.match(/^www\.skyscanner\.([a-z]{2})$/);
  return tldHostMatch ? skyscannerMarketForCountry(tldHostMatch[1]) : "";
}

function skyscannerTargetUrl(url: URL): URL {
  if (!url.pathname.startsWith("/sttc/px/captcha-v2/")) return url;
  const encodedUrl = url.searchParams.get("url");
  if (!encodedUrl) return url;
  try {
    return new URL(Buffer.from(encodedUrl, "base64").toString("utf8"), url.origin);
  } catch {
    return url;
  }
}

function htmlFixture(body: string): string {
  return `<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <title>MooFlights E2E fixture</title>
      </head>
      <body>${body}</body>
    </html>`;
}

test("records fresh country comparisons with OTA names and applies shared country priorities", async ({
  context,
  page,
  extensionServiceWorker,
}) => {
  await setGoogleFlightsCountries(extensionServiceWorker, ["US", "CA", "ZA"]);
  await extensionServiceWorker.evaluate(async () => {
    const stored = await chrome.storage.local.get("muTravelSettings");
    await chrome.storage.local.set({
      muTravelSettings: {
        ...stored.muTravelSettings,
        communityHistory: { enabled: true, consentVersion: "community-v3", baseUrl: "https://history.example.test" },
      },
    });
    chrome.permissions.contains = async () => true;
    const state = globalThis as typeof globalThis & {
      historyRequests: { path: string; body: any }[];
      comparisonUrls: string[];
    };
    state.historyRequests = [];
    state.comparisonUrls = [];
    // Route extension-initiated destination navigation through Playwright fixtures.
    // The worker creates/registers its blank tab before updating to this URL.
    const update = chrome.tabs.update;
    chrome.tabs.update = ((
      tabId: number,
      options: chrome.tabs.UpdateProperties,
      callback: (tab?: chrome.tabs.Tab) => void,
    ) => {
      if (options.url?.startsWith("https://www.google.com/travel/flights")) {
        state.comparisonUrls.push(options.url);
        return update(tabId, { ...options, url: "about:blank" }, callback);
      }
      return update(tabId, options, callback);
    }) as typeof chrome.tabs.update;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input, init) => {
      if (!String(input).startsWith("https://history.example.test/")) return originalFetch(input, init);
      const path = new URL(String(input)).pathname.split("/").at(-1) || "";
      state.historyRequests.push({ path, body: JSON.parse(String(init?.body || "{}")) });
      const body =
        path === "contributor-sessions"
          ? { contributorToken: "test-only-contributor-credential-1234567890" }
          : path === "market-recommendations"
            ? { recommendations: [{ country: "ZA", relativePrice: 1, sampleCount: 3 }] }
            : { observationId: "test", duplicate: false };
      return new Response(JSON.stringify(body), { status: 201, headers: { "Content-Type": "application/json" } });
    };
  });
  await routeGoogleFlightsBookingFixtures(context);
  await page.goto(
    "https://www.google.com/travel/flights/booking?tfs=CDIQAho_EgoyMDI2LTA4LTI3Ih8KA0hLRxIKMjAyNi0wOC0yNxoDVFBFKgJKWDIDMjM2agcIARIDSEtHcgcIARIDVFBFQAFIAZgBAg&curr=USD&gl=US",
  );
  context.on("page", (comparison) => {
    void extensionServiceWorker
      .evaluate(async () => {
        const deadline = Date.now() + 5000;
        while (Date.now() < deadline) {
          const url = (globalThis as any).comparisonUrls.shift() as string | undefined;
          if (url) return url;
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
        return undefined;
      })
      .then((url) => (url ? comparison.goto(url) : undefined))
      .catch(() => undefined);
  });
  const firstComparison = context.waitForEvent("page");
  await page.locator("#mooflights-booking-insight").getByRole("button", { name: "Compare", exact: true }).click();
  await (await firstComparison).waitForURL((url) => url.searchParams.get("gl") === "ZA");
  await expect
    .poll(() => extensionServiceWorker.evaluate(() => (globalThis as any).historyRequests.map((r: any) => r.path)), {
      timeout: 15_000,
    })
    .toContain("market-observations");
  const payload = await extensionServiceWorker.evaluate(
    () => (globalThis as any).historyRequests.find((r: any) => r.path === "market-observations").body,
  );
  expect(payload.carriers).toEqual(["JX"]);
  expect(payload.markets.map((m: any) => m.country).sort()).toEqual(["CA", "US", "ZA"]);
  expect(payload.markets.flatMap((m: any) => m.options).some((o: any) => !o.isDirect && o.provider)).toBe(true);
  expect(JSON.stringify(payload)).not.toMatch(/https:|bookingUrl|summaryText|priceText/);
});

test("shows separate segment fare hints on a group return search with a connection", async ({
  context,
  page,
  extensionServiceWorker,
}) => {
  await extensionServiceWorker.evaluate(async () => {
    await chrome.storage.local.set({
      muTravelSettings: {
        communityHistory: { enabled: true, consentVersion: "community-v3", baseUrl: "https://history.example.test" },
      },
    });
    chrome.permissions.contains = async () => true;
    (globalThis as any).segmentFareQueries = [];
    globalThis.fetch = async (input, init) => {
      if (String(input).endsWith("/fare-estimates")) {
        (globalThis as any).segmentFareQueries.push(JSON.parse(String(init?.body)));
        return new Response(
          JSON.stringify({
            status: "historical-estimate",
            candidates: [{ bookingClass: "V", share: 1, sampleCount: 3 }],
          }),
        );
      }
      return new Response("{}");
    };
  });
  await context.route("https://www.google.com/travel/flights**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: htmlFixture(`
    <button aria-label="2 adults">2 adults</button><h1>Bangkok to Tokyo</h1><ul><li class="pIav2d">
    <div class="wtdjmc">7:00 AM - 3:00 PM</div><div class="sSHqwe">Thai Airways, EVA Air</div><div>8 hr 1 stop</div>
    <div class="U3gSDe"><span class="YMlIz FpEdX" role="text">$1800</span></div>
    <span data-travelimpactmodelwebsiteurl="https://www.google.com/travel/impact?itinerary=BKK-TPE-TG-634-20270101,TPE-NRT-BR-198-20270101"></span></li></ul>`),
    }),
  );
  const out = "\x0a\x03BKK\x12\x0a2027-01-01\x1a\x03NRT\x2a\x02TG\x32\x03634";
  const back = "\x0a\x03NRT\x12\x0a2027-01-10\x1a\x03BKK\x2a\x02TG\x32\x03641";
  const tfs = Buffer.from(
    `\x1a${String.fromCharCode(out.length)}${out}\x1a${String.fromCharCode(back.length)}${back}`,
    "binary",
  ).toString("base64url");
  await page.goto(`https://www.google.com/travel/flights/search?tfs=${tfs}&curr=USD&gl=US`);
  const hints = page.locator("[data-moo-flights-fare-estimate]");
  await expect(hints).toHaveCount(2);
  await expect(hints.first().getByText("TG634 · BKK–TPE", { exact: true })).toBeVisible();
  await expect(hints.nth(1).getByText("BR198 · TPE–NRT", { exact: true })).toBeVisible();
  for (const hint of await hints.all())
    await expect(hint.getByText("Based on similar flights · per person, per segment", { exact: true })).toBeVisible();
  const queries = await extensionServiceWorker.evaluate(() => (globalThis as any).segmentFareQueries);
  expect(queries).toHaveLength(2);
  expect(queries.map((query: any) => [query.origin, query.destination, query.priceContext])).toEqual([
    ["BKK", "TPE", "itinerary"],
    ["TPE", "NRT", "itinerary"],
  ]);
});

test("previews uncertain fare-class earnings locally and removes the UI when sharing is disabled", async ({
  context,
  page,
  extensionServiceWorker,
}) => {
  await extensionServiceWorker.evaluate(async () => {
    await chrome.storage.local.set({
      muTravelSettings: {
        preferredFrequentFlyerPrograms: ["United MileagePlus"],
        communityHistory: { enabled: true, consentVersion: "community-v3", baseUrl: "https://history.example.test" },
      },
    });
    chrome.permissions.contains = async () => true;
    const state = globalThis as typeof globalThis & {
      farePreviewRequests: string[];
      farePreviewEvents: Record<string, unknown>[];
    };
    state.farePreviewRequests = [];
    state.farePreviewEvents = [];
    globalThis.fetch = async (input, init) => {
      const path = new URL(String(input)).pathname;
      state.farePreviewRequests.push(path);
      if (path.endsWith("/contributor-sessions"))
        return new Response(JSON.stringify({ contributorToken: "test-only-contributor-credential-1234567890" }));
      if (path.endsWith("/usage-events")) {
        state.farePreviewEvents.push(JSON.parse(String(init?.body)));
        return new Response(JSON.stringify({ eventId: "test", duplicate: false }));
      }
      if (init?.method === "PUT") return new Response("{}");
      return new Response(
        JSON.stringify({
          status: "historical-estimate",
          candidates: [
            { bookingClass: "W", share: 0.7, sampleCount: 7 },
            { bookingClass: "Y", share: 0.3, sampleCount: 3 },
          ],
        }),
        { headers: { "Content-Type": "application/json" } },
      );
    };
  });
  await context.route("https://www.google.com/travel/flights**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: htmlFixture(`
      <style>body{font-family:Arial;margin:32px}.pIav2d{display:flex;justify-content:space-between;max-width:760px;border:1px solid #ddd;border-radius:12px;padding:20px;overflow:hidden}.U3gSDe{max-width:260px}</style>

      <h1>Bangkok to Tokyo</h1><ul><li class="pIav2d"><div><div class="wtdjmc">7:00 AM - 3:00 PM</div>
      <div class="sSHqwe">Thai Airways</div><div>6 hr Nonstop</div></div><div class="U3gSDe"><span class="YMlIz FpEdX" role="text">$200</span></div>
      <span data-travelimpactmodelwebsiteurl="https://www.google.com/travel/impact?itinerary=BKK-NRT-TG-640-20270101"></span></li>
      <li class="pIav2d"><div><div class="wtdjmc">9:00 AM - 5:00 PM</div><div class="sSHqwe">Thai Airways</div><div>6 hr Nonstop</div></div>
      <div class="U3gSDe"><span class="YMlIz FpEdX" role="text">$200</span></div>
      <span data-travelimpactmodelwebsiteurl="https://www.google.com/travel/impact?itinerary=BKK-NRT-TG-642-20270101"></span></li></ul>
      <script>window.rowClicks=0;document.querySelector('.pIav2d').addEventListener('click',()=>window.rowClicks++);</script>`),
    }),
  );
  const segment = "\x0a\x03BKK\x12\x0a2027-01-01\x1a\x03NRT\x2a\x02TG\x32\x03640";
  const tfs = Buffer.from(`\x1a${String.fromCharCode(segment.length)}${segment}`, "binary").toString("base64url");
  await page.goto(`https://www.google.com/travel/flights/search?tfs=${tfs}&curr=USD&gl=US`);
  // Passenger controls may arrive after otherwise unchanged search results.
  await expect(page.locator("#mooflights-google-flights-panel")).toBeAttached();
  await expect(page.locator("[data-moo-flights-fare-estimate]")).toHaveCount(2);
  await expect(
    page
      .locator("[data-moo-flights-fare-estimate]")
      .first()
      .getByText("Based on similar flights · per person, per segment", { exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    const passenger = document.createElement("button");
    passenger.setAttribute("aria-label", "1 adult");
    passenger.textContent = "1";
    document.body.prepend(passenger);
  });
  const preview = page.locator("[data-moo-flights-fare-estimate]").first();
  const otherPreview = page.locator("[data-moo-flights-fare-estimate]").nth(1);
  await expect(preview.getByText("Estimated class W / Y", { exact: true })).toBeVisible();
  await expect(preview.getByText("United MileagePlus: 722–2,889 estimated miles", { exact: true })).toBeVisible();
  // Equivalent replacement rows must recover their cached hints.
  await page.evaluate(() => {
    const original = document.querySelector(".pIav2d");
    const replacement = original?.cloneNode(true) as HTMLElement;
    replacement.querySelector("[data-moo-flights-fare-estimate]")?.remove();
    original?.replaceWith(replacement);
  });
  await expect(page.locator("[data-moo-flights-fare-estimate]")).toHaveCount(2);
  const compare = preview.getByRole("button", { name: "Compare classes" });
  await compare.click();
  const dialog = page.getByRole("dialog", { name: "Booking class earnings preview" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "W · most likely" })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByText(/%/)).toHaveCount(0);
  await page.screenshot({ path: ".context/qa/fare-preview.png" });
  await dialog.getByLabel("Frequent flyer program").selectOption("Air India Maharaja Club");
  await expect(preview.getByText("Air India Maharaja Club: 2,889 estimated miles", { exact: true })).toBeVisible();
  await expect(otherPreview.getByText("United MileagePlus: 722–2,889 estimated miles", { exact: true })).toBeVisible();
  await dialog.getByLabel("Frequent flyer program").selectOption("United MileagePlus");
  await dialog.getByRole("button", { name: "Y", exact: true }).click();
  await expect(dialog.getByText("Preview Y: 2,889 estimated miles", { exact: true })).toBeVisible();
  await dialog.getByLabel("Preview booking class").selectOption("Q");
  await expect(dialog.locator(".selected")).toContainText("Preview Q:");
  await expect(otherPreview.getByText("United MileagePlus: 722–2,889 estimated miles", { exact: true })).toBeVisible();
  await expect(preview.getByText("Estimated class W / Y", { exact: true })).toBeVisible();
  const matrixUrl = new URL(
    (await dialog.getByRole("link", { name: "Check in ITA Matrix" }).getAttribute("href")) || "",
  );
  expect(
    JSON.parse(Buffer.from(matrixUrl.searchParams.get("search") || "", "base64").toString()).slices[0].routing,
  ).toBe("F:TG640");
  await expect.poll(() => page.evaluate(() => (window as any).rowClicks)).toBe(0);
  await expect
    .poll(() =>
      extensionServiceWorker.evaluate(() => (globalThis as any).farePreviewEvents.map((event: any) => event.eventName)),
    )
    .toEqual(
      expect.arrayContaining(["fare-preview.opened", "fare-preview.class-changed", "fare-preview.program-changed"]),
    );
  const events = await extensionServiceWorker.evaluate(() => (globalThis as any).farePreviewEvents);
  for (const event of events) {
    expect(Object.keys(event).sort()).toEqual([
      "browser",
      "contractVersion",
      "eventName",
      "extensionVersion",
      "idempotencyKey",
      "occurredAt",
      "surface",
    ]);
  }
  const requests = await extensionServiceWorker.evaluate(() => (globalThis as any).farePreviewRequests);
  expect(requests.filter((path: string) => path.endsWith("/fare-estimates"))).toHaveLength(2);
  expect(requests.some((path: string) => path.endsWith("/fare-observations"))).toBe(false);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(compare).toBeFocused();
  await compare.click();
  await expect(dialog.getByLabel("Preview booking class")).toHaveValue("Q");
  await extensionServiceWorker.evaluate(async () => {
    const stored = await chrome.storage.local.get("muTravelSettings");
    await chrome.storage.local.set({
      muTravelSettings: {
        ...stored.muTravelSettings,
        communityHistory: { enabled: false, baseUrl: "https://history.example.test" },
      },
    });
  });
  await expect(preview).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
});

for (const scenario of [
  { carrier: "UA", preferred: ["United MileagePlus"], expected: "Eligible fare needed", programData: true },
  { carrier: "XX", preferred: [], expected: "Earnings unavailable", programData: false },
]) {
  test(`shows ${scenario.expected.toLowerCase()} instead of invented mileage`, async ({
    context,
    page,
    extensionServiceWorker,
  }) => {
    await extensionServiceWorker.evaluate(async (preferred) => {
      await chrome.storage.local.set({
        muTravelSettings: {
          preferredFrequentFlyerPrograms: preferred,
          communityHistory: { enabled: true, consentVersion: "community-v3", baseUrl: "https://history.example.test" },
        },
      });
      chrome.permissions.contains = async () => true;
      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({
            status: "historical-estimate",
            candidates: [{ bookingClass: "Y", share: 1, sampleCount: 3 }],
          }),
          { headers: { "Content-Type": "application/json" } },
        );
    }, scenario.preferred);
    await context.route("https://www.google.com/travel/flights**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: htmlFixture(`
      <button aria-label="1 adult">1</button><ul><li class="pIav2d"><div class="wtdjmc">7:00 AM - 10:00 AM</div>
      <div class="sSHqwe">Example airline</div><div>3 hr Nonstop</div><span role="text">$5,000</span>
      <span data-travelimpactmodelwebsiteurl="https://www.google.com/travel/impact?itinerary=LAX-SEA-${scenario.carrier}-123-20270101"></span></li></ul>`),
      }),
    );
    const segment = `\x0a\x03LAX\x12\x0a2027-01-01\x1a\x03SEA\x2a\x02${scenario.carrier}\x32\x03123`;
    const tfs = Buffer.from(`\x1a${String.fromCharCode(segment.length)}${segment}`, "binary").toString("base64url");
    await page.goto(`https://www.google.com/travel/flights/search?tfs=${tfs}&curr=USD&gl=US`);
    const preview = page.locator("[data-moo-flights-fare-estimate]");
    await expect(preview).toContainText(scenario.expected);
    await expect(preview).not.toContainText("25,000");
    await preview.getByRole("button", { name: "Compare classes" }).click();
    const dialog = page.getByRole("dialog", { name: "Booking class earnings preview" });
    await expect(dialog.locator(".selected")).toHaveText(`Preview Y: ${scenario.expected}`);
    if (!scenario.programData) {
      await expect(dialog.getByLabel("Frequent flyer program")).toBeDisabled();
      await expect(dialog.getByLabel("Preview booking class")).toBeFocused();
    }
    await dialog.getByRole("button", { name: "Close preview" }).click();
    await expect(dialog).toHaveCount(0);
  });
}

test("quotes current Google seller terms and drops them when the disclosure changes", async ({ context, page }) => {
  await routeGoogleFlightsBookingFixtures(context);
  await page.goto("https://www.google.com/travel/flights/booking?tfs=terms&curr=USD&gl=US");
  const row = page.locator("main .gN1nAc").first();
  await row.evaluate((el) => el.insertAdjacentHTML("beforeend", "<p>First checked bag included</p>"));
  const market = page.locator('#mooflights-booking-insight [data-key="market:US"]');
  await market.locator(".market-toggle").click();
  await expect(market.locator(".ticket-terms")).toHaveText(/First checked bag included/);
  await row.locator("p").evaluate((el) => {
    if (el.firstChild) el.firstChild.textContent = "Checked bag fees may apply";
  });
  await expect(market.locator(".ticket-terms")).toHaveCount(0);
});

test("Trip.com reader isolates one selected fare and rejects conditional or partial rules", async ({ page }) => {
  await page.route("https://uk.trip.com/flights/quote", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<main>
      <div role="radio" aria-checked="true">Economy Flex<p>First checked bag included</p><p>Change fee: USD 50 per ticket plus fare difference</p></div>
      <div role="radio" aria-checked="false">Economy Light<p>Non-refundable</p></div>
    </main>`,
    }),
  );
  await page.goto("https://uk.trip.com/flights/quote");
  const read = async () => ticketDisclosures(await page.evaluate(visibleFareStatements));
  expect(await read()).toEqual(["First checked bag included", "Change fee: USD 50 per ticket plus fare difference"]);
  await page.locator("[aria-checked=true]").evaluate((el) => el.setAttribute("aria-checked", "false"));
  expect(await read()).toEqual([]);
  await page
    .locator("p")
    .last()
    .evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
    });
  expect(await read()).toEqual(["Non-refundable"]);
  await page
    .locator("p")
    .last()
    .evaluate((el) => el.append(" for members only"));
  expect(await read()).toEqual([]);
});

test("sends aggregate fee coverage once for repeated manual comparisons", async ({
  context,
  extensionServiceWorker,
  page,
}) => {
  await setGoogleFlightsCountries(extensionServiceWorker, ["US", "ZA"]);
  await routeGoogleFlightsBookingFixtures(context);
  await extensionServiceWorker.evaluate(() => {
    const sink = globalThis as typeof globalThis & { observedCoverage?: unknown[] };
    sink.observedCoverage = [];
    chrome.runtime.onMessage.addListener((message) => {
      if (message.usageSignal?.eventName === "fee-coverage.observed")
        sink.observedCoverage?.push(message.usageSignal.coverage);
    });
  });
  await page.goto("https://www.google.com/travel/flights/booking?tfs=e2e-fixture&curr=USD&gl=US");
  const row = page.locator("main .gN1nAc").first();
  await row.evaluate((el) =>
    el.insertAdjacentHTML(
      "beforeend",
      "<p>First checked bag: USD 40 per direction</p><p>Changes vary by ticket</p><p>Non-refundable</p>",
    ),
  );
  const compare = page.locator("#mooflights-booking-insight").getByRole("button", { name: "Compare", exact: true });
  for (let i = 0; i < 2; i++) {
    await compare.click();
    await expect(compare).toBeVisible();
  }
  const events = await extensionServiceWorker.evaluate(
    () => (globalThis as typeof globalThis & { observedCoverage?: unknown[] }).observedCoverage,
  );
  expect(events).toEqual([
    {
      bag: { amount: 1, rule: 0, unresolved: 0, noSignal: 1 },
      change: { amount: 0, rule: 0, unresolved: 1, noSignal: 1 },
      cancel: { amount: 0, rule: 1, unresolved: 0, noSignal: 1 },
    },
  ]);
});
