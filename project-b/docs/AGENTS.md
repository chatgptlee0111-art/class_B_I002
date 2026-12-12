# Project B 開發與發布

- 使用者要求：Project B 每次修改後，需重新上傳 GitHub、等待 GitHub Pages 部署成功並核對正式檔案，再提供正式網址。無法完成時如實回報，不把本機完成當作已上線。
- Repository：https://github.com/chatgptlee0111-art/class_B_I002.git；Pages 發布分支：`10/30`。
- Project B 遠端全部放在 `project-b/`；正式網址：https://chatgptlee0111-art.github.io/class_B_I002/project-b/ 。禁止覆蓋 repository 根目錄的舊網站、其他專案、或改變整站發布來源。
- 開發來源為本資料夾 `frontend/`；將其中 index.html、styles.css、js、tests、package.json、server.mjs、firebase.json、.firebaserc、firestore.rules、firestore.indexes.json、README.md、測試紀錄.md 與啟動前端.cmd 對應至遠端 `project-b/`。規劃書、最終規格、PDF 與 UI 圖放在 `project-b/docs/`，保持此專案自成目錄。
- Project B 專用發布副本在 `../.deploy-project-b`。發布前核對狀態、同步最新遠端 `10/30`，保留其他路徑；只暫存與提交 `project-b/`。不得 force push。
- 前端發布前執行 `node --test tests/system.test.mjs` 與適用的語法檢查；影響操作／版面時補做瀏覽器驗證。修改 Firestore Rules 時另以 Emulator 驗證。
- 不上傳 tmp、node_modules、瀏覽器本機資料、服務帳戶私鑰、OAuth secrets、權杖與測試私人內容。Firebase Web 公開設定可放在前端；本專案 Firebase 目標為 `porjectb`。變更登入設定或部署 Rules 前，先確認 Console 目前選取 `porjectb` 並檢查現有 Rules；保留仍在使用的集合權限（包含 `/planners/{uid}`，若該路徑仍有使用者）。
- 上傳後核對該 commit 的 Pages workflow 成功，並比對正式 index.html、styles.css 及各 JavaScript 模組。使用者此要求是後續修改工作的固定步驟，不代表建立檔案監看器或定時自動化。
