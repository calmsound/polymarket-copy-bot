/** Trader entry from the leaderboard */
export interface LeaderboardTrader {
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
    is_farmer: boolean;
    primary_category: string;
    recent_trade: {
        market_slug: string;
        side: string;
        size_usd: number;
        timestamp: string;
    } | null;
}
/** Leaderboard API response */
export interface LeaderboardResponse {
    leaderboard: LeaderboardTrader[];
}
/** A single trade from the tracker feed */
export interface TrackerFeedTrade {
    id?: string;
    address: string;
    display_name?: string;
    market_slug: string;
    outcome?: string;
    side: 'buy' | 'sell';
    size_usd: number;
    shares?: number;
    price?: number;
    timestamp?: string;
    tx_hash?: string;
    /** Raw trade data — preserve unknown fields */
    [key: string]: unknown;
}
/** Tracker feed API response */
export interface TrackerFeedResponse {
    trades: TrackerFeedTrade[];
    total_count: number;
    page: number;
    page_size: number;
}
/** Our record of a copied trade */
export interface CopyTrade {
    id: string;
    copiedAt: string;
    trader: {
        address: string;
        displayName: string | null;
    };
    originalTrade: {
        marketSlug: string;
        outcome: string;
        side: 'buy' | 'sell';
        sizeUsd: number;
        shares: number;
        timestamp: string;
    };
    ourAction: {
        type: 'buy' | 'sell' | 'redeem' | 'skip';
        amountUsd?: number;
        shares?: number;
        marketSlug: string;
        outcome: string;
        success: boolean;
        error?: string;
        txData?: unknown;
    };
}
/** Our tracked position in a market */
export interface OurPosition {
    marketSlug: string;
    outcome: string;
    shares: number;
    costBasisUsd: number;
    traderAddress: string;
    openedAt: string;
    lastUpdated: string;
}
/** Bot runtime state */
export interface BotState {
    status: 'starting' | 'running' | 'stopped' | 'error';
    trackedAddresses: string[];
    lastPollAt: string | null;
    lastPollTradeCount: number;
    totalTradesCopied: number;
    totalErrors: number;
    startedAt: string;
    pollIntervalMs: number;
}
/** trades.json root structure */
export interface TradesDatabase {
    trades: CopyTrade[];
    positions: OurPosition[];
    state: BotState;
}
//# sourceMappingURL=types.d.ts.map