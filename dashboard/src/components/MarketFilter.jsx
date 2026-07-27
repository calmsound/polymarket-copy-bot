import { useState, useEffect } from 'react'

const LABELS = {
  all: 'All Markets',
  crypto: 'Crypto',
  weather: 'Weather',
}

const OPTIONS = ['all', 'crypto', 'weather']

export default function MarketFilter({ apiBase }) {
  const [current, setCurrent] = useState('all')
  const [saving, setSaving] = useState(false)
  const [open, setOpen] = useState(false)

  // Load current config on mount
  useEffect(() => {
    fetch(`${apiBase}/api/config`)
      .then(r => r.json())
      .then(cfg => {
        if (cfg.marketFilter && OPTIONS.includes(cfg.marketFilter)) {
          setCurrent(cfg.marketFilter)
        }
      })
      .catch(() => {})
  }, [apiBase])

  const handleSelect = async (value) => {
    setOpen(false)
    if (value === current) return
    setCurrent(value)
    setSaving(true)
    try {
      const res = await fetch(`${apiBase}/api/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ marketFilter: value }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
    } catch (err) {
      console.error('Failed to set market filter:', err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        disabled={saving}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold
          bg-[#141414] border border-[#1f1f1f] text-white/80
          hover:border-[#00c853]/40 hover:text-white
          transition-all duration-200 disabled:opacity-50"
      >
        <span className="text-[#00c853]">◉</span>
        {saving ? (
          <span className="flex items-center gap-1.5">
            <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Saving...
          </span>
        ) : (
          <>
            <span>{LABELS[current]}</span>
            <svg className={`w-3 h-3 text-[#6b7280] transition-transform ${open ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </>
        )}
      </button>

      {open && (
        <>
          {/* Backdrop for outside click */}
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-1 z-20 w-44 rounded-lg border border-[#1f1f1f] bg-[#141414] shadow-xl overflow-hidden">
            {OPTIONS.map(opt => (
              <button
                key={opt}
                onClick={() => handleSelect(opt)}
                className={`
                  w-full text-left px-3 py-2 text-xs font-medium transition-colors
                  ${current === opt
                    ? 'text-[#00c853] bg-[#00c853]/5'
                    : 'text-white/60 hover:text-white hover:bg-white/[0.03]'
                  }
                `}
              >
                <span className="flex items-center gap-2">
                  {current === opt && <span className="text-[#00c853]">●</span>}
                  <span className={current === opt ? '' : 'ml-[18px]'}>{LABELS[opt]}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
