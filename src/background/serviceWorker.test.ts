import { vi } from "vitest";
import { COMPARISON_DIAGNOSTICS_KEY, saveComparisonDiagnosticsChoice } from "../shared/comparisonDiagnosticsSettings";
import type { ComparisonFailureObservation } from "./comparisonDiagnostics";
import { COMPARISON_TABS_KEY, workerTabUrls } from "./comparisonTabs";

const diagnostics = vi.hoisted(() => ({
  injectSink: true,
  useTransport: false,
  sink: vi.fn<(record: ComparisonFailureObservation) => void>(),
}));

vi.mock(import("./comparisonDiagnostics"), async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    createComparisonFailureReporter: (sink, remote) =>
      diagnostics.useTransport
        ? actual.createComparisonFailureReporter(sink, remote)
        : actual.createComparisonFailureReporter(diagnostics.injectSink ? diagnostics.sink : undefined),
  };
});

vi.mock("./communityHistory", () => ({
  contributeHistory: vi.fn(async () => undefined),
  deleteSharedHistory: vi.fn(async () => undefined),
  estimateFare: vi.fn(async () => ({ status: "unknown", candidates: [] })),
  prioritizeCountries: vi.fn(async (_query, countries) => countries),
  prioritizeSearchCountries: vi.fn(async (_queries, countries) => countries),
  recordUsage: vi.fn(async () => undefined),
}));

type Listener = (...args: any[]) => unknown;
function event() {
  const listeners = new Set<Listener>();
  return {
    addListener: (listener: Listener) => listeners.add(listener),
    removeListener: (listener: Listener) => listeners.delete(listener),
    emit: (...args: any[]) => {
      for (const listener of listeners) listener(...args);
    },
    listeners,
  };
}
let messages: ReturnType<typeof event>;
let removed: ReturnType<typeof event>;
let changes: ReturnType<typeof event>;
let local: Record<string, unknown>;
let session: Record<string, unknown>;
let tabs: Map<number, Partial<chrome.tabs.Tab>>;
let api: any;
let loaded: boolean;
let hangRenderer: boolean;
let nextTab: number;
const baseUrl = "https://www.google.com/travel/flights/booking?tfs=fixture&gl=US&curr=USD";

function storage(data: Record<string, unknown>) {
  return {
    get: vi.fn(async (key: string) => ({ [key]: structuredClone(data[key]) })),
    set: vi.fn(async (patch: Record<string, unknown>) => {
      const updates = Object.fromEntries(
        Object.entries(patch).map(([key, value]) => [key, { oldValue: data[key], newValue: value }]),
      );
      Object.assign(data, structuredClone(patch));
      if (data === local) changes.emit(updates, "local");
    }),
    remove: vi.fn(async (key: string) => {
      delete data[key];
    }),
  };
}
beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  messages = event();
  removed = event();
  changes = event();
  diagnostics.injectSink = true;
  diagnostics.useTransport = false;
  diagnostics.sink.mockClear();
  local = {};
  session = {};
  tabs = new Map([[1, { id: 1, url: baseUrl }]]);
  loaded = false;
  hangRenderer = false;
  nextTab = 100;
  api = {
    runtime: { onMessage: messages, onInstalled: event(), lastError: undefined },
    storage: { local: storage(local), session: storage(session), onChanged: changes },
    tabs: {
      onRemoved: removed,
      onUpdated: event(),
      create: vi.fn((options, callback) => {
        const tab = { id: nextTab++, url: options.url, status: "loading" as const };
        tabs.set(tab.id, tab);
        callback(tab);
      }),
      update: vi.fn((id, options, callback) => {
        const tab = { ...tabs.get(id), url: options.url, status: loaded ? "complete" : "loading" };
        tabs.set(id, tab as chrome.tabs.Tab);
        callback(tab);
      }),
      get: vi.fn((id, callback) => {
        api.runtime.lastError = tabs.has(id) ? undefined : { message: "No tab" };
        callback(tabs.get(id));
        api.runtime.lastError = undefined;
      }),
      remove: vi.fn((id, callback) => {
        tabs.delete(id);
        removed.emit(id);
        callback();
      }),
      sendMessage: vi.fn((_id, message, callback) => {
        if (message.command === "parseBookingOptions") {
          if (!hangRenderer)
            callback({
              country: "JP",
              url: baseUrl,
              status: "ready",
              options: [{ provider: "Example", price: 100, currency: "USD", priceText: "$100", isDirect: true }],
            });
        } else callback?.({});
      }),
    },
  };
  vi.stubGlobal("chrome", api);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function send(message: unknown, tabId = 1) {
  const response = vi.fn();
  const result = [...messages.listeners][0](message, { tab: { id: tabId, url: tabs.get(tabId)?.url } }, response);
  return { response, result };
}

it("acknowledges immediately and cancels queued country tabs when the source closes", async () => {
  await import("./serviceWorker");
  const request = send({
    command: "compareGoogleFlightsCountries",
    requestId: "run",
    countries: ["JP", "CA"],
    baseUrl,
  });
  expect(request.result).toBe(false);
  expect(request.response).toHaveBeenCalledExactlyOnceWith({ ok: true, accepted: true });
  await vi.advanceTimersByTimeAsync(0);
  expect(api.tabs.create).toHaveBeenCalledTimes(1);
  expect(api.tabs.create.mock.calls[0][0].url).toMatch(/^about:blank#mooFlightsComparisonWorker=/);
  const context = send({ command: "getComparisonWorkerContext" }, 100);
  await vi.advanceTimersByTimeAsync(0);
  expect(context.response).toHaveBeenCalledWith({ worker: true, sourceTabId: 1, requestId: "run" });
  removed.emit(1);
  await vi.advanceTimersByTimeAsync(2000);
  expect(api.tabs.create).toHaveBeenCalledTimes(1);
  expect(api.tabs.remove).toHaveBeenCalledWith(100, expect.any(Function));
  expect(session[COMPARISON_TABS_KEY]).toBeUndefined();
  expect(
    api.tabs.sendMessage.mock.calls.some(
      ([, message]: any[]) =>
        message.command === "googleFlightsCountryComparisonComplete" && message.cancelled === true,
    ),
  ).toBe(true);
});

it("bounds a hung renderer and closes its comparison tab", async () => {
  loaded = true;
  hangRenderer = true;
  await import("./serviceWorker");
  send({ command: "compareGoogleFlightsCountries", requestId: "run", countries: ["JP"], baseUrl });
  await vi.advanceTimersByTimeAsync(20000);
  expect(api.tabs.remove).toHaveBeenCalledWith(100, expect.any(Function));
  expect(session[COMPARISON_TABS_KEY]).toBeUndefined();
  expect(
    api.tabs.sendMessage.mock.calls.some(
      ([, message]: any[]) => message.command === "googleFlightsCountryComparisonComplete",
    ),
  ).toBe(true);
});

it("sweeps marked leftover tabs before accepting new work after a worker restart", async () => {
  const urls = workerTabUrls(baseUrl);
  session[COMPARISON_TABS_KEY] = { "44": { sourceTabId: 1, requestId: "old", ...urls } };
  tabs.set(44, { id: 44, url: urls.url });
  await import("./serviceWorker");
  await vi.advanceTimersByTimeAsync(0);
  expect(api.tabs.remove).toHaveBeenCalledWith(44, expect.any(Function));
  expect(session[COMPARISON_TABS_KEY]).toBeUndefined();
});

it("consumes an ITA auto-open ticket once and avoids no-op writes", async () => {
  local.muTravelMatrixAutoOpenTabs = { "1": Date.now() + 100000 };
  await import("./serviceWorker");
  const first = send({ command: "consumeMatrixAutoOpenForTab" });
  const second = send({ command: "consumeMatrixAutoOpenForTab" });
  await vi.advanceTimersByTimeAsync(0);
  expect(first.response).toHaveBeenCalledWith({ ok: true });
  expect(second.response).toHaveBeenCalledWith({ ok: false });
  expect(api.storage.local.set).toHaveBeenCalledTimes(1);
  send({ command: "consumeMatrixAutoOpenForTab" });
  await vi.advanceTimersByTimeAsync(0);
  expect(api.storage.local.set).toHaveBeenCalledTimes(1);
});

it("does not interrupt install or update with an automatic tab", async () => {
  await import("./serviceWorker");
  api.runtime.onInstalled.emit({ reason: "install" });
  api.runtime.onInstalled.emit({ reason: "update" });
  await vi.runAllTimersAsync();
  expect(api.tabs.create).not.toHaveBeenCalled();
});

const searchUrl = "https://www.google.com/travel/flights/search?tfs=fixture&gl=US&curr=USD";
const skyscannerUrl = "https://www.skyscanner.com/transport/flights/aaa/bbb/271010/";
const fixtureError = "synthetic private error, https://flight.invalid/, example itinerary";
const expectedObservation = {
  class: "search_comparison_failed",
  surface: "google-flights-search",
  environment: "test",
  outcome: "terminal_failure",
};

function setupSearchFixture(
  options: { terminal?: boolean; retry?: boolean; empty?: boolean; url?: string; pageGpc?: boolean } = {},
) {
  const url = options.url ?? searchUrl;
  tabs.set(1, { id: 1, url });
  loaded = true;
  const fetch = vi.fn<typeof globalThis.fetch>(() => {
    throw new Error("Offline fixture blocked a fetch");
  });
  vi.stubGlobal("fetch", fetch);
  api.tabs.reload = vi.fn((_id: number, _options: unknown, callback: () => void) => callback());
  api.tabs.sendMessage.mockImplementation(
    (id: number, message: { command: string }, callback: (reply: unknown) => void) => {
      if (id !== 1 && message.command === "parseSearchResults") {
        const empty = options.empty || (options.retry && api.tabs.reload.mock.calls.length === 0);
        callback({
          status: empty ? "empty" : "ready",
          results: empty ? [] : [{ price: 100, currency: "USD", summaryText: "synthetic itinerary" }],
        });
      } else {
        callback({ clicked: true });
      }
    },
  );
  if (options.terminal) {
    // Fail one real registry cleanup after the worker has parsed a ready result.
    api.tabs.remove.mockImplementation((id: number, callback: () => void) => {
      tabs.delete(id);
      callback();
    });
    api.storage.session.remove.mockRejectedValueOnce(new Error(fixtureError));
  }
  return {
    fetch,
    start() {
      const request = send({
        command: "compareGoogleFlightsSearchCountries",
        requestId: "fixture-request",
        diagnosticsGpc: options.pageGpc ?? false,
        countries: ["CA"],
        baselineSearchResultCount: options.empty ? 0 : 1,
        searchBaseline: { results: [{ summaryText: "synthetic itinerary" }] },
        baseUrl: url,
      });
      expect(request.result).toBe(false);
      expect(request.response).toHaveBeenCalledExactlyOnceWith({ ok: true, accepted: true });
    },
    completions() {
      return api.tabs.sendMessage.mock.calls
        .filter(
          ([id, message]: [number, { command: string }]) =>
            id === 1 && message.command === "googleFlightsSearchComparisonComplete",
        )
        .map(([, message]: [number, unknown]) => message);
    },
  };
}

it.each([
  "fresh",
  "decline",
  "accept",
  "revoke",
  "GPC",
  "usage consent only",
  "stale consent",
  "other surface",
  "no sink",
] as const)("gates one normal-entry terminal comparison failure with %s", async (scenario) => {
  const fixture = setupSearchFixture({ terminal: true, url: scenario === "other surface" ? skyscannerUrl : searchUrl });
  if (scenario === "no sink") diagnostics.injectSink = false;
  if (scenario === "decline") await saveComparisonDiagnosticsChoice(false);
  if (["accept", "revoke", "GPC", "other surface", "no sink"].includes(scenario)) {
    await saveComparisonDiagnosticsChoice(true);
  }
  if (scenario === "usage consent only") {
    local.muTravelSettings = { communityHistory: { enabled: true, consentVersion: "community-v3" } };
  }
  if (scenario === "stale consent") local[COMPARISON_DIAGNOSTICS_KEY] = "local-comparison-diagnostics-v0";
  vi.stubGlobal("navigator", { globalPrivacyControl: scenario === "GPC" });

  await import("./serviceWorker");
  fixture.start();
  if (scenario === "revoke") await saveComparisonDiagnosticsChoice(false);
  await vi.advanceTimersByTimeAsync(30000);

  expect(fixture.completions()).toEqual([
    {
      command: "googleFlightsSearchComparisonComplete",
      requestId: "fixture-request",
      ok: false,
      error: fixtureError,
    },
  ]);
  expect(diagnostics.sink.mock.calls).toEqual(scenario === "accept" ? [[expectedObservation]] : []);
  expect(fixture.fetch).not.toHaveBeenCalled();
  if (scenario === "no sink") expect(api.storage.local.get).not.toHaveBeenCalledWith(COMPARISON_DIAGNOSTICS_KEY);
});

it.each(["success", "retry", "empty", "cancel"] as const)(
  "skips diagnostics for %s with explicit consent",
  async (scenario) => {
    const fixture = setupSearchFixture({ retry: scenario === "retry", empty: scenario === "empty" });
    await saveComparisonDiagnosticsChoice(true);
    await import("./serviceWorker");
    fixture.start();
    if (scenario === "cancel") {
      const cancellation = send({ command: "cancelGoogleFlightsComparison", requestId: "fixture-request" });
      expect(cancellation.response).toHaveBeenCalledExactlyOnceWith({ ok: true });
    }
    await vi.advanceTimersByTimeAsync(30000);
    expect(api.tabs.reload).toHaveBeenCalledTimes(scenario === "retry" ? 1 : 0);
    expect(fixture.completions()).toEqual([
      {
        command: "googleFlightsSearchComparisonComplete",
        requestId: "fixture-request",
        ok: true,
        ...(scenario === "cancel" ? { cancelled: true } : {}),
      },
    ]);
    expect(diagnostics.sink).not.toHaveBeenCalled();
    expect(fixture.fetch).not.toHaveBeenCalled();
  },
);

it.each(["revoke", "GPC"] as const)("rechecks %s while a terminal failure is awaiting consent", async (scenario) => {
  const fixture = setupSearchFixture({ terminal: true });
  await saveComparisonDiagnosticsChoice(true);
  const privacy = { globalPrivacyControl: false };
  vi.stubGlobal("navigator", privacy);
  let resolveConsent: (stored: Record<string, unknown>) => void = () => {};
  api.storage.local.get.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveConsent = resolve;
    }),
  );
  const snapshot = { ...local };
  await import("./serviceWorker");
  fixture.start();
  await vi.advanceTimersByTimeAsync(30000);
  expect(fixture.completions()).toHaveLength(1);
  expect(api.storage.local.get).toHaveBeenCalledWith(COMPARISON_DIAGNOSTICS_KEY);
  if (scenario === "revoke") await saveComparisonDiagnosticsChoice(false);
  else privacy.globalPrivacyControl = true;
  resolveConsent(snapshot);
  await vi.advanceTimersByTimeAsync(0);
  expect(diagnostics.sink).not.toHaveBeenCalled();
  expect(fixture.fetch).not.toHaveBeenCalled();
});

it.each(["allow", "unconfigured", "local consent", "decline", "withdraw", "page GPC", "worker GPC"] as const)(
  "gates the Sentry transport for a synthetic failure with %s",
  async (scenario) => {
    diagnostics.useTransport = true;
    const fixture = setupSearchFixture({ terminal: true, pageGpc: scenario === "page GPC" });
    fixture.fetch.mockResolvedValue(new Response());
    const endpoint = "https://sentry.travelwithmoo.com/api/123/envelope/";
    vi.stubGlobal(
      "__MOOFLIGHTS_COMPARISON_SENTRY__",
      scenario === "unconfigured" ? null : { endpoint, publicKey: "synthetic-key" },
    );
    vi.stubGlobal("navigator", { globalPrivacyControl: scenario === "worker GPC" });
    await saveComparisonDiagnosticsChoice(scenario !== "decline", scenario !== "local consent");

    await import("./serviceWorker");
    fixture.start();
    if (scenario === "withdraw") await saveComparisonDiagnosticsChoice(false, true);
    await vi.advanceTimersByTimeAsync(30000);
    expect(fixture.completions()).toEqual([
      {
        command: "googleFlightsSearchComparisonComplete",
        requestId: "fixture-request",
        ok: false,
        error: fixtureError,
      },
    ]);
    if (scenario !== "allow") {
      expect(fixture.fetch).not.toHaveBeenCalled();
      return;
    }

    expect(fixture.fetch).toHaveBeenCalledExactlyOnceWith(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": "Sentry sentry_version=7, sentry_key=synthetic-key",
      },
      body: expect.any(String),
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      signal: expect.any(AbortSignal),
    });
    const request = fixture.fetch.mock.calls[0]?.[1] as RequestInit;
    const envelope = String(request.body)
      .split("\n")
      .map((line) => JSON.parse(line));
    const eventId = envelope[0]?.event_id;
    expect(eventId).toMatch(/^[a-f0-9]{32}$/);
    expect(envelope).toEqual([
      { event_id: eventId },
      { type: "event" },
      {
        event_id: eventId,
        platform: "javascript",
        level: "error",
        environment: "test",
        exception: { values: [{ type: "search_comparison_failed" }] },
        tags: { surface: "google-flights-search", outcome: "terminal_failure" },
      },
    ]);
  },
);
