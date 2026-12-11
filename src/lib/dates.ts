/** Dates are handled as YYYY-MM-DD strings in the Asia/Taipei calendar. */

export function isDateOnly(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

export function shiftDate(date: string, days: number): string {
  const value = new Date(date + "T12:00:00Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function taipeiToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Farthest event date the flight search accepts. */
export const SEARCH_WINDOW_DAYS = 330;

/** ISO 8601 duration such as PT3H25M, shown in Chinese. */
export function durationText(duration: string): string {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?$/.exec(duration || "");
  if (!match || (!match[1] && !match[2])) return "總旅程時間未提供";
  return [match[1] && match[1] + " 小時", match[2] && match[2] + " 分鐘"].filter(Boolean).join(" ");
}
