import { useEffect, useState } from "react";
import {
  COMPARISON_DIAGNOSTICS_KEY,
  comparisonDiagnosticsChoice,
  loadComparisonDiagnosticsChoice,
  saveComparisonDiagnosticsChoice,
} from "../shared/comparisonDiagnosticsSettings";
import type { TranslationKey } from "../shared/i18n";

export function ComparisonDiagnosticsControl({
  t,
  remote = false,
}: {
  t: (key: TranslationKey) => string;
  remote?: boolean;
}) {
  const [choice, setChoice] = useState<boolean>();
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let changed = false;
    function sync(changes: Record<string, chrome.storage.StorageChange>, area: string) {
      if (area !== "local" || !(COMPARISON_DIAGNOSTICS_KEY in changes)) return;
      changed = true;
      setChoice(comparisonDiagnosticsChoice(changes[COMPARISON_DIAGNOSTICS_KEY].newValue, remote));
    }
    chrome.storage.onChanged.addListener(sync);
    void loadComparisonDiagnosticsChoice(remote)
      .then((stored) => {
        if (active && !changed) setChoice(stored);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(sync);
    };
  }, [remote]);

  async function save(enabled: boolean) {
    setBusy(true);
    setFailed(false);
    try {
      await saveComparisonDiagnosticsChoice(enabled, remote);
      setChoice(enabled);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2 id="comparison-diagnostics-title">{t(remote ? "remoteDiagnosticsTitle" : "comparisonDiagnosticsTitle")}</h2>
      <p className="note" id="comparison-diagnostics-note">
        {t(remote ? "remoteDiagnosticsNote" : "comparisonDiagnosticsNote")}
      </p>
      <fieldset aria-labelledby="comparison-diagnostics-title" aria-describedby="comparison-diagnostics-note">
        <label className="check">
          <input
            type="radio"
            name="comparison-diagnostics"
            checked={choice === true}
            disabled={busy}
            onChange={() => void save(true)}
          />
          {t(remote ? "remoteDiagnosticsAllow" : "comparisonDiagnosticsAllow")}
        </label>
        <label className="check">
          <input
            type="radio"
            name="comparison-diagnostics"
            checked={choice === false}
            disabled={busy}
            onChange={() => void save(false)}
          />
          {t("comparisonDiagnosticsOff")}
        </label>
      </fieldset>
      {failed ? <p role="status">{t("comparisonDiagnosticsUnavailable")}</p> : null}
    </section>
  );
}
