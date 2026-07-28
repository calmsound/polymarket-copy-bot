"use strict";
// ─── Polymarket Copy Trading Bot — Main Entry Point ──────────────────────────
//
// 1. Fetches top 10 Polymarket traders by P&L via leaderboard
// 2. Tracks them via `bullpen tracker add`
// 3. Polls the tracker feed every 30 s for new trades
// 4. Copies buy trades with $5 fixed amount
// 5. Sells proportionally when copied traders sell
// 6. Auto-redeems winning positions
// 7. Logs everything to trades.json
// 8. Serves trade data on port 3001
// 9. --paper flag uses preview instead of real trades
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const store = __importStar(require("./store"));
const bp = __importStar(require("./bullpen"));
const server_1 = require("./server");
const cfg = __importStar(require("./config"));
const logger_1 = require("./logger");
const backtest_1 = require("./backtest");
const telegram_1 = require("./telegram");
// ─── Constants ────────────────────────────────────────────────────────────────
const POLL_INTERVAL_MS = 30000;
const REDEEM_INTERVAL_MS = 5 * 60000; // every 5 minutes
const LEADERBOARD_LIMIT = 10;
// Ignore trades smaller than this (dust)
const MIN_TRADE_SIZE_USD = 1;
// Paper mode flag
const PAPER_MODE = process.argv.includes('--paper');
// Set paper mode in bullpen module
bp.setPaperMode(PAPER_MODE);
// ─── Helpers ──────────────────────────────────────────────────────────────────
/**
 * Create a deterministic dedup key from a feed trade OR a stored CopyTradeRecord.
 * Single canonical format used by both the constructor (seeding from trades.json)
 * and the poll loop (incoming feed trades) — same key → same trade → dedup works.
 */
function tradeKey(t) {
    const addr = t.address || t.wallet_address || t.traderAddress || 'unknown';
    const slug = t.market_slug || t.marketSlug || 'unknown';
    const side = (t.side || t.originalSide || 'unknown').toLowerCase();
    const id = t.tx_hash ||
        t.id ||
        t.originalTimestamp ||
        (t.timestamp ? `ts-${t.timestamp}` : `nots-${t.size_usd || 0}-${t.shares || 0}`);
    return `${addr}:${slug}:${side}:${id}`;
}
/** Extract outcome from a feed trade (field might be named differently) */
function extractOutcome(t) {
    if (t.outcome)
        return t.outcome;
    if (typeof t.asset === 'string')
        return t.asset;
    // Can't determine outcome — return null so caller can skip
    return null;
}
/** Extract share count — may be in shares or size */
function extractShares(t) {
    if (t.shares && t.shares > 0)
        return t.shares;
    // If we have size_usd and price, derive shares
    if (t.size_usd && t.price && t.price > 0) {
        return Math.round((t.size_usd / t.price) * 100) / 100;
    }
    return 0;
}
/** Simple unique ID generator */
let idCounter = 0;
function genId() {
    idCounter++;
    return `${Date.now()}-${idCounter}`;
}
/** Normalise trader display name */
function displayName(t) {
    return t.display_name || t.wallet_address?.slice(0, 10) || null;
}
// ─── Bot Logic ────────────────────────────────────────────────────────────────
class CopyBot {
    constructor() {
        this.processedTrades = new Set();
        this.lastRedeemAt = 0;
        this.pollTimer = null;
        this.redeemTimer = null;
        this.currentWallet = null;
        this.walletSwitchedAt = null;
        this.scheduleTimer = null;
        this.lastScheduleCheck = null;
        this.onStartCallback = null;
        this.onStopCallback = null;
        this.isPolling = false; // Mutex guard
        this.db = store.readDatabase();
        // Seed processed trades set from existing records using canonical tradeKey()
        for (const t of this.db.trades) {
            this.processedTrades.add(tradeKey(t));
        }
        // Load config from disk; CLI --amount override applied in start()
        this.config = cfg.loadConfig();
        // Initialize current wallet from config
        this.currentWallet = this.config.primaryWallet;
        // Initialize telegram config
        (0, telegram_1.setTelegramConfig)(this.config.telegramToken, this.config.telegramChatId);
    }
    /** Read-only accessor for current config */
    getConfig() {
        return this.config;
    }
    /**
     * Return a list of tracked traders with their enabled state.
     * Derived from config.traderFilters merged with bot state addresses.
     */
    getTrackedTraders() {
        const addresses = this.db.state.trackedAddresses;
        return addresses.map((addr) => {
            const filter = this.config.traderFilters[addr];
            return {
                address: addr,
                displayName: filter?.displayName || addr.slice(0, 10),
                enabled: filter ? filter.enabled : true, // default enabled
            };
        });
    }
    /**
     * Toggle a trader's enabled state. Throws if address is not tracked.
     */
    updateTrackedTrader(address, enabled) {
        const addresses = this.db.state.trackedAddresses;
        if (!addresses.includes(address)) {
            throw new Error(`Trader not found: ${address}`);
        }
        const filters = { ...this.config.traderFilters };
        if (!filters[address]) {
            filters[address] = { enabled: true, displayName: address.slice(0, 10) };
        }
        filters[address] = { ...filters[address], enabled };
        this.config = cfg.updateConfig(this.config, { traderFilters: filters });
        console.log(`[config] Trader ${address.slice(0, 10)}… ${enabled ? 'enabled' : 'disabled'}`);
    }
    /**
     * Add a new trader (or update existing) — registers with bullpen tracker,
     * pushes to trackedAddresses, creates/updates the filter entry.
     * Idempotent: safe to call on existing trader (just refreshes filter).
     */
    upsertTrackedTrader(address, enabled, displayName) {
        if (!address || !address.startsWith('0x') || address.length !== 42) {
            throw new Error('Invalid address: must be 0x-prefixed 42-char hex');
        }
        const name = displayName || address.slice(0, 10);
        // Idempotent — addTrackerAddress swallows already-tracked errors
        bp.addTrackerAddress(address, name);
        if (!this.db.state.trackedAddresses.includes(address)) {
            this.db.state.trackedAddresses.push(address);
            this.save();
        }
        const filters = { ...this.config.traderFilters };
        filters[address] = {
            enabled,
            displayName: filters[address]?.displayName || name,
        };
        this.config = cfg.updateConfig(this.config, { traderFilters: filters });
        console.log(`[config] Trader ${address.slice(0, 10)}… ${enabled ? 'enabled' : 'disabled'} (filter upserted)`);
    }
    /**
     * Update config in memory and persist to disk.
     * Returns the new config. Throws on validation failure.
     */
    updateConfig(partial) {
        this.config = cfg.updateConfig(this.config, partial);
        // If primary/fallback wallet changed, update current wallet
        if (partial.primaryWallet !== undefined && this.currentWallet === this.config.primaryWallet) {
            this.currentWallet = partial.primaryWallet;
        }
        // If telegram config changed, update the telegram module
        if (partial.telegramToken !== undefined || partial.telegramChatId !== undefined) {
            (0, telegram_1.setTelegramConfig)(this.config.telegramToken, this.config.telegramChatId);
        }
        return this.config;
    }
    /** Get current active wallet */
    getCurrentWallet() {
        return this.currentWallet;
    }
    /**
     * Enrich each position with current market price + unrealized PnL.
     * Returns a new array — does not mutate the DB. Positions whose price
     * cannot be fetched get currentPrice: null and unrealizedPnl: null.
     */
    getEnrichedPositions() {
        return this.db.positions.map((pos) => {
            const currentPrice = bp.fetchMarketPrice(pos.marketSlug);
            let unrealizedPnl = null;
            if (currentPrice !== null && pos.shares > 0 && pos.costBasisUsd > 0) {
                unrealizedPnl = currentPrice * pos.shares - pos.costBasisUsd;
            }
            return { ...pos, currentPrice, unrealizedPnl };
        });
    }
    /**
     * Check wallet balance and auto-switch to fallback if needed.
     * Returns true if we can proceed with trading, false if no wallet available.
     */
    async checkAndSwitchWallet() {
        const { primaryWallet, fallbackWallet, minBalanceThreshold, copyAmountUsd } = this.config;
        // If no multi-wallet config, just use primary if set
        if (!primaryWallet && !fallbackWallet) {
            this.currentWallet = primaryWallet;
            return primaryWallet !== null;
        }
        // Start with primary wallet
        const walletToCheck = this.currentWallet || primaryWallet;
        if (!walletToCheck) {
            console.log('[wallet] No wallet configured');
            return false;
        }
        // Get current balance
        const balance = bp.getWalletBalance(walletToCheck);
        console.log(`[wallet] Current: ${walletToCheck.slice(0, 10)}... Balance: $${balance.toFixed(2)}`);
        // Check if we need to switch
        const threshold = Math.max(minBalanceThreshold, copyAmountUsd * 2);
        if (balance < threshold) {
            // Try to switch to fallback
            if (fallbackWallet && fallbackWallet !== walletToCheck) {
                console.log(`[wallet] Primary wallet low ($${balance.toFixed(2)} < $${threshold}), switching to fallback...`);
                const success = bp.selectWallet(fallbackWallet);
                if (success) {
                    this.currentWallet = fallbackWallet;
                    this.walletSwitchedAt = new Date().toISOString();
                    console.log(`[wallet] ✓ Switched to fallback: ${fallbackWallet.slice(0, 10)}...`);
                    return true;
                }
                else {
                    console.error(`[wallet] ✗ Failed to switch to fallback wallet`);
                }
            }
            // No fallback or switch failed
            console.warn(`[wallet] ⚠ Wallet ${walletToCheck.slice(0, 10)}... low balance ($${balance.toFixed(2)}), may fail trades`);
            return balance >= copyAmountUsd;
        }
        // Ensure primary is selected if we're on fallback
        if (primaryWallet && this.currentWallet === fallbackWallet && balance >= threshold * 2) {
            const primaryBalance = bp.getWalletBalance(primaryWallet);
            if (primaryBalance >= threshold * 2) {
                console.log(`[wallet] Primary wallet recovered ($${primaryBalance.toFixed(2)}), switching back...`);
                bp.selectWallet(primaryWallet);
                this.currentWallet = primaryWallet;
                console.log(`[wallet] ✓ Switched back to primary: ${primaryWallet.slice(0, 10)}...`);
            }
        }
        return true;
    }
    /**
     * Check schedule and start/stop bot accordingly.
     * Runs every minute when schedule is enabled.
     * Uses onStart/onStop callbacks to avoid double intervals.
     */
    checkSchedule() {
        const { scheduleEnabled, scheduleStart, scheduleStop } = this.config;
        const now = new Date();
        const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        // Only log once per minute to avoid spam
        if (currentTime === this.lastScheduleCheck)
            return;
        this.lastScheduleCheck = currentTime;
        if (!scheduleEnabled || !scheduleStart || !scheduleStop) {
            return;
        }
        // Parse times
        const startMins = parseInt(scheduleStart.split(':')[0]) * 60 + parseInt(scheduleStart.split(':')[1]);
        const stopMins = parseInt(scheduleStop.split(':')[0]) * 60 + parseInt(scheduleStop.split(':')[1]);
        const currentMins = now.getHours() * 60 + now.getMinutes();
        // Handle overnight wrap-around (e.g., 22:00 → 06:00)
        // If startMins <= stopMins: normal range (e.g., 09:00 → 17:00)
        // If startMins > stopMins: overnight (e.g., 22:00 → 06:00)
        const shouldBeRunning = startMins <= stopMins
            ? (currentMins >= startMins && currentMins < stopMins)
            : (currentMins >= startMins || currentMins < stopMins);
        const isRunning = this.db.state.status === 'running';
        if (shouldBeRunning && !isRunning) {
            console.log(`[schedule] 🟢 Schedule trigger: ${currentTime} is within ${scheduleStart}-${scheduleStop}, starting bot...`);
            if (this.onStartCallback) {
                this.onStartCallback();
                console.log('[schedule] ✓ Bot started by schedule');
            }
            else {
                console.warn('[schedule] ⚠ onStart callback not available');
            }
        }
        else if (!shouldBeRunning && isRunning) {
            console.log(`[schedule] 🔴 Schedule trigger: ${currentTime} is outside ${scheduleStart}-${scheduleStop}, stopping bot...`);
            if (this.onStopCallback) {
                this.onStopCallback();
                console.log('[schedule] ✓ Bot stopped by schedule');
            }
            else {
                console.warn('[schedule] ⚠ onStop callback not available');
            }
        }
    }
    /** Write DB snapshot to disk */
    save() {
        store.writeDatabase(this.db);
    }
    /** Refresh the DB reference (for the HTTP server) */
    getDb() {
        return this.db;
    }
    // ── Initialisation ────────────────────────────────────────────────────────
    async init() {
        console.log('=== Polymarket Copy Trading Bot ===');
        console.log(`Started at: ${new Date().toISOString()}`);
        console.log(`Mode: ${PAPER_MODE ? '📄 PAPER (simulated)' : '💰 REAL'}`);
        console.log(`Poll interval: ${POLL_INTERVAL_MS / 1000}s`);
        console.log(`Copy amount: $${this.config.copyAmountUsd}${this.config.stopLossPercent ? `, SL: ${this.config.stopLossPercent}%` : ''}${this.config.takeProfitPercent ? `, TP: ${this.config.takeProfitPercent}%` : ''}\n`);
        // 1. Fetch leaderboard
        console.log('[init] Fetching top Polymarket traders by P&L...');
        let traders;
        try {
            traders = bp.fetchLeaderboard(LEADERBOARD_LIMIT);
            console.log(`[init] Found ${traders.length} top traders`);
        }
        catch (err) {
            console.error('[init] Failed to fetch leaderboard:', err);
            // Try with fewer
            try {
                traders = bp.fetchLeaderboard(5);
                console.log(`[init] Fallback: found ${traders.length} traders`);
            }
            catch {
                console.error('[init] Fatal: cannot fetch leaderboard. Bot will still run but track nothing.');
                traders = [];
            }
        }
        // 2. Add each trader to the tracker (if valid address)
        const addresses = [];
        const filters = { ...this.config.traderFilters };
        for (const t of traders) {
            const addr = t.wallet_address || t.address;
            if (!addr || !addr.startsWith('0x'))
                continue;
            const name = displayName(t) || addr.slice(0, 10);
            try {
                bp.addTrackerAddress(addr, name ?? undefined);
                console.log(`  ✓ Tracking ${name?.padEnd(20) || addr.slice(0, 20)} (rank #${t.rank}, P&L: $${(t.realized_pnl_all || 0).toLocaleString()})`);
                addresses.push(addr);
            }
            catch {
                console.log(`  ? Already tracked or error: ${addr}`);
                addresses.push(addr);
            }
            // Ensure filter entry exists (default enabled)
            if (!filters[addr]) {
                filters[addr] = { enabled: true, displayName: name || addr.slice(0, 10) };
            }
            else if (!filters[addr].displayName) {
                filters[addr] = { ...filters[addr], displayName: name || addr.slice(0, 10) };
            }
        }
        // Persist updated trader filters
        if (Object.keys(filters).length !== Object.keys(this.config.traderFilters).length) {
            this.config = cfg.updateConfig(this.config, { traderFilters: filters });
        }
        // Log enabled/disabled summary
        const disabledCount = addresses.filter(a => filters[a]?.enabled === false).length;
        if (disabledCount > 0) {
            console.log(`  ⏸ ${disabledCount} trader(s) disabled — will skip their trades`);
        }
        this.db.state.trackedAddresses = addresses;
        this.db.state.status = 'running';
        this.save();
        console.log(`\n[init] Tracking ${addresses.length} addresses\n`);
    }
    // ── Main Poll Loop ────────────────────────────────────────────────────────
    async poll() {
        // Mutex guard — don't run concurrent polls
        if (this.isPolling) {
            console.log('[poll] Skipping — previous poll still running');
            return;
        }
        this.isPolling = true;
        const now = new Date().toISOString();
        try {
            // Fetch the latest feed
            const feed = bp.fetchTrackerFeed(50);
            this.db.state.lastPollAt = now;
            this.db.state.lastPollTradeCount = feed.trades?.length ?? 0;
            if (!feed.trades || feed.trades.length === 0) {
                return;
            }
            console.log(`[poll] ${now} — ${feed.trades.length} trades in feed`);
            for (const trade of feed.trades) {
                // Deduplicate
                const key = tradeKey(trade);
                if (this.processedTrades.has(key))
                    continue;
                this.processedTrades.add(key);
                // Validate basic fields
                const marketSlug = trade.market_slug;
                const side = trade.side?.toLowerCase();
                const sizeUsd = trade.size_usd || 0;
                if (!marketSlug || !side) {
                    console.log(`  ⚠ Skipping incomplete trade: ${key}`);
                    continue;
                }
                if (sizeUsd < MIN_TRADE_SIZE_USD) {
                    continue; // skip dust
                }
                const outcome = extractOutcome(trade);
                // Skip trades where outcome can't be determined (multi-outcome markets)
                if (!outcome) {
                    console.log(`  ⚠ Skipping trade with unknown outcome: ${key}`);
                    continue;
                }
                const shares = extractShares(trade);
                const traderAddr = trade.address || trade.wallet_address || 'unknown';
                const tradeTimestamp = trade.timestamp || now;
                // Skip trades from disabled traders
                const filter = this.config.traderFilters[traderAddr];
                if (filter && !filter.enabled) {
                    console.log(`  ⏸ Skipping — trader disabled: ${traderAddr.slice(0, 10)}…`);
                    continue;
                }
                // Apply market-type filter (all / crypto / weather)
                if (!cfg.shouldCopyMarket(marketSlug, this.config.marketFilter)) {
                    console.log(`  🚫 Skipping ${marketSlug} — marketFilter=${this.config.marketFilter}`);
                    continue;
                }
                console.log(`  📊 ${side.toUpperCase()} ${marketSlug} | ${outcome} | $${sizeUsd} | ${shares} shares`);
                if (side === 'buy') {
                    await this.handleBuyTrade(marketSlug, outcome, sizeUsd, shares, traderAddr, tradeTimestamp);
                }
                else if (side === 'sell') {
                    await this.handleSellTrade(marketSlug, outcome, sizeUsd, shares, traderAddr, tradeTimestamp);
                }
            }
            // Check stop-loss / take-profit thresholds for open positions
            this.checkStopLossTakeProfit();
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            console.error(`[poll] Error: ${msg}`);
            this.db.state.totalErrors++;
        }
        finally {
            this.isPolling = false;
            this.save();
        }
    }
    // ── Handle Buy Trades ─────────────────────────────────────────────────────
    async handleBuyTrade(marketSlug, outcome, traderSizeUsd, traderShares, traderAddr, timestamp) {
        // Execute the buy at configured amount using bullpen
        const copyAmount = this.config.copyAmountUsd;
        // Check wallet balance and switch if needed before trading
        // Skip in paper mode — no real wallet needed
        if (!PAPER_MODE) {
            const canTrade = await this.checkAndSwitchWallet();
            if (!canTrade) {
                console.log(`  → Skipping BUY: no available wallet with sufficient balance`);
                return;
            }
        }
        console.log(`  → Copying BUY: ${marketSlug} ${outcome} $${copyAmount} (wallet: ${this.currentWallet?.slice(0, 10) || 'default'}...)`);
        const result = bp.executeBuy(marketSlug, outcome, copyAmount);
        const record = {
            id: genId(),
            copiedAt: new Date().toISOString(),
            traderAddress: traderAddr,
            traderDisplayName: null,
            marketSlug,
            outcome,
            originalSide: 'buy',
            originalSizeUsd: traderSizeUsd,
            originalShares: traderShares,
            originalTimestamp: timestamp,
            ourAction: result.success ? 'buy' : 'skip',
            ourAmountUsd: copyAmount,
            success: result.success,
            txData: result.data,
        };
        if (result.error) {
            record.error = result.error;
            console.error(`  ✗ BUY failed: ${result.error.slice(0, 200)}`);
            this.db.state.totalErrors++;
        }
        else {
            console.log(`  ✓ BUY executed: $${copyAmount} of ${marketSlug} ${outcome}`);
            // Send Telegram notification
            (0, telegram_1.sendTelegramMessage)((0, telegram_1.formatTradeMessage)('buy', marketSlug, outcome, copyAmount, true));
            // Update our position — try to extract shares from the result
            let ourShares = 0;
            if (result.data) {
                const buyResult = result.data;
                ourShares = buyResult.shares || buyResult.filled_shares || 0;
            }
            record.ourShares = ourShares || 0;
            store.upsertPosition(this.db, {
                marketSlug,
                outcome,
                shares: (store.findPosition(this.db, marketSlug, outcome)?.shares || 0) + ourShares,
                costBasisUsd: (store.findPosition(this.db, marketSlug, outcome)?.costBasisUsd || 0) + copyAmount,
                traderAddress: traderAddr,
                openedAt: store.findPosition(this.db, marketSlug, outcome)?.openedAt || new Date().toISOString(),
                lastUpdated: new Date().toISOString(),
            });
        }
        store.addTrade(this.db, record);
    }
    // ── Handle Sell Trades ────────────────────────────────────────────────────
    async handleSellTrade(marketSlug, outcome, traderSizeUsd, traderShares, traderAddr, timestamp) {
        // Check if we have a position in this market
        const position = store.findPosition(this.db, marketSlug, outcome);
        if (!position || position.shares <= 0) {
            console.log(`  → No position to sell for ${marketSlug} ${outcome} — skipping`);
            return;
        }
        // Calculate proportional sell amount
        // We use the ratio of trader's sell shares to their apparent trade size
        // If we don't know trader's original shares, default to selling all
        let sharesToSell = position.shares; // default: sell all
        // Look up our original copy trades for this trader+market+outcome
        const ourBuys = this.db.trades.filter((t) => t.traderAddress === traderAddr &&
            t.marketSlug === marketSlug &&
            t.outcome === outcome &&
            t.originalSide === 'buy' &&
            t.success);
        if (ourBuys.length > 0 && traderShares > 0) {
            // Calculate total original trader buy size from our records
            let totalOriginalTraderShares = 0;
            for (const buy of ourBuys) {
                totalOriginalTraderShares += buy.originalShares;
            }
            if (totalOriginalTraderShares > 0) {
                const proportion = Math.min(1, traderShares / totalOriginalTraderShares);
                sharesToSell = Math.ceil(position.shares * proportion * 100) / 100;
                // Always sell at least something if there's a meaningful signal
                sharesToSell = Math.max(0.01, Math.min(position.shares, sharesToSell));
            }
        }
        console.log(`  → Copying SELL: ${marketSlug} ${outcome} ${sharesToSell} shares (of ${position.shares} held)`);
        const result = bp.executeSell(marketSlug, outcome, sharesToSell);
        const record = {
            id: genId(),
            copiedAt: new Date().toISOString(),
            traderAddress: traderAddr,
            traderDisplayName: null,
            marketSlug,
            outcome,
            originalSide: 'sell',
            originalSizeUsd: traderSizeUsd,
            originalShares: traderShares,
            originalTimestamp: timestamp,
            ourAction: result.success ? 'sell' : 'skip',
            ourShares: sharesToSell,
            success: result.success,
            txData: result.data,
        };
        if (result.error) {
            record.error = result.error;
            console.error(`  ✗ SELL failed: ${result.error.slice(0, 200)}`);
            this.db.state.totalErrors++;
        }
        else {
            console.log(`  ✓ SELL executed: ${sharesToSell} shares of ${marketSlug} ${outcome}`);
            // Send Telegram notification
            (0, telegram_1.sendTelegramMessage)((0, telegram_1.formatTradeMessage)('sell', marketSlug, outcome, sharesToSell, true));
            // Update position: reduce shares
            const remaining = Math.max(0, position.shares - sharesToSell);
            if (remaining <= 0.01) {
                store.removePosition(this.db, marketSlug, outcome);
                console.log(`    Position fully closed`);
            }
            else {
                store.upsertPosition(this.db, {
                    ...position,
                    shares: remaining,
                    lastUpdated: new Date().toISOString(),
                });
            }
        }
        store.addTrade(this.db, record);
    }
    // ── Stop-Loss / Take-Profit Check ──────────────────────────────────────
    /**
     * Check each tracked position against SL/TP thresholds.
     * Called from poll() after processing feed trades.
     * Skips positions where price info is unavailable.
     */
    checkStopLossTakeProfit() {
        const slPct = this.config.stopLossPercent;
        const tpPct = this.config.takeProfitPercent;
        // Skip if both are disabled
        if ((!slPct || slPct <= 0) && (!tpPct || tpPct <= 0))
            return;
        for (const pos of this.db.positions) {
            if (pos.shares <= 0)
                continue;
            if (!pos.costBasisUsd || pos.costBasisUsd <= 0)
                continue;
            const costPerShare = pos.costBasisUsd / pos.shares;
            if (costPerShare <= 0)
                continue;
            const currentPrice = bp.fetchMarketPrice(pos.marketSlug);
            if (currentPrice === null || currentPrice <= 0) {
                console.log(`  [sl/tp] ⚠ Can't fetch price for ${pos.marketSlug} — skipping`);
                continue;
            }
            const changePct = ((currentPrice - costPerShare) / costPerShare) * 100;
            const actionLog = [];
            // Check stop-loss
            if (slPct && slPct > 0 && changePct <= -slPct) {
                actionLog.push(`SL hit (${changePct.toFixed(1)}% ≤ -${slPct}%)`);
            }
            // Check take-profit
            if (tpPct && tpPct > 0 && changePct >= tpPct) {
                actionLog.push(`TP hit (${changePct.toFixed(1)}% ≥ ${tpPct}%)`);
            }
            if (actionLog.length === 0)
                continue;
            console.log(`  [sl/tp] 🔔 ${pos.marketSlug} ${pos.outcome}: ${actionLog.join(' + ')}`);
            console.log(`    Cost/share: $${costPerShare.toFixed(4)}, Current: $${currentPrice.toFixed(4)}, Change: ${changePct.toFixed(1)}%`);
            console.log(`  → Auto-selling ${pos.shares} shares`);
            const result = bp.executeSell(pos.marketSlug, pos.outcome, pos.shares);
            const triggerType = actionLog.includes('SL') && actionLog.includes('TP')
                ? 'sl+tp'
                : actionLog.includes('SL') ? 'stop-loss' : 'take-profit';
            store.addTrade(this.db, {
                id: genId(),
                copiedAt: new Date().toISOString(),
                traderAddress: 'system',
                traderDisplayName: triggerType,
                marketSlug: pos.marketSlug,
                outcome: pos.outcome,
                originalSide: 'sell',
                originalSizeUsd: 0,
                originalShares: pos.shares,
                originalTimestamp: new Date().toISOString(),
                ourAction: result.success ? 'sell' : 'skip',
                ourShares: pos.shares,
                success: result.success,
                txData: result.data,
                error: result.error,
            });
            if (result.success) {
                const pnl = (currentPrice * pos.shares) - pos.costBasisUsd;
                console.log(`  ✓ Auto-sell ${pos.shares} shares of ${pos.marketSlug} | PnL: $${pnl.toFixed(2)}`);
                // Send Telegram notification for SL/TP
                const tgSide = triggerType;
                (0, telegram_1.sendTelegramMessage)((0, telegram_1.formatTradeMessage)(tgSide, pos.marketSlug, pos.outcome, pos.shares, true, undefined, pnl));
                store.removePosition(this.db, pos.marketSlug, pos.outcome);
            }
            else {
                console.error(`  ✗ Auto-sell failed for ${pos.marketSlug}: ${(result.error || 'unknown').slice(0, 200)}`);
                this.db.state.totalErrors++;
            }
        }
    }
    async redeemWinning() {
        console.log(`[redeem] Checking for winning positions to redeem...`);
        try {
            const result = bp.executeRedeem();
            if (result.success) {
                console.log(`[redeem] ✓ Redeem executed successfully`);
                store.addTrade(this.db, {
                    id: genId(),
                    copiedAt: new Date().toISOString(),
                    traderAddress: 'system',
                    traderDisplayName: 'auto-redeem',
                    marketSlug: '*',
                    outcome: '*',
                    originalSide: 'buy',
                    originalSizeUsd: 0,
                    originalShares: 0,
                    originalTimestamp: new Date().toISOString(),
                    ourAction: 'redeem',
                    success: true,
                    txData: result.data,
                });
            }
            else {
                if (result.error && !result.error.includes('No redeemable')) {
                    console.log(`[redeem] ⚠ ${result.error.slice(0, 200)}`);
                }
            }
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            console.log(`[redeem] ⚠ ${msg.slice(0, 200)}`);
        }
        this.save();
    }
    // ── Start / Stop ──────────────────────────────────────────────────────────
    async start() {
        // Apply CLI override for copy amount (in-memory + persisted to disk)
        const cliAmount = cfg.parseAmountArg(process.argv);
        if (cliAmount !== null) {
            this.config = cfg.updateConfig(this.config, { copyAmountUsd: cliAmount });
            console.log(`[start] --amount override applied: $${cliAmount}`);
        }
        await this.init();
        // Start HTTP server with start/stop hooks
        const hooks = {
            db: () => this.db,
            onStart: () => {
                if (this.db.state.status === 'running')
                    return;
                this.db.state.status = 'running';
                this.db.state.totalErrors = 0;
                this.save();
                // Restart polling timers without re-init or new HTTP server
                this.pollTimer = setInterval(() => {
                    this.poll().catch((err) => console.error('[bot] Poll error:', err));
                }, POLL_INTERVAL_MS);
                this.redeemTimer = setInterval(() => {
                    this.redeemWinning().catch((err) => console.error('[bot] Redeem error:', err));
                }, REDEEM_INTERVAL_MS);
                console.log('[bot] Resumed polling');
            },
            onStop: () => { this.stop(); },
            getConfig: () => this.getConfig(),
            onConfigUpdate: (partial) => this.updateConfig(partial),
            getEnrichedPositions: () => this.getEnrichedPositions(),
            getTrackedTraders: () => this.getTrackedTraders(),
            updateTrackedTrader: (address, enabled) => this.updateTrackedTrader(address, enabled),
            upsertTrackedTrader: (address, enabled, displayName) => this.upsertTrackedTrader(address, enabled, displayName),
            onTrade: (trade) => {
                this.db.state.totalTradesCopied++;
                store.addTrade(this.db, {
                    id: genId(),
                    copiedAt: new Date().toISOString(),
                    traderAddress: 'manual',
                    traderDisplayName: 'manual-trade',
                    marketSlug: trade.slug,
                    outcome: trade.outcome,
                    originalSide: trade.side,
                    originalSizeUsd: trade.side === 'buy' ? trade.amount : 0,
                    originalShares: trade.side === 'sell' ? (trade.shares || trade.amount) : 0,
                    originalTimestamp: new Date().toISOString(),
                    ourAction: trade.side === 'buy' ? 'buy' : 'sell',
                    ourAmountUsd: trade.side === 'buy' ? trade.amount : 0,
                    ourShares: trade.side === 'sell' ? (trade.shares || trade.amount) : 0,
                    success: trade.success,
                    error: trade.error,
                });
                this.save();
            },
            getCurrentWallet: () => this.getCurrentWallet(),
        };
        // Store callbacks for schedule to use
        this.onStartCallback = hooks.onStart || null;
        this.onStopCallback = hooks.onStop || null;
        (0, server_1.startServer)(hooks);
        // Do an immediate first poll
        console.log('[bot] First poll...');
        await this.poll();
        // Schedule regular polls
        this.pollTimer = setInterval(() => {
            this.poll().catch((err) => console.error('[bot] Poll error:', err));
        }, POLL_INTERVAL_MS);
        // Schedule auto-redeem
        this.redeemTimer = setInterval(() => {
            this.redeemWinning().catch((err) => console.error('[bot] Redeem error:', err));
        }, REDEEM_INTERVAL_MS);
        // Schedule start/stop check (every minute)
        this.scheduleTimer = setInterval(() => {
            this.checkSchedule();
        }, 60000);
        // Run immediately on startup
        this.checkSchedule();
        let runningMsg = `\n[bot] Running — polling every ${POLL_INTERVAL_MS / 1000}s, redeem every ${REDEEM_INTERVAL_MS / 60000}min`;
        if (this.config.stopLossPercent)
            runningMsg += `, SL @ ${this.config.stopLossPercent}%`;
        if (this.config.takeProfitPercent)
            runningMsg += `, TP @ ${this.config.takeProfitPercent}%`;
        if (this.config.scheduleEnabled && this.config.scheduleStart && this.config.scheduleStop) {
            runningMsg += `, schedule ${this.config.scheduleStart}-${this.config.scheduleStop}`;
        }
        console.log(runningMsg);
        console.log('[bot] Dashboard API at http://localhost:3001\n');
    }
    stop() {
        if (this.pollTimer)
            clearInterval(this.pollTimer);
        if (this.redeemTimer)
            clearInterval(this.redeemTimer);
        // Clear schedule timer so manual stop isn't overridden by schedule
        if (this.scheduleTimer)
            clearInterval(this.scheduleTimer);
        this.scheduleTimer = null;
        this.db.state.status = 'stopped';
        this.save();
        console.log('[bot] Stopped.');
    }
}
// ─── Launch ───────────────────────────────────────────────────────────────────
const bot = new CopyBot();
// Handle graceful shutdown
process.on('SIGINT', () => {
    console.log('\n[bot] Shutting down...');
    bot.stop();
    process.exit(0);
});
process.on('SIGTERM', () => {
    console.log('\n[bot] Shutting down...');
    bot.stop();
    process.exit(0);
});
// Handle uncaught errors gracefully
process.on('uncaughtException', (err) => {
    console.error('[bot] Uncaught exception:', err);
});
process.on('unhandledRejection', (reason) => {
    console.error('[bot] Unhandled rejection:', reason);
});
// ─── Backtest Mode ─────────────────────────────────────────────────────────────
//
// If --backtest is passed, replay historical trades from trades.json,
// calculate performance metrics, write backtest-results.json, and exit.
const BACKTEST_MODE = process.argv.includes('--backtest');
if (BACKTEST_MODE) {
    (0, logger_1.install)();
    (0, backtest_1.runBacktest)();
    console.log('[backtest] ✅ Results written to backtest-results.json\n');
    process.exit(0);
}
// Install log buffer (captures console output for /api/logs)
(0, logger_1.install)();
// Go!
bot.start().catch((err) => {
    console.error('[bot] Fatal startup error:', err);
    process.exit(1);
});
//# sourceMappingURL=index.js.map