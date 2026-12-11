"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { checklist, isPlan, MAX_AMOUNT, type Plan } from "@/lib/plans";
import { plansStore } from "@/lib/stores";
import { useApp } from "./app-provider";
import { Modal } from "./ui";

export type PlanDraft = Partial<
  Pick<Plan, "artist" | "city" | "date" | "airport" | "origin" | "depart" | "back" | "url" | "ticket" | "flight" | "hotel" | "other">
> & { hint?: string };

const amountFields = [
  ["ticket", "票券預算 NT$"],
  ["flight", "來回機票 NT$"],
  ["hotel", "住宿總額 NT$"],
  ["other", "交通與其他 NT$"],
] as const;

export function PlanEditor({ draft, onClose }: { draft: PlanDraft; onClose: () => void }) {
  const { toast, origin } = useApp();
  const router = useRouter();
  const [error, setError] = useState(draft.hint ?? "");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const raw = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const plan: Plan = {
      id: "custom-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
      artist: raw.artist.trim(),
      city: raw.city.trim(),
      date: raw.date,
      airport: raw.airport.trim().toUpperCase(),
      origin: raw.origin.trim().toUpperCase(),
      depart: raw.depart,
      back: raw.back,
      ticket: Number(raw.ticket),
      flight: Number(raw.flight),
      hotel: Number(raw.hotel),
      other: Number(raw.other),
      url: raw.url.trim(),
      demo: false,
      checks: checklist.map(() => false),
      stage: "waiting",
    };
    if (!isPlan(plan)) {
      setError("請確認去程 ≤ 演出日期 ≤ 回程、機場為三碼英文代碼，以及售票頁為完整 HTTPS 網址。");
      return;
    }
    if (!plansStore.set((plans) => [...plans, plan])) {
      setError("此瀏覽器無法保存，請確認網站儲存權限。");
      return;
    }
    onClose();
    router.push("/saved");
    toast("自訂計畫已儲存。");
  }

  const text = (name: keyof PlanDraft) => (draft[name] === undefined ? undefined : String(draft[name]));

  return (
    <Modal title="自訂追星計畫" onClose={onClose}>
      <p className="text-muted">把查到的場次與費用放在一起。</p>
      <form onSubmit={submit}>
        <div className="my-5 grid gap-4 sm:grid-cols-2">
          <label className="field-label">
            藝人
            <input className="field" name="artist" required maxLength={70} defaultValue={text("artist")} />
          </label>
          <label className="field-label">
            演出城市
            <input className="field" name="city" required maxLength={50} defaultValue={text("city")} />
          </label>
          <label className="field-label">
            演出日期
            <input className="field" name="date" type="date" required defaultValue={text("date")} />
          </label>
          <label className="field-label">
            出發機場代碼
            <input
              className="field uppercase"
              name="origin"
              pattern="[A-Za-z]{3}"
              maxLength={3}
              required
              defaultValue={text("origin") ?? origin}
            />
          </label>
          <label className="field-label">
            目的地機場代碼
            <input
              className="field uppercase"
              name="airport"
              pattern="[A-Za-z]{3}"
              maxLength={3}
              placeholder="例如 ICN"
              required
              defaultValue={text("airport")}
            />
          </label>
          <span className="hidden sm:block" />
          <label className="field-label">
            去程日期
            <input className="field" name="depart" type="date" required defaultValue={text("depart")} />
          </label>
          <label className="field-label">
            回程日期
            <input className="field" name="back" type="date" required defaultValue={text("back")} />
          </label>
          {amountFields.map(([name, label]) => (
            <label key={name} className="field-label">
              {label}
              <input
                className="field"
                name={name}
                type="number"
                min={0}
                max={MAX_AMOUNT}
                required
                defaultValue={text(name)}
              />
            </label>
          ))}
          <label className="field-label sm:col-span-2">
            官方售票頁（選填，HTTPS）
            <input className="field" name="url" type="url" placeholder="https://…" defaultValue={text("url")} />
          </label>
        </div>
        <p role="alert" className="text-accent">
          {error}
        </p>
        <button className="btn-primary" type="submit">
          儲存並加入計畫
        </button>
      </form>
    </Modal>
  );
}
