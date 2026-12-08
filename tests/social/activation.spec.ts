import { join } from "node:path";
import { expect, test } from "@playwright/test";

test("sign-in resumes an invitation and joining creates only a profile", async ({ browserName, page }) => {
  const root = process.env.SOCIAL_FIXTURE_ROOT;
  if (!root) throw new Error("Missing browser fixture build");
  const changes: string[] = [];
  await page.exposeFunction("recordChange", (value: string) => changes.push(value));
  await page.route("https://fixture.test/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    await route.fulfill({ path: join(root, browserName === "chromium" ? "chrome" : "firefox", path) });
  });
  await page.addInitScript(() => {
    let signedIn = false;
    const profile = { handle: "traveler_123", display_name: "Test Traveler", bio: "", avatar: "", cities: [] };
    const state = () =>
      signedIn
        ? {
            configured: true,
            status: "signed-in",
            account: { displayName: "Test Traveler", emailVerified: true },
            authenticatedAt: "2026-12-09T00:00:00Z",
          }
        : { configured: true, status: "signed-out" };
    Object.defineProperty(window, "chrome", {
      configurable: true,
      value: {
        extension: { inIncognitoContext: false },
        runtime: {
          getURL: () => "chrome-extension://fixture/",
          sendMessage: async (m: { command: string; path: string; method: string }) => {
            if (m.command === "mooAccount:signIn") signedIn = true;
            if (m.command.startsWith("mooAccount:")) return { ok: true, state: state() };
            if (m.command === "social:prefs") return { audience: [], paused: true, never: [], pending: [] };
            if (m.command !== "social:request") return null;
            if (m.method !== "GET")
              await (window as unknown as { recordChange: (s: string) => Promise<void> }).recordChange(m.path);
            if (m.path === "membership") return { ok: true, value: m.method === "GET" ? { joined: false } : profile };
            return { ok: true, value: { profile, connections: [], entries: [] } };
          },
        },
      },
    });
  });
  await page.goto("https://fixture.test/social/index.html#friend=jess");
  await page.getByRole("button", { name: "Sign in with Moo Account" }).click();
  await expect(page.getByRole("button", { name: "Join beta" })).toBeVisible();
  expect(changes).toEqual([]);
  await page.getByRole("button", { name: "Join beta" }).click();
  await expect(page.getByRole("button", { name: "Add @jess" })).toBeVisible();
  await expect(page.getByText("Automatic activity sharing · Off")).toBeVisible();
  expect(changes).toEqual(["membership"]);
  await page.getByRole("button", { name: "Add @jess" }).click();
  await expect.poll(() => changes).toEqual(["membership", "friends/jess/request"]);
});

test("isolates private tabs, delays coarse interests, and matches fares observed on either site", async ({ page }) => {
  const root = process.env.SOCIAL_FIXTURE_ROOT;
  if (!root) throw new Error("Missing browser fixture build");
  await page.route("https://fixture.test/", (r) => r.fulfill({ contentType: "text/html", body: "<html></html>" }));
  await page.goto("https://fixture.test/");
  await page.addScriptTag({ path: join(root, "worker.js") });
  const result = await page.evaluate(async () => {
    const { setup } = (window as unknown as { socialFixture: typeof import("./worker-fixture") }).socialFixture;
    const trip = {
      origin: "LOND",
      destination: "HND",
      departure: "2027-05-01",
      returning: null,
      cabin: "economy",
      passengers: 1,
      stops: 0,
      currency: "USD",
      price: 500,
    };
    const harness = setup({
      profile: { handle: "alice", display_name: "Alice", avatar: "", bio: "", cities: [] },
      connections: [{ handle: "bob", id: "peer-id", display_name: "Bob", outgoing: true, status: "accepted" }],
      entries: [
        { id: "mywatch", kind: "watch", owner: "alice", data: trip, expires: Math.floor(Date.now() / 1000) + 86400 },
      ],
    });
    await harness.send({ command: "social:cache" });
    const google = "https://www.google.com/travel/flights/search?tfs=fixture";
    const sky = "https://www.skyscanner.net/transport/flights/lond/hnd/270501/";
    const observe = (signature: string, url = google, incognito = false, deliberate = true, fares: unknown[] = []) =>
      harness.send(
        { command: "social:observe", destination: "TYOA", month: "2027-05", signature, deliberate, fares },
        url,
        incognito,
      );
    await harness.send({ command: "social:prefs", settings: { paused: false, never: [], audience: ["peer-id"] } });
    await observe("1");
    harness.advance(300000);
    await observe("ignored", google, true);
    await observe("worker", `${google}#mooFlightsComparisonWorker=1`);
    await observe("handoff", sky, false, false);
    await observe("1");
    await observe("2");
    harness.advance(300000);
    await observe("3");
    const pending = await harness.send({ command: "social:prefs" });
    await harness.send({ command: "social:undo", key: "Tokyo:2027-05" });
    harness.advance(1800000);
    harness.flush();
    await harness.send({ command: "social:prefs" });
    const afterUndo = harness.writes.length;
    for (const sig of ["x", "y", "z"]) {
      await observe(sig);
      harness.advance(300000);
    }
    harness.advance(1800000);
    harness.flush();
    await harness.send({ command: "social:prefs" });
    for (const [url, provider] of [
      [sky, "Skyscanner"],
      [google, "Google Flights"],
    ]) {
      const fare = {
        ...trip,
        url,
        provider,
        price: 490,
        market: "US",
        seller: "Example",
        seen: new Date().toISOString(),
      };
      await observe("price", url, false, false, [{ ...fare, currency: "CAD" }, fare, fare]);
    }
    return { afterUndo, pending, writes: harness.writes };
  });
  expect(result.pending).toMatchObject({ pending: ["Tokyo:2027-05"] });
  expect(result.afterUndo).toBe(0);
  expect(result.writes.map((w) => w.path)).toEqual(["interests", "watches/mywatch/matches", "watches/mywatch/matches"]);
  expect(result.writes[0].body).toEqual({ destination: "Tokyo", month: "2027-05", audience: ["peer-id"] });
});
