"use client";

import { use, useState } from "react";
import { browser } from "react-dom";
import { useApp } from "@/components/app-provider";
import { CostTable, ExternalLink } from "@/components/ui";
import { homeAirports, kayakUrl } from "@/data/reference";
import { costFields, demoPlans, MAX_AMOUNT, money, total, type Plan } from "@/lib/plans";
import { plansStore } from "@/lib/stores";
import { useRouter } from "next/navigation";

export function BudgetPlanner() {
  use(browser("Budget list includes plans saved in this browser."));
  const { toast, origin, setOrigin, openPlanEditor } = useApp();
  const router = useRouter();
  const plans = plansStore.useValue();
  const [artist, setArtist] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [budget, setBudget] = useState("20000");
  const [onlyBudget, setOnlyBudget] = useState(false);
  const [sort, setSort] = useState<"price" | "date">("price");

  // Offer every origin used by a saved plan, not only the built-in four.
  const origins = new Map(homeAirports);
  for (const p of plans) if (!origins.has(p.origin)) origins.set(p.origin, p.origin);

  const budgetValue = Number(budget);
  const valid = budget !== "" && budgetValue >= 0 && budgetValue <= MAX_AMOUNT && !(from && to && from > to);

  const candidates: Plan[] = [
    ...demoPlans.map((p) => ({ ...p, origin, id: p.id + "-" + origin })),
    ...plans.filter((p) => !p.demo && p.origin === origin),
  ];
  const matches = valid
    ? candidates
        .filter(
          (p) =>
            p.artist.toLowerCase().includes(artist.trim().toLowerCase()) &&
            (!from || p.depart >= from) &&
            (!to || p.back <= to) &&
            (!onlyBudget || total(p) <= budgetValue),
        )
        .sort((a, b) => (sort === "date" ? a.date.localeCompare(b.date) : total(a) - total(b)))
    : [];

  function save(p: Plan) {
    if (plans.some((x) => x.id === p.id)) {
      router.push("/saved");
      return;
    }
    if (plansStore.set((list) => [...list, { ...p, checks: [...p.checks] }])) {
      toast("已收藏，可到我的計畫整理購票準備。");
    } else {
      toast("此瀏覽器無法保存，請下載備份保留資料。");
    }
  }

  return (
    <>
      <form
        className="grid grid-cols-2 gap-3.5 bg-panel p-4 sm:p-5 lg:grid-cols-5"
        onSubmit={(e) => e.preventDefault()}
      >
        <label className="field-label col-span-2 lg:col-span-1">
          想看的藝人
          <input
            className="field"
            value={artist}
            onChange={(e) => setArtist(e.target.value)}
            placeholder="搜尋已加入的計畫／示範藝人"
          />
        </label>
        <label className="field-label">
          出發機場
          <select className="field" value={origin} onChange={(e) => setOrigin(e.target.value)}>
            {[...origins].map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="field-label">
          最早出發
          <input className="field" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="field-label">
          最晚返回
          <input className="field" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="field-label">
          總預算（台幣）
          <input
            className="field"
            type="number"
            min={0}
            max={MAX_AMOUNT}
            required
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
          />
        </label>
      </form>

      <div className="mt-6 mb-4 flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-bold">手動計畫與示範旅費</h2>
        <button type="button" className="btn-secondary" onClick={() => openPlanEditor()}>
          ＋ 自訂追星計畫
        </button>
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            className="accent-accent"
            checked={onlyBudget}
            onChange={(e) => setOnlyBudget(e.target.checked)}
          />
          只看預算內
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">
          排序
          <select className="field w-auto" value={sort} onChange={(e) => setSort(e.target.value as "price" | "date")}>
            <option value="price">總花費由低到高</option>
            <option value="date">演出日期由近到遠</option>
          </select>
        </label>
      </div>
      <p className="notice" aria-live="polite">
        {valid
          ? `${matches.length} 個符合場次 · 示範金額供體驗，手動金額依你的輸入`
          : "請確認預算為 0 以上的數字，且最早出發不晚於最晚返回。"}
      </p>

      <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-7 lg:grid-cols-3">
        {valid && !matches.length && (
          <p className="col-span-full py-10 text-muted">
            此頁僅篩選手動計畫與示範資料。請至「真實場次」查看已收錄演出，或搜尋售票平台公告。
          </p>
        )}
        {matches.map((p) => {
          const delta = budgetValue - total(p);
          const saved = plans.some((x) => x.id === p.id);
          return (
            <article key={p.id} className="min-w-0 border-t-[3px] border-ink py-5 break-words">
              <div className="flex justify-between text-sm font-bold text-accent">
                <span>
                  {p.city} / {p.airport}
                </span>
                <span>{p.demo ? "虛構示範" : "手動計畫"}</span>
              </div>
              <h3 className="my-2 text-[23px] font-bold">{p.artist}</h3>
              <div className="text-muted">{p.date} 演出</div>
              <small>
                {p.origin} 出發 · {p.depart} → {p.back}
              </small>
              <div className="mt-4 text-[32px] font-semibold tracking-[-1px]">{money(total(p))}</div>
              <small className="text-muted">每人估算總額</small>
              <CostTable rows={costFields.map(([key, label]) => [label, money(p[key])])} />
              <p className={delta >= 0 ? "text-good" : "text-accent"}>
                {delta >= 0 ? `預算內，還有 ${money(delta)} 餘裕` : `超出預算 ${money(-delta)}`}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className="btn-primary" onClick={() => save(p)}>
                  {saved ? "查看計畫" : "收藏場次"}
                </button>
                <ExternalLink href={kayakUrl(p.origin, p.airport, p.depart, p.back)}>查機票</ExternalLink>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
