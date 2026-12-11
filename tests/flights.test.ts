import assert from "node:assert/strict";
import { test } from "vitest";
import { createDuffelProvider, normalizeOffer, type DuffelOffer } from "../src/lib/flights/duffel";
import { datePairs, validateQuery } from "../src/lib/flights/query";
import { createFlightService } from "../src/lib/flights/service";
import type { DatePair, FlightQuery, FlightSearchResult } from "../src/lib/flights/types";

const base = { origin: "TPE", destination: "ICN", eventDate: "2027-01-01", before: 1, after: 1, flexible: 1, nonStop: false };
const autoQuery = (extra: Partial<FlightQuery> = {}) => validateQuery({ ...base, ...extra }, "2026-12-11");
const fixedNow = () => new Date("2026-12-11T00:00:00Z");
// A sandbox key: Duffel tells test from production apart by this prefix, not a separate setting.
const testEnv = { DUFFEL_API_KEY: "duffel_test_abc123" };

function offer(pair: DatePair, arrival = pair.depart, amount = "8000"): DuffelOffer {
  const segment = (from: string, to: string, departDate: string, arriveDate: string, number: string) => ({
    origin: { iata_code: from },
    destination: { iata_code: to },
    departing_at: departDate + "T10:00:00+08:00",
    arriving_at: arriveDate + "T14:00:00+08:00",
    marketing_carrier: { iata_code: "BR", name: "長榮航空" },
    marketing_carrier_flight_number: number,
    passengers: [{ baggages: [] as { type?: string; quantity?: number }[] }],
  });
  return {
    id: "off_" + pair.depart + "_" + pair.back + "_" + amount,
    total_amount: amount,
    total_currency: "TWD",
    slices: [
      { duration: "PT3H", segments: [segment("TPE", "ICN", pair.depart, arrival, "160")] },
      { duration: "PT2H30M", segments: [segment("ICN", "TPE", pair.back, pair.back, "159")] },
    ],
  };
}
const response = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

function service(fetchImpl: (url: string, init?: RequestInit) => Promise<Response>, env: Record<string, string> = testEnv) {
  return createFlightService({ provider: createDuffelProvider({ fetchImpl, env }), now: fixedNow });
}
async function call(svc: ReturnType<typeof service>, body: unknown = base, client = "test-client") {
  const result = await svc.searchFlights(body, client);
  return { code: result.status, data: result.body as FlightSearchResult & { code?: string; message?: string } };
}

test("flexible dates cross year with no concert-day departure or return", () => {
  const pairs = datePairs(autoQuery(), "2026-12-11");
  assert.equal(pairs.length, 4);
  assert.deepEqual(pairs[0], { depart: "2026-12-31", back: "2027-01-02" });
  assert(pairs.some((p) => p.depart === "2026-12-30" && p.back === "2027-01-03"));
});

test("past departures are excluded and invalid date/airport rejected", () => {
  assert.equal(datePairs(autoQuery(), "2027-01-01").length, 0);
  assert.throws(() => validateQuery({ ...base, eventDate: "2027-02-30" }, "2026-12-11"));
  assert.throws(() => validateQuery({ ...base, destination: "TPE" }, "2026-12-11"));
  assert.throws(() => validateQuery({ ...base, eventDate: "2026-12-11" }, "2026-12-11"));
});

test("arrival on concert day and wrong currency cannot appear as usable flight", () => {
  const pair = { depart: "2026-12-31", back: "2027-01-02" };
  assert.equal(normalizeOffer(offer(pair, "2027-01-01"), pair, autoQuery()), null);
  const foreign = offer(pair);
  foreign.total_currency = "USD";
  assert.equal(normalizeOffer(foreign, pair, autoQuery()), null);
  assert.equal(normalizeOffer(offer(pair), pair, autoQuery())?.amount, 8000);
});

test("local date and time are kept without the UTC offset", () => {
  const pair = { depart: "2026-12-31", back: "2027-01-02" };
  const normalized = normalizeOffer(offer(pair), pair, autoQuery());
  assert.equal(normalized?.outbound[0].departAt, "2026-12-31T10:00:00");
  assert.equal(normalized?.outbound[0].flight, "BR160");
  assert.equal(normalized?.outbound[0].airline, "長榮航空");
});

test("missing API key returns explicit error, with no invented offers", async () => {
  const result = await call(service(async () => response(200, { data: { offers: [] } }), {}));
  assert.equal(result.code, 503);
  assert.equal(result.data.code, "NOT_CONFIGURED");
  assert.equal(result.data.offers, undefined);
});

test("successful date searches sort, deduplicate, cache and label test mode", async () => {
  let requests = 0;
  const svc = service(async (_url, init) => {
    requests++;
    const sent = JSON.parse(String(init?.body ?? "{}"));
    const pair = { depart: sent.data.slices[0].departure_date, back: sent.data.slices[1].departure_date };
    const price = pair.depart === "2026-12-30" ? "7000" : "8000";
    return response(200, { data: { offers: [offer(pair, pair.depart, price), offer(pair, pair.depart, price)] } });
  });
  const result = await call(svc);
  assert.equal(result.code, 200);
  assert.equal(result.data.mode, "test");
  assert.equal(result.data.offers.length, 4);
  assert.equal(result.data.offers[0].amount, 7000);
  assert.equal(requests, 4);
  const cached = await call(svc);
  assert.equal(cached.data.cached, true);
  assert.equal(requests, 4);
});

test("partial failure is distinguished from no inventory", async () => {
  let count = 0;
  const svc = service(async () => {
    count++;
    return count === 1 ? response(429, { errors: [{ message: "rate limited" }] }) : response(200, { data: { offers: [] } });
  });
  const result = await call(svc);
  assert.equal(result.code, 200);
  assert.equal(result.data.failedPairs, 1);
  assert.equal(result.data.offers.length, 0);
});

test("all failed requests return an upstream error", async () => {
  const svc = service(async () => response(500, { errors: [{ message: "upstream outage" }] }));
  assert.equal((await call(svc)).code, 502);
});

test("an invalid API key's error message does not crash the search, and still fails cleanly", async () => {
  const svc = service(async () =>
    response(401, { errors: [{ type: "authentication_error", code: "invalid_token", message: "The access token you used is expired or invalid." }] }),
  );
  const result = await call(svc);
  assert.equal(result.code, 502);
  assert.equal(result.data.message, "所有日期查價失敗，請稍後重新搜尋。");
});

test("concurrent identical searches share requests", async () => {
  let count = 0;
  const svc = service(async () => {
    count++;
    await new Promise((resolve) => setTimeout(resolve, 5));
    return response(200, { data: { offers: [] } });
  });
  const results = await Promise.all([call(svc), call(svc)]);
  assert(results.every((result) => result.code === 200));
  assert.equal(count, 4);
});

test("rate limit applies per client and a full table does not block new clients", async () => {
  const svc = service(async () => response(200, { data: { offers: [] } }));
  // Different event dates so the cache does not answer.
  const body = (day: number) => ({ ...base, eventDate: `2027-01-${String(day).padStart(2, "0")}` });
  for (let day = 1; day <= 10; day++) assert.equal((await call(svc, body(day), "a")).code, 200);
  assert.equal((await call(svc, body(11), "a")).code, 429);
  assert.equal((await call(svc, body(11), "b")).code, 200);
});

test("manual dates preserve chosen trip and cannot overlap concert", () => {
  const query = validateQuery({ ...base, mode: "manual", depart: "2026-12-28", back: "2027-01-04" }, "2026-12-11");
  assert.deepEqual(datePairs(query, "2026-12-11"), [{ depart: "2026-12-28", back: "2027-01-04" }]);
  assert.throws(() =>
    validateQuery({ ...base, mode: "manual", depart: "2027-01-01", back: "2027-01-04" }, "2026-12-11"),
  );
});

test("baggage filter requires allowance on every segment of both journeys", () => {
  const pair = { depart: "2026-12-31", back: "2027-01-02" };
  const data = offer(pair);
  data.slices![0].segments![0].passengers = [{ baggages: [{ type: "checked", quantity: 1 }] }];
  data.slices![1].segments![0].passengers = [{ baggages: [{ type: "checked", quantity: 1 }] }];
  const withBags = autoQuery({ includeCheckedBags: true });
  const normalized = normalizeOffer(data, pair, withBags);
  assert.equal(normalized?.includesCheckedBags, true);
  assert.equal(normalized?.outboundDuration, "PT3H");
  assert.equal(normalized?.outbound[0].baggage, "1 件");

  data.slices![1].segments![0].passengers = [{ baggages: [{ type: "checked", quantity: 0 }] }];
  assert.equal(normalizeOffer(data, pair, withBags), null);
  assert.equal(normalizeOffer(data, pair, autoQuery())?.includesCheckedBags, false);

  data.slices![1].segments![0].passengers = [{ baggages: [] }];
  assert.equal(normalizeOffer(data, pair, withBags), null);
});

test("baggage filter is applied before cheapest fare deduplication", async () => {
  const svc = service(async () => {
    const pair = { depart: "2026-12-31", back: "2027-01-02" };
    const cheap = offer(pair, pair.depart, "7000");
    const included = offer(pair, pair.depart, "8200");
    for (const slice of included.slices!) {
      slice.segments![0].passengers = [{ baggages: [{ type: "checked", quantity: 1 }] }];
    }
    return response(200, { data: { offers: [cheap, included] } });
  });
  const checked = await call(svc, { ...base, includeCheckedBags: true });
  assert.equal(checked.data.offers[0].amount, 8200);
  const lowest = await call(svc, base);
  assert.equal(lowest.data.offers[0].amount, 7000);
});

test("airport search keeps only airports and maps Duffel's place fields", async () => {
  const svc = service(async () =>
    response(200, {
      data: [
        { type: "airport", iata_code: "ICN", name: "Incheon International Airport", city_name: "Seoul", iata_country_code: "KR" },
        { type: "city", iata_code: "SEL", name: "Seoul", city_name: "Seoul", iata_country_code: "KR" },
      ],
    }),
  );
  const result = await svc.searchAirports("seoul");
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {
    airports: [{ code: "ICN", name: "Incheon International Airport", city: "Seoul", country: "KR" }],
  });
});
