"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { cityAirports, kayakUrl } from "@/data/reference";
import { durationText, shiftDate, taipeiToday } from "@/lib/dates";
import { canSearchFlights, queryKey } from "@/lib/flights/query";
import type { FlightQuery, FlightSearchResult, Offer } from "@/lib/flights/types";
import { money } from "@/lib/plans";
import { MAX_SAVED_QUOTES, quotesStore } from "@/lib/stores";
import { addWatch } from "@/lib/watch-actions";
import { AirportDialog } from "./airport-dialog";
import { useApp } from "./app-provider";
import type { PlanDraft } from "./plan-editor";
import { ExternalLink, Modal } from "./ui";

export type FlightTarget = {
  artist: string;
  city: string;
  date: string;
  time?: string;
  url?: string;
  /** Destination airport, when the plan already has one. */
  airport?: string;
  origin?: string;
  country?: string;
};

type Form = {
  origin: string;
  destination: string;
  mode: "auto" | "manual";
  depart: string;
  back: string;
  includeCheckedBags: boolean;
};

type Shown = { data: FlightSearchResult; query: FlightQuery; history: boolean };

// Kept just under the route's maxDuration (see api/flights/route.ts) so the
// server has a chance to respond with a real error before the browser gives up.
const CLIENT_TIMEOUT = 85_000;

function toQuery(form: Form, eventDate: string): FlightQuery | null {
  const origin = form.origin.trim().toUpperCase();
  const destination = form.destination.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(origin) || !/^[A-Z]{3}$/.test(destination)) return null;
  const base = { origin, destination, eventDate, nonStop: false, includeCheckedBags: form.includeCheckedBags };
  if (form.mode === "manual") {
    if (!form.depart || !form.back) return null;
    return { ...base, mode: "manual", depart: form.depart, back: form.back };
  }
  // Leave 1-3 days before and come back 1-3 days after the show: nine pairs.
  return { ...base, mode: "auto", before: 2, after: 2, flexible: 1 };
}

function savedQuote(query: FlightQuery): FlightSearchResult | null {
  const entry = quotesStore.read()[queryKey(query)];
  return entry && Array.isArray(entry.data?.offers) && typeof entry.data.checkedAt === "string" ? entry.data : null;
}

function saveQuote(query: FlightQuery, data: FlightSearchResult): boolean {
  return quotesStore.set((stored) => {
    const entries = Object.entries({ ...stored, [queryKey(query)]: { data, savedAt: Date.now() } });
    entries.sort((a, b) => b[1].savedAt - a[1].savedAt);
    return Object.fromEntries(entries.slice(0, MAX_SAVED_QUOTES));
  });
}

async function requestFlights(query: FlightQuery, signal: AbortSignal): Promise<FlightSearchResult> {
  const response = await fetch("/api/flights", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(query),
    signal,
  });
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error(
      response.status === 404 ? "找不到機票查價服務，請確認網站已完整部署。" : "查價伺服器逾時或發生錯誤，請稍後再試。",
    );
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "查價未完成，請稍後再試。");
  return data;
}

export function FlightDialog({
  target,
  onClose,
  onUseOffer,
}: {
  target: FlightTarget;
  onClose: () => void;
  onUseOffer: (draft: PlanDraft) => void;
}) {
  const { toast, origin: homeOrigin } = useApp();
  const searchable = canSearchFlights(target.date, taipeiToday());
  const [form, setForm] = useState<Form>(() => ({
    origin: target.origin ?? homeOrigin,
    destination: target.airport ?? cityAirports[target.city] ?? (target.country === "KR" ? "ICN" : "NRT"),
    mode: "auto",
    depart: shiftDate(target.date, -2),
    back: shiftDate(target.date, 2),
    includeCheckedBags: false,
  }));
  const [initialQuery] = useState(() => toQuery(form, target.date));
  const [shown, setShown] = useState<Shown | null>(() => {
    const query = initialQuery;
    const data = searchable && query ? savedQuote(query) : null;
    return data && query ? { data, query, history: true } : null;
  });
  const [status, setStatus] = useState(
    searchable ? "正在比較鄰近日期的機票，完成後會自動收錄到此瀏覽器…" : "此場次已開演或超過可查詢範圍，無法查詢鄰近日期機票。",
  );
  const [airportTarget, setAirportTarget] = useState<"origin" | "destination" | null>(null);
  const controller = useRef<AbortController | null>(null);

  /** Fetches prices; every state update happens after the request settles. */
  async function fetchQuotes(query: FlightQuery, hasHistory: boolean) {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    const timer = setTimeout(() => current.abort(), CLIENT_TIMEOUT);
    try {
      const data = await requestFlights(query, current.signal);
      if (controller.current !== current) return;
      setShown({ data, query, history: false });
      const kept = saveQuote(query, data);
      setStatus(
        (data.mode === "test" ? "目前使用測試環境，價格僅供功能驗證。" : "已收錄本次查價結果。") +
          (data.failedPairs ? ` ${data.failedPairs} 組日期查詢失敗，目前顯示其餘結果。` : "") +
          (data.cached ? " 使用最近 10 分鐘內的報價。" : "") +
          (kept ? "" : " 此瀏覽器無法保存機票結果。"),
      );
    } catch (error) {
      if (controller.current !== current) return;
      const timedOut = current.signal.aborted;
      setStatus(
        (timedOut ? "查價逾時，請重新查詢。" : (error as Error).message) +
          (hasHistory ? " 下方仍為上次收錄的資料。" : ""),
      );
    } finally {
      clearTimeout(timer);
    }
  }

  // Price the default dates as soon as the dialog opens.
  useEffect(() => {
    const query = initialQuery;
    if (searchable && query) {
      // fetchQuotes only sets state once the request settles, never during this effect.
      void Promise.resolve().then(() => fetchQuotes(query, savedQuote(query) !== null));
    }
    return () => controller.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function update(patch: Partial<Form>) {
    controller.current?.abort();
    controller.current = null;
    setForm((current) => ({ ...current, ...patch }));
    setShown(null);
    setStatus("條件已更新，請按「查價並收錄」。");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = toQuery(form, target.date);
    if (!query) {
      setStatus("請輸入三碼機場代碼，手動模式需填寫去回日期。");
      return;
    }
    const history = savedQuote(query);
    setShown(history ? { data: history, query, history: true } : null);
    setStatus("正在比較鄰近日期的機票，完成後會自動收錄到此瀏覽器…");
    void fetchQuotes(query, history !== null);
  }

  function saveWatch() {
    const query = toQuery(form, target.date);
    if (!query) {
      setStatus("請先填好機場與日期，再保存降價通知需求。");
      return;
    }
    toast(addWatch("flight", target, query));
  }

  function useOffer(offer: Offer, query: FlightQuery) {
    onUseOffer({
      artist: target.artist,
      city: target.city,
      date: query.eventDate,
      url: target.url,
      origin: query.origin,
      airport: query.destination,
      depart: offer.depart,
      // The plan's return date is the local date the last flight lands at home.
      back: offer.inbound[offer.inbound.length - 1].arriveAt.slice(0, 10),
      flight: Math.ceil(offer.amount),
      hint: "已帶入機票估價與旅行日期，請補上其餘費用。回程日期採抵達出發地的當地日期。",
    });
  }

  return (
    <Modal title="演唱會鄰近機票" onClose={onClose} wide>
      <p className="text-muted">
        {target.artist} · {target.city} · {target.date}
      </p>
      <form onSubmit={submit}>
        <div className="my-4 grid grid-cols-2 gap-3.5 md:grid-cols-3">
          {(["origin", "destination"] as const).map((name) => (
            <label key={name} className="field-label">
              {name === "origin" ? "出發機場" : "目的地機場"}
              <input
                className="field uppercase"
                value={form[name]}
                onChange={(e) => update({ [name]: e.target.value })}
                pattern="[A-Za-z]{3}"
                maxLength={3}
                required
                aria-describedby="airport-hint"
              />
              <button type="button" className="btn-secondary" onClick={() => setAirportTarget(name)}>
                選擇全球機場
              </button>
            </label>
          ))}
          <label className="field-label">
            演唱會日期
            <input className="field" type="date" value={target.date} readOnly />
          </label>
          <label className="field-label">
            日期模式
            <select
              className="field"
              value={form.mode}
              onChange={(e) => update({ mode: e.target.value as Form["mode"] })}
            >
              <option value="auto">自動推薦前後 1～3 天</option>
              <option value="manual">自行指定日期</option>
            </select>
          </label>
          {form.mode === "manual" && (
            <>
              <label className="field-label">
                去程日期
                <input
                  className="field"
                  type="date"
                  required
                  value={form.depart}
                  max={shiftDate(target.date, -1)}
                  onChange={(e) => update({ depart: e.target.value })}
                />
              </label>
              <label className="field-label">
                回程出發日期
                <input
                  className="field"
                  type="date"
                  required
                  value={form.back}
                  min={shiftDate(target.date, 1)}
                  onChange={(e) => update({ back: e.target.value })}
                />
              </label>
            </>
          )}
          <label className="flex flex-row items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              className="accent-accent"
              checked={form.includeCheckedBags}
              onChange={(e) => update({ includeCheckedBags: e.target.checked })}
            />
            含托運行李
          </label>
        </div>
        <p id="airport-hint" className="text-muted">
          可選常用機場、搜尋英文城市名稱，或輸入全球三碼機場代碼。直飛與轉機一起比較，依來回總價排序。
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-primary" type="submit" disabled={!searchable}>
            查價並收錄
          </button>
          <button className="btn-secondary" type="button" onClick={saveWatch} disabled={!searchable}>
            保存降價通知需求
          </button>
        </div>
      </form>
      <p className="notice">
        1 位成人、經濟艙、來回台幣總價。自動模式比較 9 組日期，保留演出前一天以前抵達、演出後返程的航班。機場為預設建議，可手動調整；地面交通時間需另外確認。
      </p>
      <p role="status" className="my-3">
        {status}
      </p>
      {shown && <Offers shown={shown} onUse={useOffer} />}
      {airportTarget && (
        <AirportDialog
          onClose={() => setAirportTarget(null)}
          onChoose={(code) => {
            update({ [airportTarget]: code });
            setAirportTarget(null);
          }}
        />
      )}
    </Modal>
  );
}

function Offers({ shown, onUse }: { shown: Shown; onUse: (offer: Offer, query: FlightQuery) => void }) {
  const { data, query, history } = shown;
  if (!data.offers.length) {
    return <p>此資料來源沒有回傳符合日期與抵達條件的航班，可調整機場或日期範圍。</p>;
  }
  return (
    <div>
      <p className="notice">
        {history ? "上次收錄" : "查價時間"} {new Date(data.checkedAt).toLocaleString("zh-TW")} ·{" "}
        {data.mode === "production" ? "正式資料來源" : "測試資料，供串接驗證"} · {data.searchedPairs} 組日期
      </p>
      {data.offers.map((offer) => (
        <article key={offer.id} className="my-3 border-t border-ink py-6 break-words">
          <h3 className="my-2 text-2xl font-bold">{money(offer.amount)}／成人來回</h3>
          <p>
            {offer.depart} 去程 → {offer.back} 回程
          </p>
          {(
            [
              ["去程", offer.outbound, offer.outboundDuration],
              ["回程", offer.inbound, offer.inboundDuration],
            ] as const
          ).map(([title, segments, duration]) => (
            <div key={title} className="border-b border-line py-2 text-sm">
              <strong>
                {title} · {segments.length === 1 ? "直飛" : `${segments.length - 1} 次轉機`} · {durationText(duration)}
              </strong>
              {segments.map((s) => (
                <div key={s.flight + s.departAt}>
                  {s.airline} {s.flight} ｜ {s.from} {s.departAt.replace("T", " ")} → {s.to}{" "}
                  {s.arriveAt.replace("T", " ")} ｜ 托運 {s.baggage || "資訊未提供"}
                </div>
              ))}
            </div>
          ))}
          <p className="notice">時間為各機場當地時間。行李與退改條件需依訂票平台確認，查得價格可能變動。</p>
          <div className="flex flex-wrap items-center gap-3">
            <ExternalLink href={kayakUrl(query.origin, query.destination, offer.depart, offer.back)}>
              到平台重新比價
            </ExternalLink>
            {data.mode === "production" && (
              <button type="button" className="btn-primary" onClick={() => onUse(offer, query)}>
                帶入旅費計畫
              </button>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
