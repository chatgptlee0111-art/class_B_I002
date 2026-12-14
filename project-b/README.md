# Project B 前端（Google 登入與 Firestore）

依 Project B 最終系統規格書 2.1 開發，使用 HTML、CSS、原生 JavaScript ES Modules 與 Firebase。

## 登入與雲端資料

- 正式帳號使用 Firebase Authentication Google Provider；個人資料以 Google UID 分區，儲存於 Cloud Firestore。
- 使用 Firebase 專案 `porjectb` 的 Web App，SDK 固定為 `13.4.0`。瀏覽器端 Firebase config 是公開識別設定，不包含服務帳戶私鑰或 OAuth secret。
- Firestore 預設資料庫及規則檔位於本專案；資料路徑為 `users/{uid}/...`。規則只允許本人存取，並限制文件欄位、型別、長度和版本。
- 前端雲端讀寫程式已接入；使用者已在 Firebase Console 啟用 Google Provider、建立 Firestore 並回報 Rules 已發布。Authorized domains、實際 Google 登入、雲端讀寫及跨裝置同步尚未驗收。不啟用離線持久化或背景排隊。離線時保留表單並提示重試；其他裝置登入後按「更新」重新讀取。
- 未確認公告原文與 AI 草稿只留在目前頁面的記憶體。訪客示範使用獨立記憶體資料，重整後重設。
- 原本模擬帳號的 localStorage 資料不會自動搬到 Firestore。首次使用 Google 帳號會看到雲端空白資料，可自行新增學期及課程。
- eeclass 與網頁關閉時的提醒尚未串接；已新增 Gmail 匯入事項與 Google 日曆同步、提醒設定。Google 日曆首次授權前需依下方步驟啟用 Calendar API 及 OAuth 範圍。

## 本機啟動

Windows 電腦已安裝 Node.js 時，執行 `node server.mjs`，再開啟 `http://localhost:4173`。請保留命令視窗，結束時按 Ctrl+C。

Google 登入本機測試需 Firebase Authentication 已啟用 Google Provider，且 Firebase Console 的 Authorized domains 包含 `localhost`。正式 GitHub Pages 使用 `chatgptlee0111-art.github.io`，也必須列在 Authorized domains。

## Firestore 規則

Firebase Security Rules 設定在 `firestore.rules`，CLI 設定在 `firebase.json`。程式指向 `porjectb` 專案的預設 Firestore database。使用者已確認 Google Provider 啟用、資料庫建立及 Rules 發布；edition、位置與 Authorized domains 尚未核實，實際登入及讀寫仍待驗收。

部署規則與 GitHub Pages 網站發布是分開操作；部署規則會替換 Firebase 專案目前的規則。此檔保留舊 `/planners/{uid}` 規則，部署前仍需先在 Emulator 驗證。

Google 日曆功能新增了事項同步欄位與提醒偏好欄位。這些規則目前只在本機來源檔；正式啟用前須確認 Firebase Console 選取 `porjectb`、比對目前線上規則並在 Firestore Emulator 驗證，再部署 `firestore.rules`。未發布新規則前，線上 Google 登入帳號無法保存這些新增欄位。

```sh
firebase emulators:exec --project porjectb --only firestore "node --test tests/system.test.mjs"
firebase deploy --only firestore:rules --project porjectb
```

Google 登入若回報 unauthorized-domain，請在 Firebase Console 的 Authentication → Settings → Authorized domains 加入目前主機。若顯示 operation-not-allowed，請啟用 Google 登入提供者。

## 操作功能

### Gmail 通知整理

已新增真實 Gmail 唯讀連線與 Gemini 摘要／行程草稿。入口為「重要訊息 → Gmail 與篩選示範」下方的 Gmail 通知整理；Google Cloud 首次設定與操作方式請見 [GMAIL_SETUP.md](./GMAIL_SETUP.md)。本機虛構資料測試完成，真實 Gmail API 啟用與帳號授權仍待設定及驗收；上方固定示範郵件維持獨立。

1. 使用 Google 帳號登入；也可選訪客示範模式。Google 帳號資料存 Firestore，訪客資料不連雲端。
2. 在設定維護學期與提醒；課表頁管理課程及每週時段。
3. 在行事曆管理作業與考試，支援列表／月曆、篩選、完成及軟刪除。
4. 公告頁貼入虛構文字或載入範例，使用模擬分析後逐筆核對，再確認保存。Firebase 只保存確認後的摘要和選取事項。
5. 訊息頁管理公告摘要；郵件分頁上方使用六封固定虛構郵件，下方提供額外授權的 Gmail 唯讀連線與 Gemini 草稿。
6. 分類頁使用八個固定虛構檔名；只預覽分類結果，不搬移或上傳真實檔案。

### Google 日曆同步與提醒

在「個人設定 → Google 日曆同步與提醒」連結 Google 帳號後，手動新增事項及 Gmail 整理候選可分別選擇同步到使用者的主要 Google 日曆；日期型事項會建立全天事件，含時間事項依截止／考試時間建立事件。可在設定選預設通知時間（不提醒、5、10、15、30、60、120 分鐘或 1 天）及通知方式，單一事項也可覆寫通知時間。已同步事項編輯、取消同步或刪除時會更新或移除對應 Google 事件。

首次設定：在 Google Cloud 專案 `porjectb` 啟用 [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com?project=porjectb)，並確認 OAuth 同意畫面含 `https://www.googleapis.com/auth/calendar.events.owned` 範圍及測試帳號。OAuth 審查或測試使用者限制由 Google Cloud 專案管理員處理。使用者需先登入 Project B，再至個人設定按「連結 Google 日曆」並同意權限；OAuth 權杖只留在目前分頁記憶體，重整後需重新連結。授權完成後待同步事項會補送。Google Calendar API 未啟用或 OAuth 未核准時，Project B 仍會保存事項並顯示未同步原因。

Google 日曆事件由 Google Calendar API 寫入，通知依 Google 日曆帳戶、裝置及通知設定發送，因此網站不需保持開啟。Google 每個事件最多允許 5 個提醒覆寫；本介面每個同步事件只設定一個通知時間。請參閱 [事件提醒設定](https://developers.google.com/workspace/calendar/api/concepts/reminders) 與 [Calendar API 授權範圍](https://developers.google.com/workspace/calendar/api/auth)。

## 程式分工

### AI 學習助理（2026-12-13）

登入或進入訪客示範後，點右下角「AI 學習助理」。今日安排與本週待辦直接查詢本機資料；輸入「新增明天下午三點「電子學作業」」、「把「電子學作業 04」改到12/18 18:30」或「刪除「電子學作業 04」」會產生可編輯草稿或刪除確認，確認後透過原 repository 儲存。重名事項先選目標；不支援的範圍不推測。課程時段仍在課表管理。

一般問答使用與 20261030 專案相同的 Firebase AI Logic / Gemini 服務（`i002-1030`，模型 `gemini-3.5-flash-lite`），以獨立命名 Firebase App 初始化並啟用既有 App Check。這會共用原 AI 專案的服務設定與額度。Project B 登入及 Firestore 仍使用 `porjectb`；助理不初始化舊專案的登入或資料庫，也不讀取舊專案行程。前端僅含 Firebase Web 公開設定及 reCAPTCHA 公開網站金鑰。

問答前需勾選傳送同意；課程與待辦預設不附上，另勾選才傳目前學期課名、最多 70 個時段及 100 筆事項摘要。備註、原始公告與郵件不會自動附上。聊天與未確認草稿只留在目前頁面記憶體，重新整理、清除對話或切換帳號後清空。額度、驗證、網路或逾時錯誤會保留輸入供重試。正式 AI 需在既有 App Check 允許的網站測試，請勿為本機測試停用保護。

手動貼入的公告抽取與檔案分類仍採模擬服務；Gmail 分頁現在另提供唯讀連線與 Gemini 草稿，請見下方設定說明。

## 課程檔案上傳

「檔案整理」會依所有課程建立專屬資料夾。Google 登入後可選取多個檔案上傳、下載或刪除；每檔最多 20 MB。物件路徑包含登入者 UID，Storage Rules 僅允許該帳號讀寫自己的課程檔案。

雲端上傳需先在 Firebase Console 建立 Storage bucket，並依 Console 顯示的名稱填入 `js/firebase-config.mjs` 的 `storageBucket`，再部署 `storage.rules`（`firebase deploy --only storage --project porjectb`）。若 Firebase 專案尚未啟用 Storage，Console 可能要求 Blaze 計費方案；此程式不會變更計費設定，未完成設定時上傳按鈕會停用並顯示原因。訪客示範模式不保存任何檔案。

| 檔案 | 用途 |
| --- | --- |
| `index.html`、`styles.css` | 頁面骨架與響應式介面 |
| `js/app.mjs` | 導覽、表單、畫面與操作流程 |
| `js/domain.mjs` | 驗證、提醒、分類及防重指紋 |
| `assistant.css`、`js/assistant.mjs` | AI 對話介面、確認草稿及操作流程 |
| `js/assistant-domain.mjs` | 日期指令解析、目標比對及摘要資料 |
| `js/assistant-service.mjs` | 獨立初始化 Firebase AI Logic、模型及錯誤處理 |
| `js/firebase-client.mjs` | Firebase Google 登入、Firestore repository 與 Google Calendar API |
| `storage.rules` | Firebase Storage 檔案 UID 隔離與 20 MB 上限 |
| `js/firebase-config.mjs` | 公開 Firebase Web App 設定與鎖定 SDK 版本 |
| `js/services.mjs`、`js/fixtures.mjs` | 訪客示範用模擬服務與虛構資料 |
| `firestore.rules` | UID 隔離、欄位驗證及版本規則 |
| `firebase.json`、`firestore.indexes.json` | Firebase CLI 與 Firestore 索引設定 |
| `tests/system.test.mjs` | 本機模擬服務及業務規則測試 |

## 測試與發布

測試前請使用下列 CSV 檢核表。學生只填「學生操作測試檢核表」；狀態選「未測試／通過／失敗／不會操作／不適用」，正常操作填「通過」，異常填「失敗」並在問題備註說明；尚未執行或受阻時保留「未測試」。AI 技術檢核表由維護者更新；「靜態符合」不代表實際登入或雲端流程已通過。

請使用本人有權操作的測試帳號與虛構課程／郵件內容，不要把學號、私人郵件全文、密碼或授權權杖寫入檢核表。Gmail、Google 日曆和檔案上傳案例分別需要 Gmail API/OAuth、Calendar API/OAuth、Firebase Storage bucket 設定；未設定時記為未測試並在問題備註說明，不要勾通過。

- [學生操作測試檢核表 CSV](./testing/學生操作測試檢核表.csv)
- [AI 技術檢核表 CSV](./testing/AI技術檢核表.csv)

執行 `node --check js/app.mjs`、`node --check js/firebase-client.mjs`、`node --check js/assistant.mjs` 及 `node --test tests/*.test.mjs`。

Project B 網站發佈於 GitHub Pages 的 `project-b/` 子目錄，不影響 repository 根目錄舊網站。正式入口：[Project B](https://chatgptlee0111-art.github.io/class_B_I002/project-b/)。網站發布後須確認該提交的 Pages 部署與正式檔案；Firestore 規則另行部署。
