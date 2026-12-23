import { useState } from 'react'

function fmtOvers(balls) {
  return `${Math.floor(balls / 6)}.${balls % 6}`
}

const QUICK_CHIPS = [25, 50, 100, 250, 500, 1000]

export function SportsMatchCard({
  match,
  market,
  compact = false,
  microBets = [],
  onSimBall,
  onSimOver,
  onOpenBet,
  onQuickExchangeBet,
  onPlaceMicroBet,
}) {
  const [bookTab, setBookTab] = useState('perball') // matchodds | perball | perover | bookmaker
  const [overTargetMode, setOverTargetMode] = useState('current') // current | next
  const [inlineSlip, setInlineSlip] = useState(null)
  const [slipStake, setSlipStake] = useState(50)
  const [submitting, setSubmitting] = useState(false)

  const book = match.exchangeBook
  const clock = match.clock || {}
  const probA = market ? market.prob : match.fair_win_prob_a
  const isLive = match.status === 'LIVE'

  const ballOptions = match.ballOptions || []
  const selectedOverBoard =
    overTargetMode === 'next' || !clock.canBetCurrentOver
      ? match.nextOverMarkets || match.currentOverMarkets
      : match.currentOverMarkets

  async function submitInlineSlip(autoBowl = false) {
    if (!inlineSlip || submitting) return
    const clean = Math.max(10, Math.min(5000, Number(slipStake) || 50))
    setSubmitting(true)
    try {
      if (inlineSlip.kind === 'micro' && onPlaceMicroBet) {
        await onPlaceMicroBet({
          matchId: match.id,
          scope: inlineSlip.scope,
          targetOver: inlineSlip.targetOver,
          pick: inlineSlip.pick,
          stake: clean,
          autoBowl,
        })
      } else if (market && onQuickExchangeBet) {
        await onQuickExchangeBet({
          marketId: market.id,
          outcome: inlineSlip.outcome,
          amount: clean,
          label: inlineSlip.label,
        })
      } else if (market && onOpenBet) {
        onOpenBet(market, inlineSlip.outcome)
      }
      setInlineSlip(null)
    } finally {
      setSubmitting(false)
    }
  }

  function openRunnerSlip(payload) {
    if (market?.isResolved && payload.kind !== 'micro') return
    setInlineSlip(payload)
  }

  const runners = book?.matchOdds?.runners || [
    {
      team: match.team_a,
      short: match.team_a_short,
      outcome: 'YES',
      prob: probA,
      bestBack: Number((1 / Math.max(0.05, probA)).toFixed(2)),
      bestLay: Number((1 / Math.max(0.05, probA - 0.015)).toFixed(2)),
      back: [],
      lay: [],
    },
    {
      team: match.team_b,
      short: match.team_b_short,
      outcome: 'NO',
      prob: 1 - probA,
      bestBack: Number((1 / Math.max(0.05, 1 - probA)).toFixed(2)),
      bestLay: Number((1 / Math.max(0.05, 1 - probA - 0.015)).toFixed(2)),
      back: [],
      lay: [],
    },
  ]

  const bmRunners = book?.bookmaker?.runners || []
  const overBalls = clock.overBalls || []
  const overSlots = Array.from({ length: 6 }, (_, i) => overBalls[i] ?? null)
  const overHistory = clock.overHistory || []

  return (
    <div
      className={`sb-card rounded-2xl border bg-canvas-0 p-3.5 sm:p-4 transition-all duration-200 ${
        isLive ? 'border-emerald-500/35 ring-1 ring-emerald-500/10' : 'border-ink-200/90'
      }`}
    >
      {/* Match Header + Capability Pills */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-ink-700">
            {match.league} • {match.venue}
          </span>
          <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-600">
            BM
          </span>
          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-600">
            BALL
          </span>
          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-600">
            OVER
          </span>
        </div>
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

      {/* Live Score Summary Strip */}
      <div className="mb-2.5 grid grid-cols-2 gap-2 rounded-lg border border-ink-200 bg-canvas-50 p-2 text-xs">
        <div className="min-w-0">
          <div className="truncate font-bold text-ink-900">{match.team_a}</div>
          <div className="font-mono text-[11px] font-bold text-ink-700">
            {match.score_a}/{match.wickets_a} ({fmtOvers(match.balls_a)})
          </div>
        </div>
        <div className="min-w-0 text-right">
          <div className="truncate font-bold text-ink-900">{match.team_b}</div>
          <div className="font-mono text-[11px] font-bold text-ink-700">
            {match.score_b}/{match.wickets_b} ({fmtOvers(match.balls_b)})
          </div>
        </div>
      </div>

      {/* Live Over Clock & 6-Ball Slots */}
      {isLive && (
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary-500/20 bg-primary-600/5 px-2.5 py-1.5 text-[11px]">
          <div className="font-semibold text-ink-800">
            Next: <span className="font-mono font-extrabold text-primary-600">{clock.nextBallLabel || '0.1'} ov</span>
            <span className="ml-2 text-ink-500">
              Ov {clock.currentOver || 1}: {clock.currentOverRuns ?? 0}r/{clock.currentOverWickets ?? 0}w
            </span>
          </div>
          <div className="flex items-center gap-1">
            {overSlots.map((tag, idx) => (
              <span
                key={idx}
                className={`grid h-5 w-5 place-items-center rounded-full font-mono text-[10px] font-bold ${
                  tag == null
                    ? 'border border-dashed border-ink-300 text-ink-400'
                    : tag === '6'
                    ? 'bg-amber-500 text-slate-950'
                    : tag === '4'
                    ? 'bg-yes-500 text-white'
                    : tag === 'W'
                    ? 'bg-no-500 text-white'
                    : 'bg-ink-200 text-ink-800'
                }`}
              >
                {tag ?? idx + 1}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 4 Market Tabs: Per-Ball | Per-Over | Match Odds | Bookmaker */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {[
            { id: 'perball', label: 'Per-Ball' },
            { id: 'perover', label: 'Per-Over' },
            { id: 'matchodds', label: 'Match Odds' },
            { id: 'bookmaker', label: 'Bookmaker' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setBookTab(t.id)
                setInlineSlip(null)
              }}
              className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                bookTab === t.id
                  ? 'bg-primary-600 text-white'
                  : 'bg-canvas-50 text-ink-600 hover:bg-ink-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {book && (
          <span className="font-mono text-[10px] text-ink-500">
            Matched Ṁ{book.matchedVolume.toLocaleString('en-IN')}
          </span>
        )}
      </div>

      {/* TAB A: Per-Ball Live Predictions */}
      {bookTab === 'perball' && (
        <div className="space-y-2">
          {!isLive ? (
            <div className="rounded-lg bg-canvas-50 p-3 text-center text-xs text-ink-500">
              Match is {match.status}. Spawn or switch to a LIVE match for ball-by-ball predictions.
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {ballOptions.map((opt) => (
                <button
                  key={opt.pick}
                  onClick={() =>
                    openRunnerSlip({
                      kind: 'micro',
                      scope: 'ball',
                      pick: opt.pick,
                      side: 'BACK',
                      oddsLabel: `${opt.mult}x`,
                      label: `Ball ${clock.nextBallLabel}: ${opt.label} (${opt.mult}x)`,
                    })
                  }
                  className={`flex flex-col items-center justify-center rounded-lg border px-2 py-1.5 text-center transition ${
                    inlineSlip?.kind === 'micro' && inlineSlip?.scope === 'ball' && inlineSlip?.pick === opt.pick
                      ? 'border-primary-500 bg-primary-600/15 text-primary-600'
                      : 'border-ink-200 bg-canvas-50 text-ink-800 hover:border-sky-500 hover:bg-sky-500/10'
                  }`}
                >
                  <span className="text-[11px] font-bold leading-tight">{opt.label}</span>
                  <span className="font-mono text-[10px] font-extrabold text-sky-600 dark:text-sky-400">
                    {opt.mult}x
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB B: Per-Over Session & Bracket Predictions */}
      {bookTab === 'perover' && (
        <div className="space-y-2">
          {!isLive || !selectedOverBoard ? (
            <div className="rounded-lg bg-canvas-50 p-3 text-center text-xs text-ink-500">
              Over markets available during LIVE play.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex gap-1">
                  {clock.canBetCurrentOver && (
                    <button
                      onClick={() => setOverTargetMode('current')}
                      className={`rounded px-2 py-0.5 font-bold ${
                        selectedOverBoard.targetOver === clock.currentOver
                          ? 'bg-emerald-600 text-white'
                          : 'bg-ink-100 text-ink-700'
                      }`}
                    >
                      This Over (#{clock.currentOver})
                    </button>
                  )}
                  {clock.canBetNextOver && (
                    <button
                      onClick={() => setOverTargetMode('next')}
                      className={`rounded px-2 py-0.5 font-bold ${
                        selectedOverBoard.targetOver === clock.nextOver
                          ? 'bg-emerald-600 text-white'
                          : 'bg-ink-100 text-ink-700'
                      }`}
                    >
                      Next Over (#{clock.nextOver})
                    </button>
                  )}
                </div>
                <span className="font-mono text-ink-500">
                  {selectedOverBoard.ballsRemaining} balls left • {selectedOverBoard.runsSoFar}r scored
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {selectedOverBoard.options.map((opt) => (
                  <button
                    key={opt.pick}
                    disabled={!opt.enabled}
                    onClick={() =>
                      openRunnerSlip({
                        kind: 'micro',
                        scope: 'over',
                        targetOver: selectedOverBoard.targetOver,
                        pick: opt.pick,
                        side: opt.pick.includes('_NO') ? 'LAY' : 'BACK',
                        oddsLabel: `${opt.mult}x`,
                        label: `Over #${selectedOverBoard.targetOver}: ${opt.label} (${opt.mult}x)`,
                      })
                    }
                    className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left transition disabled:opacity-40 ${
                      inlineSlip?.scope === 'over' && inlineSlip?.pick === opt.pick
                        ? 'border-primary-500 bg-primary-600/15'
                        : 'border-ink-200 bg-canvas-50 hover:border-sky-500 hover:bg-sky-500/10'
                    }`}
                  >
                    <span className="truncate text-[11px] font-bold text-ink-900">{opt.short}</span>
                    <span className="ml-1 shrink-0 font-mono text-[10px] font-extrabold text-sky-600 dark:text-sky-400">
                      {opt.mult}x
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB C: Match Odds (3-Deep Back/Lay on wide, 1-Deep on compact/mobile) */}
      {bookTab === 'matchodds' && (
        <div className="space-y-1.5">
          {runners.map((r, idx) => {
            const pct = Math.round((r.prob || 0.5) * 100)
            const oppOutcome = r.outcome === 'YES' ? 'NO' : 'YES'
            const backLevels = r.back?.length ? r.back : [{ odds: r.bestBack, size: '3.2K', best: true }]
            const layLevels = r.lay?.length ? r.lay : [{ odds: r.bestLay, size: '2.9K', best: true }]
            return (
              <div
                key={r.short}
                className={`flex gap-2 rounded-lg border border-ink-200 p-2 ${
                  compact ? 'flex-col sm:flex-wrap' : 'flex-wrap items-center justify-between'
                }`}
              >
                <div className="flex min-w-[130px] flex-1 items-center gap-2">
                  <span className={`h-6 w-1.5 shrink-0 rounded-full ${idx === 0 ? 'bg-[#1a7a9a]' : 'bg-[#8b3a52]'}`} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs sm:text-sm font-semibold text-ink-900">{r.team}</div>
                    <div className="font-mono text-[11px] font-bold text-ink-600">{pct}% win prob</div>
                  </div>
                </div>
                <div className={`flex shrink-0 items-center gap-1 ${compact ? 'justify-end' : ''}`}>
                  {backLevels.map((lvl, i) => (
                    <button
                      key={`b-${i}`}
                      onClick={() =>
                        openRunnerSlip({
                          kind: 'exchange',
                          outcome: r.outcome,
                          side: 'BACK',
                          oddsLabel: `${lvl.odds}x`,
                          label: `BACK ${r.short} @ ${lvl.odds}x`,
                        })
                      }
                      className={`${
                        lvl.best ? 'flex' : compact ? 'hidden' : 'hidden xl:flex'
                      } min-w-[48px] flex-col items-center rounded-md px-1.5 py-1 font-mono transition ${
                        lvl.best
                          ? 'bg-sky-500/20 text-sky-700 hover:bg-sky-500 hover:text-white dark:text-sky-300'
                          : 'bg-sky-500/10 text-sky-600/80 hover:bg-sky-500/25'
                      }`}
                    >
                      <span className="text-[11px] font-extrabold leading-tight">{lvl.odds}</span>
                      <span className="text-[8px] opacity-75">{lvl.size}</span>
                    </button>
                  ))}
                  {layLevels.map((lvl, i) => (
                    <button
                      key={`l-${i}`}
                      onClick={() =>
                        openRunnerSlip({
                          kind: 'exchange',
                          outcome: oppOutcome,
                          side: 'LAY',
                          oddsLabel: `${lvl.odds}x`,
                          label: `LAY ${r.short} @ ${lvl.odds}x`,
                        })
                      }
                      className={`${
                        lvl.best ? 'flex' : compact ? 'hidden' : 'hidden xl:flex'
                      } min-w-[48px] flex-col items-center rounded-md px-1.5 py-1 font-mono transition ${
                        lvl.best
                          ? 'bg-rose-500/20 text-rose-700 hover:bg-rose-500 hover:text-white dark:text-rose-300'
                          : 'bg-rose-500/10 text-rose-600/80 hover:bg-rose-500/25'
                      }`}
                    >
                      <span className="text-[11px] font-extrabold leading-tight">{lvl.odds}</span>
                      <span className="text-[8px] opacity-75">{lvl.size}</span>
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* TAB D: Bookmaker (Indian Bhav / Paisa Rates) */}
      {bookTab === 'bookmaker' && (
        <div className="space-y-1.5">
          {bmRunners.map((r, idx) => (
            <div key={r.short} className="flex items-center justify-between gap-2 rounded-lg border border-ink-200 p-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs sm:text-sm font-semibold text-ink-900">{r.team}</div>
                <div className="text-[10px] font-mono text-ink-500">Bhav rate (per 100 CC)</div>
              </div>
              {r.status === 'SUSPENDED' ? (
                <span className="rounded bg-rose-500/15 px-3 py-1.5 text-[11px] font-extrabold text-rose-600">
                  SUSPENDED
                </span>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() =>
                      openRunnerSlip({
                        kind: 'exchange',
                        outcome: r.outcome,
                        side: 'BACK',
                        oddsLabel: `${r.backBhav} (${r.backDec}x)`,
                        label: `BM BACK ${r.short} @ ${r.backBhav}`,
                      })
                    }
                    className="min-w-[56px] rounded-md bg-sky-500/20 px-2 py-1 text-center font-mono text-xs font-extrabold text-sky-700 hover:bg-sky-500 hover:text-white dark:text-sky-300"
                  >
                    {r.backBhav}
                    <div className="text-[8px] font-medium">LAGAI</div>
                  </button>
                  <button
                    onClick={() =>
                      openRunnerSlip({
                        kind: 'exchange',
                        outcome: idx === 0 ? 'NO' : 'YES',
                        side: 'LAY',
                        oddsLabel: `${r.layBhav} (${r.layDec}x)`,
                        label: `BM LAY ${r.short} @ ${r.layBhav}`,
                      })
                    }
                    className="min-w-[56px] rounded-md bg-rose-500/20 px-2 py-1 text-center font-mono text-xs font-extrabold text-rose-700 hover:bg-rose-500 hover:text-white dark:text-rose-300"
                  >
                    {r.layBhav}
                    <div className="text-[8px] font-medium">KHAI</div>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Inline Runner Bet Slip */}
      {inlineSlip && (
        <div
          className={`mt-2.5 rounded-xl border p-3 ${
            inlineSlip.side === 'LAY'
              ? 'border-rose-400/50 bg-rose-500/10'
              : 'border-sky-400/50 bg-sky-500/10'
          }`}
        >
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-bold text-ink-900">{inlineSlip.label}</span>
            <button
              onClick={() => setInlineSlip(null)}
              className="text-[11px] font-semibold text-ink-500 hover:text-ink-900"
            >
              Cancel
            </button>
          </div>
          <div className="mb-2 flex flex-wrap gap-1">
            {QUICK_CHIPS.map((c) => (
              <button
                key={c}
                onClick={() => setSlipStake(c)}
                className={`rounded px-2 py-1 font-mono text-[11px] font-bold ${
                  Number(slipStake) === c
                    ? 'bg-primary-600 text-white'
                    : 'bg-canvas-0 text-ink-700 hover:bg-ink-100'
                }`}
              >
                +{c}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id={`slip-stake-${match.id}`}
              name="slipStake"
              type="number"
              min="10"
              max="5000"
              value={slipStake}
              onChange={(e) => setSlipStake(Number(e.target.value) || 0)}
              className="w-24 rounded-lg border border-ink-200 bg-canvas-0 px-2.5 py-1.5 font-mono text-xs font-bold text-ink-900"
            />
            {inlineSlip.kind === 'micro' && inlineSlip.scope === 'ball' ? (
              <>
                <button
                  disabled={submitting}
                  onClick={() => submitInlineSlip(false)}
                  className="flex-1 rounded-lg border border-primary-600 bg-canvas-0 px-2.5 py-1.5 text-xs font-bold text-primary-600 hover:bg-primary-600/10 disabled:opacity-50"
                >
                  Lock Ball Ṁ{slipStake}
                </button>
                <button
                  disabled={submitting}
                  onClick={() => submitInlineSlip(true)}
                  className="flex-1 rounded-lg bg-primary-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-50"
                >
                  Bet &amp; Bowl
                </button>
              </>
            ) : (
              <button
                disabled={submitting}
                onClick={() => submitInlineSlip(false)}
                className="flex-1 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-50"
              >
                {submitting ? 'Placing...' : `Confirm Ṁ${slipStake}`}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Pending & Recent Micro-Slips on this Match */}
      {microBets.length > 0 && (
        <div className="mt-2.5 space-y-1 rounded-lg border border-ink-200 bg-canvas-50 p-2 text-[11px]">
          <div className="font-bold text-ink-700">Your Ball &amp; Over Slips</div>
          {microBets.slice(0, 4).map((b) => (
            <div key={b.id} className="flex items-center justify-between gap-2">
              <span className="truncate text-ink-700">
                {b.scope === 'ball'
                  ? `Ball ${Math.floor((b.target_ball || 0) / 6)}.${((b.target_ball || 0) % 6) + 1}`
                  : `Over #${b.target_over}`}{' '}
                • <strong>{b.pick}</strong> ({b.multiplier}x)
              </span>
              <span
                className={`shrink-0 font-mono font-bold ${
                  b.status === 'PENDING'
                    ? 'text-amber-600'
                    : b.status === 'WON'
                    ? 'text-yes-600'
                    : b.status === 'VOID'
                    ? 'text-ink-500'
                    : 'text-no-600'
                }`}
              >
                {b.status === 'PENDING'
                  ? `PENDING Ṁ${b.stake}`
                  : b.status === 'WON'
                  ? `WON +Ṁ${Math.round(b.payout)}`
                  : b.status === 'VOID'
                  ? `REFUND Ṁ${b.stake}`
                  : `LOST (${b.actual_outcome || 'Miss'})`}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Completed Overs Strip */}
      {overHistory.length > 0 && (
        <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[10px]">
          <span className="shrink-0 font-semibold text-ink-500">Overs:</span>
          {overHistory.slice(0, 4).map((ov, i) => (
            <span key={i} className="shrink-0 rounded bg-ink-100 px-2 py-0.5 font-mono font-semibold text-ink-700">
              Ov {ov.over}: {ov.runs}r{ov.wickets > 0 ? `•${ov.wickets}W` : ''}
            </span>
          ))}
        </div>
      )}

      {/* Recent Balls & Live Simulation Controls */}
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
          <div className="flex shrink-0 flex-wrap items-center gap-1">
            <button
              onClick={() => onSimBall(match.id, null)}
              className="rounded bg-ink-100 px-2 py-1 font-medium text-ink-700 hover:bg-ink-200"
            >
              +Ball
            </button>
            {onSimOver && (
              <button
                onClick={() => onSimOver(match.id)}
                className="rounded bg-primary-600/15 px-2 py-1 font-semibold text-primary-600 hover:bg-primary-600 hover:text-white"
              >
                +Over
              </button>
            )}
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
