import {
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
  Sun,
  TrendingUp,
  Trophy,
  UserCircle2,
  Users,
} from 'lucide-react'
import { APK_DOWNLOAD_URL } from '../apiClient'
import { LANGUAGES, t } from '../i18n'

export function ManifoldCraneLogo({ className = 'h-8 w-8' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      strokeWidth="0.9"
      stroke="currentColor"
      className={className}
    >
      <path
        d="M5.24854 17.0952L18.7175 6.80301L14.3444 20M5.24854 17.0952L9.79649 18.5476M5.24854 17.0952L4.27398 6.52755M14.3444 20L9.79649 18.5476M14.3444 20L22 12.638L16.3935 13.8147M9.79649 18.5476L12.3953 15.0668M4.27398 6.52755L10.0714 13.389M4.27398 6.52755L2 9.0818L4.47389 8.85643M12.9451 11.1603L10.971 5L8.65369 11.6611"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

const NAV_ITEMS = [
  { id: 'home', key: 'home', icon: Home },
  { id: 'cricket', key: 'cricket', icon: Flame },
  { id: 'sharemarket', key: 'sharemarket', icon: TrendingUp },
  { id: 'spin', key: 'spin', icon: Disc },
  { id: 'aviator', key: 'aviator', icon: Plane },
  { id: 'mines', key: 'mines', icon: Grid3X3 },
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
  onRefill,
}) {
  return (
    <aside className="sticky top-0 hidden h-screen flex-col justify-between px-2 py-4 lg:col-span-2 lg:flex">
      <div className="space-y-1">
        <button
          onClick={() => setActiveTab('home')}
          className="group mb-4 flex w-full items-center gap-2 px-2 text-left"
        >
          <ManifoldCraneLogo className="h-9 w-9 shrink-0 stroke-primary-600 transition-transform group-hover:rotate-12 dark:stroke-white" />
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
          menuOpen || ['mines', 'sharemarket', 'together', 'leaderboard', 'admin', 'console'].includes(activeTab)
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
