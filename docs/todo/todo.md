# San Juan Online 待辦

更新日期：2026-12-26。可動工的待辦都在 [GitHub Issues](https://github.com/lathyrus-odoratus/san-juan/issues)，本頁只保留待釐清事項與完成紀錄。歷史紀錄與完成日期的依據見下方來源。

- [`ready-for-agent`](https://github.com/lathyrus-odoratus/san-juan/issues?q=is%3Aopen+label%3Aready-for-agent)：可以開始實作的票，先看 blocked by 是否都已完成。
- [`ready-for-human`](https://github.com/lathyrus-odoratus/san-juan/issues?q=is%3Aopen+label%3Aready-for-human)：需要人工驗收或確認的票。

- [issue 地圖](issue-map.html)：依賴關係圖、優先順序，以及哪些可以平行開發。線上版在測試站的 <https://sj.miao-bao.cc/issue-map.html>，也可以 clone 後用瀏覽器開啟。頁面會自動向 GitHub 更新完成狀態；只改這個檔案不會部署，測試站下次部署程式碼時才換上新版。
- [下次 todo（2027-01-01）](1-01-todo.md)

建議順序：四帳號驗收（[#37](https://github.com/lathyrus-odoratus/san-juan/issues/37)，前置已完成；[#36](https://github.com/lathyrus-odoratus/san-juan/issues/36) 可同時做）→ 離線與收場（[#69](https://github.com/lathyrus-odoratus/san-juan/issues/69) → [#49](https://github.com/lathyrus-odoratus/san-juan/issues/49)、[#71](https://github.com/lathyrus-odoratus/san-juan/issues/71) → [#70](https://github.com/lathyrus-odoratus/san-juan/issues/70)），同時進行建築效果（[#38](https://github.com/lathyrus-odoratus/san-juan/issues/38)–[#45](https://github.com/lathyrus-odoratus/san-juan/issues/45)，先完成 [#51](https://github.com/lathyrus-odoratus/san-juan/issues/51)）→ 其餘。完整排法見 issue 地圖。

## 待釐清

- [ ] **旁觀者模式**。決定加入方式、人數上限及可見資料。
- [ ] **重新部署是否保留進行中的牌局**。評估等待牌局結束、檔案或資料庫方案，並確認舊計畫中的本機身份／房間 session 保存需求是否仍適用。
- [ ] **是否放寬為 2–4 人**。目前規則固定四人。
- [ ] **是否啟用 production WebSocket transport**。
- [ ] **是否啟用 `dev` 分支保護**。與直接在 `dev` 提交的既有規範一起評估。
- [ ] **Discord callback 是否保留 `console.error`**。
- [ ] **會議時間定 9:00 或 10:00**。
- [ ] **卡圖、頭像、音效與音樂**。先確認素材來源與授權。
- [ ] **擴充牌**。目前不放入牌堆（[#31](https://github.com/lathyrus-odoratus/san-juan/issues/31)）。決定是否補齊擴充建築效果，並確認擴充新增的四張生產建築種類。

## 已完成

日期以可核對的合併、提交或同期紀錄為準。只有週記日期時標示「截至」，同一功能的細項依里程碑合併列出。

| 日期 | 已完成事項 | 依據 |
| --- | --- | --- |
| 2026-12-26 | 開發用測試玩家切換：`npm run dev` 時用一個瀏覽器就能開四人局，並切換成玩家 1–4。正式建置不包含此功能，由 CI 檢查。 | `7cb8a2c`（[#35](https://github.com/lathyrus-odoratus/san-juan/issues/35)） |
| 2026-12-26 | 對局頁填滿視窗並移除共用 header，各種寬度都不會左右捲動，懸停玩家卡片時版面不再跳動。窄螢幕要不要固定顯示玩家資訊，由 [#72](https://github.com/lathyrus-odoratus/san-juan/issues/72) 決定。 | `4aa973f`（PR #74、[#34](https://github.com/lathyrus-odoratus/san-juan/issues/34)） |
| 2026-12-26 | 對局中確認後可離開牌桌並保留座位；開局後伺服器拒絕離開房間與踢人。 | `5dcdca4`（PR #73、[#67](https://github.com/lathyrus-odoratus/san-juan/issues/67)） |
| 2026-12-26 | 訂閱房間時驗證成員資格：只有房間成員收得到更新、聊天與對局廣播，被踢出或離開後所有連線立即停止接收。 | `70ac76e`（PR #68、[#33](https://github.com/lathyrus-odoratus/san-juan/issues/33)） |
| 2026-12-26 | 對局狀態只送玩家看得到的資訊：對手手牌與牌堆只有張數，議員的選牌只有本人看得到。洗牌順序仍可能被推算，由 [#65](https://github.com/lathyrus-odoratus/san-juan/issues/65) 追蹤。 | `faf4992`（PR #66、[#32](https://github.com/lathyrus-odoratus/san-juan/issues/32)） |
| 2026-12-26 | 決定有人離開對局時的處理：離開牌桌需本人確認，座位保留，對局中不能踢人；可提前結束並選擇計分或作廢；全員離線 30 分鐘自動作廢；等待室離線 2 分鐘讓出座位，房主離線則關閉房間。 | [#67](https://github.com/lathyrus-odoratus/san-juan/issues/67)、[#49](https://github.com/lathyrus-odoratus/san-juan/issues/49)、[#69](https://github.com/lathyrus-odoratus/san-juan/issues/69)–[#71](https://github.com/lathyrus-odoratus/san-juan/issues/71) |
| 2026-12-25 | 升級 `nuxt`、`vue` 等有漏洞的依賴，清掉所有 critical 與 high。剩 13 個 moderate 在建置與測試工具，等上游更新。本機 Node 需 22.23.4（`.nvmrc`）。 | `35c8717`（[#63](https://github.com/lathyrus-odoratus/san-juan/issues/63)） |
| 2026-12-25 | 牌堆改回基本版 110 張。 | `d214064`（PR #64、[#31](https://github.com/lathyrus-odoratus/san-juan/issues/31)） |
| 2026-12-25 | 待辦整理成 32 張票。同時結案三項：「同輪重複選職業」因引擎已阻擋同一回合重複選擇，有重現步驟再另開；「回顧早期靜態版面草稿」已被後來的頁面取代；「補登等待室交付紀錄」的驗收併入 [#37](https://github.com/lathyrus-odoratus/san-juan/issues/37)。另決定一個人可以主持多個房間，不加伺服器端限制。 | [#31](https://github.com/lathyrus-odoratus/san-juan/issues/31)–[#62](https://github.com/lathyrus-odoratus/san-juan/issues/62) |
| 2026-12-25 | 確認終局時機：有人達到 12 棟後，該次建造階段結束就計分。修正詞彙表、遊戲流程與卡牌文件。 | `a79f935` |
| 2026-12-25 | 修補 Socket 連線的 DoS 漏洞：`engine.io` 升級到 6.6.13，並一起升級 `ws`（8.23.4）、`engine.io-client`（6.6.9）、`socket.io-adapter`（2.5.9）。 | `40ca656`、[CI run 51799391643](https://github.com/lathyrus-odoratus/san-juan/actions/runs/51799391643) |
| 2026-12-25 | 清掉 CI 的 7 個 annotation 警告：`checkout`、`setup-node`、`upload-artifact` 升級到 v7（Node 24 runtime），修正遊戲頁 4 個 ESLint 換行警告。 | `72a879b`、[CI run 51794284486](https://github.com/lathyrus-odoratus/san-juan/actions/runs/51794284486) |
| 2026-12-18 | 既有玩家可從大廳回到房間或對局：公開列表對自己的對局顯示「返回遊戲」，未加入者不顯示加入入口；大廳「我的房間」列出自己所在的房間，含私人房間。重新部署後房間不保留，見待釐清。 | `b4d89c3`、`1945bbc`（#25） |
| 2026-12-18 | 登出後回到首頁。「未登入時導向登入頁」以此結案，直接開啟 `/lobby`、`/room/:id`、`/game/:id` 不另做導向。 | `5dd95b0` |
| 2026-12-11 | 修正建立房間按鈕連點時重複送出。 | `5ceca49` |
| 2026-12-11 | 遊戲頁確認離開後回到大廳，並更新單元測試。 | `8f72360`、`55065ab` |
| 2026-12-11 | 更新 AGENTS.md，允許直接在 `dev` 修改及提交。 | `a40b3f6` |
| 2026-12-05 | 暱稱登入。 | `6403eb0` |
| 2026-12-05 | Header 品牌連回首頁、首頁提供大廳與登入入口、SSR 取得登入狀態、全寬 header、亮暗切換與 header E2E。 | `153155b`（#30） |
| 2026-12-05 | `dev` 接上 Dokploy 自動部署及健康檢查。 | `ae7d75c`（#23） |
| 2026-12-05 | 確定 Node 26 為升級目標。 | `6bb4861`（#24） |
| 2026-10-24 | 文件變更略過 CI。 | `8aad8ad`（#21） |
| 2026-10-23 | server-authoritative 牌局、五職業 Socket 行動、依登入玩家定位座位、行動彈窗重開、中文事件紀錄、刷新及重連取回狀態、終局排名。 | `a637b3b`（#18） |
| 2026-10-23 | 修正 E2E hydration 時序，拆開 GHCR 與 NAS 部署工作。 | `9417f61`（#19）、`78fe212`（#20） |
| 截至 2026-10-23 | Dokploy 測試站及 Discord OAuth redirect 已設定。 | [10/23 紀錄](archive/10-23-todo.md#本次已完成) |
| 2026-09-05 | 五職業行動與回合結束流程、手牌上限棄牌、終局計分、結果 API、LocalStorage 工具與 migration／備份／分頁同步，以及當時的持久化 E2E。現行牌局刷新以 server 為準。 | `8939fbe`（#17）、`d3af3c4` |
| 2026-09-04 | 房間狀態即時同步修正、引擎初始化、確定性洗牌、四人開局、職業選擇、四人桌面與操作彈窗。初版離開遊戲確認流程亦在此階段完成。 | `be0a753`（#13）、`09f7922`（#14）、`4b32d03`（#15）、`27f5d72`（#16） |
| 2026-08-28 | 修正 Socket.io 開發環境掛載與 Discord Client Secret 驗證流程，設定 Node 22 本機版本。 | `419b841`、`26fb294` |
| 2026-08-21 | 四格房間等待室、房主標示、準備／開始／踢出／離開流程、聊天室與 Discord 身分還原。 | `c99b827`、[8/21 紀錄](archive/8-21-todo.md) |
| 2026-08-14 | 大廳串接公開房間列表與房間頁基礎流程。 | `1afe470`（#12） |
| 2026-07-17 | 房間 REST API、房間 Socket 事件、遊戲 state／result／log API 與基礎測試。 | `20ed07e`（#8）、[7/10 紀錄](archive/07-10-todo.md) |
| 2026-07-04 | Discord 登入／callback／登出／使用者資料 API、`useAuth` 與 callback mock 測試。 | `3975771`（#6）、`be16b87` |
| 2026-07-03 | 五張 cost-6 建築的基本 VP 改為 0，另由終局規則計分。 | `35ee05f`（#4） |
| 2026-06-26 | Nuxt 頁面及 layout 骨架、composables、核心型別、`.env.example`、遊戲 JSON 與欄位驗證測試。 | `f81f207`（#2）、`d374b67`（#3） |
| 截至 2026-06-26 | AGENTS.md、README 開發流程與 SDD／線稿／詞彙表／API 文件的早期規格整理。 | `4f9cb94`、[整體任務清單](archive/overall-task-list.md) |
| 截至 2026-06-13 | 21 項早期架構與 UI 決策、補充線稿與規則文件已有紀錄。個別決策日未載明。 | `dc05858`、[決策紀錄](archive/pending-decisions.md) |
| 2026-06-12 | 整理卡片列表與勝負判定規則。 | `4b95dff`、`5ced4d1` |

## 來源

[5/15](archive/5-15-todo.md) · [6/26](archive/06-26-todo.md) · [7/03](archive/07-03-todo.md) · [7/10](archive/07-10-todo.md) · [8/21](archive/8-21-todo.md) · [10/23](archive/10-23-todo.md) · [12/05](archive/12-05-todo.md) · [整體任務清單](archive/overall-task-list.md) · [遊戲流程實作計畫](archive/game-flow-implementation-plan.md)
