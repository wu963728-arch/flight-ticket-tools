"use client";

import { useSyncExternalStore } from "react";

/**
 * A value kept in localStorage that any component can read and update.
 * The server snapshot is the fallback, so pages render the same HTML on
 * the server and on hydration, then switch to the saved value.
 */
export function createLocalStore<T>(key: string, parse: (raw: unknown) => T, fallback: T) {
  let cachedRaw: string | null | undefined;
  let cachedValue = fallback;
  const listeners = new Set<() => void>();

  function read(): T {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(key);
    } catch {}
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      try {
        cachedValue = raw === null ? fallback : parse(JSON.parse(raw));
      } catch {
        cachedValue = fallback;
      }
    }
    return cachedValue;
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) listener();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }

  /** Saves the value. Returns false when the browser refuses to store it. */
  function set(next: T | ((current: T) => T)): boolean {
    const value = typeof next === "function" ? (next as (current: T) => T)(read()) : next;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      return false;
    }
    listeners.forEach((listener) => listener());
    return true;
  }

  function useValue(): T {
    return useSyncExternalStore(subscribe, read, () => fallback);
  }

  return { useValue, set, read };
}

export function arrayOf<T>(guard: (item: unknown) => item is T) {
  return (raw: unknown): T[] => (Array.isArray(raw) ? raw.filter(guard) : []);
}

/** True only after hydration in the browser; false on the server. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
