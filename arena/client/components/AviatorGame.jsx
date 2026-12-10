import { useEffect, useRef, useState } from 'react'

export function AviatorGame({ api, state, recentCrashes, currentUserId, onUserUpdate, onToast }) {
  const [stake1, setStake1] = useState(50)
  const [auto1, setAuto1] = useState('1.60')
  const [stake2, setStake2] = useState(200)
  const [auto2, setAuto2] = useState('3.50')
  const [bettingLeftMs, setBettingLeftMs] = useState(0)
  const canvasRef = useRef(null)

  useEffect(() => {
    if (state?.phase !== 'BETTING') {
      setBettingLeftMs(0)
      return
    }
    setBettingLeftMs(state.bettingCountdownMs || 0)
    const id = setInterval(() => {
      setBettingLeftMs((prev) => Math.max(0, prev - 100))
    }, 100)
    return () => clearInterval(id)
  }, [state?.roundId, state?.phase, state?.bettingCountdownMs])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !state) return
    const rect = canvas.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const w = Math.max(280, Math.round(rect.width))
    const h = Math.max(170, Math.round(rect.height))
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr
      canvas.height = h * dpr
    }
    const ctx = canvas.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)

    // Subtle radar grid
    ctx.strokeStyle = 'rgba(148,163,184,0.1)'
    ctx.lineWidth = 1
    for (let x = 40; x < w; x += 56) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke()
    }
    for (let y = 32; y < h; y += 44) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke()
    }

    if (state.phase === 'BETTING') {
      ctx.fillStyle = 'rgba(20, 184, 166, 0.14)'
      ctx.fillRect(24, h - 18, Math.max(0, ((bettingLeftMs / 6500) * (w - 48))), 5)
      return
    }

    const m = Math.max(1, state.multiplier || 1)
    const p = Math.min(1, Math.log(m) / Math.log(12))
    const startX = 20
    const startY = h - 20
    const endX = 34 + p * (w - 76)
    const endY = h - 24 - Math.pow(p, 1.28) * (h - 58)
    const cpX = startX + (endX - startX) * 0.58
    const cpY = startY - 4

    // Area glow under flight trajectory
    const grad = ctx.createLinearGradient(0, endY, 0, startY)
    if (state.phase === 'CRASHED') {
      grad.addColorStop(0, 'rgba(239, 68, 68, 0.34)')
      grad.addColorStop(1, 'rgba(239, 68, 68, 0.02)')
    } else {
      grad.addColorStop(0, 'rgba(20, 184, 166, 0.36)')
      grad.addColorStop(1, 'rgba(20, 184, 166, 0.02)')
    }
    ctx.beginPath()
    ctx.moveTo(startX, startY)
    ctx.quadraticCurveTo(cpX, cpY, endX, endY)
    ctx.lineTo(endX, startY)
    ctx.closePath()
    ctx.fillStyle = grad
    ctx.fill()

    // Crisp flight curve
    ctx.beginPath()
    ctx.moveTo(startX, startY)
    ctx.quadraticCurveTo(cpX, cpY, endX, endY)
    ctx.strokeStyle = state.phase === 'CRASHED' ? '#ef4444' : '#14b8a6'
    ctx.lineWidth = 3.5
    ctx.lineCap = 'round'
    ctx.stroke()

    // Plane badge at tip
    ctx.font = '20px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(state.phase === 'CRASHED' ? '💥' : '✈️', endX, endY)
  }, [state, bettingLeftMs])

  async function placeBet(slot, stake, auto) {
    try {
      const res = await api('/api/games/aviator/bet', {
        method: 'POST',
        body: { stake: Number(stake), autoCashout: Number(auto) || null, slot },
      })
      onUserUpdate(res.user)
    } catch (err) {
      onToast(err.message, true)
    }
  }

  async function cashOut(betId) {
    try {
      const res = await api('/api/games/aviator/cashout', {
        method: 'POST',
        body: { betId },
      })
      onUserUpdate(res.user)
      const total = res.cashed.reduce((s, b) => s + b.payout, 0)
      onToast(`Cashed out +Ṁ${total.toFixed(1)}`)
    } catch (err) {
      onToast(err.message, true)
    }
  }

  if (!state) return null

  const slot1Bet = state.bets.find((b) => b.userId === currentUserId && b.slot === 'main')
  const slot2Bet = state.bets.find((b) => b.userId === currentUserId && b.slot === 'second')

  const renderSlot = (label, slotKey, stakeVal, setStakeVal, autoVal, setAutoVal, betObj) => (
    <div className="rounded-xl border border-ink-200 bg-canvas-0 p-3 space-y-2.5">
      <div className="flex items-center justify-between text-xs font-semibold text-ink-500">
        <span>{label}</span>
        <span>Auto Cashout</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <input
          type="number"
          min="1"
          value={stakeVal}
          onChange={(e) => setStakeVal(e.target.value)}
          className="min-w-0 rounded-lg border border-ink-200 bg-canvas-50 px-2.5 py-2 font-mono text-sm font-bold text-ink-900"
        />
        <input
          type="number"
          step="0.1"
          min="1.1"
          value={autoVal}
          onChange={(e) => setAutoVal(e.target.value)}
          placeholder="Auto x"
          className="min-w-0 rounded-lg border border-ink-200 bg-canvas-50 px-2.5 py-2 font-mono text-sm text-ink-900"
        />
      </div>
      <div className="grid grid-cols-4 gap-1">
        {[20, 50, 100, 500].map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setStakeVal(v)}
            className="rounded bg-ink-100 py-1 font-mono text-[11px] font-semibold text-ink-700 hover:bg-ink-200"
          >
            Ṁ{v}
          </button>
        ))}
      </div>
      {state.phase === 'FLYING' && betObj?.status === 'ACTIVE' ? (
        <button
          onClick={() => cashOut(betObj.betId)}
          className="w-full rounded-xl bg-amber-500 py-3 text-xs font-extrabold text-slate-950 shadow-sm hover:bg-amber-400"
        >
          CASH OUT Ṁ{(betObj.stake * state.multiplier).toFixed(0)}
        </button>
      ) : (
        <button
          disabled={state.phase !== 'BETTING' || Boolean(betObj)}
          onClick={() => placeBet(slotKey, stakeVal, autoVal)}
          className="w-full rounded-xl bg-yes-600 py-3 text-xs font-extrabold text-white shadow-sm hover:bg-yes-500 disabled:opacity-45"
        >
          {betObj ? (betObj.status === 'CASHED' ? `WON +Ṁ${betObj.payout}` : 'BET LOCKED') : `BET Ṁ${stakeVal}`}
        </button>
      )}
    </div>
  )

  return (
    <div className="space-y-3">
      {/* Crash History Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(recentCrashes || []).map((c, idx) => (
          <span
            key={idx}
            className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
              c.crashPoint < 1.5
                ? 'bg-sky-500/15 text-sky-500'
                : c.crashPoint >= 8
                ? 'bg-amber-500/20 text-amber-500'
                : 'bg-primary-500/15 text-primary-500'
            }`}
          >
            {c.crashPoint.toFixed(2)}x
          </span>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-8">
          <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#0b1120]">
            <canvas ref={canvasRef} className="block h-52 sm:h-64 w-full" />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
              <span
                className={`rounded-full px-3 py-0.5 text-[11px] font-bold tracking-wider uppercase ${
                  state.phase === 'CRASHED'
                    ? 'bg-rose-500/20 text-rose-400'
                    : state.phase === 'FLYING'
                    ? 'bg-teal-500/20 text-teal-400'
                    : 'bg-indigo-500/25 text-indigo-300'
                }`}
              >
                {state.phase === 'BETTING'
                  ? `TAKEOFF IN ${(bettingLeftMs / 1000).toFixed(1)}s`
                  : state.phase === 'CRASHED'
                  ? 'FLEW AWAY'
                  : 'LIVE FLIGHT'}
              </span>
              <div
                className={`mt-1 font-mono text-4xl sm:text-5xl font-extrabold tracking-tight ${
                  state.phase === 'CRASHED'
                    ? 'text-rose-500'
                    : state.phase === 'FLYING'
                    ? 'text-white'
                    : 'text-slate-200'
                }`}
              >
                {state.multiplier.toFixed(2)}x
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {renderSlot('Bet 1 (Safe Auto)', 'main', stake1, setStake1, auto1, setAuto1, slot1Bet)}
            {renderSlot('Bet 2 (High Target)', 'second', stake2, setStake2, auto2, setAuto2, slot2Bet)}
          </div>
        </div>

        <div className="rounded-2xl border border-ink-200 bg-canvas-0 p-3 lg:col-span-4">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold text-ink-500">
            <span>All Bets ({state.bets.length})</span>
            <span>Round #{state.roundNumber}</span>
          </div>
          <div className="max-h-72 space-y-1.5 overflow-y-auto text-xs">
            {state.bets.map((b) => (
              <div
                key={b.betId}
                className={`flex items-center justify-between rounded-lg px-2.5 py-2 ${
                  b.status === 'CASHED' ? 'bg-yes-500/10' : 'bg-canvas-50'
                }`}
              >
                <div className="min-w-0 pr-2">
                  <div className="truncate font-semibold text-ink-900">{b.displayName || b.username}</div>
                  <div className="font-mono text-[11px] text-ink-500">Ṁ{b.stake}</div>
                </div>
                <div className="shrink-0 font-mono font-bold">
                  {b.status === 'CASHED' ? (
                    <span className="text-yes-600">
                      +Ṁ{b.payout} ({b.cashedOutAt}x)
                    </span>
                  ) : b.status === 'BUSTED' ? (
                    <span className="text-no-600">Flew</span>
                  ) : (
                    <span className="text-ink-500">Flying</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
