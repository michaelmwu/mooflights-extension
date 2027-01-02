import { googleFlightsAvailableCountryOptions } from "./googleFlightsCountries";
import type { AppLanguage } from "./types";

export function portalCountries(language: AppLanguage) {
  return googleFlightsAvailableCountryOptions(language).map(({ code, label }) => ({ code, label }));
}

export const PORTAL_HOME_KEY = "mooPortalHome";
export function portalHome(value: unknown, agencyCurrency: string | undefined, locale: string) {
  if (value === "off" || (typeof value === "string" && /^[A-Z]{2}$/.test(value))) return value;
  const markets: Record<string, string> = {
    USD: "US",
    JPY: "JP",
    TWD: "TW",
    GBP: "GB",
    CAD: "CA",
    AUD: "AU",
    HKD: "HK",
    SGD: "SG",
  };
  const region = new Intl.Locale(locale).region;
  if (agencyCurrency) return markets[agencyCurrency] ?? (region === "US" ? undefined : region) ?? "";
  return region ?? "";
}
