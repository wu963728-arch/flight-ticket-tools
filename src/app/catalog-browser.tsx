"use client";

import { use, useState } from "react";
import { browser } from "react-dom";
import { useApp } from "@/components/app-provider";
import { ExternalLink } from "@/components/ui";
import { CATALOG_VERIFIED_ON, catalogEvents } from "@/data/events";
import { cityAirports, ticketSources } from "@/data/reference";
import { countryLabels, kindLabels, regionLabels, type ConcertEvent } from "@/data/types";
import { taipeiToday } from "@/lib/dates";
import { canSearchFlights } from "@/lib/flights/query";
import { bookmarksStore } from "@/lib/stores";
import { addWatch } from "@/lib/watch-actions";

type Filters = {
  keyword: string;
  category: string;
  country: string;
  kind: string;
  start: string;
  end: string;
  bookmarked: boolean;
};

const empty: Filters = { keyword: "", category: "", country: "", kind: "", start: "", end: "", bookmarked: false };

/** Width-, case- and separator-insensitive text for search. */
const normalized = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s・･\-＿_]/g, "");

function matching(filters: Filters, today: string, bookmarks: string[]) {
  const keyword = normalized(filters.keyword);
  return catalogEvents
    .filter(
      (e) =>
        normalized(e.artist + e.aliases).includes(keyword) &&
        (!filters.category || e.category === filters.category) &&
        (!filters.country || e.country === filters.country) &&
        (!filters.kind || e.kind === filters.kind) &&
        e.date >= (filters.start || today) &&
        (!filters.end || e.date <= filters.end) &&
        (!filters.bookmarked || bookmarks.includes(e.id)),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
}

export function CatalogBrowser() {
  // The list depends on today's date and saved bookmarks, so it renders in the browser.
  use(browser("Event list depends on the visitor's date and bookmarks."));
  const today = taipeiToday();
  const { toast, openFlights, openPlanEditor } = useApp();
  const bookmarks = bookmarksStore.useValue();
  const [filters, setFilters] = useState<Filters>(empty);
  const set = (patch: Partial<Filters>) => setFilters((current) => ({ ...current, ...patch }));

  const invalidRange = Boolean(filters.start && filters.end && filters.start > filters.end);
  const matches = invalidRange ? [] : matching(filters, today, bookmarks);
  const keyword = filters.keyword.trim();

  function toggleBookmark(id: string) {
    const ok = bookmarksStore.set((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
    if (!ok) toast("此瀏覽器無法保存收藏，請確認網站儲存權限。");
  }

  function startPlan(event: ConcertEvent) {
    openPlanEditor({
      artist: event.artist,
      city: event.city,
      date: event.date,
      depart: event.date,
      back: event.date,
      airport: cityAirports[event.city],
      url: event.url,
      hint: "請填寫實際旅行日期與自行查得的費用。",
    });
  }

  const select = (name: "category" | "country" | "kind", label: string, all: string, options: Record<string, string>) => (
    <label className="field-label">
      {label}
      <select className="field" value={filters[name]} onChange={(e) => set({ [name]: e.target.value })}>
        <option value="">{all}</option>
        {Object.entries(options).map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <>
      <form
        className="grid grid-cols-2 gap-3.5 bg-panel p-4 sm:p-5 lg:grid-cols-[1fr_.85fr_1fr_1fr_1fr_1fr]"
        onSubmit={(e) => e.preventDefault()}
      >
        <label className="field-label col-span-2 lg:col-span-1">
          藝人或演出名稱
          <input
            className="field"
            value={filters.keyword}
            onChange={(e) => set({ keyword: e.target.value })}
            placeholder="例：藝聲、YESUNG、美波"
            maxLength={100}
          />
        </label>
        {select("category", "藝人所屬地區", "已收錄類別", regionLabels)}
        {select("country", "舉辦國家", "已收錄國家", countryLabels)}
        {select("kind", "藝人／活動類型", "全部類型", kindLabels)}
        <label className="field-label">
          演出起日
          <input className="field" type="date" value={filters.start} onChange={(e) => set({ start: e.target.value })} />
        </label>
        <label className="field-label">
          演出迄日
          <input className="field" type="date" value={filters.end} onChange={(e) => set({ end: e.target.value })} />
        </label>
        <div className="col-span-full flex flex-wrap items-center gap-3">
          <button type="button" className="btn-secondary" onClick={() => setFilters(empty)}>
            清除條件
          </button>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              className="accent-accent"
              checked={filters.bookmarked}
              onChange={(e) => set({ bookmarked: e.target.checked })}
            />
            只看收藏
          </label>
        </div>
      </form>

      <p role="status" className="notice">
        {invalidRange
          ? "演出起日須早於或等於迄日。"
          : `符合 ${matches.length} 場／已收錄 ${catalogEvents.length} 場 · 人工查證 ${CATALOG_VERIFIED_ON} · 部分平台公告，尚未完整涵蓋（台灣、女團與演員見面會等資料待補）`}
      </p>

      <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-7 lg:grid-cols-3">
        {!invalidRange && !matches.length && (
          <div className="col-span-full py-10 text-muted">
            <h2 className="text-2xl font-bold text-ink">目前的收錄資料沒有符合結果</h2>
            <p>目前尚未收錄該地區或類型，或資料被日期條件排除。可使用下方平台搜尋查詢最新公告。</p>
          </div>
        )}
        {matches.map((event) => {
          const flightsOk = canSearchFlights(event.date, today);
          const saved = bookmarks.includes(event.id);
          return (
            <article key={event.id} className="min-w-0 border-t-[3px] border-ink py-5 break-words">
              <div className="text-sm font-bold text-accent">
                {countryLabels[event.country]} · {event.city}
              </div>
              <h3 className="my-2 text-[23px] font-bold">{event.artist}</h3>
              <small className="text-muted">{kindLabels[event.kind]}</small>
              <div className="my-3">
                <span className="block">
                  {event.date}
                  {event.time && ` ${event.time}（當地時間）`}
                </span>
                <span className="block">{event.venue}</span>
              </div>
              <small className="text-muted">
                來源 {event.source} · {event.verified} 查證
              </small>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <ExternalLink href={event.url}>查看來源與票況</ExternalLink>
                <button type="button" className="btn-secondary" onClick={() => toggleBookmark(event.id)}>
                  {saved ? "取消收藏" : "收藏場次"}
                </button>
                <button type="button" className="btn-secondary" onClick={() => startPlan(event)}>
                  建立旅費計畫
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={!flightsOk}
                  title={flightsOk ? undefined : "當天或已開演的場次無法查詢鄰近機票"}
                  onClick={() => openFlights(event)}
                >
                  鄰近日期機票
                </button>
                <button type="button" className="btn-secondary" onClick={() => toast(addWatch("ticket", event))}>
                  保存釋票通知需求
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <div className="max-w-[760px] py-9">
        <h2 className="text-2xl font-bold">繼續查詢售票平台</h2>
        <p>這些連結會開啟平台公告或站內限定網頁搜尋。搜尋結果需自行確認日期與購票條件。</p>
        <div className="flex flex-wrap gap-3">
          {ticketSources.map(({ title, url, domain }) => (
            <ExternalLink
              key={title}
              href={
                keyword
                  ? "https://www.google.com/search?q=" +
                    encodeURIComponent(`site:${domain} ${keyword} concert ライブ 콘서트`)
                  : url
              }
            >
              {keyword ? "搜尋 " + title : title}
            </ExternalLink>
          ))}
        </div>
      </div>
    </>
  );
}
