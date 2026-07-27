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
export declare function fetchLeaderboard(limit?: number): BullpenLeaderboardEntry[];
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
export declare function addTrackerAddress(address: string, nickname?: string): void;
export declare function fetchTrackerFeed(limit?: number): TrackerFeedResult;
export declare function listTrackedAddresses(): string[];
export interface TradeResult {
    success: boolean;
    data?: unknown;
    error?: string;
}
/** Set paper mode for simulated trading */
export declare function setPaperMode(enabled: boolean): void;
/** Check if paper mode is active */
export declare function isPaperMode(): boolean;
export declare function executeBuy(marketSlug: string, outcome: string, amountUsd: number): TradeResult;
export declare function executeSell(marketSlug: string, outcome: string, shares: number): TradeResult;
export declare function executeRedeem(): TradeResult;
export interface PositionEntry {
    market_slug?: string;
    outcome?: string;
    shares?: number;
    cost_basis_usd?: number;
    [key: string]: unknown;
}
export declare function fetchOurPositions(): PositionEntry[];
/**
 * Fetch the current price for a market outcome.
 * Returns a value between 0 and 1 (cents per share), or null on failure.
 */
export interface PriceResult {
    price: number;
    market_slug: string;
    outcome?: string;
}
export declare function fetchMarketPrice(marketSlug: string): number | null;
export interface WalletInfo {
    address: string;
    nickname: string | null;
    balanceUsd: number;
}
/** List all available Bullpen wallets */
export declare function listWallets(): WalletInfo[];
/** Get current active wallet address */
export declare function getCurrentWallet(): string | null;
/** Switch to a different wallet by address */
export declare function selectWallet(address: string): boolean;
/** Get wallet balance in USD */
export declare function getWalletBalance(address: string): number;
//# sourceMappingURL=bullpen.d.ts.map