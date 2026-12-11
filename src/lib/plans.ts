import { isDateOnly } from "./dates";

export type Stage = "waiting" | "bought" | "done";

export type Plan = {
  id: string;
  artist: string;
  city: string;
  /** Destination airport. */
  airport: string;
  origin: string;
  date: string;
  depart: string;
  back: string;
  ticket: number;
  flight: number;
  hotel: number;
  other: number;
  url: string;
  checks: boolean[];
  stage: Stage;
  demo: boolean;
};

export const checklist = [
  "確認官方購票資格與帳號",
  "確認付款方式與取票規則",
  "確認護照、入境與交通安排",
  "確認機票與住宿退改條件",
];

export const stageLabels: Record<Stage, string> = { waiting: "等待購票", bought: "已買到票", done: "旅程完成" };

export const costFields = [
  ["ticket", "演出票券"],
  ["flight", "來回機票"],
  ["hotel", "住宿總額"],
  ["other", "交通與其他"],
] as const;

export const MAX_AMOUNT = 10_000_000;

export const total = (p: Pick<Plan, "ticket" | "flight" | "hotel" | "other">) => p.ticket + p.flight + p.hotel + p.other;

export const money = (n: number) => "NT$ " + Math.round(n).toLocaleString("zh-TW");

/** An https link without credentials, or "" when the value is not one. */
export function safeUrl(value: string): string {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}

export function isPlan(value: unknown): value is Plan {
  const p = value as Plan;
  return (
    !!p &&
    typeof p.id === "string" &&
    /^[\w-]{1,100}$/.test(p.id) &&
    typeof p.artist === "string" &&
    p.artist.trim().length > 0 &&
    p.artist.length <= 70 &&
    typeof p.city === "string" &&
    p.city.trim().length > 0 &&
    p.city.length <= 50 &&
    /^[A-Z]{3}$/.test(p.airport) &&
    /^[A-Z]{3}$/.test(p.origin) &&
    isDateOnly(p.date) &&
    isDateOnly(p.depart) &&
    isDateOnly(p.back) &&
    p.depart <= p.date &&
    p.date <= p.back &&
    costFields.every(([k]) => Number.isFinite(p[k]) && p[k] >= 0 && p[k] <= MAX_AMOUNT) &&
    typeof p.url === "string" &&
    (!p.url || !!safeUrl(p.url)) &&
    Array.isArray(p.checks) &&
    p.checks.length === checklist.length &&
    p.checks.every((v) => typeof v === "boolean") &&
    p.stage in stageLabels &&
    typeof p.demo === "boolean"
  );
}

/** Fictional sample trips for the budget page. */
export const demoPlans: Omit<Plan, "origin">[] = [
  { id: "demo-seoul", artist: "AURORA", city: "首爾", airport: "ICN", date: "2027-04-17", depart: "2027-04-16", back: "2027-04-18", ticket: 4200, flight: 6800, hotel: 3600, other: 1800 },
  { id: "demo-tokyo", artist: "AURORA", city: "東京", airport: "NRT", date: "2027-05-08", depart: "2027-05-07", back: "2027-05-09", ticket: 3900, flight: 8200, hotel: 4600, other: 2200 },
  { id: "demo-bangkok", artist: "AURORA", city: "曼谷", airport: "BKK", date: "2027-06-12", depart: "2027-06-11", back: "2027-06-13", ticket: 4500, flight: 5900, hotel: 2400, other: 1600 },
  { id: "demo-osaka", artist: "LUNE", city: "大阪", airport: "KIX", date: "2027-04-24", depart: "2027-04-23", back: "2027-04-25", ticket: 3800, flight: 7200, hotel: 3900, other: 2000 },
  { id: "demo-seoul2", artist: "LUNE", city: "首爾", airport: "ICN", date: "2027-05-22", depart: "2027-05-21", back: "2027-05-23", ticket: 4100, flight: 6600, hotel: 3400, other: 1800 },
  { id: "demo-singapore", artist: "AURORA", city: "新加坡", airport: "SIN", date: "2027-07-03", depart: "2027-07-02", back: "2027-07-04", ticket: 5800, flight: 9200, hotel: 6200, other: 2600 },
].map((p) => ({ ...p, demo: true, url: "", checks: checklist.map(() => false), stage: "waiting" as const }));

export function calendarFile(p: Plan): string {
  const escape = (s: string) =>
    s.replaceAll("\\", "\\\\").replaceAll("\n", "\\n").replaceAll(",", "\\,").replaceAll(";", "\\;");
  const end = new Date(p.date + "T00:00:00Z");
  end.setUTCDate(end.getUTCDate() + 1);
  const compact = (s: string) => s.replaceAll("-", "");
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Encore//Planner//ZH",
      "BEGIN:VEVENT",
      "UID:" + p.id + "@encore.local",
      "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z/, "Z"),
      "DTSTART;VALUE=DATE:" + compact(p.date),
      "DTEND;VALUE=DATE:" + compact(end.toISOString().slice(0, 10)),
      "SUMMARY:" + escape((p.demo ? "[示範] " : "") + p.artist + " · " + p.city),
      "DESCRIPTION:演出時間請依官方公告確認。",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n") + "\r\n"
  );
}

export function download(name: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
