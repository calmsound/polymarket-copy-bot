"use strict";
// ─── HTTP Server — serves trade data on port 3001 ──────────────────────────────
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.startServer = startServer;
const express_1 = __importDefault(require("express"));
const bullpen_1 = require("./bullpen");
const logger_1 = require("./logger");
function startServer(hooks) {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    // CORS headers for the dashboard
    app.use((_req, res, next) => {
        res.header('Access-Control-Allow-Origin', '*');
        res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.header('Access-Control-Allow-Headers', 'Content-Type');
        if (_req.method === 'OPTIONS') {
            res.sendStatus(204);
            return;
        }
        next();
    });
    // GET /api/trades — full trade history
    app.get('/api/trades', (_req, res) => {
        const data = hooks.db();
        res.json(data.trades);
    });
    // GET /api/positions — current positions enriched with price + PnL
    app.get('/api/positions', (_req, res) => {
        if (hooks.getEnrichedPositions) {
            res.json(hooks.getEnrichedPositions());
            return;
        }
        // Fallback: raw positions without enrichment
        res.json(hooks.db().positions);
    });
    // GET /api/status — bot runtime state
    app.get('/api/status', (_req, res) => {
        const data = hooks.db();
        res.json({ ...data.state, paper: (0, bullpen_1.isPaperMode)() });
    });
    // GET /api/config — current bot config (e.g. copy amount)
    app.get('/api/config', (_req, res) => {
        if (!hooks.getConfig) {
            res.status(501).json({ ok: false, error: 'config endpoint not implemented' });
            return;
        }
        res.json(hooks.getConfig());
    });
    // POST /api/config — update bot config (partial body, e.g. { copyAmountUsd: 10 })
    app.post('/api/config', (req, res) => {
        if (!hooks.onConfigUpdate) {
            res.status(501).json({ ok: false, error: 'config endpoint not implemented' });
            return;
        }
        const partial = (req.body || {});
        try {
            const next = hooks.onConfigUpdate(partial);
            res.json({ ok: true, config: next });
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            res.status(400).json({ ok: false, error: msg });
        }
    });
    // GET /api/tracked-traders — list tracked traders with enabled state
    app.get('/api/tracked-traders', (_req, res) => {
        if (!hooks.getTrackedTraders) {
            res.status(501).json({ ok: false, error: 'tracked-traders endpoint not implemented' });
            return;
        }
        res.json(hooks.getTrackedTraders());
    });
    // POST /api/tracked-traders — add or toggle a trader (idempotent)
    app.post('/api/tracked-traders', (req, res) => {
        if (!hooks.upsertTrackedTrader) {
            res.status(501).json({ ok: false, error: 'tracked-traders endpoint not implemented' });
            return;
        }
        const { address, enabled, displayName } = req.body || {};
        if (!address || typeof enabled !== 'boolean') {
            res.status(400).json({ ok: false, error: 'body must have address (string) and enabled (boolean)' });
            return;
        }
        try {
            hooks.upsertTrackedTrader(address, enabled, displayName);
            const traders = hooks.getTrackedTraders?.() ?? [];
            res.json({ ok: true, address, enabled, traders });
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            res.status(400).json({ ok: false, error: msg });
        }
    });
    // POST /api/bot/start — start the bot
    app.post('/api/bot/start', (_req, res) => {
        if (hooks.onStart) {
            hooks.onStart();
            res.json({ ok: true, status: 'started' });
        }
        else {
            res.status(400).json({ ok: false, error: 'Bot already running' });
        }
    });
    // POST /api/bot/stop — stop the bot
    app.post('/api/bot/stop', (_req, res) => {
        if (hooks.onStop) {
            hooks.onStop();
            res.json({ ok: true, status: 'stopped' });
        }
        else {
            res.status(400).json({ ok: false, error: 'Bot already stopped' });
        }
    });
    // GET /api/pnl — calculate real P&L from trade records
    app.get('/api/pnl', (_req, res) => {
        const data = hooks.db();
        const trades = data.trades;
        const wins = trades.filter(t => t.success === true).length;
        const losses = trades.filter(t => t.success === false).length;
        const totalPnl = trades.reduce((sum, t) => {
            if (t.pnl != null)
                return sum + t.pnl;
            if (t.profit_loss != null)
                return sum + t.profit_loss;
            if (t.success === true)
                return sum + 1;
            if (t.success === false)
                return sum - 1;
            return sum;
        }, 0);
        const pnl24h = trades.filter(t => {
            const ts = t.copiedAt || t.timestamp || 0;
            return new Date(ts).getTime() > Date.now() - 86400000;
        }).reduce((sum, t) => {
            if (t.pnl != null)
                return sum + t.pnl;
            if (t.profit_loss != null)
                return sum + t.profit_loss;
            if (t.success === true)
                return sum + 1;
            if (t.success === false)
                return sum - 1;
            return sum;
        }, 0);
        res.json({
            totalPnl: Math.round(totalPnl * 100) / 100,
            pnl24h: Math.round(pnl24h * 100) / 100,
            wins,
            losses,
            totalTrades: trades.length,
            winRate: trades.length > 0 ? Math.round((wins / trades.length) * 10000) / 100 : 0,
        });
    });
    // GET /api/health — simple health check
    app.get('/api/health', (_req, res) => {
        res.json({ ok: true, uptime: process.uptime() });
    });
    // GET /api/wallets — list all available Bullpen wallets
    app.get('/api/wallets', (_req, res) => {
        const wallets = (0, bullpen_1.listWallets)();
        res.json({ wallets });
    });
    // GET /api/wallet — get current active wallet
    app.get('/api/wallet', (_req, res) => {
        const current = (0, bullpen_1.getCurrentWallet)();
        let balance = 0;
        if (current) {
            balance = (0, bullpen_1.getWalletBalance)(current);
        }
        res.json({ current, balance });
    });
    // POST /api/wallet — switch to a different wallet
    app.post('/api/wallet', (req, res) => {
        const { address } = req.body;
        if (!address) {
            res.status(400).json({ ok: false, error: 'Missing required field: address' });
            return;
        }
        const success = (0, bullpen_1.selectWallet)(address);
        if (success) {
            res.json({ ok: true, address });
        }
        else {
            res.status(400).json({ ok: false, error: 'Failed to switch wallet' });
        }
    });
    // GET /api/logs — recent bot log entries
    app.get('/api/logs', (req, res) => {
        const limit = Math.min(Math.max(1, Number(req.query.limit) || 50), 500);
        const level = req.query.level;
        let entries = (0, logger_1.getRecentLogs)(limit);
        if (level === 'error' || level === 'warn') {
            entries = entries.filter(e => e.level === level);
        }
        res.json({ entries, total: (0, logger_1.getLogs)().length });
    });
    // POST /api/trade/buy — manual buy trade
    app.post('/api/trade/buy', (req, res) => {
        const { slug, outcome, amount } = req.body;
        if (!slug || !outcome || amount == null) {
            res.status(400).json({ ok: false, error: 'Missing required fields: slug, outcome, amount' });
            return;
        }
        const numAmount = Number(amount);
        if (isNaN(numAmount) || numAmount <= 0) {
            res.status(400).json({ ok: false, error: 'amount must be a positive number' });
            return;
        }
        console.log(`[server] Manual BUY: ${slug} ${outcome} $${numAmount}`);
        const result = (0, bullpen_1.executeBuy)(slug, outcome, numAmount);
        if (hooks.onTrade) {
            hooks.onTrade({
                side: 'buy',
                slug,
                outcome,
                amount: numAmount,
                success: result.success,
                error: result.error,
            });
        }
        res.json({ ok: result.success, result });
    });
    // POST /api/trade/sell — manual sell trade
    app.post('/api/trade/sell', (req, res) => {
        const { slug, outcome, shares } = req.body;
        if (!slug || !outcome || shares == null) {
            res.status(400).json({ ok: false, error: 'Missing required fields: slug, outcome, shares' });
            return;
        }
        const numShares = Number(shares);
        if (isNaN(numShares) || numShares <= 0) {
            res.status(400).json({ ok: false, error: 'shares must be a positive number' });
            return;
        }
        console.log(`[server] Manual SELL: ${slug} ${outcome} ${numShares} shares`);
        const result = (0, bullpen_1.executeSell)(slug, outcome, numShares);
        if (hooks.onTrade) {
            hooks.onTrade({
                side: 'sell',
                slug,
                outcome,
                amount: numShares,
                shares: numShares,
                success: result.success,
                error: result.error,
            });
        }
        res.json({ ok: result.success, result });
    });
    // GET / — dashboard landing (just a status message)
    app.get('/', (_req, res) => {
        res.json({
            name: 'Polymarket Copy Bot',
            version: '1.0.0',
            endpoints: {
                trades: '/api/trades',
                positions: '/api/positions',
                status: '/api/status',
                config: '/api/config',
                'tracked-traders': '/api/tracked-traders',
                health: '/api/health',
                logs: '/api/logs',
                start: 'POST /api/bot/start',
                stop: 'POST /api/bot/stop',
                updateConfig: 'POST /api/config',
                updateTrackedTrader: 'POST /api/tracked-traders',
                manualBuy: 'POST /api/trade/buy',
                manualSell: 'POST /api/trade/sell',
            },
        });
    });
    const PORT = 3001;
    app.listen(PORT, () => {
        console.log(`[server] HTTP server running on http://localhost:${PORT}`);
        console.log(`[server]  GET /api/trades          — trade history`);
        console.log(`[server]  GET /api/positions       — current positions`);
        console.log(`[server]  GET /api/status          — bot status`);
        console.log(`[server]  GET /api/config          — bot config (e.g. copy amount)`);
        console.log(`[server]  POST /api/config         — update bot config (partial body)`);
        console.log(`[server]  POST /api/bot/start      — start bot`);
        console.log(`[server]  POST /api/bot/stop       — stop bot`);
        console.log(`[server]  POST /api/trade/buy      — manual buy trade`);
        console.log(`[server]  POST /api/trade/sell     — manual sell trade`);
        console.log(`[server]  GET /api/logs            — recent log entries`);
        console.log(`[server]  GET /api/health          — health check`);
    });
}
//# sourceMappingURL=server.js.map