# 聖胡安桌遊 API 列表

## REST API

### 會員（Auth / User）

> **[已決策 #1 #3]** V0.1 僅使用 Discord OAuth2，不保留長期 token。以下 email/password 系列 API **延後實作**，暫不開發。

| 方法 | 路徑 | 說明 |
|------|------|------|
| POST | `/api/auth/register` | 註冊帳號 |
| POST | `/api/auth/verify-email` | 驗證信箱 |
| POST | `/api/auth/login` | 登入，回傳 token |
| POST | `/api/auth/logout` | 登出，撤銷 token |
| GET | `/api/users/info` | 取得自己的帳號資料 |
| PUT | `/api/users/info` | 更新個人資料（暱稱、頭像）|
| PUT | `/api/users/change-password` | 修改密碼 |
| POST | `/api/users/forget-password` | 忘記密碼 |
| PUT | `/api/users/reset-password` | 重設密碼 |

#### 現行登入 API（Discord／暱稱）

登入狀態存在加密的 httpOnly cookie `sj_session`。上次登入存在 `sj_last_login`（30 天），登出後仍保留，見 SDD 5.1。

| 方法 | 路徑 | 說明 |
|------|------|------|
| GET | `/api/auth/discord/login` | 導向 Discord 授權頁 |
| GET | `/api/auth/discord/callback` | Discord 授權回呼，建立 session 並記住上次登入；失敗導回 `/login?error=AUTH_ERROR` |
| POST | `/api/auth/guest/login` | 以暱稱登入（1–20 字元），回傳 `PlayerProfile`；已用 Discord 登入時回 `409 ALREADY_LOGGED_IN` |
| POST | `/api/auth/guest/resume` | 以上次的暱稱繼續，沿用同一個 `playerId`；沒有上次的暱稱紀錄回 `404 NO_LAST_LOGIN`，已用 Discord 登入回 `409 ALREADY_LOGGED_IN` |
| GET | `/api/auth/last-login` | 回傳 `{ lastLogin: { provider, username } \| null }`，不含 `playerId` |
| DELETE | `/api/auth/last-login` | 清除上次登入紀錄（「不是我」） |
| POST | `/api/auth/logout` | 結束登入 session，保留上次登入紀錄 |
| GET | `/api/users/info` | 取得目前登入的 `PlayerProfile`；未登入回 `401 AUTH_ERROR` |

#### 開發專用 API

只在 `npm run dev` 存在，正式建置不包含。

| 方法 | 路徑 | 說明 |
|------|------|------|
| POST | `/api/dev/games` | 以四位測試玩家建立私人房間並開局，回傳 `Room` |

### 大廳 / 房間（Lobby / Room）

| 方法 | 路徑 | 說明 |
|------|------|------|
| GET | `/api/rooms` | 列出公開房間（可篩選狀態）|
| GET | `/api/rooms/mine` | 列出自己所在、可以回去的房間（含私人房間；排除已關閉及對局已結束者），供大廳「我的房間」使用 |
| POST | `/api/rooms` | 建立房間 |
| GET | `/api/rooms/:roomId` | 查詢房間詳細資料 |
| POST | `/api/rooms/:roomId/join` | 加入房間；`:roomId` 也可以填房間碼，忽略前後空白與大小寫。已在房間內的玩家直接拿到房間（開局後也是）。房間不存在回 `404 ROOM_NOT_FOUND`，已滿回 `409 ROOM_FULL`，已開局回 `409 ROOM_NOT_JOINABLE` |
| POST | `/api/rooms/:roomId/leave` | 離開房間，放棄座位；房主離開會關閉房間。不在房間內回 `403 NOT_IN_ROOM`，開局後（`playing`，含對局已結束）回 `409 ROOM_SEATS_LOCKED`，座位保留 |
| PUT | `/api/rooms/:roomId/ready` | 切換準備狀態 |
| POST | `/api/rooms/:roomId/kick/:playerId` | 踢出玩家（房主限定）；非房主回 `403 HOST_ONLY`，開局後（`playing`，含對局已結束）回 `409 ROOM_SEATS_LOCKED` |
| POST | `/api/rooms/:roomId/start` | 開始遊戲（房主限定）|

### 遊戲（Game）

| 方法 | 路徑 | 說明 |
|------|------|------|
| GET | `/api/games/:gameId/state` | 取得本人看得到的遊戲狀態 `GameView`（斷線重連用，內容與 `server:game_state_updated` 相同）|
| GET | `/api/games/:gameId/result` | 取得終局結果與分數 |
| GET | `/api/games/:gameId/log` | 取得行動記錄 `GameLogEntry[]`：每筆是 `type` 加上該類型的 `payload`（玩家用 `playerId`），不含句子，由前端組成；付款、保留、棄掉的牌只有張數，不含是哪張牌。各類型的欄位見 `types/game.ts` 的 `GameLogPayloads` |

### 維運（Ops）

| 方法 | 路徑 | 說明 |
|------|------|------|
| GET | `/api/health` | 健康檢查，回傳 `{ ok: true }`，不需登入；供 Dockerfile `HEALTHCHECK` 使用（Dokploy 依此判斷是否回滾）|

### 遊戲紀錄（History）

> **[已決策 #2]** 無後端 DB，以下歷史對局 / 統計 API **延後實作**，暫不開發。

| 方法 | 路徑 | 說明 |
|------|------|------|
| GET | `/api/users/games` | 我的歷史對局列表 |
| GET | `/api/users/stats` | 我的統計資料（勝率、場數等）|

---

## Socket.io 事件（Namespace: `/game`）

### Client → Server

| 事件名稱 | 說明 |
|----------|------|
| `client:join_room` | 訂閱房間的即時更新、聊天與對局廣播；僅限房間成員。未登入回 `AUTH_ERROR`，不在房間內回 `ROOM_ACCESS_DENIED`，房間不存在或已關閉回 `ROOM_NOT_FOUND` |
| `client:leave_room` | 取消這條連線的訂閱，不影響座位 |
| `client:select_role` | 選擇職業 |
| `client:build` | 建築師：選擇要建的建築（或跳過）|
| `client:pay_for_build` | 建築師：選擇用於支付的手牌 |
| `client:produce` | 生產者：執行生產 |
| `client:trade` | 貿易商：選擇賣出的商品 |
| `client:councillor_select` | 議員：選擇保留的手牌（棄牌） |
| `client:prospect` | 礦工：特權玩家觸發抽牌（不需 Modal，結果顯示於遊戲指引）|
| `client:skip_action` | 跳過當前行動 |
| `client:send_message` | 傳送聊天訊息 |

### Server → Client

#### 大廳 / 房間

| 事件名稱 | 對象 | 說明 |
|----------|------|------|
| `server:room_joined` | 私訊 | 新加入者收到房間完整當前狀態 |
| `server:room_updated` | 廣播 | 房間資訊變動（玩家加入/離開/準備）|
| `server:player_kicked` | 廣播 | 有玩家被踢出；被踢出的玩家收到後，所有連線停止接收該房間的廣播 |
| `server:room_closed` | 廣播 | 房間關閉（房主離開）|
| `server:chat_message` | 廣播 | 收到聊天訊息 |

#### 遊戲流程

| 事件名稱 | 對象 | 說明 |
|----------|------|------|
| `server:game_started` | 廣播 | 遊戲開始 |
| `server:role_selection_start` | 廣播 | 輪到 玩家OO 選職業 |
| `server:role_selected` | 廣播 | 職業選定，公布執行順序 |
| `server:action_prompt` | 私訊 | 提示目前玩家執行行動 type：要生產貨物、要建立的建築、要支付的手牌、議員選擇保留手牌、選擇賣出的貨物、價格牌、手牌超過上限棄牌 |
|  | 廣播 | 誰正在行動 |
| `server:action_performed` | 廣播 | 玩家行動結果公告 |
| `server:hand_updated` | 私訊 | 通知本人手牌變動 |
| `server:game_state_updated` | 私訊（每位玩家各一份） | 同步本人看得到的遊戲狀態 `GameView`：自己的手牌與輪到自己時的議員選牌；對手手牌、牌堆與棄牌堆只有張數，貨物只有有無（如果有人建築超過 12 個，進行選擇保留） |
| `server:role_execution_complete` | 廣播 | 本角色所有玩家完成行動 |
| `server:round_end` | 廣播 | 回合結算，移交 Governor |
| `server:game_over` | 廣播 | 遊戲結束，公布最終分數 |

* 增加是誰的工廠生產的貨物提示
* 通知下一位選擇要生產貨物的工廠（提供可以選擇的工廠與數量）（如果是建築的話，就是提供可選擇、買的起的建築） 

#### 連線狀態

| 事件名稱 | 對象 | 說明 |
|----------|------|------|
| `server:player_disconnected` | 廣播 | 玩家斷線通知 |
| `server:player_reconnected` | 廣播 | 玩家重連通知 |
| `server:error` | 私訊 | 行動錯誤回應；`ROOM_ACCESS_DENIED` 會附上 `roomId`，若為目前開啟的房間，前端會離開房間頁回到大廳 |

---

## 遊戲相關狀態整理

### 遊戲狀態：
| 屬性 | 類別 | 備註 |
|----| ---- | ---- |
| 回合 | int | 當前是第幾回合 |
| 遊戲時間 | number | 開始遊戲的時間戳 |
| 所有玩家 | Player[] | |
| 職業階段 | string | 當前職業階段，職業 ID |
| 階段歷史 | Phase[] | 階段物件：職業 ID、玩家 ID |
| 價格牌 | Price_Card | 每種貨物的價格 |
| 總督 | Player_ID | |
| 當前玩家 | Player_ID | |
| 牌庫張數 | int | 牌庫剩餘數量|

### 玩家狀態
| 屬性 | 類別 | 備註 |
|----| ---- | ---- |
| ID | string| |
| 名稱 | string | |
| 手牌 | string[] | 重複卡牌相同 ID |
| 建築 | Building[] | 建築 ID 及卡牌上放置的卡牌數量（工廠貨物及教堂、銀行等建築的存款；後端存卡牌 ID）|

> **[已決策 #2 #6]** 無後端 DB，「後端存卡牌 ID」移除，貨物狀態由前端 LocalStorage 維護。貨物顯示以**按工廠分開**呈現（非單一彙總數字），layout-draft.md 已更新。
| 總分 | number | 當前分數 |

### 職業
所有職業的聯合型別：
| 中文 | 英文 |	
|----| ---- | 
| 礦工	|Prospector	|
| 議員	|Councillor	|
| 貿易商|	Trader	|
| 建築師	|Builder	|
| 製造商|	Producer	|


### 用戶操作
紀錄用戶操作的 log。