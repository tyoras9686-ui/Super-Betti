import { useMemo, useState } from 'react'
import { X } from 'lucide-react'

function estimateCpmmShares(poolYes, poolNo, amount, outcome) {
  if (!amount || amount <= 0) return { shares: 0, newProb: 0.5 }
  const p = 0.5
  const k = poolYes ** p * poolNo ** (1 - p)
  const shares =
    outcome === 'YES'
      ? poolYes + amount - (k * (amount + poolNo) ** (p - 1)) ** (1 / p)
      : poolNo + amount - (k * (amount + poolYes) ** -p) ** (1 / (1 - p))
  const nextY = outcome === 'YES' ? poolYes - shares + amount : poolYes + amount
  const nextN = outcome === 'YES' ? poolNo + amount : poolNo - shares + amount
  const newProb = (p * nextN) / ((1 - p) * nextY + p * nextN)
  return { shares, newProb }
}

export function BetModal({ market, initialOutcome = 'YES', position, userBalance, onClose, onConfirmBet, onSell }) {
  const [outcome, setOutcome] = useState(initialOutcome)
  const [amount, setAmount] = useState(50)
  const [limitPct, setLimitPct] = useState('')
  const [busy, setBusy] = useState(false)

  const preview = useMemo(
    () => estimateCpmmShares(market.poolYes, market.poolNo, Number(amount), outcome),
    [market.poolYes, market.poolNo, amount, outcome]
  )

  const handleSubmit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await onConfirmBet({
        marketId: market.id,
        outcome,
        amount: Number(amount),
        limitProb: limitPct ? Number(limitPct) / 100 : undefined,
      })
      onClose()
    } finally {
      setBusy(false)
    }
  }

  const owned = outcome === 'YES' ? position?.yes_shares ?? 0 : position?.no_shares ?? 0

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-ink-200 bg-canvas-0 p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-semibold text-ink-900">{market.question}</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-ink-500 hover:bg-ink-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setOutcome('YES')}
              className={`rounded-xl border py-2.5 text-sm font-bold transition ${
                outcome === 'YES'
                  ? 'border-yes-500 bg-yes-500 text-white'
                  : 'border-ink-200 text-yes-600 hover:bg-yes-500/10'
              }`}
            >
              YES ({Math.round(market.prob * 100)}%)
            </button>
            <button
              type="button"
              onClick={() => setOutcome('NO')}
              className={`rounded-xl border py-2.5 text-sm font-bold transition ${
                outcome === 'NO'
                  ? 'border-no-500 bg-no-500 text-white'
                  : 'border-ink-200 text-no-600 hover:bg-no-500/10'
              }`}
            >
              NO ({100 - Math.round(market.prob * 100)}%)
            </button>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs text-ink-500">
              <span>Amount</span>
              <span>Balance: Ṁ{Math.floor(userBalance).toLocaleString('en-IN')}</span>
            </div>
            <input
              type="number"
              min="1"
              max="10000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-xl border border-ink-200 bg-canvas-50 px-3.5 py-2.5 text-base font-semibold text-ink-900 outline-none focus:border-primary-500"
            />
            <div className="mt-2 flex gap-2">
              {[25, 50, 100, 500].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAmount(val)}
                  className="flex-1 rounded-lg bg-ink-100 py-1 text-xs font-semibold text-ink-700 hover:bg-ink-200"
                >
                  Ṁ{val}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-ink-500">Limit Probability % (optional)</label>
            <input
              type="number"
              min="1"
              max="99"
              placeholder="Market order (instant)"
              value={limitPct}
              onChange={(e) => setLimitPct(e.target.value)}
              className="w-full rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900 outline-none focus:border-primary-500"
            />
          </div>

          <div className="space-y-1 rounded-xl bg-canvas-50 p-3 text-xs text-ink-600">
            <div className="flex justify-between">
              <span>Est. Payout if {outcome}</span>
              <strong className="font-mono text-ink-900">Ṁ{preview.shares.toFixed(1)}</strong>
            </div>
            <div className="flex justify-between">
              <span>New Probability</span>
              <strong className="font-mono text-ink-900">{Math.round(preview.newProb * 100)}%</strong>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className={`w-full rounded-xl py-3 text-sm font-bold text-white transition ${
              outcome === 'YES' ? 'bg-yes-600 hover:bg-yes-500' : 'bg-no-600 hover:bg-no-500'
            }`}
          >
            {busy ? 'Placing...' : `Buy ${outcome} for Ṁ${amount}`}
          </button>

          {owned > 0.1 && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  await onSell(market.id, outcome)
                  onClose()
                } finally {
                  setBusy(false)
                }
              }}
              className="w-full rounded-xl border border-ink-200 py-2 text-xs font-semibold text-ink-700 hover:bg-ink-100"
            >
              Sell {owned.toFixed(1)} {outcome} Shares
            </button>
          )}
        </form>
      </div>
    </div>
  )
}
