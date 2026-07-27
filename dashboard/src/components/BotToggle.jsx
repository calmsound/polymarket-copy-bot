import { useState, useEffect } from 'react'

export default function BotToggle({ botStatus, onStatusChange, apiBase }) {
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  // ── SL/TP Config State ──────────────────────────────────────────────
  const [slPct, setSlPct] = useState('')
  const [tpPct, setTpPct] = useState('')
  const [configSaving, setConfigSaving] = useState(false)
  const [configResult, setConfigResult] = useState(null)

  // Load current config on mount
  useEffect(() => {
    fetch(`${apiBase}/api/config`)
      .then(r => r.json())
      .then(cfg => {
        if (cfg.stopLossPercent != null) setSlPct(String(cfg.stopLossPercent))
        if (cfg.takeProfitPercent != null) setTpPct(String(cfg.takeProfitPercent))
      })
      .catch(() => {})
  }, [apiBase])

  // ── Manual Trade State ────────────────────────────────────────────────
  const [buySlug, setBuySlug] = useState('')
  const [buyOutcome, setBuyOutcome] = useState('Yes')
  const [buyAmount, setBuyAmount] = useState('')
  const [buyResult, setBuyResult] = useState(null)
  const [buyBusy, setBuyBusy] = useState(false)

  const [sellSlug, setSellSlug] = useState('')
  const [sellOutcome, setSellOutcome] = useState('Yes')
  const [sellShares, setSellShares] = useState('')
  const [sellResult, setSellResult] = useState(null)
  const [sellBusy, setSellBusy] = useState(false)

  const isRunning = botStatus === 'running'

  // ── Bot Toggle ────────────────────────────────────────────────────────

  const handleToggle = async () => {
    setLoading(true)
    setErrorMsg('')
    const endpoint = isRunning ? '/api/bot/stop' : '/api/bot/start'
    try {
      const res = await fetch(`${apiBase}${endpoint}`, { method: 'POST' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      if (data.status) {
        onStatusChange(data.status)
      } else {
        onStatusChange(isRunning ? 'stopped' : 'running')
      }
    } catch (err) {
      console.error('Bot toggle failed:', err)
      setErrorMsg(`Failed to ${isRunning ? 'stop' : 'start'} bot`)
    } finally {
      setLoading(false)
    }
  }

  // ── SL/TP Config Save ──────────────────────────────────────────────

  const handleSaveSLTP = async () => {
    setConfigSaving(true)
    setConfigResult(null)
    const body = {}
    if (slPct !== '') body.stopLossPercent = parseFloat(slPct) || 0
    if (tpPct !== '') body.takeProfitPercent = parseFloat(tpPct) || 0
    try {
      const res = await fetch(`${apiBase}/api/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      setConfigResult(data.ok ? 'ok' : data.error)
    } catch (err) {
      setConfigResult(err.message)
    } finally {
      setConfigSaving(false)
    }
  }

  // ── Manual Trade Exec ─────────────────────────────────────────────────

  const handleBuy = async () => {
    setBuyBusy(true)
    setBuyResult(null)
    const amount = parseFloat(buyAmount)
    if (!buySlug || isNaN(amount) || amount <= 0) {
      setBuyResult({ ok: false, error: 'Invalid slug or amount' })
      setBuyBusy(false)
      return
    }
    try {
      const res = await fetch(`${apiBase}/api/trade/buy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: buySlug, outcome: buyOutcome, amount }),
      })
      const data = await res.json()
      setBuyResult(data)
    } catch (err) {
      setBuyResult({ ok: false, error: err.message })
    } finally {
      setBuyBusy(false)
    }
  }

  const handleSell = async () => {
    setSellBusy(true)
    setSellResult(null)
    const shares = parseFloat(sellShares)
    if (!sellSlug || isNaN(shares) || shares <= 0) {
      setSellResult({ ok: false, error: 'Invalid slug or shares' })
      setSellBusy(false)
      return
    }
    try {
      const res = await fetch(`${apiBase}/api/trade/sell`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: sellSlug, outcome: sellOutcome, shares }),
      })
      const data = await res.json()
      setSellResult(data)
    } catch (err) {
      setSellResult({ ok: false, error: err.message })
    } finally {
      setSellBusy(false)
    }
  }

  // ── Shared input styles ───────────────────────────────────────────────

  const inputClass =
    'w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm text-white placeholder-[#6b7280] focus:outline-none focus:border-[#00c853] focus:ring-1 focus:ring-[#00c853]/30 transition-colors font-mono'

  const labelClass = 'text-[10px] font-medium text-[#6b7280] uppercase tracking-wider mb-1 block'

  // ── Render ────────────────────────────────────────────────────────────

  return (
    <div className="space-y-3 min-w-[320px]">
      {/* ── Bot Toggle ──────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${isRunning ? 'bg-[#00c853] animate-pulse' : 'bg-[#6b7280]'}`} />
          <span className="text-xs font-mono text-[#6b7280] uppercase">
            {isRunning ? 'Running' : 'Stopped'}
          </span>
        </div>
        <button
          onClick={handleToggle}
          disabled={loading}
          className={`
            flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-semibold
            transition-all duration-200 border
            ${isRunning
              ? 'bg-red-900/20 border-red-800/40 text-red-400 hover:bg-red-900/30'
              : 'bg-[#00c853]/10 border-[#00c853]/30 text-[#00c853] hover:bg-[#00c853]/20'
            }
            ${loading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
          `}
        >
          {loading ? (
            <span className="flex items-center gap-2">
              <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              {isRunning ? 'Stopping...' : 'Starting...'}
            </span>
          ) : (
            <span>{isRunning ? 'STOP BOT' : 'START BOT'}</span>
          )}
        </button>
      </div>
      {errorMsg && (
        <p className="text-xs text-red-400">⚠ {errorMsg}</p>
      )}

      <hr className="border-[#1f1f1f]" />

      {/* ── SL/TP Config ─────────────────────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] font-bold text-[#ffd700] uppercase tracking-wider">Stop-Loss / Take-Profit</span>
        </div>
        <div className="flex items-end gap-2">
          <div className="w-28">
            <label className={labelClass}>Stop-Loss %</label>
            <input
              className={inputClass}
              type="number"
              step="1"
              min="0"
              max="100"
              placeholder="0 = off"
              value={slPct}
              onChange={(e) => setSlPct(e.target.value)}
            />
          </div>
          <div className="w-28">
            <label className={labelClass}>Take-Profit %</label>
            <input
              className={inputClass}
              type="number"
              step="1"
              min="0"
              max="1000"
              placeholder="0 = off"
              value={tpPct}
              onChange={(e) => setTpPct(e.target.value)}
            />
          </div>
          <button
            onClick={handleSaveSLTP}
            disabled={configSaving}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-all duration-200 border bg-[#ffd700]/10 border-[#ffd700]/30 text-[#ffd700] hover:bg-[#ffd700]/20 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {configSaving ? (
              <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : null}
            SAVE
          </button>
          {configResult && (
            <span className={`text-[10px] font-mono ${configResult === 'ok' ? 'text-[#00c853]' : 'text-red-400'}`}>
              {configResult === 'ok' ? '✓ Saved' : `✗ ${configResult.slice(0, 60)}`}
            </span>
          )}
        </div>
      </div>

      <hr className="border-[#1f1f1f]" />

      {/* ── Manual Buy ──────────────────────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] font-bold text-[#00c853] uppercase tracking-wider">Manual Buy</span>
        </div>
        <div className="space-y-2">
          <div className="flex gap-2">
            <div className="flex-1">
              <label className={labelClass}>Market Slug</label>
              <input
                className={inputClass}
                placeholder="will-solana-reach-500-usd"
                value={buySlug}
                onChange={(e) => setBuySlug(e.target.value)}
              />
            </div>
            <div className="w-24">
              <label className={labelClass}>Outcome</label>
              <input
                className={inputClass}
                placeholder="Yes"
                value={buyOutcome}
                onChange={(e) => setBuyOutcome(e.target.value)}
              />
            </div>
            <div className="w-24">
              <label className={labelClass}>Amount $</label>
              <input
                className={inputClass}
                type="number"
                step="0.01"
                min="1"
                placeholder="5"
                value={buyAmount}
                onChange={(e) => setBuyAmount(e.target.value)}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleBuy}
              disabled={buyBusy || !buySlug || !buyAmount}
              className={`
                flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold
                transition-all duration-200 border
                bg-[#00c853]/15 border-[#00c853]/40 text-[#00c853]
                hover:bg-[#00c853]/25 disabled:opacity-30 disabled:cursor-not-allowed
              `}
            >
              {buyBusy && (
                <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              )}
              BUY
            </button>
            {buyResult && (
              <span className={`text-[10px] font-mono ${buyResult.ok ? 'text-[#00c853]' : 'text-red-400'}`}>
                {buyResult.ok
                  ? `✓ $${buyAmount} ${buyOutcome} on ${buySlug}`
                  : `✗ ${(buyResult.error || buyResult.result?.error || 'unknown').slice(0, 100)}`
                }
              </span>
            )}
          </div>
        </div>
      </div>

      <hr className="border-[#1f1f1f]" />

      {/* ── Manual Sell ─────────────────────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] font-bold text-[#ff1744] uppercase tracking-wider">Manual Sell</span>
        </div>
        <div className="space-y-2">
          <div className="flex gap-2">
            <div className="flex-1">
              <label className={labelClass}>Market Slug</label>
              <input
                className={inputClass}
                placeholder="will-solana-reach-500-usd"
                value={sellSlug}
                onChange={(e) => setSellSlug(e.target.value)}
              />
            </div>
            <div className="w-24">
              <label className={labelClass}>Outcome</label>
              <input
                className={inputClass}
                placeholder="Yes"
                value={sellOutcome}
                onChange={(e) => setSellOutcome(e.target.value)}
              />
            </div>
            <div className="w-28">
              <label className={labelClass}>Shares</label>
              <input
                className={inputClass}
                type="number"
                step="0.01"
                min="1"
                placeholder="10"
                value={sellShares}
                onChange={(e) => setSellShares(e.target.value)}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleSell}
              disabled={sellBusy || !sellSlug || !sellShares}
              className={`
                flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold
                transition-all duration-200 border
                bg-red-900/20 border-red-800/40 text-red-400
                hover:bg-red-900/30 disabled:opacity-30 disabled:cursor-not-allowed
              `}
            >
              {sellBusy && (
                <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              )}
              SELL
            </button>
            {sellResult && (
              <span className={`text-[10px] font-mono ${sellResult.ok ? 'text-[#00c853]' : 'text-red-400'}`}>
                {sellResult.ok
                  ? `✓ ${sellShares} shares ${sellOutcome} on ${sellSlug}`
                  : `✗ ${(sellResult.error || sellResult.result?.error || 'unknown').slice(0, 100)}`
                }
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
