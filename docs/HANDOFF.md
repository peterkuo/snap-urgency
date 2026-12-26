# snap-urgency 專案交接

## 目標與使用情境

- **產品**：拍拍急迫卡・實體死線碎紙匣（SnapUrgency），S 級待辦／實體死線速寫門。
- **核心情境**：專治拍了帳單、信件、效期卻沉底手機相簿放到過期；開頁直接按【🔴今天急辦／🟡3天內／🔵本週】快門鈕，掃台灣超商三段式 Code 39 帳單條碼自動帶出死線與金額（或 1 秒框選重點條免 OCR），一鍵匯出含 `VALARM` 的 `.ics` 行事曆鬧鐘，做完右滑碎紙徹底銷毀。
- **主要裝置與必要硬體**：行動裝置優先（單手拇指區三顆大快門＋右滑碎紙），完整支援桌面瀏覽器滑鼠／鍵盤（`1`/`2`/`3` 快門、`?` 說明、`Esc` 關閉、`Ctrl/⌘+S` 存離線單檔）。即時相機採 WebRTC（HTTPS／localhost），無鏡頭或 HTTP 環境自動提供免相機互動示範模式＋`<input type="file">` 匯入照片備援。

## 施工前查核與適用條件

- **查核日期**：2026-12-25（依 `webapp-kit` `AGENTS.md`、`START.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md` 完整閱讀）。
- **授權依據**：使用者於 30 人腦暴定案後一次性明確授權本對話自動完成設計、實作、低 Token 驗收、`offline.html`、Git 提交、建立並推送 GitHub 公開儲存庫、啟用 GitHub Pages、登記清單與收尾。
- **R037 清單入口**：已支援 `from=webApps` 自動切入 `browser` 快取並維持獨立安裝版隔離。
- **R042 署名與連結**：頁首純文字不可點擊 `v001 · Beta by TaiOne`；「？」底部具 `target="_blank" rel="noopener noreferrer"` 原生連結指向公開目錄 `https://peterkuo.github.io/webApps/`。
- **R053 分享配置**：個人隱私型工具，分享按鈕置於「？」說明頁頂端，僅分享乾淨公開網址，絕不夾帶帳單資料。
- **Beta 標記**：`version.js` 目前為 `v002`（畫面顯示 `v002 · Beta`，公開清單標記 `data-beta`）。其餘 15 語系之工具專屬說明文字暫以英文備援（基礎套件文案與工具名稱皆已提供 18 語系在地化），待轉正前補齊全在地化精修。

## 檔案分工、資料保存、版本與快取機制

- `index.html` / `style.css` / `app.js`：主畫面、雙欄／手機單欄自適應排版、三色快門、1 指重點條框選裁切編輯器、右滑碎紙手勢與動畫、全域錯誤逃生橫幅、鍵盤快捷鍵。
- `barcode39.js`：純 JS ISO/IEC 16388 Code 39 編解碼（條／空獨立校準抗墨跡擴散）＋台灣超商三段式帳單解析（段1 `YYMMDD` 民國年轉西元、段2 銷帳編號、段3 金額 NT$）＋急迫度建議。
- `ics.js`：純 JS RFC 5545 `.ics` 生成器（CRLF、UTC 時間戳、UTF-8 安全 75-octet 折行、`VALARM` 鬧鐘，零影像內嵌）。
- `db.js`：IndexedDB 沙盒（`snap-urgency-db` v1、`cards` store）＋14 天冷宮強制自動清理＋記憶體 fallback＋`localStorage` 安全包裝（`schemaVersion: 1`，僅存語言、音效偏好、已碎紙數字統計）。
- `demo-bills.js`：程式化生成 4 張台灣示範紙本（台電、信用卡、停車費含真實可掃描 Code 39 條碼，外加 1 張無條碼效期紙條）。
- `sw.js` / `site.js` / `download.js` / `versions.js` / `offline.html`：快取隔離、R037 支援、GoatCounter 固定路徑 `/snap-urgency/` 統計、單檔離線下載與歷史版本。
- `tools/verify.mjs`：20 項靜態＋單元測試（含真實像素 Code 39 來回解碼、RFC 5545 75-byte 折行與 14 天清理）。

## 單檔離線版與授權

- `offline.html` 由 `node tools/prepare-preview.mjs` / `node tools/offline.mjs` 產出，與原始碼一致，內含完整 MIT `LICENSE` 與 `const RELEASE = 'v002';`，可由 `file://` 獨立開啟，不含統計、Service Worker 或外部依賴。
- 詳見 `docs/RIGHTS.md`。

## 本機預覽、測試、建置及發布指令

```powershell
Set-Location C:\projects\webApp\snap-urgency
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
node tools/publish.mjs
```

## 已測項目與結果、實機待測項目

### 已通過（v002 修繕驗證 · 2026-12-26）
- **本次依 `docs/REVIEW.md` 修繕摘要（`v002`）**：
  1. **關鍵 Bug 修復**：修正 `saveCardFromEditor` 中 `alarmMinutes: 0`（準時提醒）被 `|| 60` 覆蓋之 Bug（並於 `tools/verify.mjs` 補上 `-PT0M` 回歸測試）；修正 `.strip-canvas` 與 `#stripPreview` 強制拉寬導致重點條縱向壓扁失真；開啟 `#editorDialog` 時暫停相機 `scanTimer`、關閉（含 `Esc`）時自動恢復；切換樣本／匯入照片／開啟相機時復原 `#stageHint`。
  2. **主頁減法、去工程腔與手機首屏優化**：移除冗餘 `#btnScan`；弱化 `#btnCamera` 預設色讓三顆快門成為唯一彩色焦點；`#sampleBar` 改單行橫滑並於相機／照片模式自動收折，手機版 `.stage-frame` 改 `16/9` 並縮減頂部留白讓 `.tray-panel` 於首屏露頭；`#btnExportAll` 僅於卡片 ≥ 2 張時顯示；去工程師腔（`VALARM` → 行事曆提前提醒、`S1/S2/S3` → 日期碼／帳號碼／金額碼、主頁副標點出台灣三段條碼免上傳）。
  3. **卡片編修、相機連掃清零與 Top Layer Toast**：新增卡片「編輯」鈕與點擊重點條放大檢視（原地更新原卡 `id`，副標一併顯示 `dueTime`）；相機掃描列補上 `#btnResetScan`（`×`）清空 `lastScan` 防串單；`#toast` 改用 `popover="manual"` 落實 R098 Top Layer 顯示；全清鍵支援 5 秒 Undo（R099）。
- **自動化驗收結果**：
  1. `node tools/prepare-preview.mjs`：`v002` 編版並重建 `offline.html`。
  2. `node --check *.js`：全部通過。
  3. `node --test tools/verify.mjs`：**20/20 PASS**。
  4. `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs snap-urgency`：**0 error(s), 0 warn(s)**。
  5. `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs snap-urgency`：**5/5 gates PASS**。

### 過往已通過（v001 初版自動化＋無頭 Edge 實測）
1. `node --check *.js`：全部 JS 語法通過。
2. `node --test tools/verify.mjs`：**20/20 PASS**（含 18 語系鍵完整性、離線單檔一致性、R037 `from=webApps` 快取隔離、GoatCounter 隱私隔離、零重複 id、零孤兒互動控件、Code 39 像素往返解碼、RFC 5545 UTF-8 75-byte 折行＋`VALARM`、14 天冷宮清理）。
3. **無頭 Microsoft Edge CDP 端對端驗證**：
   - `0 console.error`、`0 pageerror`、`0 network error`。
   - 桌面 `1280×800` 與手機 `390×844`（英文／繁中）皆 **零水平溢位**（`scrollWidth === clientWidth`），語言選單寬 `165px` 不截字，主快門高 `84px` / `96px`。
   - 四張示範帳單實掃：`electric` (`[true,true,true]`, `NT$ 1,420`, 建議 `soon`)、`card` (`[true,true,true]`, `NT$ 6,850`, 建議 `today`)、`parking` (`[true,true,true]`, `NT$ 360`, 建議 `week`)、`slip` (無條碼不誤報)。
   - 完整閉環：快門 → 編輯器自動帶值 → 存入並匯出 `.ics`（`✓ 已匯出`）→ 注入 16 天逾期卡重整 → 自動清除逾期卡並保留新卡 → 碎紙 → 復原 → 再碎紙。
   - 語系與 RTL：`zh-TW`（拍拍急迫卡）、`ar`（`dir=rtl`）、`en`（SnapUrgency）切換正常；「？」頂端分享鈕與底部 `moreApps` 連結存在。
   - `file://` 單檔 `offline.html`：獨立執行無誤，Code 39 掃描正常，`fixedVersion` 提示正常，無 `update`/`offline` 按鈕。

### 實機待測項目
- iOS Safari / Android Chrome 實體手機後鏡頭對實體台灣超商帳單反光／摺痕之對焦與 Code 39 辨識率（區網 HTTP 不支援 WebRTC，須從正式 HTTPS 站實測）。
- iOS 主畫面獨立安裝版之頂端安全區清晰度、右滑碎紙與垂直捲動手感、`.ics` 直接喚起 Apple 行事曆體驗。
- 螢幕鍵盤開啟時，編輯器 dialog 內標題／金額／日期欄位捲動與不遮擋確認。

## 已知限制與下一步

- Code 39 為一維線性條碼，實拍嚴重傾斜（>15°）、極度模糊或摺痕貫穿條碼時可能漏段；已提供分次補段累加＋「手動貼上三段條碼」＋「單指重點條框選」三層備援。
- `Beta` 期後續可再補強：15 個次要語系的完整工具文案潤飾、即時相機多角度旋轉掃描嘗試、以及實機調校提示。
- GitHub 儲存庫：`https://github.com/peterkuo/snap-urgency`（公開、`main` 分支，首版提交 `a0027099ee37759752cd3272fce6c013e6e4a750`，移除 `.github/workflows/verify.yml` 因目前 `gh` Token 無 `workflow` scope）。
- GitHub Pages：`https://peterkuo.github.io/snap-urgency/`（`main` `/`、`https_enforced: true`、deployment `8838572030`、`state: success`）。註：本機網路對 `*.github.io` 直連逾時（既有 `webApps` 亦同），線上 API 已核對 deployment `success`，HTTP 內容待外部網路／實機點開確認。
- 公開目錄 `webApps`：已排隊取鎖、`git pull --rebase` 後以 `app84` / `summary84`（`data-beta`、18 語系名稱與摘要）新增並發布至 `v149`（`2dd044ea3c9eb3c099c261a21d695f60fdf90479`，總數 `85` 款，`36/36` 驗證通過）；`sitemap-sync.mjs` 因本機直連 `*.github.io` 逾時留存 `pending`。
- 本機測試清單 `catalog.local`：已登記 `snap-urgency`（`拍拍急迫卡`）。
- 後續可再補強：15 個次要語系的完整工具文案潤飾、即時相機多角度旋轉掃描嘗試、以及實機調校提示。
