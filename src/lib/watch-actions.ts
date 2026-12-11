"use client";

import type { FlightQuery } from "./flights/types";
import { watchesStore, type Watch } from "./stores";

type WatchSubject = { artist: string; city: string; date: string; time?: string };

/** Saves a ticket-release or price-drop request. Returns a message for a toast. */
export function addWatch(type: Watch["type"], subject: WatchSubject, query: FlightQuery | null = null): string {
  const id = [type, subject.artist, subject.date, subject.time ?? "", subject.city, query ? JSON.stringify(query) : ""].join("|");
  if (watchesStore.read().some((item) => item.id === id)) return "此通知需求已保存。";
  const item: Watch = {
    id,
    type,
    title: subject.artist + " · " + subject.city,
    date: subject.date,
    query,
    status: "pending",
    threshold: null,
  };
  return watchesStore.set((list) => [...list, item])
    ? "已保存通知需求，背景監控待啟用。"
    : "此瀏覽器無法保存通知需求。";
}
