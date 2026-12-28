import { useEffect, useState } from "react";
import { supportsNativeDataConsent } from "../shared/communityPermissions";
import { comparisonDiagnosticsPermissions } from "../shared/comparisonDiagnosticsPermissions";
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
  const [nativeDataConsent, setNativeDataConsent] = useState<boolean>();

  useEffect(() => {
    if (remote)
      void supportsNativeDataConsent()
        .then(setNativeDataConsent)
        .catch(() => setFailed(true));
  }, [remote]);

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
      if (enabled && remote) {
        if (nativeDataConsent === undefined) return;
        if (!(await chrome.permissions.request(comparisonDiagnosticsPermissions(nativeDataConsent)))) {
          setFailed(true);
          return;
        }
      }
      await saveComparisonDiagnosticsChoice(enabled, remote);
      setChoice(enabled);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  if (remote) {
    return (
      <div className="community-diagnostics">
        <label className="community-toggle">
          <span>
            {t("remoteDiagnosticsAllow")}
            <span className="community-description" id="remote-diagnostics-note">
              {t("remoteDiagnosticsNote")}
            </span>
          </span>
          <input
            type="checkbox"
            aria-label={t("remoteDiagnosticsAllow")}
            aria-describedby="remote-diagnostics-note"
            checked={choice === true}
            disabled={busy || (nativeDataConsent === undefined && choice !== true)}
            onChange={(event) => void save(event.currentTarget.checked)}
          />
        </label>
        {failed ? <p role="status">{t("comparisonDiagnosticsUnavailable")}</p> : null}
      </div>
    );
  }

  return (
    <section>
      <h2 id="comparison-diagnostics-title">{t("comparisonDiagnosticsTitle")}</h2>
      <p className="note" id="comparison-diagnostics-note">
        {t("comparisonDiagnosticsNote")}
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
          {t("comparisonDiagnosticsAllow")}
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
