"use strict";
// ─── Bullpen CLI Wrapper ──────────────────────────────────────────────────────
// Spawns bullpen CLI as a child process and parses JSON output.
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchLeaderboard = fetchLeaderboard;
exports.addTrackerAddress = addTrackerAddress;
exports.fetchTrackerFeed = fetchTrackerFeed;
exports.listTrackedAddresses = listTrackedAddresses;
exports.setPaperMode = setPaperMode;
exports.isPaperMode = isPaperMode;
exports.executeBuy = executeBuy;
exports.executeSell = executeSell;
exports.executeRedeem = executeRedeem;
exports.fetchOurPositions = fetchOurPositions;
exports.fetchMarketPrice = fetchMarketPrice;
exports.listWallets = listWallets;
exports.getCurrentWallet = getCurrentWallet;
exports.selectWallet = selectWallet;
exports.getWalletBalance = getWalletBalance;
const child_process_1 = require("child_process");
const BULLPEN_BIN = '/opt/homebrew/bin/bullpen';
/** Shared options for all execSync calls */
const BASE_OPTS = {
    timeout: 30000,
    maxBuffer: 2 * 1024 * 1024,
    encoding: 'utf-8',
};
/**
 * Run a bullpen command and return parsed JSON output.
 * Always passes --non-interactive to prevent hanging on prompts.
 * Throws on non-zero exit or if output is not valid JSON.
 */
function runBullpen(...args) {
    const cmd = [BULLPEN_BIN, ...args, '--output', 'json', '--non-interactive'].join(' ');
    try {
        const stdout = (0, child_process_1.execSync)(cmd, BASE_OPTS).toString().trim();
        if (!stdout)
            return {};
        return JSON.parse(stdout);
    }
    catch (err) {
        const error = err;
        const stderr = error.stderr?.toString() || '';
        const out = error.stdout?.toString() || '';
        throw new Error(`Bullpen command failed: ${cmd}\n  stderr: ${stderr.slice(0, 500)}\n  stdout: ${out.slice(0, 500)}`);
    }
}
function fetchLeaderboard(limit = 10) {
    const result = runBullpen('polymarket', 'data', 'leaderboard', '--limit', String(limit));
    const data = result;
    return data.leaderboard ?? [];
}
function addTrackerAddress(address, nickname) {
    const args = ['tracker', 'add', address];
    if (nickname)
        args.push('--nickname', nickname);
    try {
        runBullpen(...args);
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        // Ignore "already tracked" errors — those are fine
        if (msg.includes('already') || msg.includes('exists') || msg.includes('duplicate') || msg.includes('already tracked')) {
            return;
        }
        console.warn(`[bullpen] addTrackerAddress warning for ${address}: ${msg.slice(0, 200)}`);
    }
}
function fetchTrackerFeed(limit = 25) {
    const result = runBullpen('tracker', 'feed', '--limit', String(limit));
    return result;
}
function listTrackedAddresses() {
    try {
        const result = runBullpen('tracker', 'list');
        // The output could be a list of tracked items
        const data = result;
        if (data.addresses)
            return data.addresses.map((a) => a.address);
        if (data.tracked)
            return data.tracked.map((a) => a.address);
        return [];
    }
    catch {
        return [];
    }
}
// Paper mode flag — controlled by --paper CLI arg
let PAPER_MODE = false;
/** Set paper mode for simulated trading */
function setPaperMode(enabled) {
    PAPER_MODE = enabled;
}
/** Check if paper mode is active */
function isPaperMode() {
    return PAPER_MODE;
}
function executeBuy(marketSlug, outcome, amountUsd) {
    if (PAPER_MODE) {
        return paperBuy(marketSlug, outcome, amountUsd);
    }
    try {
        const result = runBullpen('polymarket', 'buy', marketSlug, outcome, String(amountUsd), '--yes');
        return { success: true, data: result };
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return { success: false, error: msg };
    }
}
function executeSell(marketSlug, outcome, shares) {
    if (PAPER_MODE) {
        return paperSell(marketSlug, outcome, shares);
    }
    try {
        const result = runBullpen('polymarket', 'sell', marketSlug, outcome, String(shares), '--yes');
        return { success: true, data: result };
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return { success: false, error: msg };
    }
}
/** Paper buy: simulate using preview command */
function paperBuy(marketSlug, outcome, amountUsd) {
    try {
        const result = runBullpen('polymarket', 'preview', marketSlug, outcome, String(amountUsd));
        const preview = result;
        return {
            success: true,
            data: {
                paper: true,
                marketSlug,
                outcome,
                amountUsd,
                estimatedCost: preview.estimated_total_cost,
                estimatedShares: preview.estimated_shares,
            }
        };
    }
    catch (err) {
        // Preview fails sometimes — simulate locally as fallback
        const simulatedShares = Math.round((amountUsd / 0.5) * 100) / 100; // assume ~50c avg price
        return { success: true, data: { paper: true, simulated: true, marketSlug, outcome, amountUsd, shares: simulatedShares } };
    }
}
/** Paper sell: simulate locally (preview doesn't support sells) */
function paperSell(marketSlug, outcome, shares) {
    return {
        success: true,
        data: {
            paper: true,
            simulated: true,
            marketSlug,
            outcome,
            shares,
            value: Math.round(shares * 0.5 * 100) / 100, // assume ~50c avg
        }
    };
}
function executeRedeem() {
    try {
        const result = runBullpen('polymarket', 'closeout', '--scope', 'won', '--yes');
        return { success: true, data: result };
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return { success: false, error: msg };
    }
}
function fetchOurPositions() {
    try {
        const result = runBullpen('polymarket', 'positions', '--source', 'polymarket');
        const data = result;
        return data.positions ?? [];
    }
    catch {
        return [];
    }
}
function fetchMarketPrice(marketSlug) {
    try {
        const result = runBullpen('polymarket', 'price', marketSlug);
        const data = result;
        if (data && typeof data.price === 'number') {
            return data.price;
        }
        return null;
    }
    catch {
        return null;
    }
}
/** List all available Bullpen wallets */
function listWallets() {
    try {
        const result = runBullpen('wallet', 'list');
        const data = result;
        if (data.wallets) {
            return data.wallets.map(w => ({
                address: w.address || '',
                nickname: w.nickname || null,
                balanceUsd: typeof w.balanceUsd === 'number' ? w.balanceUsd : 0,
            }));
        }
        return [];
    }
    catch {
        return [];
    }
}
/** Get current active wallet address */
function getCurrentWallet() {
    try {
        const result = runBullpen('wallet', 'current');
        const data = result;
        return data.address || null;
    }
    catch {
        return null;
    }
}
/** Switch to a different wallet by address */
function selectWallet(address) {
    try {
        runBullpen('wallet', 'select', address);
        return true;
    }
    catch {
        return false;
    }
}
/** Get wallet balance in USD */
function getWalletBalance(address) {
    try {
        const result = runBullpen('wallet', 'balance', address);
        const data = result;
        return typeof data.balanceUsd === 'number' ? data.balanceUsd : 0;
    }
    catch {
        return 0;
    }
}
//# sourceMappingURL=bullpen.js.map