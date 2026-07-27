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
}
export declare function startServer(hooks: ServerHooks): void;
//# sourceMappingURL=server.d.ts.map