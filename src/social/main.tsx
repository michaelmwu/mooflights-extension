import { requestMooAccountDataConsent } from "../shared/accountMessages";
import "../shared/firefoxChromeCompat";
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { useMooAccount } from "../shared/useMooAccount";
import { type Fare, type Home, type Interest, type Profile, request, type Trip } from "./api";
import "./main.css";

const pending = new URLSearchParams(location.hash.slice(1));
const site = "https://mooflights.com/social/";
type Run = (action: () => Promise<void>) => void;
function fields(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return new FormData(event.currentTarget);
}
function value(data: FormData, key: string) {
  return String(data.get(key) || "").trim();
}
function Input({
  name,
  label,
  initial = "",
  type = "text",
  required = false,
}: {
  name: string;
  label: string;
  initial?: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input name={name} defaultValue={initial} type={type} required={required} />
    </label>
  );
}
function App() {
  const account = useMooAccount();
  const [stage, setStage] = useState<"start" | "confirm" | "home">("start");
  const [home, setHome] = useState<Home | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  const [selected, setSelected] = useState(pending.get("friend") || "");
  const [interest, setInterest] = useState<Interest | null>(null);
  const [peer, setPeer] = useState<Profile | null>(null);
  const refresh = useCallback(async () => {
    const next = await request<Home>("home");
    setHome(next);
    setStage("home");
    await chrome.runtime.sendMessage({ command: "social:cache" });
  }, []);
  const run: Run = async (action) => {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (account.state?.status !== "signed-in") {
      setHome(null);
      setStage("start");
      return;
    }
    let active = true;
    request<{ joined: boolean }>("membership")
      .then(async (r) => {
        if (!active) return;
        if (r.joined) await refresh();
        else setStage("confirm");
      })
      .catch((e) => {
        if (active) setError(String(e.message));
      });
    return () => {
      active = false;
    };
  }, [account.state, refresh]);
  const mutate = async (path: string, method: string, body?: unknown) => {
    await request(path, method, body);
    setPeer(null);
    await refresh();
  };
  let content: ReactNode;
  if (chrome.extension.inIncognitoContext) content = <p>Open Friends in a regular browser window.</p>;
  else if (!home) {
    content = (
      <section>
        <h2>Try social features</h2>
        <p>
          Share fares with friends and watch prices across Google Flights and Skyscanner. Joining keeps your searches
          private. Automatic activity sharing is off.
        </p>
        {stage === "confirm" ? (
          <form
            onSubmit={(e) => {
              const data = fields(e);
              run(async () => {
                if (!(await requestMooAccountDataConsent(["websiteContent", "searchTerms"])))
                  throw new Error("Allow flight data sharing to join the beta.");
                await request("membership", "POST", {
                  display_name: value(data, "name"),
                  handle: value(data, "handle") || null,
                });
                await refresh();
              });
            }}
          >
            <Input
              name="name"
              label="Display name"
              initial={
                account.state?.status === "signed-in" && !account.state.account.displayName?.includes("@")
                  ? account.state.account.displayName
                  : ""
              }
              required
            />
            <Input name="handle" label="Username (optional)" />
            <button type="submit" disabled={busy}>
              Join beta
            </button>
          </form>
        ) : account.state?.status === "signed-out" ? (
          <button type="button" disabled={!!account.pendingCommand} onClick={() => void account.signIn()}>
            Sign in with Moo Account
          </button>
        ) : null}
      </section>
    );
  } else {
    const friends = home.connections.filter((c) => c.status === "accepted");
    content = (
      <>
        <section>
          <h2>
            {home.profile.avatar} {home.profile.display_name} · @{home.profile.handle}
          </h2>
          <details>
            <summary>Edit profile</summary>
            <form
              onSubmit={(e) => {
                const data = fields(e);
                run(() =>
                  mutate("profile", "PUT", {
                    display_name: value(data, "name"),
                    handle: value(data, "handle"),
                    bio: value(data, "bio"),
                    avatar: value(data, "avatar"),
                    cities: value(data, "cities")
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  }),
                );
              }}
            >
              <Input name="name" label="Display name" initial={home.profile.display_name} required />
              <Input name="handle" label="Username" initial={home.profile.handle} required />
              <label>
                Avatar
                <select name="avatar" defaultValue={home.profile.avatar}>
                  {["", "✈️", "🌏", "🏝️", "🏔️", "🌆"].map((x) => (
                    <option key={x} value={x}>
                      {x || "None"}
                    </option>
                  ))}
                </select>
              </label>
              <Input name="cities" label="Favorite cities (comma-separated)" initial={home.profile.cities.join(", ")} />
              <Input name="bio" label="About" initial={home.profile.bio} />
              <button type="submit">Save profile</button>
            </form>
          </details>
        </section>
        <section>
          <h2>Friends</h2>
          {pending.get("invite") && (
            <button
              type="button"
              onClick={() =>
                run(async () => {
                  await mutate(`invites/${encodeURIComponent(pending.get("invite") || "")}/accept`, "POST");
                  pending.delete("invite");
                  history.replaceState(null, "", location.pathname);
                })
              }
            >
              Accept invitation
            </button>
          )}
          <form
            onSubmit={(e) => {
              const data = fields(e);
              run(async () => {
                const p = await request<Pick<Profile, "handle" | "display_name">>(
                  `lookup/${encodeURIComponent(value(data, "lookup"))}`,
                );
                setSelected(p.handle);
              });
            }}
          >
            <Input name="lookup" label="Find by exact username" required />
            <button type="submit">Find friend</button>
          </form>
          {selected && (
            <button
              type="button"
              onClick={() =>
                run(async () => {
                  await mutate(`friends/${encodeURIComponent(selected)}/request`, "PUT");
                  setSelected("");
                })
              }
            >
              Add @{selected}
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              run(async () => {
                const r = await request<{ token: string }>("invites", "POST");
                setLink(`${site}#invite=${r.token}`);
                await refresh();
              })
            }
          >
            Create invite link
          </button>
          <ul>
            {home.connections.map((c) => (
              <li key={c.handle}>
                {c.display_name} · @{c.handle}{" "}
                {c.status === "accepted" ? (
                  <button
                    type="button"
                    onClick={() => run(async () => setPeer(await request<Profile>(`profile/${c.handle}`)))}
                  >
                    View profile
                  </button>
                ) : c.outgoing ? (
                  "Requested"
                ) : (
                  <button type="button" onClick={() => run(() => mutate(`friends/${c.handle}/accept`, "PUT"))}>
                    Accept
                  </button>
                )}{" "}
                <button type="button" onClick={() => run(() => mutate(`friends/${c.handle}/remove`, "PUT"))}>
                  Remove
                </button>
                <button type="button" onClick={() => run(() => mutate(`friends/${c.handle}/block`, "PUT"))}>
                  Block
                </button>
              </li>
            ))}
          </ul>
          {peer && (
            <p>
              {peer.avatar} {peer.display_name} · {peer.bio} {peer.cities.join(", ")}{" "}
              <button type="button" onClick={() => setPeer(null)}>
                Close
              </button>
            </p>
          )}
        </section>
        <section>
          <h2>Share an interest</h2>
          <form
            key={interest ? JSON.stringify(interest) : "new"}
            onSubmit={(e) => {
              const d = fields(e);
              run(() =>
                mutate("interests", "POST", {
                  destination: value(d, "city"),
                  month: value(d, "month"),
                  audience: d.getAll("audience"),
                }),
              );
            }}
          >
            <Input name="city" label="Destination" initial={interest?.destination} required />
            <Input name="month" label="Travel month" initial={interest?.month} type="month" required />
            {friends.map((f) => (
              <label key={f.handle}>
                <input type="checkbox" name="audience" value={f.id} />
                {f.display_name}
              </label>
            ))}
            <button type="submit">Share interest</button>
          </form>
        </section>
        <ActivitySettings friends={friends} run={run} />
        <FareForm friends={friends} run={run} refresh={refresh} showLink={setLink} key={selected} />
        <section>
          <h2>Activity and watches</h2>
          {!home.entries.length && <p>Your shared interests, fares, and watch matches will appear here.</p>}
          <ul>
            {home.entries.map((e) => (
              <li key={e.id}>
                {e.kind === "interest" ? (
                  <>
                    {e.owner} is thinking about {e.data.destination} in {e.data.month}.{" "}
                    <button type="button" onClick={() => setInterest(e.data)}>
                      Me too
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        document.getElementById("fare")?.scrollIntoView();
                        const el = document.querySelector<HTMLInputElement>(
                          `input[name="recipient"][value="${CSS.escape(friends.find((f) => f.handle === e.owner)?.id || "")}"]`,
                        );
                        if (el) el.checked = true;
                      }}
                    >
                      Send a fare
                    </button>
                  </>
                ) : e.kind === "invite" ? (
                  "Friend invitation"
                ) : e.kind === "watch" ? (
                  <>
                    Watching {e.data.origin} → {e.data.destination} · {e.data.currency} {e.data.price} or less
                  </>
                ) : (
                  <FareText fare={e.kind === "match" ? e.data.fare : e.data} />
                )}
                {e.owner === home.profile.handle && (
                  <button type="button" onClick={() => run(() => mutate(`entries/${e.id}`, "DELETE"))}>
                    Delete
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
        {link && (
          <output aria-live="polite">
            <a href={link}>{link}</a>{" "}
            <button type="button" onClick={() => run(() => navigator.clipboard.writeText(link))}>
              Copy link
            </button>
          </output>
        )}
      </>
    );
  }
  return (
    <main>
      <header>
        <img width="28" height="28" src="../assets/extension-icons/icon-32.png" alt="" />
        <h1>MooFlights Friends</h1>
      </header>
      {(error || account.error) && <p role="alert">{error || account.error?.message}</p>}
      {content}
    </main>
  );
}

function FareText({ fare }: { fare: Fare }) {
  return (
    <>
      <a href={fare.url.startsWith("https://") ? fare.url : undefined} target="_blank" rel="noreferrer">
        {fare.origin} → {fare.destination}
      </a>{" "}
      · {fare.departure} {fare.returning && `– ${fare.returning}`} · {fare.currency} {fare.price} · {fare.seller} ·{" "}
      {fare.market} · {fare.cabin} · {fare.passengers} passenger(s) · {fare.stops} stop(s) · {fare.provider} · seen{" "}
      {new Date(fare.seen).toLocaleString()}
    </>
  );
}

function ActivitySettings({ friends, run }: { friends: Home["connections"]; run: Run }) {
  const [state, setState] = useState<{
    audience: string[];
    paused: boolean;
    never: string[];
    pending: string[];
  } | null>(null);
  const reload = useCallback(async () => setState(await chrome.runtime.sendMessage({ command: "social:prefs" })), []);
  useEffect(() => {
    void reload();
  }, [reload]);
  if (!state) return null;
  return (
    <details>
      <summary>Automatic activity sharing · {state.paused ? "Off" : "On"}</summary>
      <p>
        After repeated searches, selected friends may see “Thinking about Tokyo in May.” You have 30 minutes to undo
        before sharing.
      </p>
      <form
        key={JSON.stringify(state)}
        onSubmit={(e) => {
          const d = fields(e);
          run(async () => {
            if (d.has("on") && !d.getAll("people").length)
              throw new Error("Choose at least one friend for automatic sharing.");
            await chrome.runtime.sendMessage({
              command: "social:prefs",
              settings: {
                audience: d.getAll("people"),
                paused: !d.has("on"),
                never: value(d, "never")
                  .toLowerCase()
                  .split(",")
                  .map((x) => x.trim())
                  .filter(Boolean),
              },
            });
            await reload();
          });
        }}
      >
        <label>
          <input type="checkbox" name="on" defaultChecked={!state.paused} />
          Enable automatic sharing
        </label>
        {friends.map((f) => (
          <label key={f.handle}>
            <input type="checkbox" name="people" value={f.id} defaultChecked={state.audience.includes(f.id)} />
            {f.display_name}
          </label>
        ))}
        <Input name="never" label="Never share these cities (comma-separated)" initial={state.never.join(", ")} />
        <button type="submit">Save sharing settings</button>
      </form>
      {state.pending.map((key) => (
        <button
          type="button"
          key={key}
          onClick={() =>
            run(async () => {
              await chrome.runtime.sendMessage({ command: "social:undo", key });
              await reload();
            })
          }
        >
          Undo {key}
        </button>
      ))}
    </details>
  );
}

function FareForm({
  friends,
  run,
  refresh,
  showLink,
}: {
  friends: Home["connections"];
  run: Run;
  refresh: () => Promise<void>;
  showLink: (s: string) => void;
}) {
  const [preview, setPreview] = useState<{ fare: Fare; audience: FormDataEntryValue[]; public_link: boolean } | null>(
    null,
  );
  const [seed, setSeed] = useState<Partial<Fare>>({});
  useEffect(() => {
    void chrome.runtime.sendMessage({ command: "social:seed" }).then((r) => {
      if (r) setSeed(r);
    });
  }, []);
  return (
    <section id="fare">
      <h2>Watch a trip or share a fare</h2>
      <form
        key={JSON.stringify(seed)}
        onSubmit={(e) => {
          const d = fields(e);
          const trip: Trip = {
            origin: value(d, "origin").toUpperCase(),
            destination: value(d, "destination").toUpperCase(),
            departure: value(d, "departure"),
            returning: value(d, "returning") || null,
            cabin: value(d, "cabin"),
            stops: Number(d.get("stops")),
            passengers: Number(d.get("passengers")),
            price: Number(d.get("price")),
            currency: value(d, "currency").toUpperCase(),
          };
          if ((e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "watch") {
            run(async () => {
              await request("watches", "POST", trip);
              await refresh();
            });
            return;
          }
          const fare: Fare = {
            ...trip,
            provider: value(d, "provider") as Fare["provider"],
            url: value(d, "url"),
            market: value(d, "market"),
            seller: value(d, "seller"),
            seen: seed.seen || new Date().toISOString(),
          };
          setPreview({ fare, audience: d.getAll("recipient"), public_link: d.has("link") });
        }}
      >
        <Input label="From (airport or metro code)" name="origin" initial={seed.origin} required />
        <Input label="To (airport or metro code)" name="destination" initial={seed.destination} required />
        <Input label="Depart" name="departure" type="date" initial={seed.departure} required />
        <Input label="Return (optional)" name="returning" type="date" initial={seed.returning || ""} />
        <label>
          Cabin
          <select name="cabin" defaultValue={seed.cabin}>
            {["economy", "premium economy", "business", "first"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <Input label="Passengers" name="passengers" type="number" initial={String(seed.passengers || 1)} required />
        <Input label="Maximum stops" name="stops" type="number" initial={String(seed.stops || 0)} required />
        <Input label="Currency" name="currency" initial={seed.currency || "USD"} required />
        <Input label="Fare or watch threshold" name="price" initial={String(seed.price || "")} required />
        <button type="submit" value="watch">
          Watch this trip
        </button>
        <p>Matches appear here when a qualifying fare is seen on Google Flights or Skyscanner.</p>
        <label>
          Source
          <select name="provider" defaultValue={seed.provider}>
            {["Google Flights", "Skyscanner"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <Input label="Seller" name="seller" initial={seed.seller} />
        <Input label="Market (country code)" name="market" initial={seed.market} />
        <Input label="Flight link" name="url" initial={seed.url} />
        {friends.map((f) => (
          <label key={f.handle}>
            <input type="checkbox" name="recipient" value={f.id} />
            {f.display_name}
          </label>
        ))}
        <label>
          <input type="checkbox" name="link" />
          Create an unlisted link for anyone who has it (7 days)
        </label>
        <button type="submit" value="share">
          Preview fare
        </button>
      </form>
      {preview && (
        <section>
          <h2>Share this fare?</h2>
          <FareText fare={preview.fare} />
          <p>{preview.fare.url}</p>
          <p>
            {preview.public_link ? "Anyone with the link. " : ""}
            {friends
              .filter((f) => preview.audience.includes(f.id))
              .map((f) => f.display_name)
              .join(", ")}
          </p>
          <button
            type="button"
            onClick={() =>
              run(async () => {
                const r = await request<{ token: string | null }>("fares", "POST", preview);
                if (r.token) showLink(`${site}#fare=${r.token}`);
                setPreview(null);
                await refresh();
              })
            }
          >
            Confirm share
          </button>
          <button type="button" onClick={() => setPreview(null)}>
            Cancel
          </button>
        </section>
      )}
    </section>
  );
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
