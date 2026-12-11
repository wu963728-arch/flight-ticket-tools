import type { Metadata } from "next";
import { Suspense } from "react";
import { Hero } from "@/components/ui";
import { PlanList } from "./plan-list";

export const metadata: Metadata = { title: "我的計畫" };

export default function SavedPage() {
  return (
    <section>
      <Hero
        eyebrow="MY ENCORE"
        title={
          <>
            把期待，
            <br />
            排進日曆。
          </>
        }
        aside={
          <p>
            收藏場次、整理購票準備，
            <br />
            拿到票後，繼續完成你的旅程。
          </p>
        }
      />
      <Suspense fallback={<p className="notice">正在載入計畫…</p>}>
        <PlanList />
      </Suspense>
    </section>
  );
}
