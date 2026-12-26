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
  children,
  initiallyOpen = false,
}: {
  title: string;
  rule: RewardRule;
  change: (rule: RewardRule) => void;
  agency?: boolean;
  children?: React.ReactNode;
  initiallyOpen?: boolean;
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
  const [open, setOpen] = useState(initiallyOpen);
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
    <details className="reward-rule" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <strong>{title}</strong>
        <span className="reward-description">
          {rule.label || "Custom"}{" "}
          <span>
            ·{" "}
            {rule.unit === "cash" ? (
              "Cash back"
            ) : (
              <>
                {Number.isFinite(rule.rate) ? rule.rate : "–"}
                {rule.spend === 1 && rule.currency === "USD"
                  ? "×"
                  : ` ${rule.unit} / ${Number.isFinite(rule.spend) ? rule.spend : "–"} ${rule.currency}`}{" "}
                · {Number.isFinite(rule.cents) ? rule.cents : "–"}¢/{rule.unit === "miles" ? "mi" : "pt"}
              </>
            )}
          </span>
        </span>
        {percent !== null && Number.isFinite(percent) && percent >= 0 && percent < 100 && (
          <span className="reward-return">{Number(percent.toFixed(3))}% back</span>
        )}
        {percent === null && <span className="reward-return variable">FX rate</span>}
        <span className="reward-edit">{open ? "Close" : "Edit"}</span>
      </summary>
      <div className="reward-editor">
        {children}
        <div className="reward-fields">
          <label>
            US card
            <select
              aria-label="US card preset"
              value={active?.name ?? ""}
              onChange={(event) => {
                const preset = choices.find((p) => p.name === event.target.value);
                if (!preset) setCustomize(true);
                change(
                  preset
                    ? { ...DEFAULT_REWARDS.direct, label: preset.name, rate: preset.rate }
                    : { ...rule, label: "" },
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
            {advanced ? "Less" : "More options"}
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
          {!active && percent !== null && <span>Rates and point values are estimates.</span>}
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
      </div>
    </details>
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
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <fieldset disabled={status === "loading" || status === "saving" || status === "loadError"}>
          <div className="reward-heading">
            <h2 id="reward-heading">Card rewards</h2>
            <label className="reward-toggle">
              Show on Google Flights
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) =>
                  edit(
                    e.target.checked ? { enabled: true } : { ...(validRewards(draft) ? draft : saved), enabled: false },
                  )
                }
              />
            </label>
          </div>
          {draft.enabled && (
            <div className="reward-list">
              <RuleEditor title="Airline direct" rule={draft.direct} change={(direct) => edit({ direct })} />
              <RuleEditor title="Travel agencies" agency rule={draft.agency} change={(agency) => edit({ agency })} />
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
                  edit({
                    overrides: draft.overrides.map((item) => (item === entry ? { ...entry, ...patch } : item)),
                  });
                }
                return (
                  <RuleEditor
                    key={entry.id}
                    title={entry.airline.trim() ? `${entry.airline} direct` : "Airline override"}
                    rule={entry.rule}
                    change={(rule) => update({ rule })}
                    initiallyOpen={!entry.airline}
                  >
                    <div className="airline-rule">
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
                          Remove
                        </button>
                      </div>
                    </div>
                  </RuleEditor>
                );
              })}
            </div>
          )}
          {(draft.enabled || status !== "saved") && (
            <div className="reward-save">
              {draft.enabled && (
                <button
                  className="add-airline"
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
                  + Add airline
                </button>
              )}
              <div className="reward-status">
                {status !== "saved" && (
                  <button type="submit" disabled={!valid}>
                    Save
                  </button>
                )}
                <span role="status">
                  {status === "loadError"
                    ? "Couldn’t load rewards. Reload to retry."
                    : status === "error"
                      ? "Couldn’t save. Try again."
                      : !valid
                        ? "Check rates, currency codes and unique airline names. Returns must be below 100%."
                        : status === "saved"
                          ? "Saved locally"
                          : status === "saving"
                            ? "Saving…"
                            : "Unsaved changes"}
                </span>
              </div>
            </div>
          )}
        </fieldset>
      </form>
    </section>
  );
}
