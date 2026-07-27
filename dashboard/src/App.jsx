import { useState, useEffect, useCallback } from 'react'
import PNLCard from './components/PNLCard'
import WinRateChart from './components/WinRateChart'
import PositionsTable from './components/PositionsTable'
import TraderFilter from './components/TraderFilter'
import TraderDashboard from './components/TraderDashboard'
import TradeLog from './components/TradeLog'
import BotToggle from './components/BotToggle'
import MarketFilter from './components/MarketFilter'

const API_BASE = 'http://localhost:3001'

export default function App() {
  const [trades, setTrades] = useState([])
  const [positions, setPositions] = useState([])
  const [trackedTraders, setTrackedTraders] = useState([])
  const [botStatus, setBotStatus] = useState('stopped')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [isPaper, setIsPaper] = useState(false)

  const fetchTrades = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/trades`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      const list = Array.isArray(data) ? data : (data.trades || [])
      setTrades(list)
      setError(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchPositions = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/positions`)
      if (!res.ok) return
      const data = await res.json()
      const list = Array.isArray(data) ? data : (data.positions || [])
      setPositions(list)
    } catch {
      // positions endpoint may not exist; noop
    }
  }, [])

  const fetchTrackedTraders = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/tracked-traders`)
      if (!res.ok) return
      const data = await res.json()
      const list = Array.isArray(data) ? data : (data.traders || [])
      setTrackedTraders(list)
    } catch {
      // endpoint may not be ready yet; noop
    }
  }, [])

  const handleToggleTrader = useCallback(async (address, enabled) => {
    // Optimistic update
    setTrackedTraders(prev =>
      prev.map(t => t.address === address ? { ...t, enabled } : t)
    )
    try {
      const res = await fetch(`${API_BASE}/api/tracked-traders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address, enabled }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      // Sync with server response
      const data = await res.json()
      if (data.traders) {
        setTrackedTraders(data.traders)
      }
    } catch (err) {
      console.error('Toggle trader failed:', err)
      // Revert on error
      setTrackedTraders(prev =>
        prev.map(t => t.address === address ? { ...t, enabled: !enabled } : t)
      )
    }
  }, [])

  const handleAddTrader = useCallback(async (address, enabled) => {
    const res = await fetch(`${API_BASE}/api/tracked-traders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address, enabled }),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    if (data.traders) {
      setTrackedTraders(data.traders)
    } else {
      // If server returns just success, refetch to sync
      await fetchTrackedTraders()
    }
  }, [fetchTrackedTraders])

  const fetchBotStatus = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/status`)
      if (!res.ok) return
      const data = await res.json()
      if (data.status) setBotStatus(data.status)
      if (data.paper) setIsPaper(true)
    } catch {
      // bot status endpoint may not exist; noop
    }
  }, [])

  useEffect(() => {
    fetchTrades()
    fetchPositions()
    fetchTrackedTraders()
    fetchBotStatus()
    const interval = setInterval(() => {
      fetchTrades()
      fetchPositions()
      fetchTrackedTraders()
    }, 5000)
    return () => clearInterval(interval)
  }, [fetchTrades, fetchPositions, fetchTrackedTraders, fetchBotStatus])

  // Derive stats from trades
  const totalTrades = trades.length
  const wins = trades.filter(t => t.success === true).length
  const losses = trades.filter(t => t.success === false).length
  const winRate = totalTrades > 0 ? (wins / totalTrades) * 100 : 0

  const totalPnl = trades.reduce((sum, t) => {
    if (t.success === true) return sum + (t.pnl || t.profit_loss || 1)
    if (t.success === false) return sum + (t.pnl || t.profit_loss || -1)
    return sum + (t.pnl || t.profit_loss || 0)
  }, 0)

  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000
  const recentTrades = trades.filter(t => {
    const ts = t.copiedAt || 0
    return new Date(ts).getTime() > oneDayAgo
  })
  const pnl24h = recentTrades.reduce((sum, t) => {
    if (t.pnl != null) return sum + (t.pnl || 0)
    if (t.profit_loss != null) return sum + (t.profit_loss || 0)
    return sum + (t.success === true ? 1 : t.success === false ? -1 : 0)
  }, 0)

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-[#e0e0e0]">
      {/* Header */}
      <header className="border-b border-[#1f1f1f] px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#00c853] to-[#00e676] flex items-center justify-center text-black font-bold text-sm">P</div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Copy Bot Dashboard</h1>
            <p className="text-xs text-[#6b7280]">Polymarket Copy Trading</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <MarketFilter apiBase={API_BASE} />
          {isPaper && (
            <span className="text-xs font-bold px-2 py-1 rounded bg-yellow-500/20 text-yellow-400 border border-yellow-500/40 uppercase tracking-wider">
              📄 Paper Mode
            </span>
          )}
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${botStatus === 'running' ? 'bg-[#00c853] animate-pulse' : 'bg-[#6b7280]'}`} />
            <span className="text-xs font-mono text-[#6b7280] uppercase">
              {botStatus === 'running' ? 'Live' : 'Offline'}
            </span>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {error && (
          <div className="bg-red-900/20 border border-red-900/40 rounded-lg px-4 py-3 text-sm text-red-400">
            ⚠ Connection issue: {error} — make sure the bot server is running on port 3001
          </div>
        )}

        {/* Top row: P&L + Win Rate */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <PNLCard totalPnl={totalPnl} pnl24h={pnl24h} loading={loading} />
          <WinRateChart winRate={winRate} wins={wins} losses={losses} loading={loading} />
        </div>

        {/* Tracked Traders */}
        <TraderFilter
          traders={trackedTraders}
          loading={loading}
          onToggle={handleToggleTrader}
          onAdd={handleAddTrader}
          apiBase={API_BASE}
        />

        {/* Control Panel — bot toggle + manual buy/sell forms */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <span className="label">Control Panel</span>
            <span className="text-[10px] font-mono text-[#6b7280]">
              {positions.length} {positions.length === 1 ? 'position' : 'positions'} tracked
            </span>
          </div>
          <BotToggle
            botStatus={botStatus}
            onStatusChange={setBotStatus}
            apiBase={API_BASE}
          />
        </div>

        {/* Trader Dashboard — P&L & win rate per trader */}
        <TraderDashboard traders={trackedTraders} trades={trades} loading={loading} />

        {/* Open Positions */}
        <PositionsTable positions={positions} loading={loading} />

        {/* Trade Log */}
        <TradeLog trades={trades} loading={loading} />
      </main>
    </div>
  )
}
