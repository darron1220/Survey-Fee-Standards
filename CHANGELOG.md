# 更新日誌

## 2026-12-19

### 更新原因

對照《土地複丈費及建築改良物測量費收費標準》112 年版（112-01-13 修正、112-05-01 施行）附表一，全面查察 district_data.json、fee_standards.json、index.html、script.js、styles.css，修正單位口徑說明、驗證下限與結果明細。金額原本全對，未調整費額。

### 變動內容（PR #2）

- fee_standards.json：補法規依據、級距文字與單位備註（基本費以每筆地號面積為單位、分割以分割前面積、施測費含土地制式界標成本、線段因地籍圖圖幅切分不得重複計數、確定界址點加繳條件），金額不變。
- script.js：結果改明細拆解（登記面積、級距、基本費、施測費計算式）；鑑定點數至少 1 點、分割線段至少 1 線段。
- index.html：補 meta description、inputmode=numeric；欄位標籤改「指定鑑定界址點數」「未能埋設界標一併申請確定界址點數」，加線段提示。
- styles.css：與建物倉庫統一格式，max-width 720px、手機響應式、focus 狀態、結果區底色與 hint／checkbox 樣式。
- district_data.json：查察無誤（田寮 22／阿蓮 33／路竹 51／湖內 32／茄萣 19 地段、無重複），未修改。

### 同日稍早（PR #1，已合併，merge commit 8ac16fc）

- 修正 JS 驗證順序（先完整性、後格式），地號統一 8 碼；HTML 補 required、地段預設 disabled。
- 鑑界改由使用者輸入鑑定點數（5 點為 1 單位），不再以全部界址點數計費高估。
- fetch 加 response.ok 檢查與快取，改 async/await；訊息改 textContent，合併重複的 submit 監聽。
- 面積異常或級距外直接報錯，不再靜默算 0；數字欄位嚴格驗證（空白／小數／負數擋下）。
