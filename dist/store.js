"use strict";
// ─── Trades Database Store ─────────────────────────────────────────────────────
// Persists trades, positions, and bot state to trades.json.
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
exports.readDatabase = readDatabase;
exports.writeDatabase = writeDatabase;
exports.addTrade = addTrade;
exports.upsertPosition = upsertPosition;
exports.removePosition = removePosition;
exports.findPosition = findPosition;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const DB_PATH = path.resolve(__dirname, '..', 'trades.json');
/** Initial empty database */
function emptyDb() {
    return {
        trades: [],
        positions: [],
        state: {
            status: 'starting',
            trackedAddresses: [],
            lastPollAt: null,
            lastPollTradeCount: 0,
            totalTradesCopied: 0,
            totalErrors: 0,
            startedAt: new Date().toISOString(),
            pollIntervalMs: 30000,
        },
    };
}
/** Read the database from disk, returning defaults if missing / corrupt */
function readDatabase() {
    try {
        if (!fs.existsSync(DB_PATH))
            return emptyDb();
        const raw = fs.readFileSync(DB_PATH, 'utf-8');
        const parsed = JSON.parse(raw);
        // Merge with defaults to survive schema drift
        const defaults = emptyDb();
        return {
            trades: Array.isArray(parsed.trades) ? parsed.trades : defaults.trades,
            positions: Array.isArray(parsed.positions) ? parsed.positions : defaults.positions,
            state: { ...defaults.state, ...(parsed.state || {}) },
        };
    }
    catch {
        return emptyDb();
    }
}
/** Write the database to disk atomically */
function writeDatabase(db) {
    const tmp = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf-8');
    fs.renameSync(tmp, DB_PATH);
}
/** Append a trade record */
function addTrade(db, trade) {
    db.trades.push(trade);
    db.state.totalTradesCopied = db.trades.length;
}
/** Upsert a position */
function upsertPosition(db, pos) {
    const idx = db.positions.findIndex((p) => p.marketSlug === pos.marketSlug && p.outcome === pos.outcome);
    if (idx >= 0) {
        db.positions[idx] = { ...db.positions[idx], ...pos, lastUpdated: new Date().toISOString() };
    }
    else {
        db.positions.push(pos);
    }
}
/** Remove a position (fully sold) */
function removePosition(db, marketSlug, outcome) {
    db.positions = db.positions.filter((p) => !(p.marketSlug === marketSlug && p.outcome === outcome));
}
/** Find a position by market + outcome */
function findPosition(db, marketSlug, outcome) {
    return db.positions.find((p) => p.marketSlug === marketSlug && p.outcome === outcome);
}
//# sourceMappingURL=store.js.map