function fmtOvers(balls) {
  return `${Math.floor(balls / 6)}.${balls % 6}`
}

export function SportsMatchCard({ match, market, onSimBall, onOpenBet }) {
  const probA = market ? Math.round(market.prob * 100) : Math.round(match.fair_win_prob_a * 100)
  const probB = 100 - probA
  const isLive = match.status === 'LIVE'

  return (
    <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4 shadow-xs">
      <div className="mb-2 flex items-center justify-between text-xs text-ink-500">
        <span className="font-medium">
          {match.league} • {match.venue}
        </span>
        {isLive ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 px-2.5 py-0.5 font-bold text-red-500">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
            LIVE
          </span>
        ) : (
          <span className="rounded-full bg-ink-100 px-2.5 py-0.5 font-semibold text-ink-600">
            {match.status}
          </span>
        )}
      </div>

      {/* Team A Row */}
      <button
        onClick={() => market && !market.isResolved && onOpenBet(market, 'YES')}
        className="relative mb-1.5 flex w-full items-center justify-between overflow-hidden rounded-lg border border-ink-200 px-3 py-2 text-left transition hover:border-primary-500"
      >
        <div
          className="absolute inset-y-0 left-0 bg-teal-500/15 transition-all duration-300"
          style={{ width: `${probA}%` }}
        />
        <div className="relative flex items-center gap-2">
          <span className="h-5 w-1.5 rounded-full bg-[#1a7a9a]" />
          <span className="font-semibold text-ink-900">{match.team_a}</span>
          <span className="font-mono text-sm font-bold text-ink-700">
            {match.score_a}/{match.wickets_a}{' '}
            <span className="text-xs font-normal text-ink-500">({fmtOvers(match.balls_a)})</span>
          </span>
        </div>
        <span className="relative font-mono text-base font-bold text-ink-900">{probA}%</span>
      </button>

      {/* Team B Row */}
      <button
        onClick={() => market && !market.isResolved && onOpenBet(market, 'NO')}
        className="relative flex w-full items-center justify-between overflow-hidden rounded-lg border border-ink-200 px-3 py-2 text-left transition hover:border-primary-500"
      >
        <div
          className="absolute inset-y-0 left-0 bg-rose-500/15 transition-all duration-300"
          style={{ width: `${probB}%` }}
        />
        <div className="relative flex items-center gap-2">
          <span className="h-5 w-1.5 rounded-full bg-[#8b3a52]" />
          <span className="font-semibold text-ink-900">{match.team_b}</span>
          <span className="font-mono text-sm font-bold text-ink-700">
            {match.score_b}/{match.wickets_b}{' '}
            <span className="text-xs font-normal text-ink-500">({fmtOvers(match.balls_b)})</span>
          </span>
        </div>
        <span className="relative font-mono text-base font-bold text-ink-900">{probB}%</span>
      </button>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="truncate text-ink-600">{match.last_ball_event}</span>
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
    </div>
  )
}
