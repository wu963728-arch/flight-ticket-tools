import { Suspense } from "react";
import { Hero } from "@/components/ui";
import { CATALOG_VERIFIED_ON } from "@/data/events";
import { CatalogBrowser } from "./catalog-browser";

export default function CatalogPage() {
  return (
    <section>
      <Hero
        eyebrow="演出日期，由近到遠"
        title={
          <>
            找到想見的
            <br />
            那個名字。
          </>
        }
        lead="搜尋已查證的韓國、日本藝人演出。"
        aside={
          <>
            <p>
              目前為部分官方公告的人工收錄。
              <br />
              查證日期為 {CATALOG_VERIFIED_ON}，資料尚未自動更新。
            </p>
            <small className="text-muted">
              未收錄的藝人會顯示查詢入口。票況需到售票頁確認，藝人類別與舉辦國家可分別篩選。
            </small>
          </>
        }
      />
      <Suspense fallback={<p className="notice">正在載入場次…</p>}>
        <CatalogBrowser />
      </Suspense>
    </section>
  );
}
