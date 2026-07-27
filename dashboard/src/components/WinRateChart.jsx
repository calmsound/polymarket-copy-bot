import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts'

export default function WinRateChart({ winRate, wins, losses, loading }) {
  const data = [
    { name: 'Wins', value: wins },
    { name: 'Losses', value: losses },
  ]

  const COLORS = ['#00c853', '#1f1f1f']

  // If no trades, show empty state
  const hasData = wins + losses > 0

  // For the inner label
  const roundedRate = Math.round(winRate)

  return (
    <div className="card glow-gold relative">
      <div className="absolute -top-20 -right-20 w-40 h-40 rounded-full bg-[#ffd700]/5 blur-3xl pointer-events-none" />

      <div className="relative z-10">
        <span className="label">Win Rate</span>

        {loading ? (
          <div className="flex items-center justify-center h-[160px]">
            <div className="w-32 h-32 rounded-full bg-[#1f1f1f] animate-pulse" />
          </div>
        ) : (
          <div className="flex items-center justify-center mt-2">
            <div className="relative w-[160px] h-[160px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={hasData ? data : [{ name: 'Empty', value: 1 }]}
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={72}
                    startAngle={90}
                    endAngle={-270}
                    dataKey="value"
                    stroke="none"
                  >
                    {hasData
                      ? data.map((entry, i) => (
                          <Cell key={entry.name} fill={COLORS[i]} />
                        ))
                      : <Cell fill="#1f1f1f" />
                    }
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              {/* center label */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="font-mono text-2xl font-bold text-white">
                  {hasData ? `${roundedRate}%` : '—'}
                </span>
                <span className="text-[10px] text-[#6b7280] mt-0.5">
                  {hasData ? `${wins}W / ${losses}L` : 'No trades'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
