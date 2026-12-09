import { useEffect, useRef, useState } from 'react'

export function SpinWheelGame({ api, onUserUpdate, onToast }) {
  const [riskMode, setRiskMode] = useState('balanced')
  const [stake, setStake] = useState(50)
  const [config, setConfig] = useState(null)
  const [spinning, setSpinning] = useState(false)
  const [lastResult, setLastResult] = useState(null)
  const [simResult, setSimResult] = useState(null)
  const canvasRef = useRef(null)
  const angleRef = useRef(0)

  useEffect(() => {
    api(`/api/games/spin/config?riskMode=${riskMode}`).then((c) => {
      setConfig(c)
      drawWheel(c, angleRef.current)
    })
  }, [riskMode])

  function drawWheel(cfg, angle) {
    const canvas = canvasRef.current
    if (!canvas || !cfg) return
    const ctx = canvas.getContext('2d')
    const cx = canvas.width / 2
    const cy = canvas.height / 2
    const r = cx - 8
    ctx.clearRect(0, 0, canvas.width, canvas.height)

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
      ctx.strokeStyle = '#0f1729'
      ctx.lineWidth = 2
      ctx.stroke()

      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(start + slice / 2)
      ctx.fillStyle = '#ffffff'
      ctx.font = '700 13px Figtree, sans-serif'
      ctx.textAlign = 'right'
      ctx.fillText(seg.label, r - 14, 4)
      ctx.restore()
      start += slice
    }

    // Center hub
    ctx.beginPath()
    ctx.arc(cx, cy, 22, 0, Math.PI * 2)
    ctx.fillStyle = '#0f1729'
    ctx.fill()
    ctx.strokeStyle = '#6366f1'
    ctx.lineWidth = 3
    ctx.stroke()
  }

  async function handleSpin() {
    if (spinning || !config) return
    setSpinning(true)
    try {
      const res = await api('/api/games/spin/play', {
        method: 'POST',
        body: { stake: Number(stake), riskMode },
      })
      const total = config.segments.reduce((s, x) => s + x.weight, 0)
      let acc = 0
      for (const seg of config.segments) {
        const span = (seg.weight / total) * Math.PI * 2
        if (seg.index === res.segment.index) {
          const mid = acc + span / 2
          const targetMod = (Math.PI * 2 - (mid % (Math.PI * 2))) % (Math.PI * 2)
          const startA = angleRef.current
          const finalA = startA - (startA % (Math.PI * 2)) + Math.PI * 2 * 5 + targetMod
          const t0 = performance.now()
          await new Promise((resolve) => {
            function step(t) {
              const p = Math.min(1, (t - t0) / 1700)
              const ease = 1 - Math.pow(1 - p, 3)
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
    } catch (err) {
      onToast(err.message, true)
    } finally {
      setSpinning(false)
    }
  }

  async function runRiskSim() {
    const sim = await api('/api/strategy/simulate', {
      method: 'POST',
      body: { game: 'spin', riskMode, startingBankroll: 2000, rounds: 200, trials: 400 },
    })
    setSimResult(sim)
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col items-center rounded-xl border border-ink-200 bg-canvas-0 p-5">
          <div className="relative my-1">
            <div className="absolute -top-2 left-1/2 z-10 -translate-x-1/2 text-xl text-amber-400 drop-shadow">
              ▼
            </div>
            <canvas ref={canvasRef} width={300} height={300} className="max-w-full" />
          </div>

          {lastResult && (
            <div
              className={`mt-2 w-full rounded-lg px-3 py-2 text-center text-sm font-semibold ${
                lastResult.payout > 0
                  ? 'bg-yes-500/15 text-yes-600'
                  : 'bg-ink-100 text-ink-600'
              }`}
            >
              {lastResult.payout > 0
                ? `Landed ${lastResult.segment.label} • +Ṁ${lastResult.payout}`
                : `Landed 0x`}
            </div>
          )}

          <div className="mt-4 grid w-full grid-cols-2 gap-2">
            <select
              value={riskMode}
              onChange={(e) => setRiskMode(e.target.value)}
              className="rounded-lg border border-ink-200 bg-canvas-50 px-3 py-2 text-sm font-medium text-ink-900"
            >
              <option value="safe">Steady (Low Risk)</option>
              <option value="balanced">Classic (Balanced)</option>
              <option value="high_roller">High Roller (20x)</option>
            </select>
            <input
              type="number"
              min="1"
              max="5000"
              value={stake}
              onChange={(e) => setStake(e.target.value)}
              className="rounded-lg border border-ink-200 bg-canvas-50 px-3 py-2 text-sm font-semibold text-ink-900"
            />
          </div>

          <div className="mt-2 flex w-full gap-1.5">
            {[10, 50, 250, 1000].map((v) => (
              <button
                key={v}
                onClick={() => setStake(v)}
                className="flex-1 rounded-lg bg-ink-100 py-1 text-xs font-semibold text-ink-700 hover:bg-ink-200"
              >
                Ṁ{v}
              </button>
            ))}
          </div>

          <button
            onClick={handleSpin}
            disabled={spinning}
            className="mt-3 w-full rounded-xl bg-primary-600 py-2.5 text-sm font-bold text-white transition hover:bg-primary-700 disabled:opacity-50"
          >
            {spinning ? 'Spinning...' : `Spin for Ṁ${stake}`}
          </button>
        </div>

        <div className="space-y-4">
          {config && (
            <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-ink-900">Wheel Odds</h3>
                <span className="font-mono text-xs font-semibold text-yes-600">
                  RTP {(config.theoreticalRtp * 100).toFixed(1)}%
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-xs">
                {config.segments.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-lg border border-ink-100 bg-canvas-50 px-2.5 py-1.5"
                  >
                    <span className="font-bold" style={{ color: s.color }}>
                      {s.label}
                    </span>
                    <span className="font-mono text-ink-500">{(s.probability * 100).toFixed(0)}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink-900">Small vs. Big Stake Test</h3>
              <button
                onClick={runRiskSim}
                className="rounded-lg bg-ink-100 px-2.5 py-1 text-xs font-semibold text-ink-700 hover:bg-ink-200"
              >
                Simulate 200 Rounds
              </button>
            </div>
            {simResult && (
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-yes-500/10 p-2.5">
                  <div className="font-semibold text-yes-600">2% Stake (Small)</div>
                  <div className="mt-1 text-ink-700">
                    Bust risk: <strong>{(simResult.smallStake.ruinProbability * 100).toFixed(1)}%</strong>
                  </div>
                  <div className="text-ink-700">
                    Median: <strong>Ṁ{simResult.smallStake.medianEnding}</strong>
                  </div>
                </div>
                <div className="rounded-lg bg-no-500/10 p-2.5">
                  <div className="font-semibold text-no-600">25% Stake (Big)</div>
                  <div className="mt-1 text-ink-700">
                    Bust risk: <strong>{(simResult.bigStake.ruinProbability * 100).toFixed(1)}%</strong>
                  </div>
                  <div className="text-ink-700">
                    Median: <strong>Ṁ{simResult.bigStake.medianEnding}</strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
