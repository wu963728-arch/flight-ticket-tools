import { taipeiToday } from "../dates";
import { datePairs, QueryError, queryKey, validateQuery } from "./query";
import type { Airport, FlightProvider, FlightQuery, FlightSearchResult, Offer, DatePair } from "./types";
import { ProviderError } from "./types";

export type ServiceResponse = { status: number; body: unknown; headers?: Record<string, string> };

const CACHE_MS = 10 * 60_000;
const AIRPORT_CACHE_MS = 60 * 60_000;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 10;
const MAX_ENTRIES = 100;
const MAX_CLIENTS = 5000;
const BATCH = 3;

/** Map with a size cap that drops the oldest entry first. */
function remember<K, V>(map: Map<K, V>, key: K, value: V, max: number) {
  map.delete(key);
  if (map.size >= max) map.delete(map.keys().next().value as K);
  map.set(key, value);
}

/*
 * Caches, rate limits and request merging live in this process only. On a
 * serverless host each instance keeps its own copy, so a public launch
 * needs a shared store (for example Redis) for these.
 */
export function createFlightService({
  provider,
  now = () => new Date(),
}: {
  provider: FlightProvider;
  now?: () => Date;
}) {
  const cache = new Map<string, { time: number; data: FlightSearchResult }>();
  const inFlight = new Map<string, Promise<FlightSearchResult>>();
  const clients = new Map<string, { start: number; count: number }>();
  const airportCache = new Map<string, { time: number; data: Airport[] }>();

  function allow(client: string): boolean {
    const current = now().getTime();
    const entry = clients.get(client);
    if (!entry || current - entry.start >= RATE_WINDOW_MS) {
      // Evict the oldest client instead of refusing everyone when the table is full.
      remember(clients, client, { start: current, count: 1 }, MAX_CLIENTS);
      return true;
    }
    if (entry.count >= RATE_LIMIT) return false;
    entry.count++;
    return true;
  }

  async function run(query: FlightQuery, pairs: DatePair[]): Promise<FlightSearchResult> {
    const offers = new Map<string, Offer>();
    let failedPairs = 0;
    for (let index = 0; index < pairs.length; index += BATCH) {
      const batch = await Promise.allSettled(
        pairs.slice(index, index + BATCH).map((pair) => provider.searchPair(query, pair)),
      );
      for (const result of batch) {
        if (result.status === "rejected") {
          failedPairs++;
          continue;
        }
        for (const offer of result.value) {
          const known = offers.get(offer.id);
          if (!known || known.amount > offer.amount) offers.set(offer.id, offer);
        }
      }
    }
    if (failedPairs === pairs.length) throw new ProviderError("所有日期查價失敗，請稍後重新搜尋。");
    return {
      provider: provider.name,
      mode: provider.mode,
      checkedAt: now().toISOString(),
      searchedPairs: pairs.length,
      failedPairs,
      offers: [...offers.values()].sort((a, b) => a.amount - b.amount).slice(0, 20),
    };
  }

  async function searchFlights(body: unknown, client: string): Promise<ServiceResponse> {
    const today = taipeiToday(now());
    let query: FlightQuery;
    try {
      query = validateQuery(body, today);
    } catch (error) {
      return { status: 400, body: { message: error instanceof QueryError ? error.message : "查詢格式錯誤。" } };
    }
    if (!provider.configured) {
      return {
        status: 503,
        body: { code: "NOT_CONFIGURED", message: "此網站尚未設定機票資料來源，請管理者依 README 設定。" },
      };
    }
    const pairs = datePairs(query, today);
    if (!pairs.length) return { status: 400, body: { message: "沒有可用的未來出發日期，請調整條件。" } };

    const key = queryKey(query);
    const cached = cache.get(key);
    if (cached && now().getTime() - cached.time < CACHE_MS) {
      return { status: 200, body: { ...cached.data, cached: true } };
    }
    if (!allow(client)) {
      return { status: 429, body: { message: "查詢較頻繁，請一分鐘後再試。" }, headers: { "Retry-After": "60" } };
    }

    let pending = inFlight.get(key);
    if (!pending) {
      pending = run(query, pairs).finally(() => inFlight.delete(key));
      inFlight.set(key, pending);
    }
    try {
      const data = await pending;
      if (!data.failedPairs) remember(cache, key, { time: now().getTime(), data }, MAX_ENTRIES);
      return { status: 200, body: { ...data, cached: false } };
    } catch (error) {
      const message = error instanceof ProviderError ? error.message : "機票資料暫時無法取得。";
      return { status: 502, body: { message } };
    }
  }

  async function searchAirports(raw: string | null): Promise<ServiceResponse> {
    const keyword = raw?.trim().toUpperCase();
    if (!keyword || !/^[A-Z0-9 '-]{2,40}$/.test(keyword)) {
      return { status: 400, body: { message: "請輸入至少兩個英文字母的城市名稱或機場代碼。" } };
    }
    if (!provider.configured) {
      return {
        status: 503,
        body: { message: "全球機場搜尋尚未連接資料來源，可選常用機場或直接輸入三碼機場代碼。" },
      };
    }
    const previous = airportCache.get(keyword);
    if (previous && now().getTime() - previous.time < AIRPORT_CACHE_MS) {
      return { status: 200, body: { airports: previous.data } };
    }
    try {
      const airports = await provider.searchAirports(keyword);
      remember(airportCache, keyword, { time: now().getTime(), data: airports }, MAX_ENTRIES);
      return { status: 200, body: { airports } };
    } catch {
      return { status: 502, body: { message: "機場搜尋暫時無法使用，請稍後再試。" } };
    }
  }

  return { searchFlights, searchAirports };
}
