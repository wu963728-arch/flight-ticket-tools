import type { Metadata } from "next";
import { Suspense } from "react";
import { Hero } from "@/components/ui";
import { BudgetPlanner } from "./budget-planner";

export const metadata: Metadata = { title: "旅費規劃" };

export default function ExplorePage() {
  return (
    <section>
      <Hero
        eyebrow="讓預算，跟得上你的喜歡"
        title={
          <>
            下一場，
            <br />
            去見你。
          </>
        }
        lead="找一場時間剛好、預算也剛好的演出。"
        aside={
          <>
            <p>
              選藝人、日期與預算，
              <br />
              把海外追星的每筆花費先算清楚。
            </p>
            <small className="text-muted">目前為體驗版。內建場次與金額皆為虛構示範，也可以新增自己的真實計畫。</small>
          </>
        }
      />
      <Suspense fallback={<p className="notice">正在載入計畫…</p>}>
        <BudgetPlanner />
      </Suspense>
    </section>
  );
}
