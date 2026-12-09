import type { Home } from "../../src/social/api";
import { installSocialWorker } from "../../src/social/worker";

export function setup(home: Home) {
  type Message = { command: string; [key: string]: unknown };
  type Sender = { url: string; frameId: number; tab: { incognito: boolean } };
  let listener: (message: Message, sender: Sender, reply: (value: unknown) => void) => boolean;
  let tick: (alarm: { name: string }) => void;
  const writes: { path: string; body: unknown }[] = [];
  let clock = Date.now();
  Date.now = () => clock;
  const localUrl = "chrome-extension://fixture/social/index.html";
  Object.defineProperty(window, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "fixture",
        getURL: () => localUrl,
        onMessage: {
          addListener: (fn: typeof listener) => {
            listener = fn;
          },
        },
      },
      alarms: {
        create: async () => {},
        onAlarm: {
          addListener: (fn: typeof tick) => {
            tick = fn;
          },
        },
      },
    },
  });
  installSocialWorker({
    socialIdentity: async () => "fixture-user",
    requestSocial: async (path, method, body) => {
      if (method === "GET") return home;
      writes.push({ path, body });
      return {};
    },
  });
  return {
    writes,
    advance: (ms: number) => {
      clock += ms;
    },
    flush: () => tick({ name: "mooSocialDue" }),
    send: (message: Message, url = localUrl, incognito = false) =>
      new Promise((resolve) => {
        if (!listener(message, { url, frameId: 0, tab: { incognito } }, resolve)) resolve(null);
      }),
  };
}
