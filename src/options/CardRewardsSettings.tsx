import { useEffect, useRef, useState } from "react";
import {
  airlineKey,
  type CardRewards,
  DEFAULT_REWARDS,
  displayPointValue,
  pointValue,
  REWARDS_KEY,
  type RewardRule,
  rewardUnit,
  validRewards,
  valueUnit,
  withPresetFees,
} from "../shared/cardRewards";
import carriers from "../shared/data/mileage-carriers.json";
import { PORTAL_HOME_KEY, portalHome } from "../shared/flightCashback";
import { googleFlightsAvailableCountryOptions } from "../shared/googleFlightsCountries";
import { setupText } from "../shared/setupHint";
import type { AppLanguage } from "../shared/types";

import { examples, markets, presetRule } from "./rewardPresets";

function MarketSelect({ currency, choose }: { currency: string; choose: (currency: string) => void }) {
  return (
    <select aria-label="Card market" value={currency} onChange={(e) => choose(e.target.value)}>
      {Object.entries(markets).map(([code, market]) => (
        <option key={code} value={code}>
          {market.name} · {code}
        </option>
      ))}
    </select>
  );
}

function RuleEditor({
  title,
  airline,
  rule,
  change,
  agency = false,
  children,
  initiallyOpen = false,
}: {
  title: string;
  airline?: string;
  rule: RewardRule;
  change: (rule: RewardRule) => void;
  agency?: boolean;
  children?: React.ReactNode;
  initiallyOpen?: boolean;
}) {
  const valuation = rule.valueCurrency ?? "USD";
  const [currency, setCurrency] = useState(markets[rule.currency] ? rule.currency : "USD");
  const market = markets[currency];
  const choices = market.cards.filter((p) => !agency || !p.directOnly);
  const bonus =
    market.bonus && airlineKey(airline ?? "") === airlineKey(market.bonus.airline) ? market.bonus : undefined;
  const active = choices.find(
    (p) =>
      p.name === rule.label &&
      rule.unit === market.unit &&
      rule.currency === currency &&
      rule.spend === market.spend &&
      (p.rate === rule.rate || bonus?.rate === rule.rate),
  );
  const [open, setOpen] = useState(initiallyOpen);
  const [advanced, setCustomize] = useState(
    Boolean(
      rule.feePercent ||
        rule.foreignRate ||
        (!active && (rule.label || rule.currency !== valuation || rule.spend !== 1)),
    ),
  );
  const percent =
    rule.unit === "cash" ? rule.rate : rule.currency === valuation ? (rule.rate * rule.cents) / rule.spend : null;
  function numberInput(field: "rate" | "spend" | "cents" | "feePercent" | "foreignRate", label: string) {
    const optional = (field === "feePercent" && rule.feePercent === undefined) || field === "foreignRate";
    const amount = field === "cents" ? pointValue(rule) : rule[field];
    return (
      <label>
        {label}
        <input
          required={!optional}
          placeholder={field === "foreignRate" ? "Same" : "0"}
          type="number"
          step="any"
          min={field === "spend" ? 0.000001 : 0}
          value={Number.isFinite(amount) ? amount : ""}
          onChange={(event) =>
            change({
              ...rule,
              [field]:
                optional && !event.currentTarget.value
                  ? undefined
                  : event.currentTarget.valueAsNumber * (field === "cents" && valuation === "JPY" ? 100 : 1),
            })
          }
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
                  : ` ${rewardUnit(rule, rule.rate)} / ${Number.isFinite(rule.spend) ? rule.spend : "–"} ${rule.currency}`}{" "}
                · {Number.isFinite(rule.cents) ? displayPointValue(rule) : "–"}/{rule.unit === "miles" ? "mi" : "pt"}
              </>
            )}
            {rule.feePercent ? ` · FX +${rule.feePercent}%` : ""}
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
        <div className="reward-region">
          <span>Preset market</span>
          <MarketSelect
            currency={currency}
            choose={(code) => {
              const next = markets[code];
              const card = next.cards.find((p) => !agency || !p.directOnly);
              if (!card) return;
              const rate =
                next.bonus && airlineKey(airline ?? "") === airlineKey(next.bonus.airline)
                  ? next.bonus.rate
                  : card.rate;
              setCurrency(code);
              change(presetRule(code, card, rate));
            }}
          />
        </div>
        <div className="reward-fields">
          <label>
            Card preset
            <select
              aria-label={currency === "USD" ? "US card preset" : "Card preset"}
              value={active?.name ?? ""}
              onChange={(event) => {
                const preset = choices.find((p) => p.name === event.target.value);
                if (!preset) setCustomize(true);
                change(preset ? presetRule(currency, preset, bonus?.rate ?? preset.rate) : { ...rule, label: "" });
              }}
            >
              <option value="">Custom</option>
              {choices.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Earn as
            <select
              value={rule.unit}
              onChange={(e) => change({ ...rule, unit: e.target.value as RewardRule["unit"], foreignRate: undefined })}
            >
              <option value="points">Points</option>
              <option value="miles">Miles</option>
              <option value="cash">Cash back</option>
            </select>
          </label>
          {numberInput(
            "rate",
            rule.unit === "cash" ? "Cash back %" : advanced ? "Earn" : `Earn per ${rule.spend} ${rule.currency}`,
          )}
          {rule.unit !== "cash" &&
            numberInput("cents", valueUnit(valuation) + (rule.unit === "miles" ? " / mile" : " / pt"))}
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
            {rule.unit !== "cash" && numberInput("spend", "Per spend")}
            <label>
              {rule.unit === "cash" ? "Billing currency" : "Currency"}
              <input
                required
                maxLength={3}
                pattern="[A-Z]{3}"
                value={rule.currency}
                onChange={(e) => change({ ...rule, currency: e.target.value.toUpperCase() })}
              />
            </label>
            {rule.unit !== "cash" && (
              <label>
                Point value in
                <select
                  value={valuation}
                  onChange={(e) =>
                    change({ ...rule, valueCurrency: e.target.value, cents: markets[e.target.value].cents })
                  }
                >
                  {Object.keys(markets).map((code) => (
                    <option key={code}>{code}</option>
                  ))}
                </select>
              </label>
            )}
            {numberInput("feePercent", "FX fee %")}
            {numberInput("foreignRate", rule.unit === "cash" ? "Foreign %" : "Foreign earn")}
          </div>
        )}
        <div className="reward-note">
          {advanced && (
            <div>Foreign rates and fees apply only when you confirm a non-{rule.currency} charge in Details.</div>
          )}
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

export function CardRewardsSettings({ language }: { language: AppLanguage }) {
  const [home, setHome] = useState("auto");
  const [homeStatus, setHomeStatus] = useState<"ready" | "saving" | "error">("ready");
  const [region, setRegion] = useState("USD");
  const samplePrice = region === "JPY" ? 50000 : 500;
  const sampleMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: region, maximumFractionDigits: 0 });
  const [first, setFirst] = useState(false);
  const [saved, setSaved] = useState(DEFAULT_REWARDS);
  const [draft, setDraft] = useState<CardRewards>(DEFAULT_REWARDS);
  const [status, setStatus] = useState<"loading" | "saved" | "editing" | "saving" | "error" | "loadError">("loading");
  useEffect(() => {
    void chrome.storage.local.get([REWARDS_KEY, PORTAL_HOME_KEY]).then(
      (stored) => {
        setFirst(!stored[REWARDS_KEY]);
        const preference = stored[PORTAL_HOME_KEY];
        if (typeof preference === "string" && (preference === "off" || /^[A-Z]{2}$/.test(preference)))
          setHome(preference);
        if (validRewards(stored[REWARDS_KEY])) {
          const loaded = withPresetFees(stored[REWARDS_KEY]);
          setDraft(loaded);
          setSaved(loaded);
        }
        setStatus("saved");
      },
      () => setStatus("loadError"),
    );
  }, []);
  const revision = useRef(0);
  function edit(patch: Partial<CardRewards>) {
    const next = { ...draft, ...patch };
    setDraft(next);
    revision.current++;
    if (!validRewards(next)) {
      setStatus("editing");
      return;
    }
    save(next);
  }
  function save(next: CardRewards) {
    const current = revision.current;
    setStatus("saving");
    void chrome.storage.local.set({ [REWARDS_KEY]: next }).then(
      () => {
        setFirst(false);
        setSaved(next);
        if (current === revision.current) setStatus("saved");
      },
      () => {
        if (current === revision.current) setStatus("error");
      },
    );
  }
  const automatic = portalHome("auto", saved.enabled ? saved.agency.currency : undefined, navigator.language);
  const market = home === "auto" ? automatic : home;
  const valid = validRewards(draft);
  return (
    <section aria-labelledby="reward-heading" className="reward-settings">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (valid && status === "error") save(draft);
        }}
      >
        <fieldset disabled={status === "loading" || status === "loadError"}>
          <div className="reward-heading">
            <h2 id="reward-heading">{setupText(language).title}</h2>
            {(!first || draft.enabled) && (
              <label className="reward-toggle">
                Show on Google Flights
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  onChange={(e) =>
                    edit(
                      e.target.checked
                        ? { enabled: true }
                        : { ...(validRewards(draft) ? draft : saved), enabled: false },
                    )
                  }
                />
              </label>
            )}
          </div>
          {first && !draft.enabled && (
            <div className="reward-region welcome">
              <span>
                Compare direct and agency fares. {sampleMoney.format(samplePrice)} at 2% cash back →{" "}
                {sampleMoney.format(samplePrice * 0.98)}.
              </span>
              <MarketSelect currency={region} choose={setRegion} />
              <button type="button" onClick={() => edit(examples(region))}>
                Set up
              </button>
              <button className="secondary" type="button" onClick={() => save(draft)}>
                Skip
              </button>
            </div>
          )}
          {draft.enabled && (
            <div className="reward-list">
              {first && (
                <div className="reward-note">
                  Example values · Review both rules and set any foreign fees under More options.
                </div>
              )}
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
                    airline={entry.airline.trim()}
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
          {(draft.enabled || (!first && status !== "saved") || status === "error") && (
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
                {status === "error" && (
                  <button type="submit" disabled={!valid}>
                    Retry
                  </button>
                )}
                <span role="status">
                  {status === "loadError"
                    ? "Couldn’t load rewards. Reload to retry."
                    : status === "error"
                      ? "Couldn’t save. Try again."
                      : !valid
                        ? "Not saved. Check rates, currency codes and unique airline names. Returns must be below 100%."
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
      <div className="reward-region portal-home">
        <label htmlFor="portal-home">Cashback portals</label>
        <select
          id="portal-home"
          disabled={status === "loading" || status === "loadError" || homeStatus === "saving"}
          value={home}
          onChange={(event) => {
            const next = event.target.value;
            setHomeStatus("saving");
            void chrome.storage.local.set({ [PORTAL_HOME_KEY]: next }).then(
              () => {
                setHome(next);
                setHomeStatus("ready");
              },
              () => setHomeStatus("error"),
            );
          }}
        >
          <option value="auto">Auto · {automatic || "Manual rates"}</option>
          <option value="off">Off</option>
          {googleFlightsAvailableCountryOptions(language).map(({ code, label }) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
        <span>
          {homeStatus === "error"
            ? "Couldn’t save. Try again."
            : market === "off"
              ? "Hidden on Google Flights"
              : market === "US"
                ? "US offers · Excluded from rankings"
                : "Manual rates only · Excluded from rankings"}
        </span>
      </div>
    </section>
  );
}
