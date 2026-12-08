import type { Fare, Trip } from "./api";

export type Settings = { audience: string[]; paused: boolean; never: string[] };
export type Candidate = {
  days: number[];
  seen: string[];
  due: number | null;
  audience: string[];
  publishedUntil: number;
};
export function eligible(watch: Trip, fare: Fare) {
  return (
    watch.origin === fare.origin &&
    watch.destination === fare.destination &&
    watch.departure === fare.departure &&
    watch.returning === fare.returning &&
    watch.cabin === fare.cabin &&
    watch.passengers === fare.passengers &&
    watch.currency === fare.currency &&
    fare.stops <= watch.stops &&
    fare.price <= watch.price
  );
}
export function consider(
  previous: Candidate | undefined,
  signature: string,
  settings: Settings,
  now: number,
): Candidate {
  const candidate = previous ?? { days: [], seen: [], due: null, audience: [], publishedUntil: 0 };
  if (settings.paused || !settings.audience.length || candidate.due !== null || candidate.publishedUntil > now)
    return candidate;
  const valid = candidate.days
    .map((time, i) => ({ time, id: candidate.seen[i] }))
    .filter((x) => x.time >= now - 86400000);
  if (valid.some((x) => x.id === signature)) return candidate;
  valid.push({ time: now, id: signature });
  const next = { ...candidate, days: valid.map((x) => x.time), seen: valid.map((x) => x.id), audience: [] as string[] };
  if (valid.length >= 3 && now - valid[0].time >= 600000) {
    next.due = now + 1800000;
    next.audience = [...settings.audience];
  }
  return next;
}
