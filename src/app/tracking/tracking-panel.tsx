"use client";

import { use, useRef, useState } from "react";
import { browser } from "react-dom";
import { useApp } from "@/components/app-provider";
import { download } from "@/lib/plans";
import { isWatch, watchesStore, type Watch } from "@/lib/stores";

export function TrackingPanel() {
  use(browser("Watch requests are stored in this browser."));
  const { toast } = useApp();
  const watches = watchesStore.useValue();
  const [notificationStatus, setNotificationStatus] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const tickets = watches.filter((w) => w.type === "ticket").length;

  function save(next: (list: Watch[]) => Watch[]) {
    const ok = watchesStore.set(next);
    if (!ok) toast("此瀏覽器無法保存通知需求。");
    return ok;
  }

  async function restore(file: File) {
    try {
      if (file.size > 1_000_000) throw new Error();
      const items: unknown = JSON.parse(await file.text());
      if (!Array.isArray(items) || items.length > 500 || !items.every(isWatch)) throw new Error();
      const ok = save((list) => {
        const merged = new Map(list.map((item) => [item.id, item]));
        for (const item of items) merged.set(item.id, { ...item, status: "pending" });
        return [...merged.values()];
      });
      if (ok) toast("已合併匯入通知需求。");
    } catch {
      toast("通知需求備份格式錯誤。");
    }
  }

  async function testNotification() {
    if (!window.isSecureContext || !("serviceWorker" in navigator) || !("Notification" in window)) {
      setNotificationStatus("此環境未支援系統通知，請使用 HTTPS 網站與支援的瀏覽器。");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setNotificationStatus("通知未獲允許，可在瀏覽器或系統設定調整。");
        return;
      }
      await navigator.serviceWorker.register("/sw.js");
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification("安可通知測試", {
        body: "系統通知顯示成功。你的釋票與降價需求目前仍待啟用。",
        tag: "encore-test",
      });
      setNotificationStatus("測試通知已送出。背景釋票與降價推播尚待連線。");
    } catch {
      setNotificationStatus("通知測試未完成，請確認通知權限設定。");
    }
  }

  return (
    <>
      <p role="status">
        已啟用 0 項 · 待啟用釋票 {tickets} 場、降價 {watches.length - tickets} 項
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary" onClick={testNotification}>
          測試系統通知
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => download("encore-watch-requests.json", JSON.stringify(watches, null, 2), "application/json")}
        >
          匯出通知需求
        </button>
        <button type="button" className="btn-secondary" onClick={() => fileInput.current?.click()}>
          匯入通知需求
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
      <p role="status">{notificationStatus}</p>
      <p className="text-muted">通知測試會向系統請求允許通知，並立即顯示測試訊息。iPhone／iPad 可能需要先加入主畫面再開啟。</p>

      {!watches.length && <p>到場次或機票頁保存想追蹤的項目。</p>}
      {watches.map((item) => (
        <article key={item.id} className="border-t border-line py-5">
          <h3 className="text-[23px] font-bold">{item.title}</h3>
          <p>
            {item.date} · {item.type === "ticket" ? "釋票通知" : "機票降價通知"} · 待啟用
          </p>
          {item.type === "flight" && item.query && (
            <>
              <p>
                {item.query.origin} → {item.query.destination} ·{" "}
                {item.query.includeCheckedBags ? "含托運行李" : "最低票價"}
              </p>
              <label className="field-label my-2.5">
                希望通知的來回價格上限（台幣，可留空）
                <input
                  className="field"
                  type="number"
                  min={1}
                  step={1}
                  max={10_000_000}
                  defaultValue={item.threshold ?? ""}
                  onChange={(e) => {
                    if (!e.target.reportValidity()) return;
                    const threshold = e.target.value ? Number(e.target.value) : null;
                    save((list) => list.map((w) => (w.id === item.id ? { ...w, threshold } : w)));
                  }}
                />
              </label>
            </>
          )}
          <button
            type="button"
            className="btn-secondary"
            onClick={() => save((list) => list.filter((w) => w.id !== item.id))}
          >
            移除需求
          </button>
        </article>
      ))}
    </>
  );
}
