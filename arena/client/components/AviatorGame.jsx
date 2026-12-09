import { useEffect, useRef, useState } from 'react'

export function AviatorGame({ api, state, recentCrashes, currentUserId, onUserUpdate, onToast }) {
  const [stake1, setStake1] = useState(50)
  const [auto1, setAuto1] = useState('1.50')
  const [stake2, setStake2] = useState(250)
  const [auto2, setAuto2] = useState('4.00')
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
    const ctx = canvas.getContext('2d')
    const w = canvas.width
    const h = canvas.height
    ctx.clearRect(0, 0, w, h)

    ctx.strokeStyle = 'rgba(148,163,184,0.12)'
    ctx.lineWidth = 1
    for (let x = 0; x < w; x += 60) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke()
    }
    for (let y = 0; y < h; y += 52) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke()
    }

    if (state.phase === 'BETTING') return
    const m = Math.max(1, state.multiplier || 1)
    const p = Math.min(1, Math.log(m) / Math.log(12))
    const endX = 36 + p * (w - 86)
    const endY = h - 26 - Math.pow(p, 1.3) * (h - 68)

    ctx.beginPath()
    ctx.moveTo(20, h - 22)
    ctx.quadraticCurveTo(endX * 0.55, h - 25, endX, endY)
    ctx.strokeStyle = state.phase === 'CRASHED' ? '#f75836' : '#14b8a6'
    ctx.lineWidth = 3.5
    ctx.stroke()

    ctx.font = '20px sans-serif'
    ctx.fillText(state.phase === 'CRASHED' ? '💥' : '✈️', endX - 10, endY + 6)
  }, [state])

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {(recentCrashes || []).map((c, idx) => (
          <span
            key={idx}
            className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
              c.crashPoint < 1.5
                ? 'bg-no-500/15 text-no-600'
                : c.crashPoint >= 5
                ? 'bg-amber-500/20 text-amber-500'
                : 'bg-yes-500/15 text-yes-600'
            }`}
          >
            {c.crashPoint.toFixed(2)}x
          </span>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-3 lg:col-span-3">
          <div className="relative overflow-hidden rounded-xl border border-ink-200 bg-[#0b1120]">
            <canvas ref={canvasRef} width={560} height={240} className="h-56 w-full" />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="rounded-full bg-primary-500/20 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-primary-400">
                {state.phase === 'BETTING'
                  ? `TAKEOFF IN ${(bettingLeftMs / 1000).toFixed(1)}s`
                  : state.phase}
              </span>
              <div
                className={`mt-1 font-mono text-5xl font-extrabold ${
                  state.phase === 'CRASHED'
                    ? 'text-no-500'
                    : state.phase === 'FLYING'
                    ? 'text-yes-500'
                    : 'text-white'
                }`}
              >
                {state.multiplier.toFixed(2)}x
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-ink-200 bg-canvas-0 p-3">
              <div className="mb-2 text-xs font-semibold text-ink-500">Slot 1 • Steady Auto</div>
              <div className="mb-2 grid grid-cols-2 gap-2">
                <input
                  type="number"
                  value={stake1}
                  onChange={(e) => setStake1(e.target.value)}
                  className="rounded-lg border border-ink-200 bg-canvas-50 px-2.5 py-1.5 text-sm font-semibold text-ink-900"
                />
                <input
                  type="number"
                  step="0.1"
                  value={auto1}
                  onChange={(e) => setAuto1(e.target.value)}
                  placeholder="Auto x"
                  className="rounded-lg border border-ink-200 bg-canvas-50 px-2.5 py-1.5 text-sm text-ink-900"
                />
              </div>
              {state.phase === 'FLYING' && slot1Bet?.status === 'ACTIVE' ? (
                <button
                  onClick={() => cashOut(slot1Bet.betId)}
                  className="w-full rounded-lg bg-amber-500 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  Cash Out Ṁ{(slot1Bet.stake * state.multiplier).toFixed(0)}
                </button>
              ) : (
                <button
                  disabled={state.phase !== 'BETTING' || Boolean(slot1Bet)}
                  onClick={() => placeBet('main', stake1, auto1)}
                  className="w-full rounded-lg bg-primary-600 py-2 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-45"
                >
                  {slot1Bet ? 'Bet Placed' : `Bet Ṁ${stake1}`}
                </button>
              )}
            </div>

            <div className="rounded-xl border border-ink-200 bg-canvas-0 p-3">
              <div className="mb-2 text-xs font-semibold text-ink-500">Slot 2 • High Target</div>
              <div className="mb-2 grid grid-cols-2 gap-2">
                <input
                  type="number"
                  value={stake2}
                  onChange={(e) => setStake2(e.target.value)}
                  className="rounded-lg border border-ink-200 bg-canvas-50 px-2.5 py-1.5 text-sm font-semibold text-ink-900"
                />
                <input
                  type="number"
                  step="0.5"
                  value={auto2}
                  onChange={(e) => setAuto2(e.target.value)}
                  placeholder="Auto x"
                  className="rounded-lg border border-ink-200 bg-canvas-50 px-2.5 py-1.5 text-sm text-ink-900"
                />
              </div>
              {state.phase === 'FLYING' && slot2Bet?.status === 'ACTIVE' ? (
                <button
                  onClick={() => cashOut(slot2Bet.betId)}
                  className="w-full rounded-lg bg-amber-500 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  Cash Out Ṁ{(slot2Bet.stake * state.multiplier).toFixed(0)}
                </button>
              ) : (
                <button
                  disabled={state.phase !== 'BETTING' || Boolean(slot2Bet)}
                  onClick={() => placeBet('second', stake2, auto2)}
                  className="w-full rounded-lg bg-primary-600 py-2 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-45"
                >
                  {slot2Bet ? 'Bet Placed' : `Bet Ṁ${stake2}`}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-ink-200 bg-canvas-0 p-3 lg:col-span-2">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold text-ink-500">
            <span>Live Players ({state.bets.length})</span>
            <span>Round #{state.roundNumber}</span>
          </div>
          <div className="max-h-72 space-y-1.5 overflow-y-auto text-xs">
            {state.bets.map((b) => (
              <div
                key={b.betId}
                className="flex items-center justify-between rounded-lg bg-canvas-50 px-2.5 py-1.5"
              >
                <div>
                  <div className="font-semibold text-ink-900">{b.displayName || b.username}</div>
                  <div className="font-mono text-[11px] text-ink-500">Ṁ{b.stake}</div>
                </div>
                <div className="font-mono font-bold">
                  {b.status === 'CASHED' ? (
                    <span className="text-yes-600">
                      +Ṁ{b.payout} ({b.cashedOutAt}x)
                    </span>
                  ) : b.status === 'BUSTED' ? (
                    <span className="text-no-600">Missed</span>
                  ) : (
                    <span className="text-ink-500">In Flight</span>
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
