import { useMemo } from 'react'

export default function TraderDashboard({ traders, trades, loading }) {
  // Aggregate performance stats per trader from trades
  // Expected trade fields: { copied_from (address), success, pnl/profit_loss, timestamp }
  const traderStats = useMemo(() => {
    if (!traders || !trades) return []

    return traders.map(trader => {
      const address = trader.address
      const traderTrades = trades.filter(t => t.traderAddress === address)

      const wins = traderTrades.filter(t => t.success === true).length
      const losses = traderTrades.filter(t => t.success === false).length
      const total = wins + losses
      const winRate = total > 0 ? (wins / total) * 100 : 0

      // P&L with success-field proxy (real pnl field not always present)
      const pnl = traderTrades.reduce((sum, t) => {
        if (t.pnl != null) return sum + parseFloat(t.pnl)
        if (t.profit_loss != null) return sum + parseFloat(t.profit_loss)
        return sum + (t.success === true ? 1 : t.success === false ? -1 : 0)
      }, 0)

      // Recent trades (last 24h)
      const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000
      const recentTrades = traderTrades.filter(t => {
        const ts = t.timestamp || t.time || t.created_at || 0
        return new Date(ts).getTime() > oneDayAgo
      })

      // Recent P&L (last 24h)
      const pnl24h = recentTrades.reduce((sum, t) => 
        sum + parseFloat(t.pnl || t.profit_loss || 0), 0
      )

      // Check if trader is enabled for copying
      const enabled = trader.enabled !== false

      // Try to get performance data from trader object (if API returns it)
      const apiPnl = trader.pnl !== undefined ? trader.pnl : 
                     trader.pnl_7d !== undefined ? trader.pnl_7d : null
      const apiWinRate = trader.win_rate !== undefined ? trader.win_rate : null

      return {
        address,
        displayName: trader.displayName || trader.name || address.slice(0, 6) + '...' + address.slice(-4),
        enabled,
        // Use API data if available, otherwise calculate from trades
        pnl: apiPnl !== null ? apiPnl : pnl,
        pnl24h: pnl24h,
        winRate: apiWinRate !== null ? apiWinRate : winRate,
        totalTrades: total,
        recentTradesCount: recentTrades.length,
        wins,
        losses,
      }
    }).sort((a, b) => {
      // Sort by P&L descending (best performers first)
      return (b.pnl || 0) - (a.pnl || 0)
    })
  }, [traders, trades])

  const activeTraders = traderStats.filter(t => t.enabled)
  const totalActivePnL = activeTraders.reduce((sum, t) => sum + (t.pnl || 0), 0)

  const formatPnl = (val) => {
    if (val == null || val === 0) return '$0.00'
    const num = parseFloat(val)
    const sign = num >= 0 ? '+' : '-'
    return `${sign}$${Math.abs(num).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }

  const formatPnlClass = (val) => {
    if (val == null || val === 0) return 'text-[#6b7280]'
    return val >= 0 ? 'text-[#00c853]' : 'text-[#ff1744]'
  }

  const truncate = (addr) => {
    if (!addr || addr.length < 10) return addr || '—'
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`
  }

  if (loading && traderStats.length === 0) {
    return (
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <span className="label">📊 Trader Dashboard</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-24 bg-[#1f1f1f] rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    )
  }

  if (traderStats.length === 0) {
    return (
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <span className="label">📊 Trader Dashboard</span>
        </div>
        <div className="text-center py-8 text-[#6b7280] text-sm">
          No trader data yet. Add and enable traders in the filter above to start tracking performance.
        </div>
      </div>
    )
  }

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="label">📊 Trader Dashboard</span>
          <span className="text-[10px] font-mono text-[#6b7280]">
            {activeTraders.length} active · Total P&L:{' '}
            <span className={formatPnlClass(totalActivePnL)}>
              {formatPnl(totalActivePnL)}
            </span>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {traderStats.map((trader, i) => {
          const isEnabled = trader.enabled
          const isPositive = trader.pnl >= 0

          return (
            <div
              key={trader.address}
              className={`
                relative overflow-hidden rounded-xl p-4 transition-all duration-200
                ${isEnabled 
                  ? isPositive 
                    ? 'bg-gradient-to-br from-[#00c853]/5 to-transparent border border-[#00c853]/20 hover:border-[#00c853]/40' 
                    : 'bg-gradient-to-br from-[#ff1744]/5 to-transparent border border-[#ff1744]/20 hover:border-[#ff1744]/40'
                  : 'bg-[#0a0a0a] border border-[#1f1f1f] opacity-50'
                }
              `}
            >
              {/* Status indicator */}
              <div className="absolute top-3 right-3">
                <span className={`text-[10px] font-mono uppercase ${isEnabled ? 'text-[#00c853]' : 'text-[#6b7280]'}`}>
                  {isEnabled ? 'Active' : 'Disabled'}
                </span>
              </div>

              {/* Trader name / address */}
              <div className="mb-3">
                <h3 className="text-sm font-semibold text-white/90 truncate pr-16">
                  {trader.displayName}
                </h3>
                <span className="text-[10px] font-mono text-[#6b7280]" title={trader.address}>
                  {truncate(trader.address)}
                </span>
              </div>

              {/* Stats grid */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                {/* P&L */}
                <div>
                  <span className="text-[10px] font-medium text-[#6b7280] uppercase tracking-wider">
                    P&L
                  </span>
                  <div className={`text-lg font-mono font-bold ${formatPnlClass(trader.pnl)}`}>
                    {formatPnl(trader.pnl)}
                  </div>
                </div>

                {/* 24h P&L */}
                <div>
                  <span className="text-[10px] font-medium text-[#6b7280] uppercase tracking-wider">
                    24h
                  </span>
                  <div className={`text-sm font-mono font-semibold ${formatPnlClass(trader.pnl24h)}`}>
                    {formatPnl(trader.pnl24h)}
                  </div>
                </div>

                {/* Win Rate */}
                <div>
                  <span className="text-[10px] font-medium text-[#6b7280] uppercase tracking-wider">
                    Win Rate
                  </span>
                  <div className="text-sm font-mono font-semibold text-white/80">
                    {trader.totalTrades > 0 
                      ? `${trader.winRate.toFixed(1)}%` 
                      : '—'
                    }
                  </div>
                </div>

                {/* Recent Trades */}
                <div>
                  <span className="text-[10px] font-medium text-[#6b7280] uppercase tracking-wider">
                    24h Trades
                  </span>
                  <div className="text-sm font-mono font-semibold text-white/80">
                    {trader.recentTradesCount}
                  </div>
                </div>
              </div>

              {/* Win/Loss breakdown */}
              <div className="mt-3 pt-3 border-t border-[#1f1f1f]/50">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[#00c853] font-mono">W: {trader.wins}</span>
                  <span className="text-[#6b7280]">·</span>
                  <span className="text-[#ff1744] font-mono">L: {trader.losses}</span>
                  <span className="text-[#6b7280]">·</span>
                  <span className="text-[#6b7280] font-mono">Total: {trader.totalTrades}</span>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Show hint if all traders disabled */}
      {activeTraders.length === 0 && traderStats.length > 0 && (
        <div className="mt-4 p-3 rounded-lg bg-yellow-500/10 border border-yellow-500/20">
          <p className="text-xs text-yellow-400">
            ⚠️ All traders are disabled. Enable at least one trader in the filter above to start copying trades.
          </p>
        </div>
      )}
    </div>
  )
}
