# Project B 前端（Google 登入與 Firestore）

依 Project B 最終系統規格書 2.1 開發，使用 HTML、CSS、原生 JavaScript ES Modules 與 Firebase。

## 登入與雲端資料

- 正式帳號使用 Firebase Authentication Google Provider；個人資料以 Google UID 分區，儲存於 Cloud Firestore。
- 使用 Firebase 專案 `porjectb` 的 Web App，SDK 固定為 `13.4.0`。瀏覽器端 Firebase config 是公開識別設定，不包含服務帳戶私鑰或 OAuth secret。
- Firestore 預設資料庫及規則檔位於本專案；資料路徑為 `users/{uid}/...`。規則只允許本人存取，並限制文件欄位、型別、長度和版本。
- 前端雲端讀寫程式已接入；使用者已在 Firebase Console 啟用 Google Provider、建立 Firestore 並回報 Rules 已發布。Authorized domains、實際 Google 登入、雲端讀寫及跨裝置同步尚未驗收。不啟用離線持久化或背景排隊。離線時保留表單並提示重試；其他裝置登入後按「更新」重新讀取。
- 未確認公告原文與 AI 草稿只留在目前頁面的記憶體。訪客示範使用獨立記憶體資料，重整後重設。
- 原本模擬帳號的 localStorage 資料不會自動搬到 Firestore。首次使用 Google 帳號會看到雲端空白資料，可自行新增學期及課程。
- 本階段仍未串接 eeclass、Gemini、Gmail、Google 日曆、推播或實際檔案搬移。

## 本機啟動

Windows 電腦已安裝 Node.js 時，執行 `node server.mjs`，再開啟 `http://localhost:4173`。請保留命令視窗，結束時按 Ctrl+C。

Google 登入本機測試需 Firebase Authentication 已啟用 Google Provider，且 Firebase Console 的 Authorized domains 包含 `localhost`。正式 GitHub Pages 使用 `chatgptlee0111-art.github.io`，也必須列在 Authorized domains。

## Firestore 規則

Firebase Security Rules 設定在 `firestore.rules`，CLI 設定在 `firebase.json`。程式指向 `porjectb` 專案的預設 Firestore database。使用者已確認 Google Provider 啟用、資料庫建立及 Rules 發布；edition、位置與 Authorized domains 尚未核實，實際登入及讀寫仍待驗收。

部署規則與 GitHub Pages 網站發布是分開操作；部署規則會替換 Firebase 專案目前的規則。此檔保留舊 `/planners/{uid}` 規則，部署前仍需先在 Emulator 驗證。

```sh
firebase emulators:exec --project porjectb --only firestore "node --test tests/system.test.mjs"
firebase deploy --only firestore:rules --project porjectb
```

Google 登入若回報 unauthorized-domain，請在 Firebase Console 的 Authentication → Settings → Authorized domains 加入目前主機。若顯示 operation-not-allowed，請啟用 Google 登入提供者。

## 操作功能

1. 使用 Google 帳號登入；也可選訪客示範模式。Google 帳號資料存 Firestore，訪客資料不連雲端。
2. 在設定維護學期與提醒；課表頁管理課程及每週時段。
3. 在行事曆管理作業與考試，支援列表／月曆、篩選、完成及軟刪除。
4. 公告頁貼入虛構文字或載入範例，使用模擬分析後逐筆核對，再確認保存。Firebase 只保存確認後的摘要和選取事項。
5. 訊息頁管理公告摘要；郵件分頁使用六封固定虛構郵件，不呼叫 Gmail。
6. 分類頁使用八個固定虛構檔名；只預覽分類結果，不搬移或上傳真實檔案。

## 程式分工

| 檔案 | 用途 |
| --- | --- |
| `index.html`、`styles.css` | 頁面骨架與響應式介面 |
| `js/app.mjs` | 導覽、表單、畫面與操作流程 |
| `js/domain.mjs` | 驗證、提醒、分類及防重指紋 |
| `js/firebase-client.mjs` | Firebase Google 登入及 Firestore repository |
| `js/firebase-config.mjs` | 公開 Firebase Web App 設定與鎖定 SDK 版本 |
| `js/services.mjs`、`js/fixtures.mjs` | 訪客示範用模擬服務與虛構資料 |
| `firestore.rules` | UID 隔離、欄位驗證及版本規則 |
| `firebase.json`、`firestore.indexes.json` | Firebase CLI 與 Firestore 索引設定 |
| `tests/system.test.mjs` | 本機模擬服務及業務規則測試 |

## 測試與發布

執行 `node --check js/app.mjs`、`node --check js/firebase-client.mjs` 及 `node --test tests/system.test.mjs`。

Project B 網站發佈於 GitHub Pages 的 `project-b/` 子目錄，不影響 repository 根目錄舊網站。正式入口：[Project B](https://chatgptlee0111-art.github.io/class_B_I002/project-b/)。網站發布後須確認該提交的 Pages 部署與正式檔案；Firestore 規則另行部署。
