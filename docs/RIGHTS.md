# snap-urgency 素材與授權

起始範本、通用翻譯與工具來自本機 `webapp-kit`（MIT 授權，保留原聲明）。作者筆名 **TaiOne** 僅作純文字署名，沿用既有商標查核紀錄，不重複查核。

| 內容與來源 | 權利人與授權 | 修改與散布條件 | 聲明位置及查核日期 |
| --- | --- | --- | --- |
| 應用程式碼（`app.js`、`barcode39.js`、`ics.js`、`db.js`、`demo-bills.js`、`index.html`、`style.css`） | TaiOne · MIT License | 保留著作權與 MIT 聲明即可自由使用、修改與再散布 | 根目錄 `LICENSE`、`offline.html`（2026-12-25） |
| 幾何圖示（`icons/app-180.png`、`192.png`、`512.png`，由 `tools/icons.mjs` 程式繪製） | TaiOne · 原創無外部素材 | 同 MIT License | `tools/icons.mjs`（2026-12-25） |
| 共用套件範本（`sw.js`、`site.js`、`download.js`、`versions.js`、18 語系基礎文案） | TaiOne / `webapp-kit` · MIT License | 保留原授權聲明 | `LICENSE`（2026-12-25） |
| 字型 | 系統原生字型（zero CDN） | 無散布外部字型 | `style.css`（2026-12-25） |
| 音效 | Web Audio API 即時合成白噪音脈衝（無音檔） | 無外部音訊授權問題 | `app.js`（2026-12-25） |

## 外部依賴與隱私查核

- 執行期零第三方 CDN、零外部字型、零付費 API、零 AI 推論服務。
- 條碼標準依公開規範 ISO/IEC 16388 Code 39 與台灣超商三段式繳費條碼公開欄位規則自行實作。
- 日曆格式依公開標準 RFC 5545（iCalendar / `VALARM`）自行實作。
- 正式站僅於 `https://peterkuo.github.io/snap-urgency/` 連網可見狀態呼叫 GoatCounter 計數端點，固定路徑與標題，排除網址參數、片段與任何帳單資料。離線版 `offline.html` 與本機預覽完全不載入統計。

## 歷史版本

首版 `v001` 尚無舊版，`history/index.json` 為 `[]`。後續發布前由 `tools/publish.mjs` 呼叫 `tools/history.mjs` 封存乾淨單檔並核對授權與隔離。
