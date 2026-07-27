// ─── Trades Database Store ─────────────────────────────────────────────────────
// Persists trades, positions, and bot state to trades.json.

import * as fs from 'fs';
import * as path from 'path';

const DB_PATH = path.resolve(__dirname, '..', 'trades.json');

export interface CopyTradeRecord {
  id: string;
  copiedAt: string;
  traderAddress: string;
  traderDisplayName: string | null;
  marketSlug: string;
  outcome: string;
  originalSide: 'buy' | 'sell';
  originalSizeUsd: number;
  originalShares: number;
  originalTimestamp: string;
  ourAction: 'buy' | 'sell' | 'redeem' | 'skip';
  ourAmountUsd?: number;
  ourShares?: number;
  success: boolean;
  error?: string;
  txData?: unknown;
  pnl?: number;
  profit_loss?: number;
  timestamp?: string;
}

export interface PositionRecord {
  marketSlug: string;
  outcome: string;
  shares: number;
  costBasisUsd: number;
  traderAddress: string;
  openedAt: string; // ISO
  lastUpdated: string; // ISO
}

export interface BotStateRecord {
  status: 'starting' | 'running' | 'stopped' | 'error';
  trackedAddresses: string[];
  lastPollAt: string | null;
  lastPollTradeCount: number;
  totalTradesCopied: number;
  totalErrors: number;
  startedAt: string;
  pollIntervalMs: number;
}

export interface Database {
  trades: CopyTradeRecord[];
  positions: PositionRecord[];
  state: BotStateRecord;
}

/** Initial empty database */
function emptyDb(): Database {
  return {
    trades: [],
    positions: [],
    state: {
      status: 'starting',
      trackedAddresses: [],
      lastPollAt: null,
      lastPollTradeCount: 0,
      totalTradesCopied: 0,
      totalErrors: 0,
      startedAt: new Date().toISOString(),
      pollIntervalMs: 30_000,
    },
  };
}

/** Read the database from disk, returning defaults if missing / corrupt */
export function readDatabase(): Database {
  try {
    if (!fs.existsSync(DB_PATH)) return emptyDb();
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    // Merge with defaults to survive schema drift
    const defaults = emptyDb();
    return {
      trades: Array.isArray(parsed.trades) ? parsed.trades : defaults.trades,
      positions: Array.isArray(parsed.positions) ? parsed.positions : defaults.positions,
      state: { ...defaults.state, ...(parsed.state || {}) },
    };
  } catch {
    return emptyDb();
  }
}

/** Write the database to disk atomically */
export function writeDatabase(db: Database): void {
  const tmp = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmp, DB_PATH);
}

/** Append a trade record */
export function addTrade(db: Database, trade: CopyTradeRecord): void {
  db.trades.push(trade);
  db.state.totalTradesCopied = db.trades.length;
}

/** Upsert a position */
export function upsertPosition(db: Database, pos: PositionRecord): void {
  const idx = db.positions.findIndex(
    (p) => p.marketSlug === pos.marketSlug && p.outcome === pos.outcome
  );
  if (idx >= 0) {
    db.positions[idx] = { ...db.positions[idx], ...pos, lastUpdated: new Date().toISOString() };
  } else {
    db.positions.push(pos);
  }
}

/** Remove a position (fully sold) */
export function removePosition(db: Database, marketSlug: string, outcome: string): void {
  db.positions = db.positions.filter(
    (p) => !(p.marketSlug === marketSlug && p.outcome === outcome)
  );
}

/** Find a position by market + outcome */
export function findPosition(
  db: Database,
  marketSlug: string,
  outcome: string
): PositionRecord | undefined {
  return db.positions.find((p) => p.marketSlug === marketSlug && p.outcome === outcome);
}
