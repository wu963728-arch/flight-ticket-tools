"use client";

import { isDateOnly } from "./dates";
import type { FlightQuery, FlightSearchResult } from "./flights/types";
import { isPlan, type Plan } from "./plans";
import { arrayOf, createLocalStore } from "./storage";

// Keys are unchanged from the single-file version, so saved data carries over.

export const plansStore = createLocalStore<Plan[]>("encore-starter-v2", arrayOf(isPlan), []);

export const bookmarksStore = createLocalStore<string[]>(
  "encore-events-v1",
  arrayOf((id): id is string => typeof id === "string"),
  [],
);

export type Watch = {
  id: string;
  type: "ticket" | "flight";
  title: string;
  date: string;
  query: FlightQuery | null;
  status: "pending";
  threshold: number | null;
};

export function isWatch(value: unknown): value is Watch {
  const item = value as Watch;
  return (
    !!item &&
    (item.type === "ticket" || item.type === "flight") &&
    typeof item.id === "string" &&
    typeof item.title === "string" &&
    item.title.length <= 200 &&
    isDateOnly(item.date) &&
    typeof item.query === "object" &&
    (item.threshold === null || (Number.isInteger(item.threshold) && item.threshold > 0)) &&
    (item.type === "ticket" ||
      (!!item.query && /^[A-Z]{3}$/.test(item.query.origin) && /^[A-Z]{3}$/.test(item.query.destination)))
  );
}

export const watchesStore = createLocalStore<Watch[]>(
  "encore-watch-requests-v1",
  (raw) => arrayOf(isWatch)(raw).map((item) => ({ ...item, threshold: item.threshold ?? null })),
  [],
);

type SavedQuote = { data: FlightSearchResult; savedAt: number };

export const quotesStore = createLocalStore<Record<string, SavedQuote>>(
  "encore-flight-quotes-v2",
  (raw) => (raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, SavedQuote>) : {}),
  {},
);

export const MAX_SAVED_QUOTES = 20;
