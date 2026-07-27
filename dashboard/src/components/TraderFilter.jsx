import { useState } from 'react'

export default function TraderFilter({ traders, loading, onToggle, onAdd, apiBase }) {
  const [adding, setAdding] = useState(false)
  const [newAddress, setNewAddress] = useState('')
  const [addError, setAddError] = useState(null)
  const [addLoading, setAddLoading] = useState(false)

  const activeCount = traders.filter(t => t.enabled).length

  const truncate = (addr) => {
    if (!addr || addr.length < 10) return addr || '—'
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`
  }

  const handleAdd = async (e) => {
    e.preventDefault()
    const addr = newAddress.trim()
    if (!addr) return

    setAddLoading(true)
    setAddError(null)
    try {
      // Enable the new trader by default
      await onAdd(addr, true)
      setNewAddress('')
      setAdding(false)
    } catch (err) {
      setAddError(err.message || 'Failed to add trader')
    } finally {
      setAddLoading(false)
    }
  }

  const handleCancelAdd = () => {
    setAdding(false)
    setNewAddress('')
    setAddError(null)
  }

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="label">🎯 Tracked Traders</span>
          {!loading && traders.length > 0 && (
            <span className="text-[10px] font-mono text-[#6b7280]">
              {activeCount} / {traders.length} active
            </span>
          )}
        </div>
        {!adding && (
          <button
            onClick={() => setAdding(true)}
            className="text-[10px] font-semibold uppercase tracking-wider text-[#00c853] hover:text-[#00e676] transition-colors"
          >
            + Add Trader
          </button>
        )}
      </div>

      {/* Inline add form */}
      {adding && (
        <form onSubmit={handleAdd} className="mb-4 flex items-center gap-2">
          <input
            type="text"
            value={newAddress}
            onChange={(e) => setNewAddress(e.target.value)}
            placeholder="0x... or ENS name"
            autoFocus
            className="flex-1 bg-[#0a0a0a] border border-[#1f1f1f] rounded-lg px-3 py-2 text-sm text-white/80 font-mono placeholder:text-[#6b7280] focus:outline-none focus:border-[#00c853]/50 transition-colors"
          />
          <button
            type="submit"
            disabled={addLoading || !newAddress.trim()}
            className="px-3 py-2 rounded-lg text-xs font-semibold bg-[#00c853]/10 border border-[#00c853]/30 text-[#00c853] hover:bg-[#00c853]/20 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
          >
            {addLoading ? 'Adding...' : 'Add'}
          </button>
          <button
            type="button"
            onClick={handleCancelAdd}
            className="px-3 py-2 rounded-lg text-xs font-semibold text-[#6b7280] hover:text-white transition-colors"
          >
            Cancel
          </button>
          {addError && (
            <span className="text-[10px] text-[#ff1744] ml-2">{addError}</span>
          )}
        </form>
      )}

      {/* Loading state */}
      {loading && traders.length === 0 ? (
        <div className="space-y-2">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-12 bg-[#1f1f1f] rounded-lg animate-pulse" />
          ))}
        </div>
      ) : traders.length === 0 ? (
        <div className="text-center py-8 text-[#6b7280] text-sm">
          No traders tracked yet. Click <span className="text-[#00c853]">+ Add Trader</span> to start copying.
        </div>
      ) : (
        <div className="space-y-1.5">
          {traders.map((t, i) => {
            const isEnabled = t.enabled
            return (
              <div
                key={t.address || i}
                className={`
                  flex items-center justify-between px-3 py-2.5 rounded-lg
                  transition-all duration-150
                  ${isEnabled
                    ? 'bg-[#00c853]/[0.03] border border-[#00c853]/10'
                    : 'bg-transparent border border-transparent opacity-60 hover:opacity-80'
                  }
                `}
              >
                {/* Left: status dot + info */}
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`
                      w-2 h-2 rounded-full flex-shrink-0
                      ${isEnabled ? 'bg-[#00c853] shadow-[0_0_6px_rgba(0,200,83,0.4)]' : 'bg-[#1f1f1f]'}
                    `}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-white/80 truncate">
                        {t.displayName || truncate(t.address)}
                      </span>
                      {t.displayName && (
                        <span className="text-[10px] font-mono text-[#6b7280] hidden sm:inline" title={t.address}>
                          {truncate(t.address)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: toggle switch */}
                <button
                  onClick={() => onToggle(t.address, !isEnabled)}
                  disabled={loading}
                  className={`
                    relative inline-flex h-5 w-9 flex-shrink-0 rounded-full
                    transition-colors duration-200 ease-in-out
                    ${isEnabled ? 'bg-[#00c853]' : 'bg-[#1f1f1f]'}
                    ${loading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
                  `}
                  role="switch"
                  aria-checked={isEnabled}
                >
                  <span
                    className={`
                      inline-block h-4 w-4 transform rounded-full bg-white shadow-sm
                      transition-transform duration-200 ease-in-out
                      ${isEnabled ? 'translate-x-[18px]' : 'translate-x-[2px]'}
                      mt-[2px]
                    `}
                  />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
