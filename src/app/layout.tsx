import type { Metadata, Viewport } from "next";
import { AppProvider } from "@/components/app-provider";
import { SiteNav } from "@/components/site-nav";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "安可 Encore｜下一場，去見你", template: "%s｜安可 Encore" },
  description: "查詢韓國、日本藝人演出，規劃追星旅費與演出鄰近日期機票。",
};

export const viewport: Viewport = { themeColor: "#a53f2b" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-Hant">
      <body className="min-h-screen">
        <AppProvider>
          <header className="border-b border-line">
            <div className="mx-auto flex max-w-[1180px] flex-col items-start gap-1 px-[18px] py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-7 sm:py-5">
              <div className="font-serif text-[28px] font-bold">
                安可 <span className="text-accent">Encore.</span>
              </div>
              <SiteNav />
            </div>
          </header>
          <main className="mx-auto max-w-[1180px] px-[18px] pb-12 sm:px-7">
            {children}
            <footer className="mt-10 border-t border-line pt-4 text-[13px] text-muted">
              安可 Encore · 追星，也照顧自己的預算。
              <br />
              體驗版 · 示範與手動資料 · 收藏保存在此裝置
            </footer>
          </main>
        </AppProvider>
      </body>
    </html>
  );
}
