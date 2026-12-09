import type { CountryResult, SearchCountryResult } from "../shared/countryComparison";
import { parseGoogleFlightsMatrixSearch } from "../shared/googleFlightsBooking";
import { googleFlightsPlaceToSkyscannerCode } from "../shared/providerPlaceMappings";
import { parseSkyscannerMatrixSearch } from "../shared/skyscannerBooking";
import type { Fare } from "./api";

type Field = { tag: number; value: number | Uint8Array };
function fields(bytes: Uint8Array): Field[] {
  let i = 0;
  function number() {
    let result = 0;
    for (let shift = 0; i < bytes.length && shift <= 63; shift += 7) {
      const b = bytes[i++];
      result += (b & 127) * 2 ** shift;
      if (b < 128) return result;
    }
    throw Error();
  }
  const result: Field[] = [];
  while (i < bytes.length) {
    const id = number(),
      wire = id % 8,
      tag = Math.floor(id / 8);
    if (wire === 0) result.push({ tag, value: number() });
    else if (wire === 2) {
      const size = number();
      if (size > bytes.length - i) throw Error();
      result.push({ tag, value: bytes.slice(i, i + size) });
      i += size;
    } else if (wire === 1 || wire === 5) i += wire === 1 ? 8 : 4;
    else throw Error();
  }
  return result;
}
function strings(row: Field[], tag: number) {
  return row.flatMap((x) => (x.tag === tag && x.value instanceof Uint8Array ? [x.value] : []));
}
const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
function googleTrip(url: URL) {
  const bytes = Uint8Array.from(atob((url.searchParams.get("tfs") || "").replace(/-/g, "+").replace(/_/g, "/")), (c) =>
    c.charCodeAt(0),
  );
  const root = fields(bytes);
  const slices = strings(root, 3).map((raw) => {
    const row = fields(raw);
    function place(tag: number) {
      const items = strings(row, tag);
      if (items.length !== 1) return "";
      const bytes = strings(fields(items[0]), 2)[0];
      if (!bytes) return "";
      const raw = decode(bytes);
      const mapped = googleFlightsPlaceToSkyscannerCode(raw);
      return mapped?.airportFallback ? "" : mapped?.code || raw;
    }
    return {
      origin: place(13),
      destination: place(14),
      date: decode(strings(row, 2)[0]),
      segments: strings(row, 4).length,
    };
  });
  const cabin = ["", "economy", "premium economy", "business", "first"][Number(root.find((x) => x.tag === 9)?.value)];
  return { slices, cabin, passengers: root.filter((x) => x.tag === 8).length };
}
function skyTrip(url: URL) {
  const route = parseSkyscannerMatrixSearch(url.href);
  if (!route) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[1] !== "flights") return null;
  const origin = parts[2].toUpperCase(),
    destination = parts[3].toUpperCase();
  const slices = route.slices.map((s, i) => ({
    origin: i ? destination : origin,
    destination: i ? origin : destination,
    date: s.departureDate,
    segments: 0,
  }));
  const adults = url.searchParams.get("adultsv2"),
    children = url.searchParams.get("childrenv2");
  return {
    slices,
    cabin: { COACH: "economy", "PREMIUM-COACH": "premium economy", BUSINESS: "business", FIRST: "first" }[route.cabin],
    passengers: adults && /^\d+$/.test(adults) ? Number(adults) + (children ? children.split(",").length : 0) : 0,
  };
}

export function flightContext(
  href: string,
  market: string,
  booking: CountryResult | null,
  search: SearchCountryResult | null,
) {
  try {
    const url = new URL(href);
    const sky = url.hostname.includes("skyscanner.");
    const trip = sky ? skyTrip(url) : googleTrip(url);
    if (!trip?.slices.length || trip.slices.length > 2) return null;
    const [out, back] = trip.slices;
    if (
      !/^[A-Z]{3,4}$/.test(out.origin) ||
      !/^[A-Z]{3,4}$/.test(out.destination) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(out.date) ||
      (back && (back.origin !== out.destination || back.destination !== out.origin))
    )
      return null;
    const base = {
      origin: out.origin,
      destination: out.destination,
      departure: out.date,
      returning: back?.date || null,
      cabin: trip.cabin,
      passengers: trip.passengers,
      provider: sky ? ("Skyscanner" as const) : ("Google Flights" as const),
      seen: new Date().toISOString(),
      url: href,
      market,
    };
    const selected = sky ? null : parseGoogleFlightsMatrixSearch(href);
    const stopCount =
      selected && selected.slices.length === trip.slices.length && trip.slices.every((s) => s.segments > 0)
        ? Math.max(...selected.slices.map((s) => s.segments.length - 1))
        : null;
    const offers = (booking?.url === href ? booking.options : []).map((o) => ({
      ...o,
      stops: stopCount,
      seller: o.provider,
    }));
    if (search?.url === href)
      for (const row of search.results) {
        const label = row.stopsText?.trim() || "";
        const n = /^(\d+) stops?$/i.exec(label);
        if (back && row.legStops?.length !== 2) continue;
        const stops = row.legStops?.length
          ? Math.max(...row.legStops)
          : /^(nonstop|direct|non-stop)$/i.test(label)
            ? 0
            : n
              ? Number(n[1])
              : null;
        offers.push({
          provider: base.provider,
          price: row.price,
          currency: row.currency,
          priceText: row.priceText,
          isDirect: false,
          stops,
          seller: "",
        });
      }
    const fares: Fare[] = offers.flatMap((o) =>
      base.cabin && base.passengers > 0 && o.stops !== null && o.price > 0 && /^[A-Z]{3}$/.test(o.currency)
        ? [{ ...base, cabin: base.cabin, stops: o.stops, seller: o.seller, price: o.price, currency: o.currency }]
        : [],
    );
    return {
      base,
      fares,
      seed: fares[0] || { ...base, price: offers[0]?.price, currency: offers[0]?.currency, seller: offers[0]?.seller },
    };
  } catch {
    return null;
  }
}
