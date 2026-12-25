# snap-urgency 專案規則

此為獨立的 GitHub Pages 靜態 Web App「拍拍急迫卡・實體死線碎紙匣（SnapUrgency）」。先讀共用庫 `../webapp-kit/AGENTS.md` 及其共用章節；無法存取時改讀 [完整規則快照](docs/WEBAPP-RULES.md)。本專案之具體例外優先，協作一律使用繁體中文（台灣）。

- 每次施工先依共用流程檢查規範更新，再依固定順序讀：`README.md` → `docs/HANDOFF.md` → `docs/KNOWLEDGE.md`（必先完整讀完第一、二層，絕不擅改真人原話與憲法）→ `docs/RIGHTS.md` 及 Git 工作區。嚴格專案隔離，預設不讀其他 App。
- 使用者說「`收尾`」時，依共用庫標準收尾 SOP 更新交接與知識庫、盤點未提交檔案、釋放專案鎖、主動提出 1～3 項共通規範建議並確認是否 `git & gh`。
- 交付內容修改後，首次預覽前執行 `node tools/prepare-preview.mjs` 編版並重建 `offline.html`，跑 `node --test tools/verify.mjs` 通過後再預覽或發布。
- 發布時一律保留 `version.js` 為純三位數 `const RELEASE = 'v001';` 格式；Beta 試作標記僅顯示於頁首 `#version`（`v001 · Beta`）與公開清單 `webApps` 的 `data-beta` 標籤，轉正時再移除。

## 本專案特有規範與邊界

1. **100% 本機零上傳**：條碼解析、影像裁切、`.ics` 生成與 IndexedDB 沙盒儲存皆不得發送任何網路請求或寫入系統相簿。
2. **確定性光學＋免 OCR**：僅使用純 JS ISO/IEC 16388 Code 39 解碼台灣超商三段式帳單；無條碼紙張改採單指框選重點條＋手動貼碼備援，禁止引入猜測型模糊中文 OCR。
3. **免相機互動示範必備**：桌機無鏡頭、權限拒絕或 HTTP 區網環境下，必須維持可完整體驗的程式化示範帳單（內含真實可解碼的 Code 39 條碼像素）。
4. **R053 分享鈕位置**：本工具屬個人隱私型急迫待辦匣，嚴禁把帳單資料寫入網址；分享按鈕固定置於「？」說明頁頂端，僅分享乾淨公開網址。
5. **14 天冷宮強制清理與右滑碎紙**：啟動與渲染時自動清除 `createdAt` 超過 14 天的卡片與影像；碎紙除右滑手勢外必須保留無障礙點擊按鈕與 5 秒 RAM 復原機制。
6. **離線單檔 R042 相容**：`offline.html` 除 `moreApps`（指向 `https://peterkuo.github.io/webApps/` 之 `target="_blank"` 純文字連結）外，嚴禁任何 `href=`、`src=`、`fetch(` 或 `location.reload`；圖片縮圖一律繪製於 `<canvas>`，下載一律採 `setAttribute('href', blobUrl)`。
