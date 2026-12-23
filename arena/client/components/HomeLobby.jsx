import { Disc, Flame, Grid3X3, Plane, Play, Plus, ShieldCheck, Spade, Sparkles, TrendingUp, Users } from 'lucide-react'

const GAME_TILES = [
  {
    id: 'cricket',
    title: 'Cricket Live',
    subtitle: 'Per-Ball & Over Odds',
    badge: 'LIVE',
    badgeCls: 'bg-red-500 text-white',
    gradient: 'from-emerald-500 to-teal-600',
    icon: Flame,
  },
  {
    id: 'spin',
    title: 'Spin & Win',
    subtitle: 'Up to 15x • 3 Modes',
    badge: 'HOT',
    badgeCls: 'bg-amber-400 text-slate-950',
    gradient: 'from-violet-500 to-indigo-600',
    icon: Disc,
  },
  {
    id: 'aviator',
    title: 'Aviator',
    subtitle: 'Crash • Dual Slots',
    badge: 'FAST',
    badgeCls: 'bg-sky-400 text-slate-950',
    gradient: 'from-sky-500 to-blue-600',
    icon: Plane,
  },
  {
    id: 'mines',
    title: 'Mines & Mind',
    subtitle: '5×5 Grid • Quiz',
    badge: 'SKILL',
    badgeCls: 'bg-teal-300 text-slate-950',
    gradient: 'from-cyan-500 to-emerald-600',
    icon: Grid3X3,
  },
  {
    id: 'cards',
    title: 'Card Tables',
    subtitle: 'Teenpatti • Andar Bahar',
    badge: 'NEW',
    badgeCls: 'bg-pink-400 text-slate-950',
    gradient: 'from-rose-500 to-orange-500',
    icon: Spade,
  },
  {
    id: 'together',
    title: 'Play Rooms',
    subtitle: 'SB-IPL1 • With Friends',
    badge: 'SOCIAL',
    badgeCls: 'bg-indigo-200 text-indigo-950',
    gradient: 'from-indigo-500 to-purple-600',
    icon: Users,
  },
]

export function HomeLobby({
  user,
  liveMatchCount,
  openMarketCount,
  onSelectTab,
  onOpenAccount,
  onOpenGuides,
  onOpenTutorial,
  onRefill,
  onSpawnMatch,
}) {
  const balance = user ? Math.floor(user.balance) : 0
  const vault = Number(user?.cashbackVault || 0)

  return (
    <section className="space-y-4">
      {/* Compact Premium Hero Card */}
      <div className="sb-hero-bg relative overflow-hidden rounded-2xl p-4 sm:p-5 text-white shadow-lg">
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2 max-w-md">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 backdrop-blur-sm">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />
                {liveMatchCount} Live {liveMatchCount === 1 ? 'Match' : 'Matches'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 backdrop-blur-sm">
                <ShieldCheck className="h-3 w-3 text-teal-300" />
                Free-to-Play • Ṁ Coins
              </span>
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight leading-tight sm:text-[26px]">
              Predict, Spin &amp; Play Live.
            </h1>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => onSelectTab('cricket')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-indigo-950 shadow-sm transition hover:bg-indigo-50 active:scale-[0.98]"
              >
                <Play className="h-3.5 w-3.5 fill-indigo-950" />
                Play Cricket Live
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('spin')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-sm transition hover:bg-white/25 active:scale-[0.98]"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                Spin &amp; Win
              </button>
              <button
                type="button"
                onClick={onOpenTutorial}
                className="rounded-xl px-2.5 py-2 text-xs font-semibold text-indigo-100 underline-offset-4 hover:text-white hover:underline"
              >
                Tutorial
              </button>
            </div>
          </div>

          {/* Sleek Wallet / Quick Status Tile */}
          <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 rounded-xl border border-white/15 bg-black/20 p-3 backdrop-blur-md min-w-[180px]">
            <div className="text-left sm:text-right">
              <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-200">
                Your Balance
              </div>
              <div className="font-mono text-2xl font-extrabold tabular-nums text-white leading-tight">
                Ṁ {balance.toLocaleString('en-IN')}
              </div>
              {vault >= 1 && (
                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="mt-0.5 text-[11px] font-bold text-teal-300 hover:text-teal-200 hover:underline"
                >
                  Vault: +Ṁ{Math.floor(vault)} ready
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {user && user.balance < 500 && (
                <button
                  type="button"
                  onClick={onRefill}
                  className="inline-flex items-center gap-1 rounded-lg bg-teal-400 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 transition hover:bg-teal-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Refill
                </button>
              )}
              <button
                type="button"
                onClick={onSpawnMatch}
                className="rounded-lg border border-white/25 bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-white/20"
              >
                + Live Match
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 6-Game Instant Launcher Grid */}
      <div>
        <div className="mb-2 flex items-center justify-between px-0.5">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink-500">
            Jump Into Any Game
          </h2>
          <button
            type="button"
            onClick={onOpenGuides}
            className="text-xs font-bold text-primary-600 hover:underline"
          >
            All Rules &amp; Odds →
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {GAME_TILES.map((tile) => {
            const Icon = tile.icon
            return (
              <button
                key={tile.id}
                type="button"
                onClick={() => onSelectTab(tile.id)}
                className="sb-card group relative flex items-center gap-3 overflow-hidden rounded-xl border border-ink-200/80 bg-canvas-0 p-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-400/70 hover:shadow-md active:translate-y-0"
              >
                <div
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${tile.gradient} text-white shadow-sm transition-transform duration-200 group-hover:scale-105`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-ink-900 group-hover:text-primary-600">
                      {tile.title}
                    </span>
                  </div>
                  <div className="truncate text-[11px] font-medium text-ink-500">
                    {tile.subtitle}
                  </div>
                </div>
                <span
                  className={`absolute right-2 top-2 rounded px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide ${tile.badgeCls}`}
                >
                  {tile.badge}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Share Market / Mind Quick Banner */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-ink-200/80 bg-canvas-0/80 px-3.5 py-2 text-xs text-ink-600">
        <div className="flex items-center gap-2 min-w-0">
          <TrendingUp className="h-4 w-4 shrink-0 text-primary-600" />
          <span className="truncate font-semibold text-ink-800">
            {openMarketCount} Open Prediction Markets
          </span>
        </div>
        <button
          type="button"
          onClick={() => onSelectTab('sharemarket')}
          className="shrink-0 rounded-lg bg-primary-600/10 px-2.5 py-1 text-[11px] font-bold text-primary-600 hover:bg-primary-600/20"
        >
          Share Market
        </button>
      </div>
    </section>
  )
}
