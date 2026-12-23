import { useEffect, useRef, useState } from 'react'
import { Flame, ShieldCheck, Sparkles } from 'lucide-react'

export function SpinWheelGame({ api, user, onUserUpdate, onToast }) {
  const [riskMode, setRiskMode] = useState('balanced')
  const [stake, setStake] = useState(50)
  const [config, setConfig] = useState(null)
  const [spinning, setSpinning] = useState(false)
  const [lastResult, setLastResult] = useState(null)
  const [recentSpins, setRecentSpins] = useState([])
  const [sessionNet, setSessionNet] = useState(0)
  const [autoSpinsLeft, setAutoSpinsLeft] = useState(0)
  const [stopProfit, setStopProfit] = useState('')
  const canvasRef = useRef(null)
  const angleRef = useRef(0)
  const sessionNetRef = useRef(0)

  useEffect(() => {
    api(`/api/games/spin/config?riskMode=${riskMode}`).then((c) => {
      setConfig(c)
      drawWheel(c, angleRef.current)
    })
  }, [riskMode])

  useEffect(() => {
    api('/api/games/spin/history')
      .then((d) => setRecentSpins(d.recentSpins || []))
      .catch(() => {})
  }, [])

  function drawWheel(cfg, angle) {
    const canvas = canvasRef.current
    if (!canvas || !cfg) return
    const ctx = canvas.getContext('2d')
    const w = canvas.width
    const h = canvas.height
    const cx = w / 2
    const cy = h / 2
    const r = cx - 20
    ctx.clearRect(0, 0, w, h)

    // Outer dark metallic rim
    ctx.beginPath()
    ctx.arc(cx, cy, r + 12, 0, Math.PI * 2)
    ctx.fillStyle = '#0f172a'
    ctx.fill()
    ctx.lineWidth = 4
    ctx.strokeStyle = '#334155'
    ctx.stroke()

    const total = cfg.segments.reduce((s, x) => s + x.weight, 0)
    let start = angle - Math.PI / 2

    for (const seg of cfg.segments) {
      const slice = (seg.weight / total) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.arc(cx, cy, r, start, start + slice)
      ctx.closePath()
      ctx.fillStyle = seg.color
      ctx.fill()
      ctx.strokeStyle = '#0b1120'
      ctx.lineWidth = 3
      ctx.stroke()

      // Rim peg
      const pegX = cx + Math.cos(start) * (r + 5)
      const pegY = cy + Math.sin(start) * (r + 5)
      ctx.beginPath()
      ctx.arc(pegX, pegY, 4.5, 0, Math.PI * 2)
      ctx.fillStyle = '#fbbf24'
      ctx.fill()

      // Label inside wedge
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(start + slice / 2)
      ctx.fillStyle = seg.multiplier === 0 ? '#94a3b8' : '#ffffff'
      ctx.font = slice < 0.28 ? '800 18px Figtree, sans-serif' : '800 24px Figtree, sans-serif'
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(seg.label, r - 24, 0)
      ctx.restore()
      start += slice
    }

    // Center hub
    ctx.beginPath()
    ctx.arc(cx, cy, 56, 0, Math.PI * 2)
    ctx.fillStyle = '#0b1120'
    ctx.fill()
    ctx.strokeStyle = '#6366f1'
    ctx.lineWidth = 6
    ctx.stroke()
  }

  async function spinOnce() {
    if (!config) return null
    const cleanStake = Number(stake)
    if (!Number.isFinite(cleanStake) || cleanStake < 1) {
      setAutoSpinsLeft(0)
      onToast('Enter a valid stake >= 1', true)
      return null
    }
    setSpinning(true)
    try {
      const res = await api('/api/games/spin/play', {
        method: 'POST',
        body: { stake: cleanStake, riskMode },
      })
      const total = config.segments.reduce((s, x) => s + x.weight, 0)
      let acc = 0
      for (const seg of config.segments) {
        const span = (seg.weight / total) * Math.PI * 2
        if (seg.index === res.segment.index) {
          const mid = acc + span / 2
          const targetMod = (Math.PI * 2 - (mid % (Math.PI * 2))) % (Math.PI * 2)
          const startA = angleRef.current
          const normStart = ((startA % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
          const finalA = startA - normStart + Math.PI * 2 * 6 + targetMod
          const t0 = performance.now()
          await new Promise((resolve) => {
            function step(t) {
              const p = Math.min(1, (t - t0) / 2100)
              const ease = 1 - Math.pow(1 - p, 4)
              angleRef.current = startA + (finalA - startA) * ease
              drawWheel(config, angleRef.current)
              if (p < 1) requestAnimationFrame(step)
              else resolve()
            }
            requestAnimationFrame(step)
          })
          break
        }
        acc += span
      }
      setLastResult(res)
      onUserUpdate(res.user)
      setRecentSpins((prev) => [
        { id: res.roundId || Date.now(), multiplier: res.segment.multiplier, payout: res.payout },
        ...prev.slice(0, 15),
      ])
      const nextNet = Math.round((sessionNetRef.current + res.netProfit) * 100) / 100
      sessionNetRef.current = nextNet
      setSessionNet(nextNet)
      if (res.streakBonus > 0) {
        onToast(`Hot Streak! +Ṁ${res.streakBonus} bonus`)
      }
      return { res, nextNet }
    } catch (err) {
      setAutoSpinsLeft(0)
      onToast(err.message, true)
      return null
    } finally {
      setSpinning(false)
    }
  }

  useEffect(() => {
    if (autoSpinsLeft <= 0 || spinning) return
    const target = Number(stopProfit)
    if (target > 0 && sessionNetRef.current >= target) {
      setAutoSpinsLeft(0)
      onToast(`Profit target +Ṁ${target} locked!`)
      return
    }
    const id = setTimeout(async () => {
      const out = await spinOnce()
      if (out) setAutoSpinsLeft((c) => Math.max(0, c - 1))
    }, 350)
    return () => clearTimeout(id)
  }, [autoSpinsLeft, spinning])

  async function claimCashback() {
    try {
      const res = await api('/api/me/cashback', { method: 'POST' })
      onUserUpdate(res.user)
      onToast(`Claimed +Ṁ${res.claimed} Coinback!`)
    } catch (err) {
      onToast(err.message, true)
    }
  }

  const vault = Math.round((user?.cashbackVault || 0) * 100) / 100
  const streak = user?.winStreak || 0

  return (
    <div className="space-y-3">
      {/* Recent Multipliers Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {recentSpins.slice(0, 14).map((r, idx) => {
          const mult = Number.isFinite(Number(r.multiplier)) ? Number(r.multiplier) : 0
          return (
            <span
              key={r.id || idx}
              className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
                mult >= 4
                  ? 'bg-amber-500/20 text-amber-500'
                  : mult >= 1
                  ? 'bg-yes-500/15 text-yes-600'
                  : 'bg-ink-100 text-ink-500'
              }`}
            >
              {mult.toFixed(1)}x
            </span>
          )
        })}
      </div>

      <div className="grid gap-3 md:grid-cols-12">
        {/* Studio Wheel Stage */}
        <div className="md:col-span-7 flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-[#0b1120] p-4 sm:p-6 text-white shadow-sm">
          <div className="mb-2 flex w-full items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 font-semibold text-slate-300">
              <ShieldCheck className="h-3.5 w-3.5 text-teal-400" />
              RTP {config ? (config.theoreticalRtp * 100).toFixed(1) : '96.0'}%
            </span>
            <span
              className={`rounded-full px-2.5 py-1 font-mono font-bold ${
                sessionNet >= 0 ? 'bg-teal-500/15 text-teal-400' : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              Session {sessionNet >= 0 ? '+' : ''}Ṁ{sessionNet}
            </span>
          </div>

          <div className="relative my-2 flex items-center justify-center">
            <div className="absolute -top-2.5 left-1/2 z-10 -translate-x-1/2 text-2xl leading-none text-amber-400 drop-shadow-[0_2px_6px_rgba(251,191,36,0.7)]">
              ▼
            </div>
            <canvas
              ref={canvasRef}
              width={600}
              height={600}
              className="h-60 w-60 sm:h-72 sm:w-72"
            />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <div className="font-mono text-lg font-extrabold text-white">
                {spinning ? '...' : lastResult ? `${lastResult.segment.multiplier}x` : 'SPIN'}
              </div>
              {!spinning && lastResult && (() => {
                const net = Math.round(Number(lastResult.netProfit ?? (lastResult.payout - lastResult.stake)) * 100) / 100
                return (
                  <div
                    className={`text-[10px] font-bold ${
                      net >= 0 ? 'text-teal-400' : 'text-rose-400'
                    }`}
                  >
                    {net >= 0 ? `+Ṁ${net}` : `-Ṁ${Math.abs(net)}`}
                  </div>
                )
              })()}
            </div>
          </div>

          {lastResult?.cashbackEarned > 0 && (
            <div className="mt-1 text-[11px] font-medium text-indigo-300">
              +Ṁ{lastResult.cashbackEarned} added to 8% Coinback Vault
            </div>
          )}
        </div>

        {/* Bet & Psychology Controls */}
        <div className="md:col-span-5 flex flex-col justify-between gap-3 rounded-2xl border border-ink-200 bg-canvas-0 p-4">
          <div className="space-y-3">
            {/* Risk Segmented Switch */}
            <div>
              <div className="mb-1.5 text-xs font-semibold text-ink-500">Volatility Mode</div>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-canvas-50 p-1">
                {[
                  ['safe', 'Low'],
                  ['balanced', 'Classic'],
                  ['high_roller', 'High'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    disabled={spinning}
                    onClick={() => setRiskMode(id)}
                    className={`rounded-lg py-2 text-xs font-bold transition ${
                      riskMode === id
                        ? 'bg-primary-600 text-white shadow-xs'
                        : 'text-ink-600 hover:text-ink-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Stake Amount */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs text-ink-500">
                <span className="font-semibold">Bet Amount</span>
                <span className="font-mono">Bal: Ṁ{Math.floor(user?.balance || 0)}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Decrease stake"
                  onClick={() => setStake((s) => Math.max(1, Math.floor(Number(s) - 10)))}
                  className="rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2.5 text-sm font-extrabold text-no-600 hover:bg-no-500/10"
                >
                  −
                </button>
                <input
                  id="spin-stake-input"
                  name="spinStake"
                  type="number"
                  min="1"
                  max="5000"
                  value={stake}
                  onChange={(e) => setStake(e.target.value)}
                  className="min-w-0 flex-1 rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2.5 text-center font-mono text-base font-bold text-ink-900 outline-none focus:border-primary-500"
                />
                <button
                  type="button"
                  aria-label="Increase stake"
                  onClick={() => setStake((s) => Math.min(5000, Math.floor(Number(s) + 10)))}
                  className="rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2.5 text-sm font-extrabold text-yes-600 hover:bg-yes-500/10"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => setStake((s) => Math.max(1, Math.floor(Number(s) / 2)))}
                  className="rounded-xl border border-ink-200 bg-canvas-50 px-2.5 py-2.5 text-xs font-bold text-ink-700 hover:bg-ink-100"
                >
                  ½
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setStake((s) => Math.min(5000, Math.max(1, Math.floor(Number(s) * 2))))
                  }
                  className="rounded-xl border border-ink-200 bg-canvas-50 px-2.5 py-2.5 text-xs font-bold text-ink-700 hover:bg-ink-100"
                >
                  2×
                </button>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {[10, 50, 100, 250].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setStake(v)}
                    className={`rounded-lg py-1.5 font-mono text-xs font-bold transition ${
                      Number(stake) === v
                        ? 'bg-primary-600/15 text-primary-600 border border-primary-500/40'
                        : 'bg-ink-100 text-ink-700 hover:bg-ink-200'
                    }`}
                  >
                    Ṁ{v}
                  </button>
                ))}
              </div>
            </div>

            {/* Auto-Spin & Profit Lock */}
            <div className="grid grid-cols-2 gap-2">
              <input
                id="spin-stop-profit"
                name="stopProfit"
                type="number"
                placeholder="Profit Lock"
                value={stopProfit}
                onChange={(e) => setStopProfit(e.target.value)}
                className="min-w-0 rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2 text-xs text-ink-900"
              />
              <button
                type="button"
                onClick={() => setAutoSpinsLeft((c) => (c > 0 ? 0 : 5))}
                className={`rounded-xl border py-2 text-xs font-bold transition ${
                  autoSpinsLeft > 0
                    ? 'border-no-500 bg-no-500/15 text-no-600'
                    : 'border-ink-200 bg-canvas-50 text-ink-700'
                }`}
              >
                {autoSpinsLeft > 0 ? `Stop Auto (${autoSpinsLeft})` : 'Auto 5x'}
              </button>
            </div>

            {/* Streak & 8% Coinback Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2 text-xs">
              <span className="inline-flex items-center gap-1 font-semibold text-ink-800">
                <Flame className={`h-3.5 w-3.5 ${streak >= 3 ? 'text-amber-500' : 'text-ink-400'}`} />
                Streak {streak} {streak >= 3 ? '(+5%)' : ''}
              </span>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 font-mono font-bold text-primary-600">
                  <Sparkles className="h-3.5 w-3.5" />
                  Vault Ṁ{vault}
                </span>
                {vault >= 5 && (
                  <button
                    type="button"
                    onClick={claimCashback}
                    className="rounded-md bg-yes-600 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-yes-500"
                  >
                    Claim
                  </button>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => spinOnce()}
            disabled={spinning}
            className="w-full rounded-xl bg-yes-600 py-3.5 text-sm font-extrabold tracking-wide text-white shadow-sm transition hover:bg-yes-500 active:scale-[0.99] disabled:opacity-50"
          >
            {spinning ? 'SPINNING...' : `BET Ṁ${stake} & SPIN`}
          </button>
        </div>
      </div>

      {/* Compact 10-Wedge Paytable */}
      {config && (
        <div className="rounded-xl border border-ink-200 bg-canvas-0 p-3">
          <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10 text-center text-[11px]">
            {config.segments.map((s) => (
              <div
                key={s.id}
                className="rounded-lg border border-ink-100 bg-canvas-50 py-1.5 px-1"
              >
                <div className="font-mono font-extrabold" style={{ color: s.multiplier === 0 ? '#64748b' : s.color }}>
                  {s.label}
                </div>
                <div className="text-[10px] text-ink-500">{s.weight}%</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
