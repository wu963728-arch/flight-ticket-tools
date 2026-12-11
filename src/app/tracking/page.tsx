import type { Metadata } from "next";
import { Suspense } from "react";
import { TrackingPanel } from "./tracking-panel";

export const metadata: Metadata = { title: "追蹤與通知" };

export default function TrackingPage() {
  return (
    <section className="max-w-[760px] py-9">
      <div className="eyebrow">免費體驗</div>
      <h1 className="display">
        關注每一次
        <br />
        出發的機會。
      </h1>
      <p>目前全部功能免費。未來規劃依同時啟用的釋票場次與機票降價項目數設計方案，價格及級距待公布。</p>
      <p className="notice">目前可保存通知需求，遠端推播與背景監控尚未連線。保存後的項目會顯示待啟用。</p>
      <Suspense fallback={<p className="notice">正在載入通知需求…</p>}>
        <TrackingPanel />
      </Suspense>
    </section>
  );
}
