# Todo 2027-01-01

依賴關係、優先順序與平行開發的完整排法見 [issue 地圖](issue-map.html)（線上版：<https://sj.miao-bao.cc/issue-map>）。目前剩 31 項工作，其中 19 項可以直接開始，另有 2 項需要人工（截至 2026-12-26）。

目標：完成四人驗收，並讓「有人離線」不再卡住對局。

## 高優先（本週必須完成）

四人驗收的前置都已完成，約好時間就能進行。[#36](https://github.com/lathyrus-odoratus/san-juan/issues/36) 可以同時做，但驗收期間先不要推送。

- [x] [#67](https://github.com/lathyrus-odoratus/san-juan/issues/67) 對局中可確認後離開牌桌，座位保留且不能踢人
- [x] [#34](https://github.com/lathyrus-odoratus/san-juan/issues/34) 對局頁填滿視窗並移除共用 header
- [ ] [#36](https://github.com/lathyrus-odoratus/san-juan/issues/36) 補上終局時機測試
- [ ] [#37](https://github.com/lathyrus-odoratus/san-juan/issues/37) 四個 Discord 帳號驗收完整一局（人工）
  - 前置 [#34](https://github.com/lathyrus-odoratus/san-juan/issues/34)、[#67](https://github.com/lathyrus-odoratus/san-juan/issues/67) 都已合併
  - 需要先約好四個人的時間；驗收期間不要推送 `dev`，重新部署會清除牌局

## 中優先（本週目標）

- [ ] [#51](https://github.com/lathyrus-odoratus/san-juan/issues/51) 遊戲紀錄改為結構化事件（建築效果都會新增紀錄，先做可避免重工）
- [ ] [#69](https://github.com/lathyrus-odoratus/san-juan/issues/69) 對局中顯示玩家離線狀態（完成後才能做 [#49](https://github.com/lathyrus-odoratus/san-juan/issues/49)、[#70](https://github.com/lathyrus-odoratus/san-juan/issues/70)、[#71](https://github.com/lathyrus-odoratus/san-juan/issues/71)）
- [ ] [#46](https://github.com/lathyrus-odoratus/san-juan/issues/46) 在大廳輸入房間碼加入房間（完成後才能做 [#48](https://github.com/lathyrus-odoratus/san-juan/issues/48)、[#56](https://github.com/lathyrus-odoratus/san-juan/issues/56)）
- [x] [#35](https://github.com/lathyrus-odoratus/san-juan/issues/35) 開發用測試玩家切換（用法見 [README](../../README.md#一個人測四人局)，之後測試建築效果會用到）
- [ ] [#62](https://github.com/lathyrus-odoratus/san-juan/issues/62) 核對價格牌與 NAS 連線（人工）

## 低優先（有餘力再做）

- [ ] [#38](https://github.com/lathyrus-odoratus/san-juan/issues/38)、[#39](https://github.com/lathyrus-odoratus/san-juan/issues/39) 第一批建築效果，等 [#51](https://github.com/lathyrus-odoratus/san-juan/issues/51) 完成後開始
- [ ] [#55](https://github.com/lathyrus-odoratus/san-juan/issues/55) 同步 SDD、API 清單與規則文件
- [ ] [#47](https://github.com/lathyrus-odoratus/san-juan/issues/47) 大廳房間列表每 5 秒自動更新（與 [#46](https://github.com/lathyrus-odoratus/san-juan/issues/46) 改同一頁，由同一人接著做）
- [ ] [#75](https://github.com/lathyrus-odoratus/san-juan/issues/75) 清除 `glob` 與 `minimatch` 的中等風險警示（等上游更新，正式環境不受影響）

## 待釐清（需討論後才能動）

- [ ] 確認 issue 地圖的優先順序，並分配負責人
- [ ] [#72](https://github.com/lathyrus-odoratus/san-juan/issues/72) 視窗寬 860px 以下，對手的建築與貨物資訊要不要一直顯示
  - 現況：預設 `hover`，滑過才顯示；為了不讓版面晃動，隱藏時仍保留空間。遊戲後期建築變多，手機上會留下大塊空白（模擬 390px 寬、12 棟建築，每張玩家卡片約 235px 高，沒滑過時右側全空）
  - 建議：860px 以下一直顯示。空間已經占用，手機也沒有滑鼠可以停留
  - 代價：`hover`／`always` 設定在窄螢幕失去作用，也與[線稿](../wireframe/layout-draft.md)「預設 `hover`」不同，決定後要同步更新線稿
- [ ] [#65](https://github.com/lathyrus-odoratus/san-juan/issues/65) 洗牌順序不能被玩家推算：確認規格後改標 `ready-for-agent`
- [ ] [#26](https://github.com/lathyrus-odoratus/san-juan/issues/26) commit message 用中文或英文
- [ ] [#28](https://github.com/lathyrus-odoratus/san-juan/issues/28) 版本號什麼時候升
- [ ] 是否關閉已處理的 issue：[#1](https://github.com/lathyrus-odoratus/san-juan/issues/1)（內容已封存）、[#5](https://github.com/lathyrus-odoratus/san-juan/issues/5)（登入已完成，可等 [#37](https://github.com/lathyrus-odoratus/san-juan/issues/37) 驗收後關閉）、[#27](https://github.com/lathyrus-odoratus/san-juan/issues/27)（待辦已改放 GitHub Issues）
- [ ] 其他長期待釐清事項見 [todo.md](todo.md#待釐清)

## 提醒

- 本機請先切到 Node 26.15.1（`nvm use`，版本寫在 `.nvmrc`），再執行 `npm ci`。Node 26 內建 npm 11，不用另外安裝 npm。
- 不要執行 `npm install`，在 macOS 上會移除 lockfile 的跨平台依賴並弄壞 CI。
