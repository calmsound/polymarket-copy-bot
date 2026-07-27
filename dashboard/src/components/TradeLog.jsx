import { useState, useMemo } from 'react'

export default function TradeLog({ trades, loading }) {
  const [sortField, setSortField] = useState('copiedAt')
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
    const list = [...trades]
    list.sort((a, b) => {
      let aVal, bVal
      switch (sortField) {
        case 'marketSlug':
          aVal = (a.marketSlug || '').toLowerCase()
          bVal = (b.marketSlug || '').toLowerCase()
          break
        case 'side':
          aVal = (a.originalSide || a.ourAction || '').toLowerCase()
          bVal = (b.originalSide || b.ourAction || '').toLowerCase()
          break
        case 'amount':
          aVal = parseFloat(a.ourAmountUsd || a.originalSizeUsd || a.ourShares || 0)
          bVal = parseFloat(b.ourAmountUsd || b.originalSizeUsd || b.ourShares || 0)
          break
        case 'pnl':
          aVal = a.success === true ? 1 : a.success === false ? -1 : 0
          bVal = b.success === true ? 1 : b.success === false ? -1 : 0
          break
        case 'copiedAt':
        default:
          aVal = new Date(a.copiedAt || 0).getTime()
          bVal = new Date(b.copiedAt || 0).getTime()
          break
      }
      if (aVal < bVal) return sortDir === 'asc' ? -1 : 1
      if (aVal > bVal) return sortDir === 'asc' ? 1 : -1
      return 0
    })
    return list
  }, [trades, sortField, sortDir])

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
      second: '2-digit',
    })
  }

  const formatAmount = (t) => {
    if (t.ourAmountUsd) return `$${Number(t.ourAmountUsd).toFixed(2)}`
    if (t.ourShares) return `${Number(t.ourShares).toFixed(1)} shares`
    if (t.originalSizeUsd) return `$${Number(t.originalSizeUsd).toFixed(2)}`
    return '—'
  }

  const formatPnl = (t) => {
    if (t.pnl || t.profit_loss) {
      const num = parseFloat(t.pnl || t.profit_loss)
      const sign = num >= 0 ? '+' : ''
      return <span className={num >= 0 ? 'text-[#00c853]' : 'text-[#ff1744]'}>{sign}${num.toFixed(2)}</span>
    }
    // Use success field as proxy
    if (t.success === true) return <span className="text-[#00c853]">+$1.00</span>
    if (t.success === false) return <span className="text-[#ff1744]">-$1.00</span>
    return <span className="text-[#6b7280]">—</span>
  }

  const getSideDisplay = (t) => {
    const s = (t.originalSide || t.ourAction || '').toLowerCase()
    if (s === 'buy' || s === 'sell') return s
    if (t.ourAction === 'redeem') return 'redeem'
    if (t.ourAction === 'skip') return 'skip'
    return s || '—'
  }

  const getSideColor = (t) => {
    const s = (t.originalSide || t.ourAction || '').toLowerCase()
    if (s === 'buy') return 'text-[#00c853]'
    if (s === 'sell') return 'text-[#ff1744]'
    if (t.ourAction === 'redeem') return 'text-[#ffd700]'
    return 'text-[#6b7280]'
  }

  const headers = [
    { field: 'copiedAt', label: 'Time', className: 'w-44' },
    { field: 'marketSlug', label: 'Market', className: 'flex-1 min-w-[200px]' },
    { field: 'side', label: 'Side', className: 'w-20' },
    { field: 'amount', label: 'Amount', className: 'w-24 text-right' },
    { field: 'pnl', label: 'P&L', className: 'w-28 text-right' },
  ]

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <span className="label">Trade Log</span>
        <span className="text-[10px] font-mono text-[#6b7280]">
          {loading ? 'Loading...' : `${trades.length} trades`}
        </span>
      </div>

      {loading && trades.length === 0 ? (
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-10 bg-[#1f1f1f] rounded animate-pulse" />
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <div className="text-center py-12 text-[#6b7280] text-sm">
          No trades yet. Start the bot to see activity.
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
              {sorted.map((t, i) => (
                <tr
                  key={t.id || t._id || i}
                  className="border-b border-[#1f1f1f]/50 hover:bg-white/[0.02] transition-colors"
                >
                  <td className="px-4 py-3 font-mono text-xs text-[#6b7280] whitespace-nowrap">
                    {formatTime(t.copiedAt)}
                  </td>
                  <td className="px-4 py-3 text-white/80 truncate max-w-[300px]" title={t.marketSlug}>
                    {t.marketSlug || (t.ourAction === 'redeem' ? 'Auto-Redeem' : '—')}
                  </td>
                  <td className={`px-4 py-3 font-mono text-xs font-semibold uppercase ${getSideColor(t)}`}>
                    {getSideDisplay(t)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-right text-white/70">
                    {formatAmount(t)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-right font-semibold">
                    {formatPnl(t)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
