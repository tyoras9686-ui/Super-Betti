import {
  BookOpen,
  Disc,
  Download,
  Flame,
  Globe,
  Grid3X3,
  Home,
  Menu,
  Moon,
  Plane,
  PlusCircle,
  Shield,
  SlidersHorizontal,
  Spade,
  Sun,
  TrendingUp,
  Trophy,
  UserCircle2,
  Users,
} from 'lucide-react'
import { APK_DOWNLOAD_URL } from '../apiClient'
import { LANGUAGES, t } from '../i18n'

export function SuperBettiLogo({ className = 'h-8 w-8' }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <defs>
        <linearGradient id="sbShieldGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
      <path d="M32 4 L56 13 V31 C56 46 45 56 32 60 C19 56 8 46 8 31 V13 Z" fill="url(#sbShieldGrad)" />
      <path d="M35 14 L20 34 H31 L27 50 L44 29 H33 Z" fill="#14B8A6" stroke="#FFFFFF" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  )
}
export const ManifoldCraneLogo = SuperBettiLogo

const NAV_SECTIONS = [
  {
    title: 'Play',
    items: [
      { id: 'home', key: 'home', icon: Home },
      { id: 'cricket', key: 'cricket', icon: Flame, dot: 'bg-red-500' },
      { id: 'spin', key: 'spin', icon: Disc },
      { id: 'aviator', key: 'aviator', icon: Plane },
      { id: 'mines', key: 'mines', icon: Grid3X3 },
      { id: 'cards', key: 'cards', icon: Spade },
    ],
  },
  {
    title: 'Arena',
    items: [
      { id: 'sharemarket', key: 'sharemarket', icon: TrendingUp },
      { id: 'together', key: 'together', icon: Users },
      { id: 'leaderboard', key: 'leaderboard', icon: Trophy },
      { id: 'console', key: 'console', icon: SlidersHorizontal },
    ],
  },
]

export function Sidebar({
  activeTab,
  setActiveTab,
  user,
  lang,
  setLang,
  dark,
  toggleDark,
  onCreateMarket,
  onOpenAccount,
  onOpenGuides,
  onRefill,
}) {
  return (
    <aside className="sticky top-0 hidden h-screen flex-col justify-between overflow-y-auto sb-scroll px-2 py-4 lg:col-span-2 lg:flex">
      <div className="space-y-3">
        <button
          onClick={() => setActiveTab('home')}
          className="group flex w-full items-center gap-2.5 rounded-xl px-2 py-1 text-left transition hover:bg-primary-100/50"
        >
          <SuperBettiLogo className="h-9 w-9 shrink-0 drop-shadow-sm transition-transform duration-200 group-hover:scale-105" />
          <div className="min-w-0 leading-none">
            <div className="truncate text-[17px] font-black tracking-wide text-primary-600 dark:text-white">
              SUPER BETTI
            </div>
            <div className="mt-0.5 text-[10px] font-bold uppercase tracking-widest text-ink-500">
              Free Play Arena
            </div>
          </div>
        </button>

        {NAV_SECTIONS.map((section) => (
          <div key={section.title} className="space-y-0.5">
            <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-ink-400">
              {section.title}
            </div>
            {section.items.map((item) => {
              const Icon = item.icon
              const active = activeTab === item.id
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm transition-all duration-150 ${
                    active
                      ? 'bg-primary-600/12 font-bold text-primary-600 dark:bg-primary-500/20 dark:text-primary-700'
                      : 'font-medium text-ink-600 hover:bg-ink-100/80 hover:text-ink-900'
                  }`}
                >
                  {active && (
                    <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary-600" />
                  )}
                  <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-primary-600' : ''}`} />
                  <span className="truncate flex-1 text-left">{t(lang, item.key)}</span>
                  {item.dot && (
                    <span className={`h-2 w-2 shrink-0 animate-pulse rounded-full ${item.dot}`} />
                  )}
                </button>
              )
            })}
          </div>
        ))}

        {user?.role === 'admin' && (
          <button
            onClick={() => setActiveTab('admin')}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-bold transition ${
              activeTab === 'admin'
                ? 'bg-primary-600 text-white shadow-sm'
                : 'text-primary-600 hover:bg-primary-100/70'
            }`}
          >
            <Shield className="h-[18px] w-[18px] shrink-0" />
            <span className="truncate">{t(lang, 'adminDashboard')}</span>
          </button>
        )}

        <div className="space-y-0.5 border-t border-ink-200/70 pt-2">
          <button
            onClick={onOpenGuides}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-ink-600 transition hover:bg-ink-100/80 hover:text-ink-900"
          >
            <BookOpen className="h-[18px] w-[18px] shrink-0 text-primary-600" />
            <span className="truncate">{t(lang, 'guides')}</span>
          </button>

          <button
            onClick={toggleDark}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-ink-600 transition hover:bg-ink-100/80 hover:text-ink-900"
          >
            {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            <span>{dark ? 'Light Theme' : 'Dark Theme'}</span>
          </button>

          <div className="flex items-center gap-2.5 px-3 py-1.5 text-sm text-ink-600">
            <Globe className="h-4 w-4 shrink-0" />
            <select
              aria-label="Language"
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="w-full rounded bg-transparent text-xs font-bold text-ink-800 outline-none"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-canvas-0 text-ink-900">
                  {l.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          onClick={onCreateMarket}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-600 to-violet-600 px-3 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95 active:scale-[0.98]"
        >
          <PlusCircle className="h-4 w-4" />
          <span>{t(lang, 'createMarket')}</span>
        </button>

        <a
          href={APK_DOWNLOAD_URL}
          download="superbetti.apk"
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-ink-200 bg-canvas-0 px-3 py-2 text-xs font-bold text-ink-800 transition hover:border-yes-500 hover:text-yes-600"
        >
          <Download className="h-4 w-4 text-yes-600" />
          <span>{t(lang, 'downloadApk')}</span>
        </a>
      </div>

      {user && (
        <div
          onClick={onOpenAccount}
          className="sb-card mt-3 cursor-pointer rounded-2xl border border-ink-200/90 bg-canvas-0 p-3 transition hover:border-primary-500"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 truncate text-sm font-bold text-ink-900">
              <UserCircle2 className="h-5 w-5 shrink-0 text-primary-600" />
              <span className="truncate">{user.displayName}</span>
            </div>
          </div>
          <div className="mt-1.5 flex items-center justify-between">
            <span className="font-mono text-base font-extrabold tabular-nums text-yes-600">
              Ṁ {Math.floor(user.balance).toLocaleString('en-IN')}
            </span>
            {user.balance < 500 && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onRefill()
                }}
                className="rounded-lg bg-primary-600 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-primary-700"
              >
                {t(lang, 'refill')}
              </button>
            )}
          </div>
        </div>
      )}
    </aside>
  )
}

export function MobileBottomBar({ activeTab, setActiveTab, lang, menuOpen, onToggleMenu }) {
  const mobileItems = [
    { id: 'home', key: 'home', icon: Home },
    { id: 'cricket', key: 'cricket', icon: Flame },
    { id: 'spin', key: 'spin', icon: Disc },
    { id: 'aviator', key: 'aviator', icon: Plane },
  ]
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-30 flex border-t border-ink-200/80 bg-canvas-0/90 px-1.5 py-1.5 backdrop-blur-md shadow-[0_-4px_24px_-12px_rgba(15,23,42,0.2)] lg:hidden">
      {mobileItems.map((item) => {
        const Icon = item.icon
        const active = !menuOpen && activeTab === item.id
        return (
          <button
            key={item.id}
            onClick={() => {
              if (menuOpen) onToggleMenu(false)
              setActiveTab(item.id)
            }}
            className={`flex flex-1 flex-col items-center rounded-xl py-1 text-[10px] font-bold transition ${
              active ? 'bg-primary-600/12 text-primary-600' : 'text-ink-500 active:bg-ink-100/70'
            }`}
          >
            <Icon className="mb-0.5 h-5 w-5" />
            <span className="truncate max-w-[64px]">{t(lang, item.key)}</span>
          </button>
        )
      })}
      <button
        onClick={() => onToggleMenu(!menuOpen)}
        className={`flex flex-1 flex-col items-center rounded-xl py-1 text-[10px] font-bold transition ${
          menuOpen || ['mines', 'cards', 'sharemarket', 'together', 'leaderboard', 'admin', 'console'].includes(activeTab)
            ? 'bg-primary-600/12 text-primary-600'
            : 'text-ink-500 active:bg-ink-100/70'
        }`}
      >
        <Menu className="mb-0.5 h-5 w-5" />
        <span>More</span>
      </button>
    </nav>
  )
}
