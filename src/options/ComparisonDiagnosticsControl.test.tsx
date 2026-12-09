import { act } from "react";
import { createRoot } from "react-dom/client";
import { vi } from "vitest";
import { COMPARISON_DIAGNOSTICS_KEY, loadComparisonDiagnosticsChoice } from "../shared/comparisonDiagnosticsSettings";
import { createTranslator } from "../shared/i18n";
import { ComparisonDiagnosticsControl } from "./ComparisonDiagnosticsControl";

it("lets a fresh profile decline, accept, and withdraw with the same local control", async () => {
  const state: Record<string, unknown> = { muTravelSettings: { communityHistory: { enabled: true } } };
  const fetch = vi.fn();
  const set = vi.fn(async (values: Record<string, unknown>) => {
    Object.assign(state, values);
  });
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("chrome", {
    storage: {
      local: { get: async (key: string) => ({ [key]: state[key] }), set },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<ComparisonDiagnosticsControl t={createTranslator("en")} />));
    const [allow, off] = container.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(allow.checked).toBe(false);
    expect(off.checked).toBe(false);
    expect(await loadComparisonDiagnosticsChoice()).toBeUndefined();
    expect(set).not.toHaveBeenCalled();
    expect(allow.labels?.[0].textContent).toBe("Allow local diagnostics");
    expect(off.labels?.[0].textContent).toBe("Turn diagnostics off");

    await act(async () => off.click());
    expect(off.checked).toBe(true);
    expect(await loadComparisonDiagnosticsChoice()).toBe(false);

    await act(async () => allow.click());
    expect(allow.checked).toBe(true);
    expect(await loadComparisonDiagnosticsChoice()).toBe(true);

    await act(async () => off.click());
    expect(off.checked).toBe(true);
    expect(await loadComparisonDiagnosticsChoice()).toBe(false);
    expect(set.mock.calls.map(([values]) => Object.keys(values))).toEqual(
      Array.from({ length: 3 }, () => [COMPARISON_DIAGNOSTICS_KEY]),
    );
    expect(state.muTravelSettings).toEqual({ communityHistory: { enabled: true } });
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});
