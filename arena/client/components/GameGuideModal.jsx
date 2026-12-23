import { useEffect, useState } from 'react'
import { BookOpen, Lightbulb, PlayCircle, X } from 'lucide-react'
import { GAME_GUIDES } from '../gameGuides'

export function GameGuideModal({ open, initialGuideId = 'cricket_ball', onClose, onReplayTutorial }) {
  const [selectedId, setSelectedId] = useState(initialGuideId)

  useEffect(() => {
    if (open && initialGuideId) {
      setSelectedId(initialGuideId)
    }
  }, [open, initialGuideId])

  if (!open) return null

  const guide = GAME_GUIDES.find((g) => g.id === selectedId) || GAME_GUIDES[0]

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-t-2xl sm:rounded-2xl border border-ink-200 bg-canvas-0 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary-600" />
            <div>
              <h2 className="text-base font-bold text-ink-900">Game Guides &amp; Rules</h2>
              <p className="text-[11px] text-ink-500">Quick rules, odds &amp; strategy for every game</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onReplayTutorial && (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onReplayTutorial()
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-primary-600/10 px-2.5 py-1.5 text-xs font-bold text-primary-600 hover:bg-primary-600/20"
              >
                <PlayCircle className="h-3.5 w-3.5" />
                Tutorial
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close guides"
              className="rounded-lg p-1.5 text-ink-500 hover:bg-ink-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Game Picker Pills */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-ink-100 px-4 py-2.5">
          {GAME_GUIDES.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setSelectedId(g.id)}
              className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                g.id === guide.id
                  ? 'bg-primary-600 text-white'
                  : 'bg-canvas-50 text-ink-700 hover:bg-ink-100'
              }`}
            >
              {g.icon} {g.name.split('&')[0].trim()}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div>
            <h3 className="text-lg font-extrabold text-ink-900">
              {guide.icon} {guide.name}
            </h3>
            <p className="text-xs font-medium text-ink-500">{guide.tagline}</p>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-ink-500">How to Play</div>
            <ul className="space-y-1.5 text-sm text-ink-800">
              {guide.howToPlay.map((step, i) => (
                <li key={i} className="flex items-start gap-2 rounded-lg bg-canvas-50 px-3 py-2 text-xs sm:text-sm">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary-600/15 font-mono text-[11px] font-bold text-primary-600">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-500">
              Key Odds &amp; Multipliers
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {guide.payouts.map(([label, val], i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-lg border border-ink-100 bg-canvas-50 px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-ink-700">{label}</span>
                  <span className="font-mono font-bold text-yes-600">{val}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-ink-800">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <div>
              <span className="font-bold text-amber-600">Pro Tip: </span>
              {guide.tip}
            </div>
          </div>

          <p className="text-[11px] text-ink-400">
            Super Betti uses virtual Curiosity Coins (Ṁ) for entertainment &amp; probability learning only — no real money.
          </p>
        </div>
      </div>
    </div>
  )
}
