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

const NAV_ITEMS = [
  { id: 'home', key: 'home', icon: Home },
  { id: 'cricket', key: 'cricket', icon: Flame },
  { id: 'sharemarket', key: 'sharemarket', icon: TrendingUp },
  { id: 'spin', key: 'spin', icon: Disc },
  { id: 'aviator', key: 'aviator', icon: Plane },
  { id: 'mines', key: 'mines', icon: Grid3X3 },
  { id: 'cards', key: 'cards', icon: Spade },
  { id: 'together', key: 'together', icon: Users },
  { id: 'leaderboard', key: 'leaderboard', icon: Trophy },
  { id: 'console', key: 'console', icon: SlidersHorizontal },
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
    <aside className="sticky top-0 hidden h-screen flex-col justify-between px-2 py-4 lg:col-span-2 lg:flex">
      <div className="space-y-1">
        <button
          onClick={() => setActiveTab('home')}
          className="group mb-4 flex w-full items-center gap-2 px-2 text-left"
        >
          <SuperBettiLogo className="h-9 w-9 shrink-0 transition-transform group-hover:scale-105" />
          <span className="text-xl font-bold tracking-wider text-primary-600 dark:text-white">
            SUPER BETTI
          </span>
        </button>

        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                active
                  ? 'bg-ink-200 text-ink-900 font-semibold'
                  : 'text-ink-600 hover:bg-primary-100/70 hover:text-ink-900'
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="truncate">{t(lang, item.key)}</span>
            </button>
          )
        })}

        {user?.role === 'admin' && (
          <button
            onClick={() => setActiveTab('admin')}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition ${
              activeTab === 'admin'
                ? 'bg-primary-600 text-white'
                : 'text-primary-600 hover:bg-primary-100/70'
            }`}
          >
            <Shield className="h-5 w-5 shrink-0" />
            <span className="truncate">{t(lang, 'adminDashboard')}</span>
          </button>
        )}

        <div className="flex items-center gap-2 px-3 py-1.5 text-sm text-ink-600">
          <Globe className="h-4 w-4 shrink-0" />
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            className="w-full rounded bg-transparent text-xs font-semibold text-ink-800 outline-none"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} className="bg-canvas-0 text-ink-900">
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={onOpenGuides}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-ink-600 transition hover:bg-primary-100/70 hover:text-ink-900"
        >
          <BookOpen className="h-5 w-5 shrink-0 text-primary-600" />
          <span className="truncate">{t(lang, 'guides')}</span>
        </button>

        <button
          onClick={toggleDark}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-ink-600 transition hover:bg-primary-100/70 hover:text-ink-900"
        >
          {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          <span>{dark ? 'Light Theme' : 'Dark Theme'}</span>
        </button>

        <button
          onClick={onCreateMarket}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-primary-600 px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-700"
        >
          <PlusCircle className="h-4 w-4" />
          <span>{t(lang, 'createMarket')}</span>
        </button>

        <a
          href={APK_DOWNLOAD_URL}
          download="superbetti.apk"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-ink-200 bg-canvas-0 px-3 py-2 text-xs font-semibold text-ink-800 transition hover:border-primary-500 hover:text-primary-600"
        >
          <Download className="h-4 w-4 text-yes-600" />
          <span>{t(lang, 'downloadApk')}</span>
        </a>
      </div>

      {user && (
        <div
          onClick={onOpenAccount}
          className="cursor-pointer rounded-xl border border-ink-200 bg-canvas-0 p-3 shadow-xs transition hover:border-primary-500"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 truncate text-sm font-semibold text-ink-900">
              <UserCircle2 className="h-4 w-4 shrink-0 text-primary-600" />
              <span className="truncate">{user.displayName}</span>
            </div>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-base font-bold text-yes-600">
              Ṁ {Math.floor(user.balance).toLocaleString('en-IN')}
            </span>
            {user.balance < 500 && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onRefill()
                }}
                className="rounded bg-primary-600 px-2 py-0.5 text-xs font-semibold text-white hover:bg-primary-700"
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
    <nav className="fixed bottom-0 left-0 right-0 z-30 flex border-t border-ink-200 bg-canvas-0/95 px-1 py-1.5 backdrop-blur-sm lg:hidden">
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
            className={`flex flex-1 flex-col items-center py-0.5 text-[11px] font-semibold ${
              active ? 'text-primary-600' : 'text-ink-500'
            }`}
          >
            <Icon className="mb-0.5 h-5 w-5" />
            <span className="truncate max-w-[64px]">{t(lang, item.key)}</span>
          </button>
        )
      })}
      <button
        onClick={() => onToggleMenu(!menuOpen)}
        className={`flex flex-1 flex-col items-center py-0.5 text-[11px] font-semibold ${
          menuOpen || ['mines', 'cards', 'sharemarket', 'together', 'leaderboard', 'admin', 'console'].includes(activeTab)
            ? 'text-primary-600'
            : 'text-ink-500'
        }`}
      >
        <Menu className="mb-0.5 h-5 w-5" />
        <span>More</span>
      </button>
    </nav>
  )
}
