export type Profile = { handle: string; display_name: string; bio: string; cities: string[]; avatar: string };
export type Trip = {
  origin: string;
  destination: string;
  departure: string;
  returning: string | null;
  cabin: string;
  passengers: number;
  stops: number;
  currency: string;
  price: number;
};
export type Fare = Trip & {
  provider: "Google Flights" | "Skyscanner";
  seller: string;
  market: string;
  seen: string;
  url: string;
};
export type Interest = { destination: string; month: string };
export type Entry = { id: string; owner: string; expires: number } & (
  | { kind: "fare"; data: Fare }
  | { kind: "watch"; data: Trip }
  | { kind: "interest"; data: Interest }
  | { kind: "match"; data: { fare: Fare; watch: string } }
  | { kind: "invite"; data: Record<string, never> }
);
export type Home = {
  profile: Profile;
  connections: { id: string; handle: string; display_name: string; status: string; outgoing: boolean }[];
  entries: Entry[];
};
export async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const result = await chrome.runtime.sendMessage({ command: "social:request", path, method, body });
  if (!result?.ok) throw new Error(result?.error || "Social features are unavailable.");
  return result.value as T;
}
