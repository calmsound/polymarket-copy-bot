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
    openedAt: string;
    lastUpdated: string;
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
/** Read the database from disk, returning defaults if missing / corrupt */
export declare function readDatabase(): Database;
/** Write the database to disk atomically */
export declare function writeDatabase(db: Database): void;
/** Append a trade record */
export declare function addTrade(db: Database, trade: CopyTradeRecord): void;
/** Upsert a position */
export declare function upsertPosition(db: Database, pos: PositionRecord): void;
/** Remove a position (fully sold) */
export declare function removePosition(db: Database, marketSlug: string, outcome: string): void;
/** Find a position by market + outcome */
export declare function findPosition(db: Database, marketSlug: string, outcome: string): PositionRecord | undefined;
//# sourceMappingURL=store.d.ts.map