import { useEffect, useState } from 'react'

export function MinesGame({ api, onUserUpdate, onToast }) {
  const [stake, setStake] = useState(50)
  const [minesCount, setMinesCount] = useState(3)
  const [board, setBoard] = useState({ active: false, revealed: [], mines: [], mult: 1, nextProb: null, payout: 0 })
  const [questions, setQuestions] = useState([])
  const [calAnswers, setCalAnswers] = useState({})
  const [calInputs, setCalInputs] = useState({})

  useEffect(() => {
    api('/api/games/calibration/questions').then((d) => setQuestions(d.questions || []))
  }, [])

  async function startMines() {
    try {
      const res = await api('/api/games/mines/start', {
        method: 'POST',
        body: { stake: Number(stake), minesCount: Number(minesCount) },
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
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-semibold text-ink-900">💣 Mines</h3>
          {board.active && (
            <span className="font-mono text-xs font-bold text-yes-600">
              {board.mult}x • Safe {(board.nextProb * 100).toFixed(0)}%
            </span>
          )}
        </div>

        <div className="mb-3 grid grid-cols-2 gap-2">
          <input
            type="number"
            min="1"
            value={stake}
            onChange={(e) => setStake(e.target.value)}
            className="rounded-lg border border-ink-200 bg-canvas-50 px-3 py-1.5 text-sm font-semibold text-ink-900"
          />
          <input
            type="number"
            min="1"
            max="20"
            value={minesCount}
            onChange={(e) => setMinesCount(e.target.value)}
            className="rounded-lg border border-ink-200 bg-canvas-50 px-3 py-1.5 text-sm font-semibold text-ink-900"
          />
        </div>

        <div className="mb-3 flex gap-2">
          <button
            onClick={startMines}
            className="flex-1 rounded-lg bg-primary-600 py-2 text-xs font-bold text-white hover:bg-primary-700"
          >
            New Board
          </button>
          <button
            disabled={!board.active || board.revealed.length === 0}
            onClick={cashoutMines}
            className="flex-1 rounded-lg bg-amber-500 py-2 text-xs font-bold text-slate-950 disabled:opacity-45"
          >
            Cash Out {board.payout ? `Ṁ${board.payout}` : ''}
          </button>
        </div>

        <div className="mx-auto grid max-w-[300px] grid-cols-5 gap-2">
          {Array.from({ length: 25 }, (_, i) => {
            const rev = board.revealed.includes(i)
            const mine = board.mines.includes(i)
            return (
              <button
                key={i}
                disabled={!board.active || rev}
                onClick={() => clickTile(i)}
                className={`aspect-square rounded-lg border text-base font-bold transition ${
                  mine
                    ? 'border-no-500 bg-no-500/20'
                    : rev
                    ? 'border-yes-500 bg-yes-500/20'
                    : 'border-ink-200 bg-canvas-50 hover:border-primary-500'
                }`}
              >
                {mine ? '💣' : rev ? '💎' : ''}
              </button>
            )
          })}
        </div>
      </div>

      <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4">
        <h3 className="mb-3 text-base font-semibold text-ink-900">🧠 Mind Calibration</h3>
        <div className="max-h-[420px] space-y-2.5 overflow-y-auto">
          {questions.map((q) => {
            const ans = calAnswers[q.id]
            return (
              <div key={q.id} className="rounded-lg border border-ink-100 bg-canvas-50 p-3 text-xs">
                <div className="font-semibold text-ink-900">{q.prompt}</div>
                {!ans ? (
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      max="99"
                      value={calInputs[q.id] ?? 65}
                      onChange={(e) => setCalInputs((p) => ({ ...p, [q.id]: e.target.value }))}
                      className="w-20 rounded border border-ink-200 bg-canvas-0 px-2 py-1 font-mono text-ink-900"
                    />
                    <span className="text-ink-500">%</span>
                    <button
                      onClick={() => submitCal(q.id)}
                      className="rounded bg-primary-600 px-3 py-1 font-semibold text-white hover:bg-primary-700"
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
    </div>
  )
}
