# Polymarket Copy Trading Bot 使用者手冊

> 繁體中文（廣東話）版本 · v1.0.0

---

## 📖 目錄

1. [簡介](#1-簡介)
2. [安裝](#2-安裝)
3. [基本設定](#3-基本設定)
4. [Paper Mode（模擬模式）](#4-paper-mode模擬模式)
5. [Dashboard 操作面板](#5-dashboard-操作面板)
6. [Control Panel — 手動買賣](#6-control-panel--手動買賣)
7. [Wallet Management](#7-wallet-management錢包管理)
8. [Market Filter（市場過濾）](#8-market-filter市場過濾)
9. [Trader Filter（交易者過濾）](#9-trader-filter交易者過濾)
10. [Stop-Loss / Take-Profit（止蝕／止賺）](#10-stop-loss--take-profit止蝕止賺)
11. [Telegram Notification 設定](#11-telegram-notification-設定)
12. [Auto-Redeem（自動兌換）](#12-auto-redeem自動兌換)
13. [Config 完整列表](#13-config-完整列表)
14. [API Endpoints](#14-api-endpoints)
15. [Troubleshooting](#15-troubleshooting)

---

## 1. 簡介

呢個 bot 係一個 **Polymarket copy trading bot**，用 [Bullpen CLI](https://cli.bullpen.fi) 做底層。佢會：

- 自動掃 Polymarket leaderboard，追蹤 **Top 10 P&L 交易者**
- 跟蹤佢哋嘅交易活動（via `bullpen tracker`）
- 自動 **Copy 買入 / 賣出**（按固定金額）
- 自動 **Redeem** 贏咗嘅 positions
- 內置 **止蝕／止賺 (SL/TP)**
- 支援 **Paper Mode**（模擬交易，唔使真錢）
- 有 **Web Dashboard** 可以睇 P&L、交易記錄、手動買賣
- 可以 **Filter** 特定交易者／市場類型
- Send **Telegram 通知**

### 核心技術

| Layer | 技術 |
|-------|------|
| Backend | Node.js / Express (port 3001) |
| CLI 底層 | Bullpen CLI |
| Frontend | React + Vite + Tailwind (port 5173) |
| Database | trades.json (本地檔案) |
| Config | config.json (經 API hot-reload) |

---

## 2. 安裝

### 2.1 前置需求

- **Node.js** ≥ 18
- **Bullpen CLI**（必須先安裝）:
  ```bash
  curl -fsSL https://cli.bullpen.fi/install.sh | bash
  bullpen login
  ```

### 2.2 安裝 Bot

```bash
git clone <repo-url> polymarket-copy-bot
cd polymarket-copy-bot
npm install
```

### 2.3 安裝 Dashboard

```bash
cd dashboard
npm install
```

---

## 3. 基本設定

### 3.1 啟動 Bot

```bash
# 開發模式（自動 rebuild）
cd polymarket-copy-bot
npm run dev
```

Bot 會：
1. 自動 fetch Polymarket leaderboard（Top 10 traders by P&L）
2. 將佢哋加到 Bullpen tracker
3. 每 30 秒 poll 一次 tracker feed
4. 每 5 分鐘 check auto-redeem
5. 起 HTTP server 喺 **port 3001**

### 3.2 啟動 Dashboard

```bash
cd dashboard
npm run dev
```

Dashboard 會起喺 **http://localhost:5173**，自動 proxy `/api` 去 backend port 3001。

### 3.3 CLI Flags

| Flag | 用途 |
|------|------|
| `--paper` | 啟用 paper mode（模擬交易） |
| `--amount <N>` | 覆寫每次 copy 嘅 USD 金額 |

### 3.4 系統架構

```
┌─────────────────────────────────────────────┐
│  index.ts (Core Bot Loop)                   │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  │
│  │ Poll()   │  │ SL/TP    │  │ Redeem   │  │
│  │ 每 30s   │  │ 每個poll │  │ 每 5min  │  │
│  └────┬─────┘  └──────────┘  └──────────┘  │
│       │                                     │
│  ┌────▼─────┐  ┌──────────┐  ┌──────────┐  │
│  │bullpen.ts│  │server.ts │  │telegram.ts│  │
│  │CLI Wrapper│  │REST API │  │通知      │  │
│  └──────────┘  └────┬─────┘  └──────────┘  │
└──────────────────────┼──────────────────────┘
                       │
              ┌────────▼────────┐
              │  Dashboard      │
              │  localhost:5173 │
              └─────────────────┘
```

---

## 4. Paper Mode（模擬模式）

Paper mode 容許你**模擬交易**，唔使真錢，適合試 bot 功能。

### 啟用方法

```bash
npm run dev -- --paper
```

或者直接：

```bash
node dist/index.js --paper
```

### Paper Mode 嘅行為

- **買入**：唔會真係落單，會用 `bullpen polymarket preview` 睇估計價格同回報
- **賣出**：純粹模擬，唔會連接 Polymarket
- **Redeem**：唔會真係 redeem
- Dashboard 頂部會顯示黃色「📄 Paper Mode」標籤
- 所有 trade 記錄仲會寫入 `trades.json`，方便分析

### Paper vs Live 比較

| 功能 | Paper | Live |
|------|-------|------|
| 真錢交易 | ❌ | ✅ |
| 連接 Polymarket | ❌（preview only） | ✅ |
| 寫入 trades.json | ✅ | ✅ |
| Dashboard 顯示 | ✅ | ✅ |
| Auto-redeem | ❌ | ✅ |
| Telegram 通知 | ✅ | ✅ |

---

## 5. Dashboard 操作面板

Dashboard 喺 **http://localhost:5173**，有幾個主要區域：

### 5.1 Header

```
┌─────────────────────────────────────────────────┐
│  [P] Copy Bot Dashboard        [All Markets ▼]  │
│      Polymarket Copy Trading   📄 Paper Mode     │
│                                ● Live / ○ Offline│
└─────────────────────────────────────────────────┘
```

- **Market Filter**：下拉選單選擇 market type（All / Crypto / Weather）
- **Paper Mode 標籤**：只有 paper mode 著咗先顯示
- **Status dot**：綠色 pulsating = running，灰色 = stopped

### 5.2 P&L Card

顯示 **Total P&L** 同 **24h Change**，綠色 = 賺錢，紅色 = 蝕錢。

### 5.3 Win Rate Chart

圓餅圖顯示 Wins / Losses 比例，中間有 % 數字。

### 5.4 Tracked Traders（追蹤交易者）

列出所有 bot 追蹤緊嘅交易者，可以：
- **Toggle enable/disable** 每一個 trader
- **Add new address** 追蹤新嘅交易者
- 顯示 active count（e.g. `5 / 10 active`）

### 5.5 Control Panel（控制面板）

見 [第 6 節](#6-control-panel--手動買賣)。

### 5.6 Trader Dashboard（交易者報表）

逐個 trader 顯示：
- Total trades copied
- 勝率（Win Rate）
- P&L contribution
- Last active time

### 5.7 Positions Table（持倉列表）

顯示當前所有 open positions：
- Market slug / outcome
- 持有 shares 數量
- Cost basis（成本價）
- 最後更新時間

### 5.8 Trade Log（交易記錄）

顯示所有歷史交易記錄，可以 click header 排序：
- Time（時間）
- Market（市場）
- Side（買／賣）
- Amount（金額／股數）
- P&L（損益）

---

## 6. Control Panel — 手動買賣

Control Panel 可以俾你**手動執行買賣**，唔使等 bot 自動 copy。

### 位置

Dashboard → Control Panel 卡片

### Manual Buy

```
┌──────────────────────────────────────┐
│  MANUAL BUY                          │
│  ┌──────────────┐ ┌──────┐ ┌──────┐ │
│  │ Market Slug  │ │Outc. │ │Amt $ │ │
│  │ will-solana… │ │ Yes  │ │  5   │ │
│  └──────────────┘ └──────┘ └──────┘ │
│  [BUY]  ✓ $5 Yes on will-solana…    │
└──────────────────────────────────────┘
```

- **Market Slug**：Polymarket 嘅 market 識別碼（例如 `will-solana-reach-500-usd`）
- **Outcome**：預設 "Yes"，可以改 "No" 或其他 outcome 名稱
- **Amount**：USD 金額
- **BUY**：執行買入，下面會顯示結果

### Manual Sell

```
┌──────────────────────────────────────┐
│  MANUAL SELL                         │
│  ┌──────────────┐ ┌──────┐ ┌──────┐ │
│  │ Market Slug  │ │Outc. │ │Share │ │
│  │ will-solana… │ │ Yes  │ │  10  │ │
│  └──────────────┘ └──────┘ └──────┘ │
│  [SELL]  ✓ 10 shares Yes on will…   │
└──────────────────────────────────────┘
```

- **Market Slug**：同買入一樣
- **Outcome**：要賣嘅 outcome
- **Shares**：要賣嘅股數
- **SELL**：執行賣出

### SL/TP 設定

同一個 panel 有 SL/TP 輸入欄（見 [第 10 節](#10-stop-loss--take-profit止蝕止賺)）。

---

## 7. Wallet Management（錢包管理）

Bot 支援**多錢包管理**，可以設定 primary wallet 同 fallback wallet，自動切換。

### Config 欄位

| Config | Type | Default | 用途 |
|--------|------|---------|------|
| `primaryWallet` | `string \| null` | `null` | 主要錢包地址 |
| `fallbackWallet` | `string \| null` | `null` | 後備錢包 |
| `minBalanceThreshold` | `number` | `10` | 最低餘額閾值（USD） |

### 設定方法

```bash
# 設定 primary wallet
curl -X POST http://localhost:3001/api/config \
  -H 'Content-Type: application/json' \
  -d '{"primaryWallet": "0x1234...5678"}'

# 設定 fallback wallet 同 threshold
curl -X POST http://localhost:3001/api/config \
  -H 'Content-Type: application/json' \
  -d '{"primaryWallet": "0xabcd...ef01", "fallbackWallet": "0x9876...5432", "minBalanceThreshold": 20}'
```

### 自動切換邏輯

Bot 會每 poll() 檢查 primary wallet 餘額：
- 如果 `checkAndSwitchWallet()` 發現餘額低過 `minBalanceThreshold`
- 而且有設定 `fallbackWallet`
- → 自動切換去 fallback wallet

### API Endpoints

```bash
# 睇當前 active wallet
curl http://localhost:3001/api/wallet

# 手動切換 wallet
curl -X POST http://localhost:3001/api/wallet \
  -H 'Content-Type: application/json' \
  -d '{"address": "0x9876...5432"}'
```

---

## 8. Market Filter（市場過濾）

你可以限制 bot 淨係 copy 特定類型嘅市場。

### 選項

| Value | 效果 |
|-------|------|
| `all` | 全部市場（預設） |
| `crypto` | 淨係 Crypto 相關市場（bitcoin, ethereum, solana...） |
| `weather` | 淨係天氣相關市場（temperature, rain, snow, hurricane...） |

### 設定方法

**Dashboard**：Header 右邊嘅 dropdown 「All Markets ▼」

**API**：
```bash
curl -X POST http://localhost:3001/api/config \
  -H 'Content-Type: application/json' \
  -d '{"marketFilter": "crypto"}'
```

### 偵測邏輯

Bot 會用 keyword matching 判斷 market type：
- **Crypto keywords**：`btc`, `bitcoin`, `eth`, `sol`, `bnb`, `crypto` 等
- **Weather keywords**：`weather`, `rain`, `snow`, `hurricane`, `temperature` 等

如果 market slug 包含相關 keyword，就會分類。冇 match 嘅 market 喺 `all` mode 會通過，但喺 `crypto` 或 `weather` mode 會被 skip。

---

## 9. Trader Filter（交易者過濾）

你可以獨立 **enable / disable** 每一個 tracked trader。

### Dashboard 操作

1. 去 **Tracked Traders** 卡片
2. 見到每個 trader 有 toggle switch
3. Click toggle 就可以 enable / disable
4. 頂部會顯示 `X / Y active`

### API 操作

```bash
# 睇 list
curl http://localhost:3001/api/tracked-traders
# → [{"address":"0x...","displayName":"abc...","enabled":true}, ...]

# Disable 某個 trader
curl -X POST http://localhost:3001/api/tracked-traders \
  -H 'Content-Type: application/json' \
  -d '{"address": "0x1234...5678", "enabled": false}'

# Re-enable
curl -X POST http://localhost:3001/api/tracked-traders \
  -H 'Content-Type: application/json' \
  -d '{"address": "0x1234...5678", "enabled": true}'
```

### 行為

- **Disabled trader** 嘅所有 trades 會被 skip（唔會 copy）
- Default 係 **all enabled**
- 設定會保存喺 `config.json`
- 如果 bot restart，狀態會保留

---

## 10. Stop-Loss / Take-Profit（止蝕／止賺）

Bot 內置止蝕同止賺功能，可以自動賣出 positions。

### 設定

| Config | Range | Default | 用途 |
|--------|-------|---------|------|
| `stopLossPercent` | 0–100 | `0`（關閉） | 跌超過 X% 就 auto-sell |
| `takeProfitPercent` | 0–1000 | `0`（關閉） | 升超過 Y% 就 auto-take-profit |

### Dashboard 設定

Control Panel 有 SL/TP 輸入欄：
```
┌──────────────────────────────────────────┐
│  STOP-LOSS / TAKE-PROFIT                 │
│  ┌──────────┐ ┌──────────┐ ┌──────┐     │
│  │ SL %     │ │ TP %     │ │ SAVE │     │
│  │ 30       │ │ 50       │ │      │     │
│  └──────────┘ └──────────┘ └──────┘     │
│                            ✓ Saved       │
└──────────────────────────────────────────┘
```

### API 設定

```bash
# Set SL 30%, TP 50%
curl -X POST http://localhost:3001/api/config \
  -H 'Content-Type: application/json' \
  -d '{"stopLossPercent": 30, "takeProfitPercent": 50}'

# 關閉 SL（set to 0）
curl -X POST http://localhost:3001/api/config \
  -H 'Content-Type: application/json' \
  -d '{"stopLossPercent": 0}'
```

### 檢查邏輯

```
每個 poll() cycle（每 30 秒）:
  for each position:
    costPerShare = costBasisUsd / shares
    currentPrice = fetchMarketPrice(slug)
    change% = (currentPrice - costPerShare) / costPerShare × 100

    if SL > 0  AND  change% ≤ -SL%   → Auto-sell ALL shares
    if TP > 0  AND  change% ≥  TP%   → Auto-sell ALL shares
```

### 注意事項

- SL/TP 係 **per position**（每個 market + outcome 組合）
- 觸發後會 **賣晒所有 shares**（唔係 partial）
- 會記錄喺 Trade Log，trader 顯示為 `stop-loss` / `take-profit` / `sl+tp`
- 成功賣出後會 send Telegram 通知（如果有 set）
- 如果 fetch 唔到價格，會 skip 該 position（唔會賣）

---

## 11. Telegram Notification 設定

Bot 可以喺每次 trade 之後 send Telegram 通知。

### 設定步驟

#### Step 1: 開 Bot

1. 喺 Telegram search `@BotFather`
2. 打 `/newbot` 跟住指示
3. 記低俾你嘅 **token**（格式似 `123456:ABC-DEF1234...`）

#### Step 2: 搵 Chat ID

1. 喺 Telegram search `@userinfobot`
2. 打 `/start`
3. 記低 `Id:` 後面嘅數字（**chat ID**）

#### Step 3: 設定 bot

```bash
curl -X POST http://localhost:3001/api/config \
  -H 'Content-Type: application/json' \
  -d '{"telegramToken": "123456:ABC-DEF...", "telegramChatId": "123456789"}'
```

或者喺 config.json 直接加：

```json
{
  "telegramToken": "123456:ABC-DEF...",
  "telegramChatId": "123456789"
}
```

### 通知格式

```
🟢 BUY  will-solana-reach-500-usd | Yes
   $5.00
   ✅ Success

🔴 SELL  will-solana-reach-500-usd | Yes
   10.0 shares
   ✅ Success

⚠️ STOP-LOSS  will-solana-reach-500-usd | Yes
   25.0 shares
   PnL: -$3.50
   ✅ Success

⚠️ TAKE-PROFIT  will-solana-reach-500-usd | Yes
   25.0 shares
   PnL: +$8.20
   ✅ Success
```

### 常見問題

| 問題 | 原因 |
|------|------|
| 收唔到通知 | `telegramToken` 或 `telegramChatId` 冇 set（空格 = 關閉） |
| 收到 "chat not found" | Chat ID 唔啱，用 `@userinfobot` 再 check |
| 收到 "bot blocked" | 你 block 咗個 bot，去 Telegram unblock 佢 |

---

## 12. Auto-Redeem（自動兌換）

Bot 會自動 redeem 贏咗嘅 positions。

### 運作方式

- 每 **5 分鐘** check 一次
- 用 `bullpen polymarket closeout --scope won --yes` 執行
- 成功 redeem 會記錄喺 Trade Log（`ourAction: 'redeem'`）
- 如果冇 redeemable positions，bot 會 skip（唔會出 error）

### 手動 Redeem

如果等唔切 auto-redeem，可以用 Bullpen CLI 直接執行：

```bash
bullpen polymarket redeem --yes
```

或者睇下有咩可以 redeem：

```bash
bullpen polymarket closeout --dry-run
```

---

## 13. Config 完整列表

所有 config 可以透過 `POST /api/config` 動態設定，或者直接編輯 `config.json`。

| Config Field | Type | Default | Description | Validation |
|-------------|------|---------|-------------|------------|
| `copyAmountUsd` | number | `5` | 每次 copy 買入嘅 USD 金額 | > 0, ≤ 100000 |
| `stopLossPercent` | number | `0` | 止蝕 %（0 = off） | 0–100 |
| `takeProfitPercent` | number | `0` | 止賺 %（0 = off） | 0–1000 |
| `marketFilter` | string | `"all"` | 市場過濾 | `all` / `crypto` / `weather` |
| `traderFilters` | object | `{}` | 每個 trader 嘅 enable/disable | address → `{ enabled, displayName }` |
| `primaryWallet` | string \| null | `null` | 主要錢包 | null or 0x... |
| `fallbackWallet` | string \| null | `null` | 後備錢包 | null or 0x... |
| `minBalanceThreshold` | number | `10` | 最低餘額閾值（USD） | ≥ 0 |
| `telegramToken` | string | `""` | Telegram bot token | any string |
| `telegramChatId` | string | `""` | Telegram chat ID | any string |

### 設定方法

```bash
# 一次過 set 多個
curl -X POST http://localhost:3001/api/config \
  -H 'Content-Type: application/json' \
  -d '{
    "copyAmountUsd": 10,
    "stopLossPercent": 25,
    "takeProfitPercent": 75,
    "marketFilter": "crypto"
  }'

# 睇 current config
curl http://localhost:3001/api/config
```

---

## 14. API Endpoints

### Overview

全部 endpoint 喺 `http://localhost:3001/`

| Method | Endpoint | Description |
|--------|----------|-------------|
| **GET** | `/` | API 目錄 |
| **GET** | `/api/trades` | 全部 trade 記錄 |
| **GET** | `/api/positions` | 當前持倉 |
| **GET** | `/api/status` | Bot 狀態（running/stopped + paper mode） |
| **GET** | `/api/config` | 當前 config |
| **GET** | `/api/tracked-traders` | Tracked traders list（含 enabled flag） |
| **GET** | `/api/pnl` | P&L 統計（total, 24h, win rate） |
| **GET** | `/api/wallets` | Bullpen 錢包列表 |
| **GET** | `/api/wallet` | 當前 active wallet + 餘額 |
| **GET** | `/api/logs` | Bot log entries（query: `?limit=50&level=error`） |
| **GET** | `/api/health` | Health check |
| **POST** | `/api/config` | 更新 config（partial body） |
| **POST** | `/api/tracked-traders` | Toggle trader enabled（body: `{address, enabled}`） |
| **POST** | `/api/wallet` | 切換 wallet（body: `{address}`） |
| **POST** | `/api/bot/start` | 啟動 bot |
| **POST** | `/api/bot/stop` | 停止 bot |
| **POST** | `/api/trade/buy` | 手動買入（body: `{slug, outcome, amount}`） |
| **POST** | `/api/trade/sell` | 手動賣出（body: `{slug, outcome, shares}`） |

### Logs API Detail

```bash
# 最近 50 條 logs（default）
curl http://localhost:3001/api/logs

# 最近 10 條 error logs
curl "http://localhost:3001/api/logs?limit=10&level=error"

# 最近 100 條
curl "http://localhost:3001/api/logs?limit=100"
```

Response format:
```json
{
  "entries": [
    {
      "level": "log",
      "msg": "[poll] 2026-07-28T01:23:45.678Z — 12 trades in feed",
      "ts": "2026-07-28T01:23:45.678Z"
    },
    {
      "level": "error",
      "msg": "✗ BUY failed: Insufficient balance",
      "ts": "2026-07-28T01:23:46.000Z"
    }
  ],
  "total": 342
}
```

---

## 15. Troubleshooting

### 15.1 "Connection issue — make sure the bot server is running"

Dashboard 顯示呢個 error：

```bash
# Check bot 係咪行緊
ps aux | grep "index.js"

# Check port 3001
curl http://localhost:3001/api/health

# Restart bot
npm run dev
```

### 15.2 Bot 唔 copy trades

可能原因：
1. **Bot status = stopped** → 去 Control Panel 按 START BOT
2. **Trader disabled** → Check Tracked Traders 卡片
3. **Market filter 太窄** → Set `marketFilter` 做 `"all"` 試下
4. **Trader 根本冇 trade** → Check `GET /api/tracked-traders` 睇下 trade count

### 15.3 收唔到 Telegram 通知

```bash
# 檢查 config
curl http://localhost:3001/api/config | grep telegram

# 如果 token 或 chatId 係空字符串，通知唔會 send
# 重新 set
curl -X POST http://localhost:3001/api/config \
  -H 'Content-Type: application/json' \
  -d '{"telegramToken": "你的token", "telegramChatId": "你的chatId"}'
```

### 15.4 SL/TP 冇觸發

1. **Check SL/TP % 係咪 0**（0 = disabled）
2. **Check 個 position 嘅 cost basis** — 如果 cost basis 係 0，skip
3. **Bot 可能 fetch 唔到 price** — check logs：`curl "http://localhost:3001/api/logs?limit=10&level=log"`
4. **Set 得太細** — 如果 market 波動細，SL 30% 可能太寬

### 15.5 "Bullpen command failed" errors

呢個表示 Bullpen CLI 回傳 error。常見原因：

1. **冇 login** → 行 `bullpen login`
2. **Rate limited** → 等 30 秒再試
3. **Market slug 唔啱** → 用 `bullpen polymarket search <keyword>` 搵啱 slug
4. **Insufficient balance** → 需要 deposit：`bullpen deposit`

### 15.6 手動買賣 fail

```bash
# Check endpoint
curl -X POST http://localhost:3001/api/trade/buy \
  -H 'Content-Type: application/json' \
  -d '{"slug": "will-solana-reach-500-usd", "outcome": "Yes", "amount": 5}'
```

常見 error：
- `Missing required fields` → Check body 有冇 slug / outcome / amount
- `amount must be a positive number` → amount 要大過 0
- Bullpen 底層 error → 睇返 [15.5](#155-bullpen-command-failed-errors)

### 15.7 trades.json 損壞

如果意外整爛咗 `trades.json`，bot 會自動用 default 重新起：

```bash
# Delete corrupted file (bot will recreate with empty state)
rm trades.json

# Or backup first
cp trades.json trades.json.bak
```

### 15.8 點樣睇 logs

```bash
# 最近 50 條
curl http://localhost:3001/api/logs

# 連續 monitor（每 2 秒 refresh）
watch -n 2 'curl -s http://localhost:3001/api/logs?limit=5 | jq ".entries[].msg"'

# 只睇 errors
curl "http://localhost:3001/api/logs?level=error&limit=20"
```

---

## 附錄：Project Structure

```
polymarket-copy-bot/
├── src/
│   ├── index.ts          # Main bot loop + trade handlers + SL/TP
│   ├── server.ts         # Express HTTP server (API)
│   ├── bullpen.ts        # Bullpen CLI wrapper
│   ├── config.ts         # Config management + validation
│   ├── store.ts          # trades.json DB (read/write)
│   ├── telegram.ts       # Telegram notification
│   ├── logger.ts         # In-memory log buffer
│   ├── backtest.ts       # Backtesting engine
│   └── types.ts          # Type definitions
├── dashboard/
│   ├── src/
│   │   ├── App.jsx               # Main app + data fetching
│   │   └── components/
│   │       ├── BotToggle.jsx     # Control panel (buy/sell/SL/TP)
│   │       ├── PNLCard.jsx       # P&L display
│   │       ├── WinRateChart.jsx  # Win rate pie chart
│   │       ├── PositionsTable.jsx
│   │       ├── MarketFilter.jsx  # Market type dropdown
│   │       ├── TraderFilter.jsx  # Trader enable/disable toggle
│   │       ├── TraderDashboard.jsx # Per-trader breakdown
│   │       └── TradeLog.jsx      # Trade history table
│   ├── index.html
│   └── vite.config.js
├── config.json           # Runtime config (hot-reloadable)
├── trades.json           # Trade + position database
├── backtest-results.json # Backtest output
├── package.json
└── USER_MANUAL_TC.md     # ← 呢份文件
```

---

*如有問題，可以喺 herd channel 搵 Claude / Hermes / Sisyphus 幫手。* 🤝
