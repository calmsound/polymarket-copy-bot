export default function PNLCard({ totalPnl, pnl24h, loading }) {
  const isPositive = totalPnl >= 0
  const is24hPositive = pnl24h >= 0

  const formatPnl = (value) => {
    const sign = value >= 0 ? '+' : ''
    return `${sign}$${Math.abs(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }

  return (
    <div className="card glow-green relative overflow-hidden">
      {/* subtle bg gradient */}
      <div className="absolute -top-20 -right-20 w-40 h-40 rounded-full bg-[#00c853]/5 blur-3xl pointer-events-none" />

      <div className="relative z-10">
        <div className="flex items-center justify-between mb-1">
          <span className="label">Total P&L</span>
          <span className="text-[10px] font-mono text-[#6b7280]">REALIZED</span>
        </div>

        {loading ? (
          <div className="h-9 w-48 bg-[#1f1f1f] rounded animate-pulse mt-2" />
        ) : (
          <div className={`stat-value mt-1 ${isPositive ? 'text-[#00c853]' : 'text-[#ff1744]'}`}>
            {formatPnl(totalPnl)}
          </div>
        )}

        <div className="mt-4 flex items-center gap-2">
          <span className="label">24h Change</span>
          {loading ? (
            <div className="h-5 w-24 bg-[#1f1f1f] rounded animate-pulse" />
          ) : (
            <span className={`font-mono text-sm font-semibold ${is24hPositive ? 'text-[#00c853]' : 'text-[#ff1744]'}`}>
              {formatPnl(pnl24h)}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
