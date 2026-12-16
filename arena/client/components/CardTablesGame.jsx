import { useEffect, useState } from 'react'
import { Coins, Flame, ShieldCheck, Sparkles } from 'lucide-react'

const TABLE_TABS = [
  { id: 'teenpatti', label: '20-20 Teenpatti', short: 'Teenpatti' },
  { id: 'andarbahar', label: 'Andar Bahar', short: 'Andar Bahar' },
  { id: 'dragontiger', label: 'Dragon Tiger', short: 'Dragon Tiger' },
  { id: 'lucky7', label: 'Lucky 7', short: 'Lucky 7' },
  { id: 'coinflip', label: 'Heads & Tails', short: 'Toss' },
]

const CHIPS = [25, 50, 100, 250, 500, 1000]

function PlayingCard({ card, size = 'md', highlight = false }) {
  if (!card) {
    return (
      <div
        className={`grid place-items-center rounded-lg border-2 border-dashed border-ink-300 bg-canvas-50 font-mono text-ink-400 ${
          size === 'sm' ? 'h-12 w-9 text-xs' : 'h-20 w-14 text-base'
        }`}
      >
        ?
      </div>
    )
  }
  const isRed = card.color === 'red'
  return (
    <div
      className={`flex flex-col justify-between rounded-lg border bg-white p-1.5 font-mono shadow-xs ${
        highlight ? 'border-amber-400 ring-2 ring-amber-400/50' : 'border-slate-300'
      } ${isRed ? 'text-rose-600' : 'text-slate-900'} ${
        size === 'sm' ? 'h-12 w-9 text-[11px]' : 'h-20 w-14 text-sm'
      }`}
    >
      <span className="font-extrabold leading-none">{card.rank}</span>
      <span className={`self-center leading-none ${size === 'sm' ? 'text-sm' : 'text-xl'}`}>
        {card.symbol}
      </span>
      <span className="self-end font-extrabold leading-none rotate-180">{card.rank}</span>
    </div>
  )
}

export function CardTablesGame({ api, user, onUserUpdate, onToast }) {
  const [catalog, setCatalog] = useState(null)
  const [gameType, setGameType] = useState('teenpatti')
  const [stake, setStake] = useState(50)
  const [selectedPick, setSelectedPick] = useState('PLAYER_A')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [history, setHistory] = useState([])

  useEffect(() => {
    api('/api/games/cards/catalog')
      .then((d) => setCatalog(d.games))
      .catch(() => {})
    loadHistory('teenpatti')
  }, [])

  function loadHistory(gt) {
    api(`/api/games/cards/history?gameType=${gt}`)
      .then((d) => setHistory(d.recentRounds || []))
      .catch(() => {})
  }

  function handleSelectGame(nextType) {
    setGameType(nextType)
    setResult(null)
    const defaultPicks = {
      teenpatti: 'PLAYER_A',
      andarbahar: 'ANDAR',
      dragontiger: 'DRAGON',
      lucky7: 'HIGH_7',
      coinflip: 'HEADS',
    }
    setSelectedPick(defaultPicks[nextType] || 'PLAYER_A')
    loadHistory(nextType)
  }

  async function handlePlay(pickOverride = null) {
    const pick = pickOverride || selectedPick
    if (pickOverride) setSelectedPick(pickOverride)
    if (loading) return
    setLoading(true)
    try {
      const res = await api('/api/games/cards/play', {
        method: 'POST',
        body: { gameType, pick, stake: Number(stake) },
      })
      setResult(res)
      if (res.user) onUserUpdate(res.user)
      loadHistory(gameType)
      if (res.payout > 0) {
        onToast(`${res.pickLabel}: Won +Ṁ${Math.round(res.payout)} (${res.multiplier}x)!`)
      } else {
        onToast(`Winner: ${res.winner} • 8% Coinback added`, true)
      }
    } catch (err) {
      onToast(err.message, true)
    } finally {
      setLoading(false)
    }
  }

  const activeCatalog = catalog?.[gameType]
  const details = result?.details || {}

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-lg font-bold text-ink-900">Indian Card &amp; Table Studio</h2>
            <p className="text-xs text-ink-500">
              Free-to-play Curiosity Coins • Provably-fair shuffled deck • 8% Coinback protection
            </p>
          </div>
          {user && (
            <div className="flex items-center gap-2 text-xs font-semibold">
              {user.winStreak >= 2 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-amber-600">
                  <Flame className="h-3.5 w-3.5" />
                  {user.winStreak}x Streak
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-600/10 px-2.5 py-1 text-primary-600">
                <Coins className="h-3.5 w-3.5" />
                Ṁ{Math.floor(user.balance).toLocaleString('en-IN')}
              </span>
            </div>
          )}
        </div>

        {/* Game Switcher Tabs */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 mb-4">
          {TABLE_TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => handleSelectGame(tab.id)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                gameType === tab.id
                  ? 'bg-primary-600 text-white shadow-xs'
                  : 'bg-canvas-50 text-ink-700 hover:bg-ink-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Felt Table Visual Stage */}
        <div className="rounded-xl border border-emerald-800/40 bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 p-4 text-white">
          {gameType === 'teenpatti' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className={`rounded-xl border p-3 ${details.winner === 'PLAYER_A' ? 'border-amber-400 bg-emerald-900/40' : 'border-white/10 bg-black/25'}`}>
                <div className="mb-2 flex items-center justify-between text-xs font-bold">
                  <span className="text-sky-300">PLAYER A</span>
                  <span className="rounded bg-white/10 px-2 py-0.5 text-[11px]">
                    {details.playerA?.handName || '3-Card Hand'}
                  </span>
                </div>
                <div className="flex justify-center gap-2">
                  {[0, 1, 2].map((i) => (
                    <PlayingCard key={i} card={details.playerA?.cards?.[i]} highlight={details.winner === 'PLAYER_A'} />
                  ))}
                </div>
              </div>

              <div className={`rounded-xl border p-3 ${details.winner === 'PLAYER_B' ? 'border-amber-400 bg-emerald-900/40' : 'border-white/10 bg-black/25'}`}>
                <div className="mb-2 flex items-center justify-between text-xs font-bold">
                  <span className="text-rose-300">PLAYER B</span>
                  <span className="rounded bg-white/10 px-2 py-0.5 text-[11px]">
                    {details.playerB?.handName || '3-Card Hand'}
                  </span>
                </div>
                <div className="flex justify-center gap-2">
                  {[0, 1, 2].map((i) => (
                    <PlayingCard key={i} card={details.playerB?.cards?.[i]} highlight={details.winner === 'PLAYER_B'} />
                  ))}
                </div>
              </div>
            </div>
          )}

          {gameType === 'andarbahar' && (
            <div className="space-y-3">
              <div className="flex flex-col items-center">
                <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">Joker Card</div>
                <PlayingCard card={details.joker} highlight />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className={`rounded-lg border p-2.5 ${details.winner === 'ANDAR' ? 'border-amber-400 bg-emerald-900/40' : 'border-white/10 bg-black/25'}`}>
                  <div className="mb-1.5 flex justify-between text-xs font-bold text-sky-300">
                    <span>ANDAR (Inside)</span>
                    <span>{details.andarCards ? `${details.andarCards.length} cards` : '—'}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 min-h-[48px]">
                    {(details.andarCards || []).slice(-6).map((c, idx) => (
                      <PlayingCard key={idx} card={c} size="sm" highlight={details.winner === 'ANDAR' && c.rank === details.joker?.rank} />
                    ))}
                  </div>
                </div>
                <div className={`rounded-lg border p-2.5 ${details.winner === 'BAHAR' ? 'border-amber-400 bg-emerald-900/40' : 'border-white/10 bg-black/25'}`}>
                  <div className="mb-1.5 flex justify-between text-xs font-bold text-rose-300">
                    <span>BAHAR (Outside)</span>
                    <span>{details.baharCards ? `${details.baharCards.length} cards` : '—'}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 min-h-[48px]">
                    {(details.baharCards || []).slice(-6).map((c, idx) => (
                      <PlayingCard key={idx} card={c} size="sm" highlight={details.winner === 'BAHAR' && c.rank === details.joker?.rank} />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {gameType === 'dragontiger' && (
            <div className="grid grid-cols-2 gap-4">
              <div className={`flex flex-col items-center rounded-xl border p-3 ${details.winner === 'DRAGON' ? 'border-amber-400 bg-emerald-900/40' : 'border-white/10 bg-black/25'}`}>
                <span className="mb-2 text-xs font-extrabold tracking-wider text-sky-300">DRAGON</span>
                <PlayingCard card={details.dragon} highlight={details.winner === 'DRAGON'} />
              </div>
              <div className={`flex flex-col items-center rounded-xl border p-3 ${details.winner === 'TIGER' ? 'border-amber-400 bg-emerald-900/40' : 'border-white/10 bg-black/25'}`}>
                <span className="mb-2 text-xs font-extrabold tracking-wider text-rose-300">TIGER</span>
                <PlayingCard card={details.tiger} highlight={details.winner === 'TIGER'} />
              </div>
            </div>
          )}

          {gameType === 'lucky7' && (
            <div className="flex flex-col items-center gap-2 py-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                {details.zone === 'LOW_7' ? '7 DOWN (A–6)' : details.zone === 'HIGH_7' ? '7 UP (8–K)' : details.zone === 'EXACT_7' ? 'EXACT 7!' : 'Draw Lucky Card'}
              </span>
              <PlayingCard card={details.card} highlight={Boolean(details.card)} />
            </div>
          )}

          {gameType === 'coinflip' && (
            <div className="flex flex-col items-center gap-2 py-3">
              <div className="grid h-20 w-20 place-items-center rounded-full border-4 border-amber-400 bg-amber-500/20 text-base font-extrabold tracking-wider text-amber-300 shadow-lg">
                {details.flip || 'TOSS'}
              </div>
              <span className="text-xs text-slate-300">
                {details.flip ? `Coin landed on ${details.flip}` : 'Pick Heads or Tails below'}
              </span>
            </div>
          )}
        </div>

        {/* Stake & Quick Chips */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {CHIPS.map((c) => (
              <button
                key={c}
                onClick={() => setStake(c)}
                className={`rounded-lg px-2.5 py-1 font-mono text-xs font-bold transition ${
                  Number(stake) === c
                    ? 'bg-primary-600 text-white'
                    : 'bg-canvas-50 text-ink-700 hover:bg-ink-100'
                }`}
              >
                Ṁ{c}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              id="card-table-stake"
              name="cardStake"
              type="number"
              min="1"
              max="5000"
              value={stake}
              onChange={(e) => setStake(Number(e.target.value) || 0)}
              className="w-24 rounded-lg border border-ink-200 bg-canvas-50 px-2.5 py-1.5 text-right font-mono text-xs font-bold text-ink-900"
            />
          </div>
        </div>

        {/* Play Picks Grid */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {(activeCatalog?.picks || []).map((p) => {
            const active = selectedPick === p.id
            return (
              <button
                key={p.id}
                disabled={loading}
                onClick={() => handlePlay(p.id)}
                className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition ${
                  active
                    ? 'border-primary-500 bg-primary-600/10 text-ink-900'
                    : 'border-ink-200 bg-canvas-50 text-ink-800 hover:border-primary-400'
                }`}
              >
                <span className="text-xs font-bold">{p.label}</span>
                <span className="rounded bg-yes-500/15 px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-yes-600">
                  {p.payout}x
                </span>
              </button>
            )
          })}
        </div>

        {result?.fairness && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-canvas-50 px-3 py-2 text-[11px] text-ink-500">
            <span className="inline-flex items-center gap-1 font-medium">
              <ShieldCheck className="h-3.5 w-3.5 text-yes-600" />
              Seed Hash: <code className="font-mono">{String(result.fairness.serverSeedHash).slice(0, 14)}...</code>
            </span>
            {result.streakBonus > 0 && (
              <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                <Sparkles className="h-3 w-3" />
                +Ṁ{result.streakBonus} Streak Bonus
              </span>
            )}
          </div>
        )}
      </div>

      {/* Recent Table History */}
      {history.length > 0 && (
        <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-500">
            Recent Rounds
          </h3>
          <div className="space-y-1.5 text-xs">
            {history.slice(0, 6).map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded bg-canvas-50 px-2.5 py-1.5">
                <span className="font-medium text-ink-800">
                  {r.display_name || 'Player'} • <span className="font-mono text-[11px]">{r.risk_mode || r.game_type}</span>
                </span>
                <span className={`font-mono font-bold ${r.payout > 0 ? 'text-yes-600' : 'text-ink-500'}`}>
                  {r.payout > 0 ? `+Ṁ${Math.round(r.payout)} (${r.multiplier}x)` : `-Ṁ${Math.round(r.stake)}`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
