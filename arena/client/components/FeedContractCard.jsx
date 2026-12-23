import { useId } from 'react'
import { BarChart2, CheckCircle2 } from 'lucide-react'

function MiniProbChart({ points }) {
  const gradId = useId().replace(/:/g, '')
  const safe = points && points.length >= 2 ? points : [{ y: 0.5 }, { y: 0.5 }]
  const w = 180
  const h = 44
  const pathPts = safe.map((pt, i) => {
    const x = (i / Math.max(1, safe.length - 1)) * w
    const y = h - Math.max(0.03, Math.min(0.97, pt.y)) * (h - 6) - 3
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const line = `M ${pathPts.join(' L ')}`
  const area = `${line} L ${w},${h} L 0,${h} Z`

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-11 w-36 shrink-0 overflow-visible">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#14b8a6" stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradId})`} />
      <path d={line} fill="none" stroke="#14b8a6" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

const CATEGORY_BADGES = {
  cricket: { label: '🏏 Cricket', cls: 'bg-teal-500/10 text-teal-600 dark:text-teal-400' },
  sharemarket: { label: '📈 Share Market', cls: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400' },
  curiosity: { label: '🧠 Mind', cls: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' },
}

export function FeedContractCard({ market, position, isAdmin, onOpenBet, onResolve }) {
  const pct = Math.round(market.prob * 100)
  const badge = CATEGORY_BADGES[market.category] ?? CATEGORY_BADGES.curiosity
  const hasYes = position && position.yes_shares > 0.1
  const hasNo = position && position.no_shares > 0.1

  return (
    <div className="sb-card group rounded-2xl border border-ink-200/90 bg-canvas-0 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-400/70 hover:shadow-md">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 font-medium ${badge.cls}`}>{badge.label}</span>
          <span className="flex items-center gap-1">
            <BarChart2 className="h-3.5 w-3.5" />
            Ṁ{Math.round(market.volume).toLocaleString('en-IN')} vol
          </span>
          <span className="rounded bg-ink-100 px-1.5 py-0.5 font-mono text-[11px] text-ink-600">
            Liq Ṁ{Math.round(market.liquidity)} • Book {market.bookie?.overroundPct ?? 103}%
          </span>
        </div>
        {market.isResolved && (
          <span className="inline-flex items-center gap-1 rounded-full bg-yes-500/15 px-2 py-0.5 font-semibold text-yes-600">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Resolved {market.resolution}
          </span>
        )}
      </div>

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold leading-snug text-ink-900 sm:text-[17px]">
            {market.question}
          </h3>
          {(hasYes || hasNo) && (
            <div className="mt-1.5 flex gap-2 text-xs font-medium">
              {hasYes && (
                <span className="rounded bg-yes-500/15 px-2 py-0.5 text-yes-600">
                  Holding {position.yes_shares.toFixed(1)} YES
                </span>
              )}
              {hasNo && (
                <span className="rounded bg-no-500/15 px-2 py-0.5 text-no-600">
                  Holding {position.no_shares.toFixed(1)} NO
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 self-end sm:self-center">
          <MiniProbChart points={market.probHistory} />
          <div className="min-w-[54px] text-right">
            <div className="font-mono text-2xl font-extrabold tabular-nums text-ink-900">{pct}%</div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-ink-500">YES</div>
          </div>
        </div>
      </div>

      {/* Visual Probability Split Bar */}
      <div className="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-no-500/20" aria-hidden="true">
        <div
          className="h-full rounded-full bg-gradient-to-r from-yes-600 to-yes-500 transition-all duration-300"
          style={{ width: `${Math.max(4, Math.min(96, pct))}%` }}
        />
      </div>

      {!market.isResolved && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <button
              onClick={() => onOpenBet(market, 'YES')}
              className="rounded-xl border border-yes-500/40 bg-yes-500/10 px-4 py-2 text-xs font-extrabold text-yes-600 transition hover:bg-yes-500 hover:text-white active:scale-[0.97]"
            >
              YES • {market.bookie?.backYes ?? (1 / Math.max(0.05, market.prob)).toFixed(2)}x
            </button>
            <button
              onClick={() => onOpenBet(market, 'NO')}
              className="rounded-xl border border-no-500/40 bg-no-500/10 px-4 py-2 text-xs font-extrabold text-no-600 transition hover:bg-no-500 hover:text-white active:scale-[0.97]"
            >
              NO • {market.bookie?.backNo ?? (1 / Math.max(0.05, 1 - market.prob)).toFixed(2)}x
            </button>
          </div>

          {isAdmin && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => onResolve(market.id, 'YES')}
                className="rounded bg-ink-100 px-2 py-1 text-xs font-medium text-ink-700 hover:bg-yes-500 hover:text-white"
              >
                Resolve YES
              </button>
              <button
                onClick={() => onResolve(market.id, 'NO')}
                className="rounded bg-ink-100 px-2 py-1 text-xs font-medium text-ink-700 hover:bg-no-500 hover:text-white"
              >
                Resolve NO
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
