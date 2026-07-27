import type { Database } from './store';
import type { Config } from './config';
export interface ServerHooks {
    db: () => Database;
    onStart?: () => void;
    onStop?: () => void;
    getConfig?: () => Config;
    onConfigUpdate?: (partial: Partial<Config>) => Config;
    onTrade?: (trade: {
        side: 'buy' | 'sell';
        slug: string;
        outcome: string;
        amount: number;
        shares?: number;
        success: boolean;
        error?: string;
    }) => void;
    /** Return list of tracked traders with their enabled state */
    getTrackedTraders?: () => Array<{
        address: string;
        displayName: string;
        enabled: boolean;
    }>;
    /** Toggle a trader's enabled state. Throws if address not found. */
    updateTrackedTrader?: (address: string, enabled: boolean) => void;
}
export declare function startServer(hooks: ServerHooks): void;
//# sourceMappingURL=server.d.ts.map