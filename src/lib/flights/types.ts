export type FlightQuery =
  | {
      mode: "auto";
      origin: string;
      destination: string;
      eventDate: string;
      before: number;
      after: number;
      flexible: number;
      nonStop: boolean;
      includeCheckedBags: boolean;
    }
  | {
      mode: "manual";
      origin: string;
      destination: string;
      eventDate: string;
      depart: string;
      back: string;
      nonStop: boolean;
      includeCheckedBags: boolean;
    };

export type DatePair = { depart: string; back: string };

export type Segment = {
  from: string;
  to: string;
  departAt: string;
  arriveAt: string;
  airline: string;
  flight: string;
  baggage: string;
};

export type Offer = {
  id: string;
  includesCheckedBags: boolean;
  outboundDuration: string;
  inboundDuration: string;
  amount: number;
  currency: "TWD";
  depart: string;
  back: string;
  outbound: Segment[];
  inbound: Segment[];
};

export type FlightSearchResult = {
  provider: string;
  mode: "production" | "test";
  checkedAt: string;
  searchedPairs: number;
  failedPairs: number;
  offers: Offer[];
  cached?: boolean;
};

export type Airport = { code: string; name: string; city: string; country: string };

/**
 * A source of flight prices. The page only talks to this interface,
 * so a different data provider can replace Amadeus in one file.
 */
export interface FlightProvider {
  name: string;
  mode: "production" | "test";
  configured: boolean;
  /** Offers for one pair of dates, already checked against the query. */
  searchPair(query: FlightQuery, pair: DatePair): Promise<Offer[]>;
  searchAirports(keyword: string): Promise<Airport[]>;
}

export class ProviderError extends Error {}
