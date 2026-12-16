import { useState } from 'react'

function fmtOvers(balls) {
  return `${Math.floor(balls / 6)}.${balls % 6}`
}

const QUICK_CHIPS = [25, 50, 100, 250, 500, 1000, 2500]

export function SportsMatchCard({
  match,
  market,
  compact = false,
  onSimBall,
  onOpenBet,
  onQuickExchangeBet,
  onFancyBet,
}) {
  const [bookTab, setBookTab] = useState('matchodds') // matchodds | bookmaker | fancy
  const [inlineSlip, setInlineSlip] = useState(null)
  const [slipStake, setSlipStake] = useState(100)
  const [submitting, setSubmitting] = useState(false)

  const book = match.exchangeBook
  const probA = market ? market.prob : match.fair_win_prob_a
  const isLive = match.status === 'LIVE'

  async function submitInlineSlip() {
    if (!inlineSlip || submitting) return
    const clean = Math.max(10, Math.min(5000, Number(slipStake) || 50))
    setSubmitting(true)
    try {
      if (inlineSlip.kind === 'fancy' && onFancyBet) {
        await onFancyBet({
          matchId: match.id,
          fancyKind: inlineSlip.fancyKind,
          pick: inlineSlip.pick,
          stake: clean,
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

  function openRunnerSlip({ kind = 'exchange', outcome, side, oddsLabel, label, fancyKind = null, pick = null }) {
    if (market?.isResolved) return
    setInlineSlip({ kind, outcome, side, oddsLabel, label, fancyKind, pick })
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
  const fancyList = book?.fancyMarkets || []

  return (
    <div className="rounded-xl border border-ink-200 bg-canvas-0 p-3.5 sm:p-4 shadow-xs">
      {/* Match Header + Capability Pills */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-ink-700">
            {match.league} • {match.venue}
          </span>
          <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-600">
            BM
          </span>
          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-600">
            F
          </span>
          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-600">
            S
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

      {/* Kingbr7-Style Market Tabs */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1">
          {[
            { id: 'matchodds', label: 'Match Odds' },
            { id: 'bookmaker', label: 'Bookmaker' },
            { id: 'fancy', label: 'Fancy & Ball' },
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
            Matched Ṁ{book.matchedVolume.toLocaleString('en-IN')} • Min/Max 25–5K
          </span>
        )}
      </div>

      {/* TAB 1: Match Odds (3-Deep Back/Lay on Desktop, 1-Deep on Mobile) */}
      {bookTab === 'matchodds' && (
        <div className="space-y-1.5">
          {runners.map((r, idx) => {
            const score = idx === 0 ? `${match.score_a}/${match.wickets_a} (${fmtOvers(match.balls_a)})` : `${match.score_b}/${match.wickets_b} (${fmtOvers(match.balls_b)})`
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
                <div className="flex min-w-[140px] flex-1 items-center gap-2">
                  <span className={`h-6 w-1.5 shrink-0 rounded-full ${idx === 0 ? 'bg-[#1a7a9a]' : 'bg-[#8b3a52]'}`} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs sm:text-sm font-semibold text-ink-900">{r.team}</div>
                    <div className="font-mono text-[11px] text-ink-600">
                      {score} • <span className="font-bold text-ink-700">{pct}%</span>
                    </div>
                  </div>
                </div>
                <div className={`flex shrink-0 items-center gap-1 ${compact ? 'justify-end' : ''}`}>
                  {backLevels.map((lvl, i) => (
                    <button
                      key={`b-${i}`}
                      onClick={() =>
                        openRunnerSlip({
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

      {/* TAB 2: Bookmaker (Indian Bhav / Paisa Rates) */}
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

      {/* TAB 3: Fancy Session & Ball-by-Ball */}
      {bookTab === 'fancy' && (
        <div className="space-y-2">
          {fancyList.map((f) => (
            <div key={f.id} className="rounded-lg border border-ink-200 p-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-ink-900">{f.title}</span>
                <span className="rounded bg-ink-100 px-1.5 py-0.5 text-[10px] font-semibold text-ink-600">
                  {f.category}
                </span>
              </div>
              {f.kind === 'session' ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() =>
                      openRunnerSlip({
                        kind: 'fancy',
                        fancyKind: 'session',
                        pick: 'NO',
                        side: 'LAY',
                        oddsLabel: `NO ${f.noLine} (${f.noRate})`,
                        label: `${f.title}: NO < ${f.noLine}`,
                      })
                    }
                    className="rounded-lg bg-rose-500/15 px-3 py-1.5 text-center font-mono text-xs font-extrabold text-rose-600 hover:bg-rose-500 hover:text-white"
                  >
                    NO {f.noLine} ({f.noRate})
                  </button>
                  <button
                    onClick={() =>
                      openRunnerSlip({
                        kind: 'fancy',
                        fancyKind: 'session',
                        pick: 'YES',
                        side: 'BACK',
                        oddsLabel: `YES ${f.yesLine} (${f.yesRate})`,
                        label: `${f.title}: YES >= ${f.yesLine}`,
                      })
                    }
                    className="rounded-lg bg-sky-500/15 px-3 py-1.5 text-center font-mono text-xs font-extrabold text-sky-600 hover:bg-sky-500 hover:text-white"
                  >
                    YES {f.yesLine} ({f.yesRate})
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {f.options.map((opt) => (
                    <button
                      key={opt.pick}
                      onClick={() =>
                        openRunnerSlip({
                          kind: 'fancy',
                          fancyKind: f.kind,
                          pick: opt.pick,
                          side: 'BACK',
                          oddsLabel: `${opt.mult}x`,
                          label: `${f.title}: ${opt.label}`,
                        })
                      }
                      className="flex items-center gap-1 rounded-lg bg-sky-500/15 px-2.5 py-1.5 text-xs font-bold text-sky-700 hover:bg-sky-500 hover:text-white dark:text-sky-300"
                    >
                      <span>{opt.label}</span>
                      <span className="font-mono text-[11px]">{opt.mult}x</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Kingbr7-Style Inline Bet Slip (Zero Modal Friction) */}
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
          <div className="flex items-center gap-2">
            <input
              id={`slip-stake-${match.id}`}
              name="slipStake"
              type="number"
              min="10"
              max="5000"
              value={slipStake}
              onChange={(e) => setSlipStake(Number(e.target.value) || 0)}
              className="w-28 rounded-lg border border-ink-200 bg-canvas-0 px-2.5 py-1.5 font-mono text-xs font-bold text-ink-900"
            />
            <button
              disabled={submitting}
              onClick={submitInlineSlip}
              className="flex-1 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-700 disabled:opacity-50"
            >
              {submitting ? 'Placing...' : `Confirm Ṁ${slipStake}`}
            </button>
          </div>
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
