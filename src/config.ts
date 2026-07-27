// ─── Bot Configuration ─────────────────────────────────────────────────────────
// Persists runtime config (copy amount, etc.) to config.json.
// Loaded on startup, hot-reloadable via /api/config.

import * as fs from 'fs';
import * as path from 'path';

const CONFIG_PATH = path.resolve(__dirname, '..', 'config.json');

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

/** Default config used when config.json is missing or invalid */
function defaultConfig(): Config {
  return {
    copyAmountUsd: 5,
    stopLossPercent: 0,
    takeProfitPercent: 0,
    traderFilters: {},
  };
}

/**
 * Parse CLI args for `--amount <N>`.
 * Returns the override value if present and valid, otherwise null.
 */
export function parseAmountArg(argv: string[]): number | null {
  const idx = argv.indexOf('--amount');
  if (idx === -1 || idx === argv.length - 1) return null;
  const raw = argv[idx + 1];
  const parsed = Number.parseFloat(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid --amount value: "${raw}". Must be a positive number.`);
  }
  return parsed;
}

/** Read config from disk, returning defaults if missing / corrupt */
export function loadConfig(): Config {
  try {
    if (!fs.existsSync(CONFIG_PATH)) return defaultConfig();
    const raw = fs.readFileSync(CONFIG_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<Config>;
    const defaults = defaultConfig();
    const copyAmountUsd =
      typeof parsed.copyAmountUsd === 'number' && parsed.copyAmountUsd > 0
        ? parsed.copyAmountUsd
        : defaults.copyAmountUsd;
    const stopLossPercent =
      typeof parsed.stopLossPercent === 'number' && parsed.stopLossPercent >= 0
        ? parsed.stopLossPercent
        : defaults.stopLossPercent;
    const takeProfitPercent =
      typeof parsed.takeProfitPercent === 'number' && parsed.takeProfitPercent >= 0
        ? parsed.takeProfitPercent
        : defaults.takeProfitPercent;
    const traderFilters =
      parsed.traderFilters && typeof parsed.traderFilters === 'object'
        ? parsed.traderFilters
        : defaults.traderFilters;
    return { copyAmountUsd, stopLossPercent, takeProfitPercent, traderFilters };
  } catch {
    return defaultConfig();
  }
}

/** Write config to disk atomically (tmp → rename) */
export function saveConfig(cfg: Config): void {
  const tmp = `${CONFIG_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2), 'utf-8');
  fs.renameSync(tmp, CONFIG_PATH);
}

/**
 * Apply a partial update to the config, validating inputs.
 * Throws if a field is invalid; the existing config is unchanged.
 */
export function updateConfig(current: Config, partial: Partial<Config>): Config {
  const next: Config = { ...current };
  if (partial.copyAmountUsd !== undefined) {
    if (typeof partial.copyAmountUsd !== 'number' || !Number.isFinite(partial.copyAmountUsd)) {
      throw new Error('copyAmountUsd must be a finite number');
    }
    if (partial.copyAmountUsd <= 0) {
      throw new Error('copyAmountUsd must be greater than 0');
    }
    if (partial.copyAmountUsd > 100_000) {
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
  saveConfig(next);
  return next;
}
