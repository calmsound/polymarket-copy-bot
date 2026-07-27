"use strict";
// ─── Bot Configuration ─────────────────────────────────────────────────────────
// Persists runtime config (copy amount, market filter, etc.) to config.json.
// Loaded on startup, hot-reloadable via /api/config.
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseAmountArg = parseAmountArg;
exports.loadConfig = loadConfig;
exports.saveConfig = saveConfig;
exports.updateConfig = updateConfig;
exports.detectMarketType = detectMarketType;
exports.shouldCopyMarket = shouldCopyMarket;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const CONFIG_PATH = path.resolve(__dirname, '..', 'config.json');
/** Default config used when config.json is missing or invalid */
function defaultConfig() {
    return {
        copyAmountUsd: 5,
        stopLossPercent: 0,
        takeProfitPercent: 0,
        traderFilters: {},
        marketFilter: 'all',
    };
}
/**
 * Parse CLI args for `--amount <N>`.
 * Returns the override value if present and valid, otherwise null.
 */
function parseAmountArg(argv) {
    const idx = argv.indexOf('--amount');
    if (idx === -1 || idx === argv.length - 1)
        return null;
    const raw = argv[idx + 1];
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
        throw new Error(`Invalid --amount value: "${raw}". Must be a positive number.`);
    }
    return parsed;
}
/** Read config from disk, returning defaults if missing / corrupt */
function loadConfig() {
    try {
        if (!fs.existsSync(CONFIG_PATH))
            return defaultConfig();
        const raw = fs.readFileSync(CONFIG_PATH, 'utf-8');
        const parsed = JSON.parse(raw);
        const defaults = defaultConfig();
        const copyAmountUsd = typeof parsed.copyAmountUsd === 'number' && parsed.copyAmountUsd > 0
            ? parsed.copyAmountUsd
            : defaults.copyAmountUsd;
        const stopLossPercent = typeof parsed.stopLossPercent === 'number' && parsed.stopLossPercent >= 0
            ? parsed.stopLossPercent
            : defaults.stopLossPercent;
        const takeProfitPercent = typeof parsed.takeProfitPercent === 'number' && parsed.takeProfitPercent >= 0
            ? parsed.takeProfitPercent
            : defaults.takeProfitPercent;
        const traderFilters = parsed.traderFilters && typeof parsed.traderFilters === 'object'
            ? parsed.traderFilters
            : defaults.traderFilters;
        const marketFilter = parsed.marketFilter === 'all' || parsed.marketFilter === 'crypto' || parsed.marketFilter === 'weather'
            ? parsed.marketFilter
            : defaults.marketFilter;
        return { copyAmountUsd, stopLossPercent, takeProfitPercent, traderFilters, marketFilter };
    }
    catch {
        return defaultConfig();
    }
}
/** Write config to disk atomically (tmp → rename) */
function saveConfig(cfg) {
    const tmp = `${CONFIG_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2), 'utf-8');
    fs.renameSync(tmp, CONFIG_PATH);
}
/**
 * Apply a partial update to the config, validating inputs.
 * Throws if a field is invalid; the existing config is unchanged.
 */
function updateConfig(current, partial) {
    const next = { ...current };
    if (partial.copyAmountUsd !== undefined) {
        if (typeof partial.copyAmountUsd !== 'number' || !Number.isFinite(partial.copyAmountUsd)) {
            throw new Error('copyAmountUsd must be a finite number');
        }
        if (partial.copyAmountUsd <= 0) {
            throw new Error('copyAmountUsd must be greater than 0');
        }
        if (partial.copyAmountUsd > 100000) {
            throw new Error('copyAmountUsd exceeds safety cap (100000)');
        }
        next.copyAmountUsd = partial.copyAmountUsd;
    }
    if (partial.stopLossPercent !== undefined) {
        if (typeof partial.stopLossPercent !== 'number' || !Number.isFinite(partial.stopLossPercent)) {
            throw new Error('stopLossPercent must be a finite number');
        }
        if (partial.stopLossPercent < 0 || partial.stopLossPercent > 100) {
            throw new Error('stopLossPercent must be between 0 and 100');
        }
        next.stopLossPercent = partial.stopLossPercent;
    }
    if (partial.takeProfitPercent !== undefined) {
        if (typeof partial.takeProfitPercent !== 'number' || !Number.isFinite(partial.takeProfitPercent)) {
            throw new Error('takeProfitPercent must be a finite number');
        }
        if (partial.takeProfitPercent < 0 || partial.takeProfitPercent > 1000) {
            throw new Error('takeProfitPercent must be between 0 and 1000');
        }
        next.takeProfitPercent = partial.takeProfitPercent;
    }
    if (partial.marketFilter !== undefined) {
        if (partial.marketFilter !== 'all' && partial.marketFilter !== 'crypto' && partial.marketFilter !== 'weather') {
            throw new Error("marketFilter must be 'all', 'crypto', or 'weather'");
        }
        next.marketFilter = partial.marketFilter;
    }
    saveConfig(next);
    return next;
}
// ─── Market Type Detection ─────────────────────────────────────────────────────
/** Keywords (lowercased) that signal a crypto market when present in a slug */
const CRYPTO_KEYWORDS = [
    'btc', 'bitcoin', 'eth', 'ethereum', 'crypto', 'sol', 'solana',
    'bnb', 'xrp', 'doge', 'ada', 'matic', 'usdc', 'usdt', 'stablecoin',
    'coin', 'token', 'price-pump', 'price-dump', 'halving', 'airdrop',
];
/** Keywords (lowercased) that signal a weather market when present in a slug */
const WEATHER_KEYWORDS = [
    'weather', 'temperature', 'temp-', 'temp_', 'rain', 'snow', 'storm',
    'hurricane', 'typhoon', 'tornado', 'flood', 'drought', 'blizzard',
    'rainfall', 'snowfall', 'heatwave', 'cold-snap', 'climate',
    'celsius', 'fahrenheit',
];
/**
 * Best-effort market type detection from a Polymarket slug.
 * Returns 'crypto', 'weather', or null if neither can be inferred.
 * Crypto keywords are checked first to avoid 'weather' false positives.
 */
function detectMarketType(slug) {
    if (!slug)
        return null;
    const lower = slug.toLowerCase();
    for (const kw of CRYPTO_KEYWORDS) {
        if (lower.includes(kw))
            return 'crypto';
    }
    for (const kw of WEATHER_KEYWORDS) {
        if (lower.includes(kw))
            return 'weather';
    }
    return null;
}
/**
 * Decide whether a trade on the given market slug should be copied,
 * given the active marketFilter. 'all' passes everything; 'crypto' /
 * 'weather' only pass matching categories; unrecognised slugs pass 'all'
 * but are blocked for specific filters.
 */
function shouldCopyMarket(slug, filter) {
    if (filter === 'all')
        return true;
    const detected = detectMarketType(slug);
    return detected === filter;
}
//# sourceMappingURL=config.js.map