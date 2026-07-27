import { useState, useMemo } from 'react'

export default function PositionsTable({ positions, loading }) {
  const [sortField, setSortField] = useState('timestamp')
  const [sortDir, setSortDir] = useState('desc')

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortField(field)
      setSortDir('desc')
    }
  }

  const sorted = useMemo(() => {
    const list = [...positions]
    list.sort((a, b) => {
      let aVal, bVal
      switch (sortField) {
        case 'market':
          aVal = (a.market || a.market_name || a.question || '').toLowerCase()
          bVal = (b.market || b.market_name || b.question || '').toLowerCase()
          break
        case 'side':
          aVal = (a.side || a.outcome || '').toLowerCase()
          bVal = (b.side || b.outcome || '').toLowerCase()
          break
        case 'shares':
          aVal = parseFloat(a.shares || a.size || a.quantity || 0)
          bVal = parseFloat(b.shares || b.size || b.quantity || 0)
          break
        case 'cost_basis':
          aVal = parseFloat(a.cost_basis || a.avg_price || a.entry_price || 0)
          bVal = parseFloat(b.cost_basis || b.avg_price || b.entry_price || 0)
          break
        case 'current_price':
          aVal = parseFloat(a.current_price || a.last_price || a.market_price || 0)
          bVal = parseFloat(b.current_price || b.last_price || b.market_price || 0)
          break
        case 'pnl':
          aVal = parseFloat(a.pnl || a.unrealized_pnl || a.profit_loss || 0)
          bVal = parseFloat(b.pnl || b.unrealized_pnl || b.profit_loss || 0)
          break
        case 'timestamp':
        default:
          aVal = new Date(a.timestamp || a.time || a.created_at || a.opened_at || 0).getTime()
          bVal = new Date(b.timestamp || b.time || b.created_at || b.opened_at || 0).getTime()
          break
      }
      if (aVal < bVal) return sortDir === 'asc' ? -1 : 1
      if (aVal > bVal) return sortDir === 'asc' ? 1 : -1
      return 0
    })
    return list
  }, [positions, sortField, sortDir])

  const SortIcon = ({ field }) => {
    if (sortField !== field) return <span className="text-[#1f1f1f] ml-1">↕</span>
    return <span className="text-[#ffd700] ml-1">{sortDir === 'asc' ? '↑' : '↓'}</span>
  }

  const formatTime = (ts) => {
    if (!ts) return '—'
    const d = new Date(ts)
    return d.toLocaleString('en-US', {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const formatPnl = (val) => {
    if (val == null) return '—'
    const num = parseFloat(val)
    const sign = num >= 0 ? '+' : ''
    return (
      <span className={`font-semibold ${num >= 0 ? 'text-[#00c853]' : 'text-[#ff1744]'}`}>
        {sign}${num.toFixed(2)}
      </span>
    )
  }

  const formatShares = (val) => {
    if (val == null) return '—'
    const num = parseFloat(val)
    if (Number.isInteger(num)) return num.toLocaleString()
    return num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })
  }

  const headers = [
    { field: 'timestamp', label: 'Opened', className: 'w-32' },
    { field: 'market', label: 'Market', className: 'flex-1 min-w-[200px]' },
    { field: 'side', label: 'Side', className: 'w-16' },
    { field: 'shares', label: 'Shares', className: 'w-24 text-right' },
    { field: 'cost_basis', label: 'Cost Basis', className: 'w-28 text-right' },
    { field: 'current_price', label: 'Current', className: 'w-24 text-right' },
    { field: 'pnl', label: 'Unrealized P&L', className: 'w-32 text-right' },
  ]

  // Summary stats
  const totalCostBasis = useMemo(
    () => positions.reduce((sum, p) => sum + parseFloat(p.cost_basis || p.avg_price || p.entry_price || 0) * parseFloat(p.shares || p.size || p.quantity || 0), 0),
    [positions]
  )
  const totalUnrealizedPnl = useMemo(
    () => positions.reduce((sum, p) => sum + parseFloat(p.pnl || p.unrealized_pnl || p.profit_loss || 0), 0),
    [positions]
  )
  const totalShares = useMemo(
    () => positions.reduce((sum, p) => sum + parseFloat(p.shares || p.size || p.quantity || 0), 0),
    [positions]
  )

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <span className="label">Open Positions</span>
        <span className="text-[10px] font-mono text-[#6b7280]">
          {loading ? 'Loading...' : `${positions.length} positions`}
        </span>
      </div>

      {/* Summary bar */}
      {!loading && positions.length > 0 && (
        <div className="flex items-center gap-6 mb-4 px-1 text-xs">
          <span className="text-[#6b7280]">
            Total Cost: <span className="text-white/80 font-mono">${totalCostBasis.toFixed(2)}</span>
          </span>
          <span className="text-[#6b7280]">
            Total Shares: <span className="text-white/80 font-mono">{formatShares(totalShares)}</span>
          </span>
          <span className="text-[#6b7280]">
            Unrealized P&L:{' '}
            {totalUnrealizedPnl >= 0 ? (
              <span className="text-[#00c853] font-mono">+${totalUnrealizedPnl.toFixed(2)}</span>
            ) : (
              <span className="text-[#ff1744] font-mono">-${Math.abs(totalUnrealizedPnl).toFixed(2)}</span>
            )}
          </span>
        </div>
      )}

      {loading && positions.length === 0 ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-10 bg-[#1f1f1f] rounded animate-pulse" />
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <div className="text-center py-12 text-[#6b7280] text-sm">
          No open positions. Start copying trades to see active positions here.
        </div>
      ) : (
        <div className="overflow-x-auto -mx-5">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#1f1f1f]">
                {headers.map(h => (
                  <th
                    key={h.field}
                    className={`${h.className} px-4 py-3 text-left text-[10px] font-medium text-[#6b7280] uppercase tracking-wider cursor-pointer hover:text-white transition-colors select-none`}
                    onClick={() => handleSort(h.field)}
                  >
                    {h.label}
                    <SortIcon field={h.field} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((p, i) => {
                const side = (p.side || p.outcome || '').toLowerCase()
                const isYes = side === 'yes' || side === 'y' || side === 'buy' || side === 'long'
                const isNo = side === 'no' || side === 'n' || side === 'sell' || side === 'short'
                const sideLabel = isYes ? 'YES' : isNo ? 'NO' : side.toUpperCase() || '—'
                const sideColor = isYes
                  ? 'text-[#00c853]'
                  : isNo
                    ? 'text-[#ff1744]'
                    : 'text-[#6b7280]'

                const costBasis = parseFloat(p.cost_basis || p.avg_price || p.entry_price || 0)
                const currentPrice = parseFloat(p.current_price || p.last_price || p.market_price || 0)
                const pnl = parseFloat(p.pnl || p.unrealized_pnl || p.profit_loss || 0)
                const shares = parseFloat(p.shares || p.size || p.quantity || 0)

                // Highlight rows where position is in profit
                const isProfitable = pnl > 0

                return (
                  <tr
                    key={p.id || p._id || p.position_id || i}
                    className={`border-b border-[#1f1f1f]/50 transition-colors ${
                      isProfitable ? 'hover:bg-[#00c853]/[0.02]' : 'hover:bg-white/[0.02]'
                    }`}
                  >
                    <td className="px-4 py-3 font-mono text-xs text-[#6b7280] whitespace-nowrap">
                      {formatTime(p.timestamp || p.time || p.created_at || p.opened_at)}
                    </td>
                    <td className="px-4 py-3 text-white/80 truncate max-w-[300px]" title={p.market || p.market_name || p.question}>
                      {p.market || p.market_name || p.question || '—'}
                    </td>
                    <td className={`px-4 py-3 font-mono text-xs font-bold ${sideColor}`}>
                      {sideLabel}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-right text-white/70">
                      {formatShares(shares)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-right text-white/70">
                      ${costBasis.toFixed(3)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-right text-white/70">
                      ${currentPrice > 0 ? currentPrice.toFixed(3) : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-right">
                      {formatPnl(pnl)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
