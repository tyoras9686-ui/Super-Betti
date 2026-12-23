import { useState } from 'react'
import { CheckCircle2, ChevronLeft, ChevronRight, Lightbulb, Sparkles, X } from 'lucide-react'
import { FIRST_USER_STEPS } from '../gameGuides'

export function FirstUserTutorial({ open, onClose, onOpenGuides }) {
  const [stepIdx, setStepIdx] = useState(0)

  if (!open) return null

  const step = FIRST_USER_STEPS[stepIdx]
  const isFirst = stepIdx === 0
  const isLast = stepIdx === FIRST_USER_STEPS.length - 1

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-ink-200 bg-canvas-0 p-5 shadow-2xl space-y-4">
        {/* Progress & Skip */}
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 rounded-full bg-primary-600/15 px-2.5 py-1 text-[11px] font-bold text-primary-600">
            <Sparkles className="h-3.5 w-3.5" />
            {step.badge}
          </span>
          <button
            type="button"
            onClick={() => {
              setStepIdx(0)
              onClose()
            }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-ink-500 hover:text-ink-900"
          >
            Skip <X className="h-4 w-4" />
          </button>
        </div>

        {/* Dots */}
        <div className="flex gap-1.5">
          {FIRST_USER_STEPS.map((s, i) => (
            <div
              key={s.id}
              className={`h-1.5 flex-1 rounded-full transition ${
                i <= stepIdx ? 'bg-primary-600' : 'bg-ink-100'
              }`}
            />
          ))}
        </div>

        {/* Content */}
        <div className="space-y-1">
          <h2 className="text-xl font-extrabold text-ink-900">{step.title}</h2>
          <p className="text-xs font-medium text-ink-500">{step.subtitle}</p>
        </div>

        <ul className="space-y-2">
          {step.bullets.map((b, i) => (
            <li key={i} className="flex items-start gap-2 rounded-xl bg-canvas-50 p-2.5 text-xs sm:text-sm text-ink-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-yes-600" />
              <span>{b}</span>
            </li>
          ))}
        </ul>

        <div className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 p-2.5 text-xs text-ink-800">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <span>{step.tip}</span>
        </div>

        {/* Footer Controls */}
        <div className="flex items-center justify-between gap-2 pt-1">
          {!isFirst ? (
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-ink-200 px-3 py-2 text-xs font-bold text-ink-700 hover:bg-ink-100"
            >
              <ChevronLeft className="h-4 w-4" /> Back
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setStepIdx(0)
                onClose()
                onOpenGuides?.()
              }}
              className="text-xs font-bold text-primary-600 hover:underline"
            >
              Browse All Guides
            </button>
          )}

          {isLast ? (
            <button
              type="button"
              onClick={() => {
                setStepIdx(0)
                onClose()
              }}
              className="rounded-xl bg-yes-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-yes-500"
            >
              Start Playing
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.min(FIRST_USER_STEPS.length - 1, i + 1))}
              className="inline-flex items-center gap-1 rounded-xl bg-primary-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-primary-700"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
