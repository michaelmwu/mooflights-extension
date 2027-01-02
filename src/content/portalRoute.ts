import { airportCountry } from "../shared/airports";
import type { FlightRate } from "../shared/flightCashback";
import { type GoogleFlightsFlightSegment, parseGoogleFlightsMatrixSearch } from "../shared/googleFlightsBooking";

// A mixed itinerary may be priced as separate tickets. Keep both rules visible.
export function routeScope(segments: GoogleFlightsFlightSegment[]) {
  const kinds = new Set<string>();
  for (const leg of segments) {
    const from = airportCountry(leg.origin);
    const to = airportCountry(leg.destination);
    if (!leg.flightNumber || !from || !to) return;
    kinds.add(from === "CN" && to === "CN" ? "china-domestic" : "except-china-domestic");
  }
  return kinds.size === 1 ? [...kinds][0] : undefined;
}
export function routeOffers(rates: FlightRate[], url: string) {
  const segments = parseGoogleFlightsMatrixSearch(url)?.slices.flatMap((slice) => slice.segments) ?? [];
  const scope = routeScope(segments);
  const matches = rates.filter(
    (r) => !scope || !["china-domestic", "except-china-domestic"].includes(r.scope) || r.scope === scope,
  );
  const single = matches.length === 1 ? matches[0] : undefined;
  return {
    matches,
    selected:
      single && single.unit === "percent" && (single.scope === scope || single.scope === "standard")
        ? single
        : undefined,
  };
}
