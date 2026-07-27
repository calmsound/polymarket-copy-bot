// ─── Backtesting Engine ─────────────────────────────────────────────────────────
// Replays historical trades from trades.json and computes performance metrics.
// Usage: node dist/index.js --backtest
//
// Output: backtest-results.json  (written after each run)

import * as fs from 'fs';
import * as path from 'path';
import { readDatabase, type CopyTradeRecord } from './store';
import { loadConfig } from './config';

// ─── Types ──────────────────────────────────────────────────────────────────────

export interface EquityPoint {
  trade: number;           // trade sequence number (1-based)
  timestamp: string;       // when this trade was copied
  marketSlug: string;
  side: string;
  pnl: number;            // P&L of this single trade
  cumulativePnl: number;  // running total
  peak: number;           // running max of cumulative P&L
  drawdown: number;       // peak - cumulative (absolute)
  drawdownPct: number;    // drawdown as % of peak
}

export interface TraderBreakdown {
  address: string;
  displayName: string | null;
  trades: number;
  wins: number;
  losses:  number;
  winRate: number;
  totalPnl: number;
}

export interface MarketBreakdown {
  marketSlug: string;
  trades: number;
  wins: number;
  losses: number;
  winRate: number;
  totalPnl: number;
}

export interface BacktestResult {
  /** ISO timestamp of the backtest run */
  timestamp: string;
  /** Config snapshot used during backtest */
  config: {
    copyAmountUsd: number;
    marketFilter: string;
    stopLossPercent: number;
    takeProfitPercent: number;
  };
  /** Source data summary */
  dataSource: {
    totalRawTrades: number;
    backtestedTrades: number;
    dateRange: { from: string | null; to: string | null };
  };
  /** Aggregate performance */
  summary: {
    totalTrades: number;
    wins: number;
    losses: number;
    winRate: number;
    totalPnl: number;
    averagePnl: number;
    profitFactor: number;
    /** Average P&L per winning trade */
    averageWin: number;
    /** Average P&L per losing trade */
    averageLoss: number;
    largestWin: number;
    largestLoss: number;
    maxDrawdown: number;
    maxDrawdownPct: number;
  };
  /** Per-trader performance breakdown */
  topTradersByPnl: TraderBreakdown[];
  /** Per-market performance breakdown */
  topMarketsByPnl: MarketBreakdown[];
  /** Equity curve (one point per trade, chronological) */
  equityCurve: EquityPoint[];
  /** Simple text summary for console output */
  textSummary: string;
}

// ─── Helpers ────────────────────────────────────────────────────────────────────

/** Extract P&L from a trade record, using best available field */
function extractPnl(t: CopyTradeRecord): number | null {
  if (t.pnl != null) return t.pnl;
  if (t.profit_loss != null) return t.profit_loss;
  // Fallback: estimate from ourAmountUsd
  if (t.success === true) return t.ourAmountUsd || 1;
  if (t.success === false) return -(t.ourAmountUsd || 1);
  return null; // unknown — exclude
}

/** Filter a trade based on current marketFilter */
function passesMarketFilter(t: CopyTradeRecord, filter: string): boolean {
  if (filter === 'all') return true;
  const slug = t.marketSlug?.toLowerCase() || '';
  if (filter === 'crypto') {
    const cryptoKws = ['btc','bitcoin','eth','ethereum','crypto','sol','solana',
      'bnb','xrp','doge','ada','matic','usdc','usdt','stablecoin',
      'coin','token','halving','airdrop'];
    return cryptoKws.some(kw => slug.includes(kw));
  }
  if (filter === 'weather') {
    const weatherKws = ['weather','temperature','rain','snow','storm',
      'hurricane','typhoon','tornado','flood','drought','blizzard',
      'rainfall','snowfall','heatwave','celsius','fahrenheit'];
    return weatherKws.some(kw => slug.includes(kw));
  }
  return true;
}

// ─── Backtest Engine ────────────────────────────────────────────────────────────

export function runBacktest(): BacktestResult {
  const timestamp = new Date().toISOString();
  console.log(`\n[backtest] ⏱  Starting backtest at ${timestamp}\n`);

  // 1. Load trades
  const db = readDatabase();
  const config = loadConfig();
  const allTrades = db.trades;

  if (allTrades.length === 0) {
    const empty: BacktestResult = {
      timestamp,
      config: { ...config },
      dataSource: {
        totalRawTrades: 0,
        backtestedTrades: 0,
        dateRange: { from: null, to: null },
      },
      summary: {
        totalTrades: 0, wins: 0, losses: 0, winRate: 0,
        totalPnl: 0, averagePnl: 0, profitFactor: 0,
        averageWin: 0, averageLoss: 0, largestWin: 0, largestLoss: 0,
        maxDrawdown: 0, maxDrawdownPct: 0,
      },
      topTradersByPnl: [],
      topMarketsByPnl: [],
      equityCurve: [],
      textSummary: '[backtest] ⚠ No trades found in trades.json — nothing to backtest.',
    };
    writeResults(empty);
    return empty;
  }

  console.log(`[backtest] 📊 Loaded ${allTrades.length} raw trades from trades.json`);

  // 2. Filter: skip system/auto-redeem/internal trades, apply marketFilter
  const filtered = allTrades.filter(t => {
    // Skip internal system actions (auto-redeem, manual trades without market)
    if (t.traderAddress === 'system') return false;
    if (t.traderAddress === 'manual') return false;
    if (t.ourAction === 'redeem' || t.ourAction === 'skip') return false;
    if (!t.marketSlug || t.marketSlug === '*') return false;
    // Apply market filter from config
    if (!passesMarketFilter(t, config.marketFilter)) return false;
    return true;
  });

  console.log(`[backtest] 🔍 Filtered to ${filtered.length} copy-trade actions (marketFilter=${config.marketFilter})`);

  if (filtered.length === 0) {
    const empty: BacktestResult = {
      timestamp,
      config: { ...config },
      dataSource: {
        totalRawTrades: allTrades.length,
        backtestedTrades: 0,
        dateRange: { from: null, to: null },
      },
      summary: {
        totalTrades: 0, wins: 0, losses: 0, winRate: 0,
        totalPnl: 0, averagePnl: 0, profitFactor: 0,
        averageWin: 0, averageLoss: 0, largestWin: 0, largestLoss: 0,
        maxDrawdown: 0, maxDrawdownPct: 0,
      },
      topTradersByPnl: [],
      topMarketsByPnl: [],
      equityCurve: [],
      textSummary: '[backtest] ⚠ No trades matched the current marketFilter — nothing to backtest.',
    };
    writeResults(empty);
    return empty;
  }

  // 3. Sort chronologically by copiedAt
  const sorted = [...filtered].sort((a, b) =>
    new Date(a.copiedAt).getTime() - new Date(b.copiedAt).getTime()
  );

  const from = sorted[0]?.copiedAt || null;
  const to = sorted[sorted.length - 1]?.copiedAt || null;
  console.log(`[backtest] 📅 Date range: ${from || 'N/A'} → ${to || 'N/A'}`);

  // 4. Compute equity curve and drawdown
  const equityCurve: EquityPoint[] = [];
  let cumulativePnl = 0;
  let peak = 0;
  let maxDrawdown = 0;
  let maxDrawdownPct = 0;

  for (let i = 0; i < sorted.length; i++) {
    const t = sorted[i];
    const pnl = extractPnl(t);
    if (pnl === null) continue; // skip trades with unknown P&L

    cumulativePnl = Math.round((cumulativePnl + pnl) * 100) / 100;
    if (cumulativePnl > peak) peak = cumulativePnl;

    const drawdown = Math.round((peak - cumulativePnl) * 100) / 100;
    const drawdownPct = peak > 0 ? Math.round((drawdown / peak) * 10000) / 100 : 0;

    if (drawdown > maxDrawdown) maxDrawdown = drawdown;
    if (drawdownPct > maxDrawdownPct) maxDrawdownPct = drawdownPct;

    equityCurve.push({
      trade: i + 1,
      timestamp: t.copiedAt,
      marketSlug: t.marketSlug,
      side: t.originalSide || t.ourAction || '?',
      pnl,
      cumulativePnl,
      peak,
      drawdown,
      drawdownPct,
    });
  }

  // 5. Aggregate stats
  const wins = sorted.filter(t => t.success === true).length;
  const losses = sorted.filter(t => t.success === false).length;
  const totalTrades = wins + losses;
  const winRate = totalTrades > 0 ? Math.round((wins / totalTrades) * 10000) / 100 : 0;

  // P&L calculations
  const pnlValues = sorted.map(t => extractPnl(t)).filter((p): p is number => p !== null);
  const totalPnl = Math.round(pnlValues.reduce((s, v) => s + v, 0) * 100) / 100;
  const averagePnl = pnlValues.length > 0 ? Math.round((totalPnl / pnlValues.length) * 100) / 100 : 0;

  const winningTrades = pnlValues.filter(p => p > 0);
  const losingTrades = pnlValues.filter(p => p < 0);
  const grossProfit = winningTrades.reduce((s, v) => s + v, 0);
  const grossLoss = Math.abs(losingTrades.reduce((s, v) => s + v, 0));
  const profitFactor = grossLoss > 0 ? Math.round((grossProfit / grossLoss) * 100) / 100 : grossProfit > 0 ? Infinity : 0;

  const averageWin = winningTrades.length > 0
    ? Math.round((grossProfit / winningTrades.length) * 100) / 100
    : 0;
  const averageLoss = losingTrades.length > 0
    ? Math.round((grossLoss / losingTrades.length) * 100) / 100
    : 0;
  const largestWin = winningTrades.length > 0 ? Math.round(Math.max(...winningTrades) * 100) / 100 : 0;
  const largestLoss = losingTrades.length > 0 ? Math.round(Math.min(...losingTrades) * 100) / 100 : 0;

  // 6. Per-trader breakdown
  const traderMap = new Map<string, { name: string | null; pnl: number; wins: number; losses: number }>();
  for (const t of sorted) {
    const addr = t.traderAddress || 'unknown';
    const entry = traderMap.get(addr) || { name: t.traderDisplayName, pnl: 0, wins: 0, losses: 0 };
    const pnl = extractPnl(t) || 0;
    entry.pnl = Math.round((entry.pnl + pnl) * 100) / 100;
    if (t.success === true) entry.wins++;
    else if (t.success === false) entry.losses++;
    traderMap.set(addr, entry);
  }

  const topTradersByPnl: TraderBreakdown[] = Array.from(traderMap.entries())
    .map(([address, d]) => ({
      address,
      displayName: d.name,
      trades: d.wins + d.losses,
      wins: d.wins,
      losses: d.losses,
      winRate: (d.wins + d.losses) > 0 ? Math.round((d.wins / (d.wins + d.losses)) * 10000) / 100 : 0,
      totalPnl: d.pnl,
    }))
    .sort((a, b) => b.totalPnl - a.totalPnl);

  // 7. Per-market breakdown
  const marketMap = new Map<string, { pnl: number; wins: number; losses: number }>();
  for (const t of sorted) {
    const slug = t.marketSlug || 'unknown';
    const entry = marketMap.get(slug) || { pnl: 0, wins: 0, losses: 0 };
    const pnl = extractPnl(t) || 0;
    entry.pnl = Math.round((entry.pnl + pnl) * 100) / 100;
    if (t.success === true) entry.wins++;
    else if (t.success === false) entry.losses++;
    marketMap.set(slug, entry);
  }

  const topMarketsByPnl: MarketBreakdown[] = Array.from(marketMap.entries())
    .map(([marketSlug, d]) => ({
      marketSlug,
      trades: d.wins + d.losses,
      wins: d.wins,
      losses: d.losses,
      winRate: (d.wins + d.losses) > 0 ? Math.round((d.wins / (d.wins + d.losses)) * 10000) / 100 : 0,
      totalPnl: d.pnl,
    }))
    .sort((a, b) => b.totalPnl - a.totalPnl);

  // 8. Build text summary
  const lines: string[] = [];
  lines.push('');
  lines.push('╔══════════════════════════════════════════════════════╗');
  lines.push('║        Polymarket Copy Bot — Backtest Results        ║');
  lines.push('╚══════════════════════════════════════════════════════╝');
  lines.push('');
  lines.push(`  Period:      ${from || 'N/A'} → ${to || 'N/A'}`);
  lines.push(`  Market:      ${config.marketFilter}`);
  lines.push(`  Copy Amount: $${config.copyAmountUsd}`);
  lines.push('');
  lines.push(`  Trades:      ${totalTrades}`);
  lines.push(`  Wins:        ${wins}`);
  lines.push(`  Losses:      ${losses}`);
  lines.push(`  Win Rate:    ${winRate}%`);
  lines.push('');
  lines.push(`  Total P&L:   ${totalPnl >= 0 ? '+' : ''}$${totalPnl.toFixed(2)}`);
  lines.push(`  Avg P&L:     ${averagePnl >= 0 ? '+' : ''}$${averagePnl.toFixed(2)}`);
  lines.push(`  Profit Fac:  ${profitFactor === Infinity ? '∞' : profitFactor.toFixed(2)}`);
  lines.push(`  Max Drawdown: $${maxDrawdown.toFixed(2)} (${maxDrawdownPct}%)`);
  lines.push('');
  lines.push(`  Avg Win:     +$${averageWin.toFixed(2)}`);
  lines.push(`  Avg Loss:    -$${averageLoss.toFixed(2)}`);
  lines.push(`  Best Trade:  +$${largestWin.toFixed(2)}`);
  lines.push(`  Worst Trade: -$${Math.abs(largestLoss).toFixed(2)}`);
  lines.push('');

  if (topTradersByPnl.length > 0) {
    lines.push('  Top Traders by P&L:');
    for (const tr of topTradersByPnl.slice(0, 5)) {
      const name = tr.displayName || tr.address.slice(0, 10);
      lines.push(`    ${(name + '          ').slice(0, 12)}  ${tr.wins}W/${tr.losses}L  ${tr.winRate}%  ${tr.totalPnl >= 0 ? '+' : ''}$${tr.totalPnl.toFixed(2)}`);
    }
    lines.push('');
  }

  if (topMarketsByPnl.length > 0) {
    lines.push('  Top Markets by P&L:');
    for (const m of topMarketsByPnl.slice(0, 5)) {
      const slug = m.marketSlug.length > 36 ? m.marketSlug.slice(0, 33) + '...' : m.marketSlug;
      lines.push(`    ${(slug + '          ').slice(0, 36)}  ${m.wins}W/${m.losses}L  ${m.winRate}%  ${m.totalPnl >= 0 ? '+' : ''}$${m.totalPnl.toFixed(2)}`);
    }
    lines.push('');
  }

  const textSummary = lines.join('\n');

  const result: BacktestResult = {
    timestamp,
    config: { ...config },
    dataSource: {
      totalRawTrades: allTrades.length,
      backtestedTrades: sorted.length,
      dateRange: { from, to },
    },
    summary: {
      totalTrades,
      wins,
      losses,
      winRate,
      totalPnl,
      averagePnl,
      profitFactor: profitFactor === Infinity ? 999999 : profitFactor,
      averageWin,
      averageLoss,
      largestWin,
      largestLoss,
      maxDrawdown,
      maxDrawdownPct,
    },
    topTradersByPnl,
    topMarketsByPnl,
    equityCurve,
    textSummary,
  };

  writeResults(result);
  return result;
}

// ─── Output ─────────────────────────────────────────────────────────────────────

const RESULT_PATH = path.resolve(__dirname, '..', 'backtest-results.json');

function writeResults(result: BacktestResult): void {
  // Write human-readable JSON
  const output = {
    ...result,
    textSummary: undefined, // strip the text block from JSON (it's for console)
    consoleSummary: result.textSummary,
  };
  const tmp = `${RESULT_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(output, null, 2), 'utf-8');
  fs.renameSync(tmp, RESULT_PATH);
}
