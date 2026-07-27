// ─── Bullpen CLI Wrapper ──────────────────────────────────────────────────────
// Spawns bullpen CLI as a child process and parses JSON output.

import { execSync, ExecSyncOptions } from 'child_process';

const BULLPEN_BIN = '/opt/homebrew/bin/bullpen';

/** Shared options for all execSync calls */
const BASE_OPTS: ExecSyncOptions = {
  timeout: 30_000,
  maxBuffer: 2 * 1024 * 1024,
  encoding: 'utf-8',
};

/**
 * Run a bullpen command and return parsed JSON output.
 * Always passes --non-interactive to prevent hanging on prompts.
 * Throws on non-zero exit or if output is not valid JSON.
 */
function runBullpen(...args: string[]): unknown {
  const cmd = [BULLPEN_BIN, ...args, '--output', 'json', '--non-interactive'].join(' ');
  try {
    const stdout = execSync(cmd, BASE_OPTS).toString().trim();
    if (!stdout) return {};
    return JSON.parse(stdout);
  } catch (err: unknown) {
    const error = err as { stderr?: string; stdout?: string; message?: string };
    const stderr = error.stderr?.toString() || '';
    const out = error.stdout?.toString() || '';
    throw new Error(
      `Bullpen command failed: ${cmd}\n  stderr: ${stderr.slice(0, 500)}\n  stdout: ${out.slice(0, 500)}`
    );
  }
}

// ─── Leaderboard ──────────────────────────────────────────────────────────────

export interface BullpenLeaderboardEntry {
  address: string;
  wallet_address: string;
  display_name: string | null;
  rank: number;
  realized_pnl_all: number;
  realized_pnl_30d: number;
  realized_pnl_7d: number;
  lifetime_pnl: number;
  lifetime_volume: number;
  win_rate: number;
  trading_style: string;
  risk_tier: string;
  is_bot: boolean;
  [key: string]: unknown;
}

export function fetchLeaderboard(limit = 10): BullpenLeaderboardEntry[] {
  const result = runBullpen('polymarket', 'data', 'leaderboard', '--limit', String(limit));
  const data = result as { leaderboard?: BullpenLeaderboardEntry[] };
  return data.leaderboard ?? [];
}

// ─── Tracker ──────────────────────────────────────────────────────────────────

export interface TrackerFeedTrade {
  /** Present only in new v2-style feed */
  id?: string;
  address?: string;
  wallet_address?: string;
  market_slug?: string;
  outcome?: string;
  side?: string;
  size_usd?: number;
  shares?: number;
  price?: number;
  timestamp?: string;
  tx_hash?: string;
  /** Catch-all for any other fields */
  [key: string]: unknown;
}

export interface TrackerFeedResult {
  trades: TrackerFeedTrade[];
  total_count: number;
  page: number;
  page_size: number;
}

export function addTrackerAddress(address: string, nickname?: string): void {
  const args = ['tracker', 'add', address];
  if (nickname) args.push('--nickname', nickname);
  try {
    runBullpen(...args);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    // Ignore "already tracked" errors — those are fine
    if (msg.includes('already') || msg.includes('exists') || msg.includes('duplicate') || msg.includes('already tracked')) {
      return;
    }
    console.warn(`[bullpen] addTrackerAddress warning for ${address}: ${msg.slice(0, 200)}`);
  }
}

export function fetchTrackerFeed(limit = 25): TrackerFeedResult {
  const result = runBullpen('tracker', 'feed', '--limit', String(limit));
  return result as TrackerFeedResult;
}

export function listTrackedAddresses(): string[] {
  try {
    const result = runBullpen('tracker', 'list');
    // The output could be a list of tracked items
    const data = result as { addresses?: Array<{ address: string }>; tracked?: Array<{ address: string }> };
    if (data.addresses) return data.addresses.map((a) => a.address);
    if (data.tracked) return data.tracked.map((a) => a.address);
    return [];
  } catch {
    return [];
  }
}

// ─── Trading ──────────────────────────────────────────────────────────────────

export interface TradeResult {
  success: boolean;
  data?: unknown;
  error?: string;
}

// Paper mode flag — controlled by --paper CLI arg
let PAPER_MODE = false;

/** Set paper mode for simulated trading */
export function setPaperMode(enabled: boolean): void {
  PAPER_MODE = enabled;
}

/** Check if paper mode is active */
export function isPaperMode(): boolean {
  return PAPER_MODE;
}

export function executeBuy(marketSlug: string, outcome: string, amountUsd: number): TradeResult {
  if (PAPER_MODE) {
    return paperBuy(marketSlug, outcome, amountUsd);
  }
  try {
    const result = runBullpen('polymarket', 'buy', marketSlug, outcome, String(amountUsd), '--yes');
    return { success: true, data: result };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, error: msg };
  }
}

export function executeSell(marketSlug: string, outcome: string, shares: number): TradeResult {
  if (PAPER_MODE) {
    return paperSell(marketSlug, outcome, shares);
  }
  try {
    const result = runBullpen('polymarket', 'sell', marketSlug, outcome, String(shares), '--yes');
    return { success: true, data: result };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, error: msg };
  }
}

/** Paper buy: simulate using preview command */
function paperBuy(marketSlug: string, outcome: string, amountUsd: number): TradeResult {
  try {
    const result = runBullpen('polymarket', 'preview', marketSlug, outcome, String(amountUsd));
    const preview = result as { estimated_total_cost?: number; estimated_shares?: number; [k: string]: unknown };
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
  } catch (err: unknown) {
    // Preview fails sometimes — simulate locally as fallback
    const simulatedShares = Math.round((amountUsd / 0.5) * 100) / 100; // assume ~50c avg price
    return { success: true, data: { paper: true, simulated: true, marketSlug, outcome, amountUsd, shares: simulatedShares } };
  }
}

/** Paper sell: simulate locally (preview doesn't support sells) */
function paperSell(marketSlug: string, outcome: string, shares: number): TradeResult {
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

export function executeRedeem(): TradeResult {
  try {
    const result = runBullpen('polymarket', 'closeout', '--scope', 'won', '--yes');
    return { success: true, data: result };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, error: msg };
  }
}

// ─── Positions ────────────────────────────────────────────────────────────────

export interface PositionEntry {
  market_slug?: string;
  outcome?: string;
  shares?: number;
  cost_basis_usd?: number;
  [key: string]: unknown;
}

export function fetchOurPositions(): PositionEntry[] {
  try {
    const result = runBullpen('polymarket', 'positions', '--source', 'polymarket');
    const data = result as { positions?: PositionEntry[] };
    return data.positions ?? [];
  } catch {
    return [];
  }
}

// ─── Market Price ──────────────────────────────────────────────────────────

/**
 * Fetch the current price for a market outcome.
 * Returns a value between 0 and 1 (cents per share), or null on failure.
 */
export interface PriceResult {
  price: number;
  market_slug: string;
  outcome?: string;
}

export function fetchMarketPrice(marketSlug: string): number | null {
  try {
    const result = runBullpen('polymarket', 'price', marketSlug);
    const data = result as PriceResult;
    if (data && typeof data.price === 'number') {
      return data.price;
    }
    return null;
  } catch {
    return null;
  }
}

// ─── Wallets ────────────────────────────────────────────────────────────────

export interface WalletInfo {
  address: string;
  nickname: string | null;
  balanceUsd: number;
}

/** List all available Bullpen wallets */
export function listWallets(): WalletInfo[] {
  try {
    const result = runBullpen('wallet', 'list');
    const data = result as { wallets?: WalletInfo[] };
    if (data.wallets) {
      return data.wallets.map(w => ({
        address: w.address || '',
        nickname: w.nickname || null,
        balanceUsd: typeof w.balanceUsd === 'number' ? w.balanceUsd : 0,
      }));
    }
    return [];
  } catch {
    return [];
  }
}

/** Get current active wallet address */
export function getCurrentWallet(): string | null {
  try {
    const result = runBullpen('wallet', 'current');
    const data = result as { address?: string };
    return data.address || null;
  } catch {
    return null;
  }
}

/** Switch to a different wallet by address */
export function selectWallet(address: string): boolean {
  try {
    runBullpen('wallet', 'select', address);
    return true;
  } catch {
    return false;
  }
}

/** Get wallet balance in USD */
export function getWalletBalance(address: string): number {
  try {
    const result = runBullpen('wallet', 'balance', address);
    const data = result as { balanceUsd?: number };
    return typeof data.balanceUsd === 'number' ? data.balanceUsd : 0;
  } catch {
    return 0;
  }
}
