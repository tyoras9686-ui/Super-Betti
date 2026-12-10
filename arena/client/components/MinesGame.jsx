import { useEffect, useState } from 'react'

export function MinesGame({ api, onUserUpdate, onToast }) {
  const [subView, setSubView] = useState('mines')
  const [stake, setStake] = useState(50)
  const [minesCount, setMinesCount] = useState(3)
  const [board, setBoard] = useState({ active: false, revealed: [], mines: [], mult: 1, nextProb: null, payout: 0 })
  const [questions, setQuestions] = useState([])
  const [calAnswers, setCalAnswers] = useState({})
  const [calInputs, setCalInputs] = useState({})

  useEffect(() => {
    api('/api/games/calibration/questions').then((d) => setQuestions(d.questions || [])).catch(() => {})
    api('/api/games/mines/state')
      .then((d) => {
        if (d.active) {
          setStake(d.active.stake)
          setMinesCount(d.active.minesCount)
          setBoard({
            active: true,
            revealed: d.active.revealed || [],
            mines: [],
            mult: d.active.currentMultiplier || 1,
            nextProb: d.active.nextTileProb,
            payout: Math.round(d.active.stake * (d.active.currentMultiplier || 1) * 100) / 100,
          })
        }
      })
      .catch(() => {})
  }, [])

  async function startMines() {
    const cleanStake = Number(stake)
    if (!Number.isFinite(cleanStake) || cleanStake < 1) {
      onToast('Enter a valid stake >= 1', true)
      return
    }
    try {
      const res = await api('/api/games/mines/start', {
        method: 'POST',
        body: { stake: cleanStake, minesCount: Number(minesCount) },
      })
      onUserUpdate(res.user)
      setBoard({ active: true, revealed: [], mines: [], mult: 1, nextProb: res.nextTileProb, payout: 0 })
    } catch (err) {
      onToast(err.message, true)
    }
  }

  async function clickTile(tile) {
    try {
      const res = await api('/api/games/mines/reveal', { method: 'POST', body: { tile } })
      if (res.status === 'BUSTED') {
        onUserUpdate(res.user)
        setBoard({ active: false, revealed: res.revealed, mines: res.mines, mult: 0, nextProb: 0, payout: 0 })
      } else if (res.status === 'CASHED') {
        onUserUpdate(res.user)
        setBoard({ active: false, revealed: res.revealed, mines: res.mines, mult: res.multiplier, nextProb: 0, payout: res.payout })
        onToast(`Board cleared! +Ṁ${res.payout}`)
      } else {
        setBoard((b) => ({
          ...b,
          revealed: res.revealed,
          mult: res.currentMultiplier,
          nextProb: res.nextTileProb,
          payout: res.potentialPayout,
        }))
      }
    } catch (err) {
      onToast(err.message, true)
    }
  }

  async function cashoutMines() {
    try {
      const res = await api('/api/games/mines/cashout', { method: 'POST' })
      onUserUpdate(res.user)
      setBoard({ active: false, revealed: res.revealed, mines: res.mines, mult: res.multiplier, nextProb: 0, payout: res.payout })
      onToast(`Cashed out at ${res.multiplier}x (+Ṁ${res.payout})`)
    } catch (err) {
      onToast(err.message, true)
    }
  }

  async function submitCal(qId) {
    const pct = Number(calInputs[qId] ?? 65)
    try {
      const res = await api('/api/games/calibration/answer', {
        method: 'POST',
        body: { questionId: qId, prob: pct / 100 },
      })
      onUserUpdate(res.user)
      setCalAnswers((prev) => ({ ...prev, [qId]: res }))
    } catch (err) {
      onToast(err.message, true)
    }
  }

  return (
    <div className="space-y-3">
      {/* Sub-mode tabs so Mines grid is spacious on every phone */}
      <div className="flex gap-1.5 rounded-xl bg-canvas-0 p-1 border border-ink-200">
        {[
          ['mines', '💎 Mines Vault'],
          ['quiz', '🧠 Mind Quiz'],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setSubView(id)}
            className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
              subView === id ? 'bg-primary-600 text-white' : 'text-ink-600 hover:text-ink-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subView === 'mines' ? (
        <div className="grid gap-3 md:grid-cols-12">
          {/* 5x5 Dark Vault Grid */}
          <div className="md:col-span-7 rounded-2xl border border-slate-800 bg-[#0b1120] p-4 sm:p-5 text-white">
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-300">
                {25 - minesCount} Gems • {minesCount} Mines
              </span>
              {board.active ? (
                <span className="rounded-full bg-teal-500/20 px-2.5 py-0.5 font-mono font-bold text-teal-400">
                  {board.mult}x • Safe {(board.nextProb * 100).toFixed(0)}%
                </span>
              ) : (
                <span className="font-mono text-slate-400">
                  {board.payout > 0 ? `Won Ṁ${board.payout}` : 'Tap Bet to start'}
                </span>
              )}
            </div>

            <div className="mx-auto grid max-w-[340px] grid-cols-5 gap-2">
              {Array.from({ length: 25 }, (_, i) => {
                const rev = board.revealed.includes(i)
                const mine = board.mines.includes(i)
                return (
                  <button
                    key={i}
                    disabled={!board.active || rev}
                    onClick={() => clickTile(i)}
                    className={`aspect-square rounded-xl border-b-4 text-lg sm:text-xl font-bold transition active:translate-y-0.5 ${
                      mine
                        ? 'border-rose-700 bg-rose-500/25 text-rose-400'
                        : rev
                        ? 'border-teal-600 bg-teal-500/25 text-teal-300'
                        : 'border-slate-950 bg-slate-800 hover:bg-slate-700'
                    }`}
                  >
                    {mine ? '💣' : rev ? '💎' : ''}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Controls Panel */}
          <div className="md:col-span-5 flex flex-col justify-between gap-3 rounded-2xl border border-ink-200 bg-canvas-0 p-4">
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-500">Bet Amount (Ṁ)</label>
                <input
                  type="number"
                  min="1"
                  disabled={board.active}
                  value={stake}
                  onChange={(e) => setStake(e.target.value)}
                  className="w-full rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2.5 font-mono text-base font-bold text-ink-900"
                />
                <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                  {[25, 50, 100, 500].map((v) => (
                    <button
                      key={v}
                      type="button"
                      disabled={board.active}
                      onClick={() => setStake(v)}
                      className="rounded-lg bg-ink-100 py-1.5 font-mono text-xs font-bold text-ink-700 hover:bg-ink-200"
                    >
                      Ṁ{v}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs font-semibold text-ink-500">
                  <span>Mines Count</span>
                  <span className="font-mono text-ink-800">{minesCount} Mines</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 3, 5, 10].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      disabled={board.active}
                      onClick={() => setMinesCount(cnt)}
                      className={`rounded-lg py-2 font-mono text-xs font-bold transition ${
                        Number(minesCount) === cnt
                          ? 'bg-primary-600 text-white'
                          : 'bg-ink-100 text-ink-700 hover:bg-ink-200'
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {board.active ? (
              <button
                disabled={board.revealed.length === 0}
                onClick={cashoutMines}
                className="w-full rounded-xl bg-amber-500 py-3.5 text-sm font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-45"
              >
                {board.revealed.length === 0
                  ? 'PICK A TILE TO WIN'
                  : `CASH OUT Ṁ${board.payout}`}
              </button>
            ) : (
              <button
                onClick={startMines}
                className="w-full rounded-xl bg-yes-600 py-3.5 text-sm font-extrabold text-white hover:bg-yes-500"
              >
                BET Ṁ{stake} &amp; START
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-ink-200 bg-canvas-0 p-4">
          <h3 className="mb-3 text-sm font-bold text-ink-900">Calibration Quiz (Earn Coins via Accuracy)</h3>
          <div className="space-y-2.5">
            {questions.map((q) => {
              const ans = calAnswers[q.id]
              return (
                <div key={q.id} className="rounded-xl border border-ink-100 bg-canvas-50 p-3 text-xs">
                  <div className="font-semibold text-ink-900">{q.prompt}</div>
                  {!ans ? (
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="number"
                        min="1"
                        max="99"
                        value={calInputs[q.id] ?? 65}
                        onChange={(e) => setCalInputs((p) => ({ ...p, [q.id]: e.target.value }))}
                        className="w-20 rounded-lg border border-ink-200 bg-canvas-0 px-2.5 py-1.5 font-mono text-ink-900"
                      />
                      <span className="text-ink-500">%</span>
                      <button
                        onClick={() => submitCal(q.id)}
                        className="rounded-lg bg-primary-600 px-3 py-1.5 font-semibold text-white hover:bg-primary-700"
                      >
                        Predict
                      </button>
                    </div>
                  ) : (
                    <div className="mt-1.5 text-yes-600">
                      <strong>{ans.actualOutcome ? 'YES' : 'NO'}</strong> • Brier {ans.brierScore} • +Ṁ{ans.rewardCC}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
