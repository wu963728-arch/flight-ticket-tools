# 安可 Encore（flight-ticket-tools）

查詢韓國、日本藝人演出，規劃追星旅費，並比較演出前後的來回機票。
以 Next.js App Router、TypeScript 與 Tailwind CSS 撰寫。原本的單一 HTML 版本保留在 `flight-ticket-tools-demo/` 供對照。

## 開發

```bash
npm install
npm run dev      # 開發伺服器
npm test         # 查價後端的單元測試（Vitest）
npm run lint
npm run build
```

需要 Node.js 20.9 以上。

## 頁面

| 路徑 | 內容 |
| --- | --- |
| `/` | 真實場次：人工收錄的演出，可篩選、收藏、查鄰近日期機票 |
| `/explore` | 旅費規劃：示範與自訂計畫的預算比較 |
| `/saved` | 我的計畫：購票進度、準備清單、備份與行事曆 |
| `/tracking` | 追蹤與通知：保存釋票／降價需求、測試系統通知 |
| `/guide` | 使用說明 |

收藏、計畫與通知需求都存在瀏覽器的 localStorage，鍵名與舊版相同，舊資料可以直接沿用。

## 機票資料來源

查價後端位於 `src/app/api/flights` 與 `src/app/api/airports`，商業邏輯在 `src/lib/flights/`：

- `query.ts`：查詢驗證與去回日期組合
- `service.ts`：快取、合併相同查詢、每個來源每分鐘 10 次的限流
- `duffel.ts`：[Duffel](https://duffel.com) 串接（`FlightProvider` 介面的一種實作）

原本用的 Amadeus 已於 2026 年 7 月關閉免費的 Self-Service API，改用 Duffel：免費自助註冊即可拿到測試金鑰，查詢本身幾乎不收費（只有查詢對下單的比例超過 1500:1 才會收極低的查詢費），正式上線前也不需要業務簽約或流量門檻。
若之後想換別家供應商，新增一個實作 `FlightProvider` 的檔案，並在 `src/lib/flights/server.ts` 換掉即可，頁面不需修改。

環境變數（複製 `.env.example` 為 `.env.local`）：

| 名稱 | 說明 |
| --- | --- |
| `DUFFEL_API_KEY` | 在 [Duffel Dashboard](https://app.duffel.com) 建立的存取金鑰。測試金鑰（以 `duffel_test_` 開頭）與正式金鑰（`duffel_live_`）用同一個變數，網站會自動依前綴判斷並標示「測試資料」或「正式資料來源」 |
| `DUFFEL_HOST` | 選填，覆寫 API 主機（一般不需要設定） |

未設定時，API 會回傳「尚未設定機票資料來源」，不會顯示假價格。

**關於計價幣別：** Duffel 的報價幣別是帳號設定裡的入帳幣別（Dashboard → Settings → Currency），不是像 Amadeus 那樣可以在每次查詢時指定 `currencyCode`。程式碼預期收到的是 TWD（寫在 `duffel.ts` 的 `EXPECTED_CURRENCY`），**請先在 Duffel Dashboard 把帳號的入帳幣別設成 TWD**；如果帳號不是 TWD 計價，所有報價都會因為幣別不符被篩掉，畫面只會顯示「沒有符合的航班」，不會另外跳出幣別錯誤的提示。

查價是即時向航空公司詢價，單次查詢可能比舊版 Amadeus 慢，所以把查價路由的 `maxDuration` 與前端的逾時時間都調寬了。部署到 Vercel 的 Hobby 方案時，平台本身的函式執行時間上限是 60 秒，會比程式碼設的 90 秒更早切斷；若遇到大量逾時，需要升級方案或縮小自動模式查詢的日期組合數。

快取與限流只存在單一伺服器程序內；部署到多個執行個體（例如 Vercel）時彼此不共享，公開營運前需改用共用儲存（如 Redis）。
