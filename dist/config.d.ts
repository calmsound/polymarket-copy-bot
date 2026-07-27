/** Per-trader filter: address → enabled state + display name */
export interface TraderFilter {
    enabled: boolean;
    displayName: string;
}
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
//# sourceMappingURL=config.d.ts.map