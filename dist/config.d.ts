/** Per-trader filter: address → enabled state + display name */
export interface TraderFilter {
    enabled: boolean;
    displayName: string;
}
/** Market type filter — only copy trades from matching category */
export type MarketFilter = 'all' | 'crypto' | 'weather';
/** Runtime-configurable bot settings */
export interface Config {
    /** USD amount per copied trade */
    copyAmountUsd: number;
    /** Stop-loss trigger: auto-sell when price drops this % below cost basis (0 = disabled) */
    stopLossPercent: number;
    /** Take-profit trigger: auto-sell when price rises this % above cost basis (0 = disabled) */
    takeProfitPercent: number;
    /** Per-trader enable/disable & metadata. Address → filter. */
    traderFilters: Record<string, TraderFilter>;
    /** Only copy trades whose market matches this category (default 'all') */
    marketFilter: MarketFilter;
    /** Primary wallet address for trading */
    primaryWallet: string | null;
    /** Fallback wallet address when primary runs out of funds */
    fallbackWallet: string | null;
    /** Minimum balance threshold (USD) - auto-switch to fallback when below */
    minBalanceThreshold: number;
    /** Telegram bot token (from @BotFather). Empty = disabled. */
    telegramToken: string;
    /** Telegram chat ID to send notifications to. Empty = disabled. */
    telegramChatId: string;
    /** Scheduled start time (HH:MM, e.g. '09:00') */
    scheduleStart: string | null;
    /** Scheduled stop time (HH:MM, e.g. '17:00') */
    scheduleStop: string | null;
    /** Enable scheduled start/stop */
    scheduleEnabled: boolean;
}
/**
 * Parse CLI args for `--amount <N>`.
 * Returns the override value if present and valid, otherwise null.
 */
export declare function parseAmountArg(argv: string[]): number | null;
/** Read config from disk, returning defaults if missing / corrupt */
export declare function loadConfig(): Config;
/** Write config to disk atomically (tmp → rename) */
export declare function saveConfig(cfg: Config): void;
/**
 * Apply a partial update to the config, validating inputs.
 * Throws if a field is invalid; the existing config is unchanged.
 */
export declare function updateConfig(current: Config, partial: Partial<Config>): Config;
/**
 * Best-effort market type detection from a Polymarket slug.
 * Returns 'crypto', 'weather', or null if neither can be inferred.
 * Crypto keywords are checked first to avoid 'weather' false positives.
 */
export declare function detectMarketType(slug: string): 'crypto' | 'weather' | null;
/**
 * Decide whether a trade on the given market slug should be copied,
 * given the active marketFilter. 'all' passes everything; 'crypto' /
 * 'weather' only pass matching categories; unrecognised slugs pass 'all'
 * but are blocked for specific filters.
 */
export declare function shouldCopyMarket(slug: string, filter: MarketFilter): boolean;
//# sourceMappingURL=config.d.ts.map