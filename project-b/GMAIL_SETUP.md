# Gmail 唯讀通知整理

網站入口：[Project B](https://chatgptlee0111-art.github.io/class_B_I002/project-b/)。開啟「重要訊息 → Gmail 與篩選示範」，往下找到「Gmail 通知整理」。上方六封信件仍是固定示範資料，下方才是真實 Gmail 連線。

## 管理員首次設定

1. 以專案管理員登入 [Google Cloud 的 Gmail API 頁](https://console.cloud.google.com/apis/library/gmail.googleapis.com?project=porjectb)，確認專案 ID 為 **porjectb**，按啟用（若已啟用會顯示管理）。
2. 在 [Google Auth Platform](https://console.cloud.google.com/auth/overview?project=porjectb) 檢查品牌資訊、目標對象與資料存取範圍。加入 `https://www.googleapis.com/auth/gmail.readonly`。
3. 若為 External / Testing，在 Audience 的 Test users 加入要使用的 Google 帳號。測試模式的 Gmail 授權可能到期，屆時重新連線即可。不要為了測試直接公開發布 OAuth 應用。
4. 沿用 Firebase 已設定的 Google OAuth Web Client，回呼網址應包含 `https://porjectb.firebaseapp.com/__/auth/handler`；不要改用舊專案的回呼網址。本版以 Firebase 重新驗證取得額外 Gmail 唯讀權限，沒有在前端放 client secret。
5. 若提供外部多人正式使用，需依 Google 受限制 Gmail 權限政策處理應用驗證、隱私揭露與所需審查；學校 Workspace 也可能需要管理員允許。取得 API 權限不代表使用者已授權讀信。

本次開發時 Cloud 設定頁要求重新登入，未確認 API 啟用狀態、OAuth Audience 或測試使用者名單，也未代替使用者授權真實信箱。程式完成與 Google 專案設定完成是兩個獨立步驟。

## 使用步驟

1. 使用 Google 帳號登入 Project B，建立學期並選為目前學期；可先加入課程。
2. 到 Gmail 通知整理按「連線 Gmail（唯讀）」，在 Google 視窗選擇與 Project B 相同的帳號並同意讀信。此步驟需由信箱本人完成。如果瀏覽器阻擋視窗，允許本站彈出視窗，或改用 Safari / Chrome 開啟。
3. 搜尋預設近 30 天的通知，或輸入 `newer_than:30d from:老師信箱`、`subject:作業` 等 Gmail 搜尋條件。每頁最多 25 封，可載入下一頁。個人設定中的寄件者、完全匹配網域與主旨規則可再篩選清單；不是 Gmail 端的權限限制。
4. 按「讀取與整理」才取得單封信的內文。可先編輯或刪減準備整理的文字；超過 6000 字會顯示前段截斷提醒。附件及 eeclass 登入頁不會讀取。
5. 勾選同意將此文字、寄件日期與本學期課名送至 Gemini，產生摘要及最多六個事項候選。AI 使用既有 `i002-1030` Firebase AI Logic 服務；原始信件不會自動送到聊天歷史。
6. 在公告草稿頁核對摘要、日期、時間、課程與原文依據；候選事項預設不勾選。確認保存後，摘要、採用事項與短原文依據寫至目前登入者的 Project B Firestore。相同帳號、學期與文字會防止重複匯入。只有通知連結的信件不能還原 eeclass 內文。

## 保存與錯誤

- Gmail 權杖不寫入 localStorage、Firestore、日誌或 GitHub；清單與信件預覽僅留本頁記憶體，重新整理或登出清除。離開郵件頁清除內文預覽，轉交的公告草稿則保留供核對。
- 不寄信、不刪信、不改已讀標記；沒有離線排程或關閉網頁後同步。
- 「中斷本頁連線」會清除本頁權杖與信件，並不撤銷 Google 的既有授權。要撤銷，可到 [Google 帳號連線管理](https://myaccount.google.com/connections) 移除本應用；這可能同時撤銷這個 OAuth Client 的其他授權。
- 401：重新連線；403：檢查 Gmail 權限與學校政策；SERVICE_DISABLED：啟用 Gmail API；429：稍後重試。AI 格式不完整、無原文依據或逾時均不保存資料，可重試。

## 開發檔案

- `js/gmail-service.mjs`：Gmail 唯讀 API、分頁、MIME 解析與錯誤。
- `js/gmail-ai.mjs`：Gemini 草稿與原文依據檢查。
- `js/gmail.mjs`：連線、搜尋、預覽、同意、草稿交接及帳號清理。
- `js/firebase-client.mjs`：相同帳號的 Gmail 唯讀重新授權、AI 匯入收據。
- `tests/gmail.test.mjs`：API 替身、編碼、錯誤、AI 候選及保存防重測試；不讀真實信件。

官方文件：[Gmail 權限](https://developers.google.com/workspace/gmail/api/auth/scopes)、[OAuth 測試模式](https://developers.google.com/identity/protocols/oauth2/production-readiness/policy-compliance)、[Firebase Google 登入](https://firebase.google.com/docs/auth/web/google-signin)。
