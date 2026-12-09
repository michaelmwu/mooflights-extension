import type { MooAccountAuthController } from "../background/accountAuth";
import { createSerialQueue } from "../background/serialQueue";
import { isTrustedMooAccountSender } from "../shared/accountMessages";
import { isCountryComparisonPageUrl } from "../shared/countryComparison";
import airportData from "../shared/data/airports.json";
import { skyscannerCityName } from "../shared/providerPlaceMappings";
import { type Candidate, consider, eligible, type Settings } from "./activity";
import type { Fare, Home } from "./api";
import { privateState } from "./privateState";

type Local = { key: string; home: Home; settings: Settings; candidates: Record<string, Candidate>; alerts: string[] };

const alarm = "mooSocialDue";
const enqueue = createSerialQueue();
const defaultSettings = (): Settings => ({ paused: true, audience: [], never: [] });
export function installSocialWorker(auth: Pick<MooAccountAuthController, "socialIdentity" | "requestSocial">) {
  const read = async (): Promise<Local | null> => {
    const value = (await privateState.read()) as Local | undefined;
    if (!value) return null;
    if (value.key !== (await auth.socialIdentity())) {
      await privateState.clear();
      return null;
    }
    return value;
  };
  const save = async (local: Local) => {
    if (local.key === (await auth.socialIdentity())) await privateState.write(local);
  };
  async function flush(local: Local) {
    const now = Date.now();
    for (const [key, item] of Object.entries(local.candidates)) {
      if (!item.due || item.due > now) continue;
      const [destination, month] = key.split(":");
      const audience = item.audience.filter((a) => local.settings.audience.includes(a));
      if (!local.settings.paused && !local.settings.never.includes(destination.toLowerCase()) && audience.length) {
        await auth.requestSocial("interests", "POST", { destination, month, audience }, local.key);
      }
      delete local.candidates[key];
      local.candidates[key] = { days: [], seen: [], due: null, audience: [], publishedUntil: now + 14 * 86400000 };
    }
    await save(local);
  }
  chrome.alarms.onAlarm.addListener((a) => {
    if (a.name === alarm)
      void enqueue(async () => {
        const local = await read();
        if (local) await flush(local);
      }).catch(() => undefined);
  });
  chrome.runtime.onMessage.addListener((m, sender, reply) => {
    if (
      !m?.command ||
      ![
        "social:cache",
        "social:prefs",
        "social:undo",
        "social:observe",
        "social:seed",
        "social:editor",
        "social:available",
      ].includes(m.command) ||
      sender.tab?.incognito
    )
      return false;
    const trusted = isTrustedMooAccountSender(sender, chrome.runtime.id, chrome.runtime.getURL("/"));
    if (
      !trusted &&
      (!["social:observe", "social:editor", "social:available"].includes(m.command) ||
        sender.frameId !== 0 ||
        !sender.url ||
        !isCountryComparisonPageUrl(sender.url) ||
        sender.url.includes("mooFlightsComparisonWorker"))
    )
      return false;
    void enqueue(async () => {
      const local = await read();
      if (m.command === "social:cache" && trusted) {
        const key = await auth.socialIdentity();
        if (!key) return null;
        const home = (await auth.requestSocial("home", "GET", undefined, key)) as Home;
        const prior = local?.key === key ? local : null;
        const next: Local = prior
          ? { ...prior, home }
          : { key, home, settings: defaultSettings(), candidates: {}, alerts: [] };
        await save(next);
        await chrome.alarms.create(alarm, { periodInMinutes: 5 });
        return true;
      }
      if (m.command === "social:editor") {
        // Attach the draft to this extension tab only. It also survives the sign-in handoff.
        const id = crypto.randomUUID();
        await chrome.storage.session.set({ [`socialDraft:${id}`]: { seed: m.seed, expires: Date.now() + 600000 } });
        await chrome.tabs.create({ url: `${chrome.runtime.getURL("social/index.html")}#draft=${id}` });
        return true;
      }
      if (m.command === "social:seed" && trusted && sender.url) {
        const id = new URLSearchParams(new URL(sender.url).hash.slice(1)).get("draft");
        if (!id || !/^[-0-9a-f]{36}$/.test(id)) return null;
        const key = `socialDraft:${id}`;
        const draft = (await chrome.storage.session.get(key))[key] as { expires: number; seed: unknown } | undefined;
        await chrome.storage.session.remove(key);
        return draft && draft.expires > Date.now() ? draft.seed : null;
      }
      if (!local) return null;
      if (m.command === "social:available") return true;
      if (m.command === "social:prefs" && trusted) {
        if (m.settings) {
          const peers = new Set(local.home.connections.filter((c) => c.status === "accepted").map((c) => c.id));
          const next = m.settings as Settings;
          local.settings = {
            paused: !!next.paused,
            audience: next.audience.filter((x) => peers.has(x)),
            never: next.never,
          };
          local.candidates = {};
          await save(local);
        }
        return {
          ...local.settings,
          pending: Object.keys(local.candidates).filter((k) => local.candidates[k].due !== null),
        };
      }
      if (m.command === "social:undo" && trusted) {
        delete local.candidates[m.key];
        await save(local);
        return true;
      }
      if (m.command === "social:observe" && sender.url) {
        const { destination, month, signature, deliberate } = m;
        if (
          typeof destination !== "string" ||
          !/^[A-Z]{3,4}$/.test(destination) ||
          !/^20\d\d-(0[1-9]|1[012])$/.test(month)
        )
          return null;
        const airports: Record<string, (string | number)[]> = airportData.airports;
        const city =
          skyscannerCityName(destination) ||
          String(airports[destination]?.[1] || "")
            .split("(")[0]
            .trim();
        const key = `${city}:${month}`;
        if (city && deliberate && !local.settings.paused && !local.settings.never.includes(city.toLowerCase())) {
          local.candidates[key] = consider(local.candidates[key], signature, local.settings, Date.now());
        }
        for (const fare of (m.fares || []) as Fare[]) {
          if (fare.url !== sender.url) continue;
          for (const e of local.home.entries) {
            if (e.kind !== "watch" || e.expires * 1000 <= Date.now() || !eligible(e.data, fare)) continue;
            const id = JSON.stringify([e.id, fare.provider, fare.market, fare.seller, fare.price, fare.stops]);
            if (local.alerts.includes(id)) continue;
            await auth.requestSocial(`watches/${e.id}/matches`, "POST", fare, local.key);
            local.alerts = local.alerts.slice(-99).concat(id);
          }
        }
        await save(local);
        const overlap = local.home.entries.find(
          (e) =>
            e.kind === "interest" &&
            e.owner !== local.home.profile.handle &&
            e.data.destination.toLowerCase() === city.toLowerCase() &&
            e.data.month === month &&
            e.expires * 1000 > Date.now(),
        );
        if (!overlap) return null;
        // Refresh authorization before exposing a friend's current interest to the UI.
        const fresh = (await auth.requestSocial("home", "GET", undefined, local.key)) as Home;
        local.home = fresh;
        await save(local);
        return fresh.entries.some((e) => e.id === overlap.id) ? overlap.owner : null;
      }
      return null;
    }).then(reply, () => reply(null));
    return true;
  });
}
