import type { Airport, DatePair, FlightProvider, FlightQuery, Offer, Segment } from "./types";
import { ProviderError } from "./types";

/*
 * Duffel (duffel.com) replaces Amadeus, which closed its free Self-Service
 * APIs in July 2026. Duffel authenticates with one static API key (no OAuth
 * token exchange, no refresh): "test" vs "production" is just which key
 * prefix you paste in, not a separate setting.
 *
 * Important: Duffel prices offers in the currency set on your Duffel
 * account (Dashboard -> Settings -> Currency), not a per-request parameter
 * the way Amadeus took currencyCode. EXPECTED_CURRENCY below must match
 * that account setting, or normalizeOffer silently filters out every offer
 * as a currency mismatch and the page just shows "no flights found".
 */

type Env = Record<string, string | undefined>;
type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

const API_VERSION = "v2";
// Duffel searches airlines live; this can take noticeably longer than a
// typical GET. Keep this below the route's maxDuration and the client's
// own abort timeout (see route.ts and flight-dialog.tsx).
const SEARCH_TIMEOUT = 20_000;
const PLACES_TIMEOUT = 8_000;
const EXPECTED_CURRENCY = "TWD";

type DuffelBaggage = { type?: string; quantity?: number };
type DuffelPassenger = { baggages?: DuffelBaggage[] };
type DuffelSegment = {
  origin?: { iata_code?: string };
  destination?: { iata_code?: string };
  departing_at?: string;
  arriving_at?: string;
  marketing_carrier?: { iata_code?: string; name?: string };
  marketing_carrier_flight_number?: string;
  passengers?: DuffelPassenger[];
};
type DuffelSlice = { duration?: string; segments?: DuffelSegment[] };
export type DuffelOffer = {
  id?: string;
  total_amount?: string;
  total_currency?: string;
  slices?: DuffelSlice[];
};
type DuffelPlace = { type?: string; iata_code?: string; name?: string; city_name?: string; iata_country_code?: string };
type DuffelErrorBody = { errors?: { message?: string }[] };

function errorMessage(body: unknown, fallback: string): string {
  const errors = (body as DuffelErrorBody | null)?.errors;
  return (Array.isArray(errors) && typeof errors[0]?.message === "string" && errors[0].message) || fallback;
}

/** "2026-12-31T10:00:00+08:00" -> "2026-12-31T10:00:00", matching the offset-free shape the UI expects. */
function localDateTime(at?: string): string {
  return typeof at === "string" ? at.replace(/(?:[+-]\d{2}:\d{2}|Z)$/, "") : "";
}

/** Turns one Duffel offer into an Offer, or null when it does not fit the trip. */
export function normalizeOffer(offer: DuffelOffer, pair: DatePair, query: FlightQuery): Offer | null {
  const outbound = offer.slices?.[0]?.segments;
  const inbound = offer.slices?.[1]?.segments;
  const amount = Number(offer.total_amount);
  if (
    offer.slices?.length !== 2 ||
    !outbound?.length ||
    !inbound?.length ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    offer.total_currency !== EXPECTED_CURRENCY
  ) {
    return null;
  }

  const all = [...outbound, ...inbound];
  if (
    !all.every(
      (s) =>
        typeof s.departing_at === "string" &&
        typeof s.arriving_at === "string" &&
        typeof s.origin?.iata_code === "string" &&
        typeof s.destination?.iata_code === "string" &&
        typeof s.marketing_carrier?.iata_code === "string",
    )
  ) {
    return null;
  }

  const first = outbound[0];
  const arrival = outbound[outbound.length - 1];
  const returnFirst = inbound[0];
  const home = inbound[inbound.length - 1];
  const date = (at?: string) => (at ?? "").slice(0, 10);
  if (
    first.origin?.iata_code !== query.origin ||
    arrival.destination?.iata_code !== query.destination ||
    returnFirst.origin?.iata_code !== query.destination ||
    home.destination?.iata_code !== query.origin ||
    // Arrive the day before the show at the latest, leave the day after at the earliest.
    date(arrival.arriving_at) >= query.eventDate ||
    date(returnFirst.departing_at) <= query.eventDate ||
    date(first.departing_at) !== pair.depart ||
    date(returnFirst.departing_at) !== pair.back
  ) {
    return null;
  }
  if (query.nonStop && (outbound.length !== 1 || inbound.length !== 1)) return null;

  function allowance(segment: DuffelSegment) {
    // Only the included allowance lives here; a paid extra bag is a separate
    // "available services" list that search offers don't carry at all.
    const bag = segment.passengers?.[0]?.baggages?.find((b) => b.type === "checked");
    if (!bag || !Number.isFinite(bag.quantity)) return { included: false, text: "托運資訊未提供" };
    const quantity = bag.quantity!;
    return { included: quantity > 0, text: quantity > 0 ? quantity + " 件" : "不含托運" };
  }
  const includesCheckedBags = all.every((item) => allowance(item).included);
  if (query.includeCheckedBags && !includesCheckedBags) return null;

  const segment = (item: DuffelSegment): Segment => ({
    from: item.origin!.iata_code!,
    to: item.destination!.iata_code!,
    departAt: localDateTime(item.departing_at),
    arriveAt: localDateTime(item.arriving_at),
    airline: item.marketing_carrier!.name ?? item.marketing_carrier!.iata_code!,
    flight: item.marketing_carrier!.iata_code! + (item.marketing_carrier_flight_number ?? ""),
    baggage: allowance(item).text,
  });

  return {
    id: offer.id ?? all.map((s) => s.marketing_carrier!.iata_code! + s.marketing_carrier_flight_number + s.departing_at).join("|"),
    includesCheckedBags,
    outboundDuration: offer.slices[0].duration ?? "",
    inboundDuration: offer.slices[1].duration ?? "",
    amount,
    currency: "TWD",
    depart: pair.depart,
    back: pair.back,
    outbound: outbound.map(segment),
    inbound: inbound.map(segment),
  };
}

export function createDuffelProvider({
  fetchImpl = fetch,
  env = process.env,
}: { fetchImpl?: FetchLike; env?: Env } = {}): FlightProvider {
  const apiKey = env.DUFFEL_API_KEY ?? "";
  const host = env.DUFFEL_HOST || "https://api.duffel.com";
  const headers = {
    Authorization: "Bearer " + apiKey,
    "Duffel-Version": API_VERSION,
    "Content-Type": "application/json",
    Accept: "application/json",
  };

  return {
    name: "Duffel",
    mode: apiKey.startsWith("duffel_test_") ? "test" : "production",
    configured: Boolean(apiKey),

    async searchPair(query, pair) {
      const body = {
        data: {
          slices: [
            { origin: query.origin, destination: query.destination, departure_date: pair.depart },
            { origin: query.destination, destination: query.origin, departure_date: pair.back },
          ],
          passengers: [{ type: "adult" }],
          cabin_class: "economy",
          max_connections: query.nonStop ? 0 : 2,
        },
      };
      const response = await fetchImpl(host + "/air/offer_requests?return_offers=true", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(SEARCH_TIMEOUT),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new ProviderError(errorMessage(payload, "日期組合查價失敗。"));
      const offers = payload?.data?.offers;
      if (!Array.isArray(offers)) throw new ProviderError("機票資料格式異常。");
      return (offers as DuffelOffer[])
        .map((offer) => normalizeOffer(offer, pair, query))
        .filter((offer): offer is Offer => offer !== null);
    },

    async searchAirports(keyword) {
      const params = new URLSearchParams({ query: keyword });
      const response = await fetchImpl(host + "/places/suggestions?" + params, {
        headers,
        signal: AbortSignal.timeout(PLACES_TIMEOUT),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new ProviderError(errorMessage(payload, "機場資料來源暫時無法查詢。"));
      // Places mixes airports and cities; the picker only wants airports.
      return ((payload?.data ?? []) as DuffelPlace[])
        .filter((item) => item.type === "airport" && /^[A-Z]{3}$/.test(item.iata_code ?? ""))
        .map(
          (item): Airport => ({
            code: item.iata_code!,
            name: item.name ?? "",
            city: item.city_name ?? "",
            country: item.iata_country_code ?? "",
          }),
        );
    },
  };
}
