import { isDateOnly, SEARCH_WINDOW_DAYS, shiftDate } from "../dates";
import type { DatePair, FlightQuery } from "./types";

export class QueryError extends Error {}

const airport = /^[A-Z]{3}$/;

/** Checks a request body from the browser and returns a clean query. */
export function validateQuery(input: unknown, today: string): FlightQuery {
  const body = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const { origin, destination, eventDate } = body;
  if (
    typeof origin !== "string" ||
    typeof destination !== "string" ||
    !airport.test(origin) ||
    !airport.test(destination) ||
    origin === destination
  ) {
    throw new QueryError("請選擇兩個不同的機場。");
  }
  const lastDay = shiftDate(today, SEARCH_WINDOW_DAYS);
  if (!isDateOnly(eventDate) || eventDate <= today || eventDate > lastDay) {
    throw new QueryError(`請選擇明天起、${SEARCH_WINDOW_DAYS} 天內的演唱會。`);
  }
  const mode = body.mode ?? "auto";
  const includeCheckedBags = body.includeCheckedBags ?? false;
  const nonStop = body.nonStop ?? false;
  if (
    (mode !== "auto" && mode !== "manual") ||
    typeof includeCheckedBags !== "boolean" ||
    typeof nonStop !== "boolean"
  ) {
    throw new QueryError("日期模式或行李設定不正確。");
  }
  const base = { origin, destination, eventDate, nonStop, includeCheckedBags };

  if (mode === "manual") {
    const { depart, back } = body;
    if (
      !isDateOnly(depart) ||
      !isDateOnly(back) ||
      depart < today ||
      depart >= eventDate ||
      back <= eventDate ||
      back > lastDay
    ) {
      throw new QueryError("請設定未來的去回日期，於演出前出發、演出後返程。");
    }
    return { ...base, mode, depart, back };
  }

  const before = Number(body.before);
  const after = Number(body.after);
  const flexible = Number(body.flexible);
  if (
    ![before, after].every((n) => Number.isInteger(n) && n >= 1 && n <= 7) ||
    (flexible !== 0 && flexible !== 1)
  ) {
    throw new QueryError("請設定演出前後 1 至 7 天，以及 0 或 1 天的彈性範圍。");
  }
  return { ...base, mode, before, after, flexible };
}

/** All departure / return date pairs to price for one query. */
export function datePairs(query: FlightQuery, today: string): DatePair[] {
  if (query.mode === "manual") return [{ depart: query.depart, back: query.back }];
  const lastDay = shiftDate(today, SEARCH_WINDOW_DAYS);
  const pairs: DatePair[] = [];
  for (let before = query.before - query.flexible; before <= query.before + query.flexible; before++) {
    for (let after = query.after - query.flexible; after <= query.after + query.flexible; after++) {
      if (before < 1 || after < 1) continue;
      const depart = shiftDate(query.eventDate, -before);
      const back = shiftDate(query.eventDate, after);
      if (depart >= today && back <= lastDay) pairs.push({ depart, back });
    }
  }
  return pairs;
}

/** A stable key for caches: same search, same key. */
export function queryKey(query: FlightQuery): string {
  const ordered =
    query.mode === "manual"
      ? [query.mode, query.origin, query.destination, query.eventDate, query.depart, query.back]
      : [query.mode, query.origin, query.destination, query.eventDate, query.before, query.after, query.flexible];
  return [...ordered, query.nonStop, query.includeCheckedBags].join("|");
}

/** Whether the flight search can be offered at all for an event date. */
export function canSearchFlights(eventDate: string, today: string): boolean {
  return eventDate > today && eventDate <= shiftDate(today, SEARCH_WINDOW_DAYS);
}
