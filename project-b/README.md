# Project B 前端操作版

依「Project B 最終系統規格書」2.1 開發，採 HTML、CSS 與 JavaScript ES Modules。此階段全部為本機模擬服務，不連接 Google、Firebase、Gemini、Gmail 或學校網站。

## 啟動

已安裝 Node.js 的 Windows 電腦可雙擊本資料夾的 `啟動前端.cmd`，再於瀏覽器開啟 http://127.0.0.1:4173 。使用期間保留命令視窗，結束時按 Ctrl+C。

亦可在本資料夾執行：

```sh
node server.mjs
```

不需要安裝套件。請透過 HTTP 開啟，不直接雙擊 index.html，因 ES Modules 及 SHA-256 需要正常的瀏覽器執行環境。預設僅監聽本機回送位址；此預覽不是手機遠端可連線的正式部署。

## 操作流程

1. 選模擬帳號 A 或 B；首次載入各自的虛構資料。訪客模式只使用記憶體，重整重設。
2. 在設定維護學期與提醒；課表頁可新增課程與多個時段，編輯、封存及重新啟用。
3. 在行事曆管理作業與考試，切換列表／月曆、課程與日期篩選、未排程與完成分類。可新增、編輯、完成、取消完成及軟刪除。
4. 公告頁貼入虛構文字或載入範例，勾選同意後呼叫模擬分析。逐筆修正、取消勾選不要採用的候選，再確認保存；可只保存訊息，不建行程。
5. 訊息頁管理摘要、已讀與來源網址；郵件分頁使用固定六封虛構信件。設定頁的個人郵件規則可即時測試 AND／OR 與完全網域匹配。
6. 分類頁使用八個虛構檔名。修改課程、選取可分類項目，檢查待分類、多課命中與同名衝突。沒有實際搬移功能。

## 資料與隱私

帳號 A／B 的已確認資料存於 localStorage 的 `project-b.mock.v1.student-a` 及 `project-b.mock.v1.student-b`。不同瀏覽器或裝置不會同步，重新開啟網頁需再次選擇模擬帳號。訪客不寫 localStorage。

原文、匯入表單與未確認候選只留在記憶體，沒有 drafts 儲存集合；站內切頁需確認放棄，重整及關閉會遺失。瀏覽器離開提示屬盡力提供，不保證出現。確認時只寫摘要、所選事項、原文依據片段及防重收據。

範例資料並非真實同學資料，請不要使用私人郵件、帳密或敏感原文測試。本機 UID 分區是模擬隔離，不能當作 Firebase 權限保護。確認匯入的 aiUsed=false、modelName=null；不將規則解析器冒充真實 Gemini。

## 程式分工與後續替換

| 檔案 | 責任 |
| --- | --- |
| index.html | 語意結構、主要容器、對話框與模組入口 |
| styles.css | 響應式版面、元件、狀態及可及性樣式 |
| js/app.mjs | 各頁面呈現、表單、導覽、事件與操作流程 |
| js/domain.mjs | 純功能驗證、日期提醒、郵件與檔案分類、防重指紋 |
| js/services.mjs | MockAuth、MockRepository、MockAI，集中資料讀寫與服務呼叫 |
| js/fixtures.mjs | 虛構課程、訊息、郵件及檔名 |
| tests/system.test.mjs | 可重複執行的業務與模擬服務測試 |
| server.mjs | 無套件相依的本機靜態預覽伺服器 |

後續以相同 load、save、action、preferences、receipt、confirmImport 介面替換資料層，並將 ISO 時間字串轉成 Firestore Timestamp。登入層須以真實 Firebase UID 及登入事件替換，AI 層須使用真正的結構驗證與供應商錯誤處理。不能把目前 localStorage 當成正式雲端保存。

資料保存使用 revision 檢查舊資料，匯入以確定性 ID、防重收據與單次本機快照寫入避免部分提交。本機模擬不等於 Firestore 跨裝置交易的隔離性與 Security Rules；正式串接後仍須重新完成相關驗收。

## 測試

```sh
node --test tests/system.test.mjs
```

功能驗證結果及未納入本階段的外部服務驗收，見 `測試紀錄.md`。未修改原規格、既有 PDF 或 UI 模擬圖；此資料夾可獨立作為靜態前端來源。

## GitHub Pages 發布

Project B 獨立放在 repository 的 `project-b/`，沿用 `10/30` 分支的 Pages 自動部署，不修改根目錄舊網站。正式入口：[Project B](https://chatgptlee0111-art.github.io/class_B_I002/project-b/)。[原始碼目錄](https://github.com/chatgptlee0111-art/class_B_I002/tree/10%2F30/project-b)包含前端、測試與 docs 下的規格及圖稿。服務仍為模擬版本，發布不會啟用 Google、Firebase 或真正 AI。

後續每次修改需重新測試、同步此獨立目錄、提交並推送，等待該提交的 Pages 工作流程成功後核對正式檔案；其他專案路徑應維持不變。
