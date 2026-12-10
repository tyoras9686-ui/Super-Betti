function fmtOvers(balls) {
  return `${Math.floor(balls / 6)}.${balls % 6}`
}

function decOdds(prob) {
  const p = Math.max(0.03, Math.min(0.97, prob))
  return (1 / p).toFixed(2)
}

export function SportsMatchCard({ match, market, onSimBall, onOpenBet }) {
  const probA = market ? market.prob : match.fair_win_prob_a
  const pctA = Math.round(probA * 100)
  const pctB = 100 - pctA
  const isLive = match.status === 'LIVE'
  const backA = market?.bookie?.backYes ?? decOdds(probA)
  const layA = market?.bookie?.layYes ?? decOdds(Math.max(0.03, probA - 0.015))
  const backB = market?.bookie?.backNo ?? decOdds(1 - probA)
  const layB = market?.bookie?.layNo ?? decOdds(Math.max(0.03, 1 - probA - 0.015))

  return (
    <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4 shadow-xs">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
        <span className="font-medium">
          {match.league} • {match.venue}
        </span>
        <div className="flex items-center gap-2">
          {match.crr > 0 && (
            <span className="rounded bg-ink-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-ink-700">
              CRR {match.crr}
              {match.rrr ? ` • RRR ${match.rrr}` : match.projectedScore ? ` • Proj ${match.projectedScore}` : ''}
            </span>
          )}
          {isLive ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 font-bold text-red-500">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
              LIVE
            </span>
          ) : (
            <span className="rounded-full bg-ink-100 px-2 py-0.5 font-semibold text-ink-600">
              {match.status}
            </span>
          )}
        </div>
      </div>

      {/* Team A Exchange Row */}
      <div className="mb-1.5 flex items-center justify-between gap-2 rounded-lg border border-ink-200 p-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="h-6 w-1.5 shrink-0 rounded-full bg-[#1a7a9a]" />
          <div className="min-w-0">
            <div className="truncate text-xs sm:text-sm font-semibold text-ink-900">{match.team_a}</div>
            <div className="font-mono text-[11px] sm:text-xs font-bold text-ink-600">
              {match.score_a}/{match.wickets_a} ({fmtOvers(match.balls_a)})
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <span className="font-mono text-[11px] font-bold text-ink-500">{pctA}%</span>
          <button
            onClick={() => market && !market.isResolved && onOpenBet(market, 'YES')}
            className="min-w-[46px] sm:min-w-[54px] rounded-md bg-sky-500/15 px-1.5 sm:px-2 py-1 text-center font-mono text-[11px] sm:text-xs font-bold text-sky-600 transition hover:bg-sky-500 hover:text-white dark:text-sky-400"
          >
            {backA}x
            <div className="text-[8px] sm:text-[9px] font-medium opacity-75">BACK</div>
          </button>
          <button
            onClick={() => market && !market.isResolved && onOpenBet(market, 'NO')}
            className="min-w-[46px] sm:min-w-[54px] rounded-md bg-rose-500/15 px-1.5 sm:px-2 py-1 text-center font-mono text-[11px] sm:text-xs font-bold text-rose-600 transition hover:bg-rose-500 hover:text-white dark:text-rose-400"
          >
            {layA}x
            <div className="text-[8px] sm:text-[9px] font-medium opacity-75">LAY</div>
          </button>
        </div>
      </div>

      {/* Team B Exchange Row */}
      <div className="flex items-center justify-between gap-2 rounded-lg border border-ink-200 p-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="h-6 w-1.5 shrink-0 rounded-full bg-[#8b3a52]" />
          <div className="min-w-0">
            <div className="truncate text-xs sm:text-sm font-semibold text-ink-900">{match.team_b}</div>
            <div className="font-mono text-[11px] sm:text-xs font-bold text-ink-600">
              {match.score_b}/{match.wickets_b} ({fmtOvers(match.balls_b)})
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <span className="font-mono text-[11px] font-bold text-ink-500">{pctB}%</span>
          <button
            onClick={() => market && !market.isResolved && onOpenBet(market, 'NO')}
            className="min-w-[46px] sm:min-w-[54px] rounded-md bg-sky-500/15 px-1.5 sm:px-2 py-1 text-center font-mono text-[11px] sm:text-xs font-bold text-sky-600 transition hover:bg-sky-500 hover:text-white dark:text-sky-400"
          >
            {backB}x
            <div className="text-[8px] sm:text-[9px] font-medium opacity-75">BACK</div>
          </button>
          <button
            onClick={() => market && !market.isResolved && onOpenBet(market, 'YES')}
            className="min-w-[46px] sm:min-w-[54px] rounded-md bg-rose-500/15 px-1.5 sm:px-2 py-1 text-center font-mono text-[11px] sm:text-xs font-bold text-rose-600 transition hover:bg-rose-500 hover:text-white dark:text-rose-400"
          >
            {layB}x
            <div className="text-[8px] sm:text-[9px] font-medium opacity-75">LAY</div>
          </button>
        </div>
      </div>

      {/* Recent Balls & Live Controls */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1">
          {(match.recentBalls || []).map((b, i) => (
            <span
              key={i}
              className={`grid h-5 w-5 place-items-center rounded-full font-mono text-[10px] font-bold ${
                b === '6'
                  ? 'bg-amber-500 text-slate-950'
                  : b === '4'
                  ? 'bg-yes-500 text-white'
                  : b === 'W'
                  ? 'bg-no-500 text-white'
                  : 'bg-ink-100 text-ink-700'
              }`}
            >
              {b}
            </span>
          ))}
        </div>
        {isLive && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              onClick={() => onSimBall(match.id, null)}
              className="rounded bg-ink-100 px-2 py-1 font-medium text-ink-700 hover:bg-ink-200"
            >
              Ball
            </button>
            <button
              onClick={() => onSimBall(match.id, 'SIX')}
              className="rounded bg-yes-500/15 px-2 py-1 font-semibold text-yes-600 hover:bg-yes-500 hover:text-white"
            >
              +6
            </button>
            <button
              onClick={() => onSimBall(match.id, 'WICKET')}
              className="rounded bg-no-500/15 px-2 py-1 font-semibold text-no-600 hover:bg-no-500 hover:text-white"
            >
              Wkt
            </button>
          </div>
        )}
      </div>
      <div className="mt-1.5 truncate text-[11px] text-ink-500">{match.last_ball_event}</div>
    </div>
  )
}
