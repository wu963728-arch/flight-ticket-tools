"use client";

import Link from "next/link";
import { use, useRef } from "react";
import { browser } from "react-dom";
import { useApp } from "@/components/app-provider";
import { CostTable, ExternalLink } from "@/components/ui";
import { kayakUrl } from "@/data/reference";
import {
  calendarFile,
  checklist,
  costFields,
  download,
  isPlan,
  money,
  safeUrl,
  stageLabels,
  total,
  type Plan,
  type Stage,
} from "@/lib/plans";
import { plansStore } from "@/lib/stores";

export function PlanList() {
  use(browser("Plans are stored in this browser."));
  const { toast, openFlights } = useApp();
  const plans = plansStore.useValue();
  const fileInput = useRef<HTMLInputElement>(null);

  function update(id: string, patch: Partial<Plan>, message?: string) {
    const ok = plansStore.set((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    if (!ok) toast("此瀏覽器無法保存，請下載備份保留資料。");
    else if (message) toast(message);
  }

  async function restore(file: File) {
    try {
      if (file.size > 1_000_000) throw new Error();
      const data: unknown = JSON.parse(await file.text());
      if (
        !Array.isArray(data) ||
        data.length > 200 ||
        !data.every(isPlan) ||
        new Set(data.map((p) => p.id)).size !== data.length
      ) {
        throw new Error();
      }
      if (!confirm(`以備份中的 ${data.length} 個計畫取代目前計畫？`)) return;
      toast(plansStore.set(data) ? "備份已還原。" : "此瀏覽器無法保存還原的計畫。");
    } catch {
      toast("備份格式不符或檔案過大，請選擇安可匯出的 JSON。");
    }
  }

  function editUrl(p: Plan) {
    const input = prompt("貼上官方 HTTPS 售票連結，留空可移除。", p.url);
    if (input === null) return;
    const value = input.trim();
    if (value && !safeUrl(value)) {
      toast("請使用有效的 HTTPS 網址。");
      return;
    }
    update(p.id, { url: value });
  }

  function remove(p: Plan) {
    if (!confirm(`移除 ${p.artist} · ${p.city} 的計畫？`)) return;
    if (!plansStore.set((list) => list.filter((x) => x.id !== p.id))) toast("此瀏覽器無法保存變更。");
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn-secondary"
          onClick={() => download("encore-backup.json", JSON.stringify(plans, null, 2), "application/json")}
        >
          下載備份
        </button>
        <button type="button" className="btn-secondary" onClick={() => fileInput.current?.click()}>
          匯入備份
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) await restore(file);
          }}
        />
      </div>

      {!plans.length && (
        <div className="py-10">
          <p className="text-muted">還沒有收藏。從旅費規劃挑選場次，或新增自己的計畫。</p>
          <Link href="/explore" className="btn-primary inline-block no-underline">
            探索場次
          </Link>
        </div>
      )}

      {plans.map((p) => (
        <article key={p.id} className="my-5 border-t border-ink py-6 break-words">
          <div className="flex flex-wrap justify-between gap-5">
            <div>
              <small className="text-muted">{p.demo ? "虛構示範場次" : "手動新增場次"}</small>
              <h2 className="text-2xl font-bold">
                {p.artist} · {p.city}
              </h2>
              <p>
                {p.date} 演出 ｜ {p.origin} → {p.airport} ｜ {money(total(p))}
              </p>
            </div>
            <label className="field-label">
              購票進度
              <select
                className="field"
                value={p.stage}
                onChange={(e) => update(p.id, { stage: e.target.value as Stage }, "購票進度已更新。")}
              >
                {Object.entries(stageLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="my-5 grid gap-3 sm:grid-cols-2">
            {checklist.map((text, i) => (
              <label key={text} className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1.5 accent-accent"
                  checked={p.checks[i]}
                  onChange={(e) => update(p.id, { checks: p.checks.map((v, j) => (j === i ? e.target.checked : v)) })}
                />
                {text}
              </label>
            ))}
          </div>
          <details>
            <summary className="cursor-pointer">查看旅費與旅行日期</summary>
            <p>
              {p.depart} 出發 · {p.back} 返回
            </p>
            <CostTable rows={costFields.map(([key, label]) => [label, money(p[key])])} />
          </details>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" className="btn-primary" onClick={() => openFlights(p)}>
              鄰近日期機票
            </button>
            <ExternalLink href={kayakUrl(p.origin, p.airport, p.depart, p.back)}>查機票</ExternalLink>
            {safeUrl(p.url) && <ExternalLink href={p.url}>開啟售票頁</ExternalLink>}
            <button type="button" className="btn-secondary" onClick={() => editUrl(p)}>
              設定售票連結
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => download("encore-event.ics", calendarFile(p), "text/calendar;charset=utf-8")}
            >
              加入行事曆
            </button>
            <button type="button" className="btn-secondary" onClick={() => remove(p)}>
              移除
            </button>
          </div>
          <p className="notice">票況需至售票頁確認。本版尚未提供自動釋票通知。</p>
        </article>
      ))}
    </div>
  );
}
