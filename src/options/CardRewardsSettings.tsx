import { useEffect, useState } from "react";
import { type CardRewards, DEFAULT_REWARDS, REWARDS_KEY, type RewardRule, validRewards } from "../shared/cardRewards";

import carriers from "../shared/data/mileage-carriers.json";

const presets = [
  {
    name: "Amex Platinum",
    program: "Membership Rewards",
    rate: 5,
    directOnly: true,
    terms: "Book directly with airlines, up to $500,000 in eligible airfare per calendar year.",
    url: "https://www.americanexpress.com/us/credit-cards/card/platinum/",
  },
  {
    name: "Chase Sapphire Reserve",
    program: "Ultimate Rewards",
    rate: 4,
    directOnly: true,
    terms: "Flights booked directly. Purchases covered by the annual travel credit are excluded.",
    url: "https://creditcards.chase.com/rewards-credit-cards/sapphire/reserve",
  },
  {
    name: "Chase Ink Business Preferred",
    program: "Ultimate Rewards",
    rate: 3,
    directOnly: false,
    terms: "Eligible travel, within $150,000 of combined bonus spending per account anniversary year.",
    url: "https://creditcards.chase.com/business-credit-cards/ink/business-preferred",
  },
  {
    name: "Citi Strata Premier",
    program: "ThankYou",
    rate: 3,
    directOnly: false,
    terms: "Air travel only. An agency charge may not qualify. Check who processes the payment.",
    url: "https://www.citi.com/credit-cards/citi-strata-premier-credit-card",
  },
];

function RuleEditor({
  title,
  rule,
  change,
  agency = false,
}: {
  title: string;
  rule: RewardRule;
  change: (rule: RewardRule) => void;
  agency?: boolean;
}) {
  const choices = presets.filter((p) => !agency || !p.directOnly);
  const active = choices.find(
    (p) =>
      p.name === rule.label &&
      rule.unit === "points" &&
      rule.currency === "USD" &&
      rule.spend === 1 &&
      rule.rate === p.rate,
  );
  const [advanced, setCustomize] = useState(
    rule.currency !== "USD" || rule.spend !== 1 || Boolean(rule.label && !active),
  );
  const percent =
    rule.unit === "cash" ? rule.rate : rule.currency === "USD" ? (rule.rate * rule.cents) / rule.spend : null;
  function numberInput(field: "rate" | "spend" | "cents", label: string) {
    return (
      <label>
        {label}
        <input
          required
          type="number"
          step="any"
          min={field === "spend" ? 0.000001 : 0}
          value={Number.isFinite(rule[field]) ? rule[field] : ""}
          onChange={(event) => change({ ...rule, [field]: event.currentTarget.valueAsNumber })}
        />
      </label>
    );
  }
  return (
    <fieldset className="reward-rule">
      <legend>{title}</legend>
      <div className="reward-fields">
        <label>
          US card preset
          <select
            value={active?.name ?? ""}
            onChange={(event) => {
              const preset = choices.find((p) => p.name === event.target.value);
              if (!preset) setCustomize(true);
              change(
                preset ? { ...DEFAULT_REWARDS.direct, label: preset.name, rate: preset.rate } : { ...rule, label: "" },
              );
            }}
          >
            <option value="">Custom</option>
            {choices.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name} · {p.rate}×
              </option>
            ))}
          </select>
        </label>
        <label>
          Earn as
          <select value={rule.unit} onChange={(e) => change({ ...rule, unit: e.target.value as RewardRule["unit"] })}>
            <option value="points">Points</option>
            <option value="miles">Miles</option>
            <option value="cash">Cash back</option>
          </select>
        </label>
        {numberInput(
          "rate",
          rule.unit === "cash" ? "Cash back %" : advanced ? "Earn" : `Earn per ${rule.spend} ${rule.currency}`,
        )}
        {rule.unit !== "cash" && numberInput("cents", rule.unit === "miles" ? "US ¢ / mile" : "US ¢ / pt")}
        <button className="secondary" type="button" aria-expanded={advanced} onClick={() => setCustomize(!advanced)}>
          {advanced ? "Fewer fields" : "Customize"}
        </button>
      </div>
      {advanced && (
        <div className="reward-fields advanced">
          <label>
            Label (optional)
            <input
              maxLength={60}
              value={rule.label}
              placeholder="My card"
              onChange={(e) => change({ ...rule, label: e.target.value })}
            />
          </label>
          {rule.unit !== "cash" && (
            <>
              {numberInput("spend", "Per spend")}
              <label>
                Currency
                <input
                  required
                  maxLength={3}
                  pattern="[A-Z]{3}"
                  value={rule.currency}
                  onChange={(e) => change({ ...rule, currency: e.target.value.toUpperCase() })}
                />
              </label>
            </>
          )}
        </div>
      )}
      <div className="reward-note">
        {percent !== null && Number.isFinite(percent) && percent >= 0 && percent < 100 && (
          <strong>{Number(percent.toFixed(3))}% back</strong>
        )}
        {active && (
          <span>
            {active.program} · {active.terms}{" "}
            <a href={active.url} target="_blank" rel="noreferrer">
              Issuer terms
            </a>
          </span>
        )}
        {percent === null && Number.isFinite(rule.rate) && Number.isFinite(rule.spend) && (
          <span>
            {rule.rate} {rule.unit} per {rule.spend} {rule.currency} · estimated using USD exchange rates
          </span>
        )}
      </div>
    </fieldset>
  );
}

export function CardRewardsSettings() {
  const [saved, setSaved] = useState(DEFAULT_REWARDS);
  const [draft, setDraft] = useState<CardRewards>(DEFAULT_REWARDS);
  const [status, setStatus] = useState<"loading" | "saved" | "editing" | "saving" | "error" | "loadError">("loading");
  useEffect(() => {
    void chrome.storage.local.get(REWARDS_KEY).then(
      (stored) => {
        if (validRewards(stored[REWARDS_KEY])) {
          setDraft(stored[REWARDS_KEY]);
          setSaved(stored[REWARDS_KEY]);
        }
        setStatus("saved");
      },
      () => setStatus("loadError"),
    );
  }, []);
  function edit(patch: Partial<CardRewards>) {
    setDraft({ ...draft, ...patch });
    setStatus("editing");
  }
  async function save() {
    if (!validRewards(draft)) return;
    setStatus("saving");
    try {
      await chrome.storage.local.set({ [REWARDS_KEY]: draft });
      setSaved(draft);
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }
  const valid = validRewards(draft);
  return (
    <section aria-labelledby="reward-heading" className="reward-settings">
      <h2 id="reward-heading">Credit card rewards</h2>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <fieldset disabled={status === "loading" || status === "saving" || status === "loadError"}>
          <label className="check">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) =>
                edit(
                  e.target.checked ? { enabled: true } : { ...(validRewards(draft) ? draft : saved), enabled: false },
                )
              }
            />
            Show estimated costs after rewards on Google Flights
          </label>
          {draft.enabled && (
            <>
              <p>
                Choose a US preset or enter your own rates. The starting value of 1.5¢ per point is an example.
                Customize the label, spending amount and currency for each rule.
              </p>
              <RuleEditor title="Airline direct" rule={draft.direct} change={(direct) => edit({ direct })} />
              <RuleEditor
                title="Online travel agency"
                agency
                rule={draft.agency}
                change={(agency) => edit({ agency })}
              />
              <datalist id="airline-names">
                <option value="ANA" />
                {Object.entries(carriers).map(([code, name]) => (
                  <option key={code} value={name}>
                    {code}
                  </option>
                ))}
              </datalist>
              {draft.overrides.map((entry) => {
                function update(patch: Partial<typeof entry>) {
                  edit({ overrides: draft.overrides.map((item) => (item === entry ? { ...entry, ...patch } : item)) });
                }
                return (
                  <div className="airline-rule" key={entry.id}>
                    <div>
                      <label>
                        Direct airline name
                        <input
                          required
                          value={entry.airline}
                          maxLength={80}
                          list="airline-names"
                          placeholder="ANA"
                          onChange={(e) => update({ airline: e.target.value })}
                        />
                      </label>
                      <button
                        className="secondary"
                        type="button"
                        onClick={() => edit({ overrides: draft.overrides.filter((item) => item !== entry) })}
                      >
                        Remove override
                      </button>
                    </div>
                    <small>Match the seller name shown on Google Flights. ANA also matches All Nippon Airways.</small>
                    <RuleEditor title="Direct booking override" rule={entry.rule} change={(rule) => update({ rule })} />
                  </div>
                );
              })}
              <button
                className="secondary"
                type="button"
                onClick={() =>
                  edit({
                    overrides: [
                      ...draft.overrides,
                      { id: crypto.randomUUID(), airline: "", rule: { ...draft.direct, label: "" } },
                    ],
                  })
                }
              >
                + Add airline override
              </button>
            </>
          )}
          {(draft.enabled || status !== "saved") && (
            <div className="reward-save">
              <button type="submit" disabled={!valid || status === "saved"}>
                Save rewards
              </button>
              <span role="status">
                {status === "loadError"
                  ? "Couldn’t load rewards. Reload to retry."
                  : status === "error"
                    ? "Couldn’t save. Try again."
                    : !valid
                      ? "Check rates, currency codes and unique airline names. Returns must be below 100%."
                      : status === "saved"
                        ? "Saved on this device"
                        : status === "saving"
                          ? "Saving…"
                          : "Unsaved changes"}
              </span>
            </div>
          )}
        </fieldset>
      </form>
    </section>
  );
}
