import { useEffect, useRef, useState } from 'react'
import { BookOpen, Download, Grid3X3, HelpCircle, Moon, PlusCircle, Search, Shield, SlidersHorizontal, Spade, Sun, TrendingUp, Trophy, UserCircle2, Users, X } from 'lucide-react'
import { APK_DOWNLOAD_URL, callApi, subscribeLiveUpdates } from './apiClient'
import { AccountModal } from './components/AccountModal'
import { AdminDashboard } from './components/AdminDashboard'
import { AviatorGame } from './components/AviatorGame'
import { BetModal } from './components/BetModal'
import { CardTablesGame } from './components/CardTablesGame'
import { FeedContractCard } from './components/FeedContractCard'
import { FirstUserTutorial } from './components/FirstUserTutorial'
import { GameGuideModal } from './components/GameGuideModal'
import { HomeLobby } from './components/HomeLobby'
import { MinesGame } from './components/MinesGame'
import { PlayTogetherPanel } from './components/PlayTogetherPanel'
import { ManifoldCraneLogo, MobileBottomBar, Sidebar } from './components/Sidebar'
import { SpinWheelGame } from './components/SpinWheelGame'
import { SportsMatchCard } from './components/SportsMatchCard'
import { getGuideIdForTab } from './gameGuides'
import { LANGUAGES, t } from './i18n'

export function App() {
  const isAdminUrl =
    typeof window !== 'undefined' &&
    (window.location.pathname.startsWith('/admin') || window.location.hash === '#admin')
  const [activeTab, setActiveTab] = useState(isAdminUrl ? 'admin' : 'home')
  const [dark, setDark] = useState(false)
  const [lang, setLang] = useState(() => localStorage.getItem('sb_lang') || 'en')
  const [sessionToken, setSessionToken] = useState(() => localStorage.getItem('sb_token') || '')
  const [userId, setUserId] = useState('player-you')
  const authRef = useRef({ sessionToken, userId })
  authRef.current = { sessionToken, userId }
  const [user, setUser] = useState(null)
  const [users, setUsers] = useState([])
  const [positions, setPositions] = useState([])
  const [matches, setMatches] = useState([])
  const [microBets, setMicroBets] = useState([])
  const [markets, setMarkets] = useState([])
  const [aviatorState, setAviatorState] = useState(null)
  const [recentCrashes, setRecentCrashes] = useState([])
  const [overview, setOverview] = useState(null)
  const [betModal, setBetModal] = useState(null)
  const [accountOpen, setAccountOpen] = useState(isAdminUrl && !localStorage.getItem('sb_token'))
  const [createOpen, setCreateOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [marketSearch, setMarketSearch] = useState('')
  const [homeCategory, setHomeCategory] = useState('all')
  const [guideOpen, setGuideOpen] = useState(false)
  const [guideInitialId, setGuideInitialId] = useState('cricket_ball')
  const [tutorialOpen, setTutorialOpen] = useState(() => {
    if (typeof window === 'undefined' || isAdminUrl) return false
    try {
      return !localStorage.getItem('sb_onboarding_done_v1')
    } catch {
      return false
    }
  })
  const [newMkt, setNewMkt] = useState({ category: 'cricket', question: '', description: '', prob: 50 })
  const [toastMsg, setToastMsg] = useState(null)

  function openGuide(id) {
    setGuideInitialId(id || getGuideIdForTab(activeTab))
    setGuideOpen(true)
  }

  function closeTutorial() {
    try {
      localStorage.setItem('sb_onboarding_done_v1', '1')
    } catch {
      // ignore storage errors
    }
    setTutorialOpen(false)
  }

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  function handleChangeLang(nextLang) {
    setLang(nextLang)
    localStorage.setItem('sb_lang', nextLang)
  }

  function toast(text, isError = false) {
    setToastMsg({ text, isError })
    clearTimeout(toast._t)
    toast._t = setTimeout(() => setToastMsg(null), 2800)
  }

  async function api(path, opts = {}) {
    return callApi(path, opts, authRef.current)
  }

  async function refreshData() {
    let meRes
    try {
      meRes = await api('/api/me')
    } catch (err) {
      if (sessionToken) {
        localStorage.removeItem('sb_token')
        setSessionToken('')
        meRes = await callApi('/api/me', {}, { sessionToken: '', userId: 'player-you' })
      } else {
        throw err
      }
    }
    const [usersRes, mktRes, matchRes, avRes, ovRes, mbRes] = await Promise.all([
      api('/api/users'),
      api('/api/markets'),
      api('/api/cricket/matches'),
      api('/api/games/aviator/state'),
      api('/api/strategist/overview'),
      api('/api/cricket/micro-bets').catch(() => ({ bets: [] })),
    ])
    setUser(meRes.user)
    if (meRes.user?.preferredLang && !localStorage.getItem('sb_lang')) {
      setLang(meRes.user.preferredLang)
    }
    setPositions(meRes.positions || [])
    setUsers(usersRes.users || [])
    setMarkets(mktRes.markets || [])
    setMatches(matchRes.matches || [])
    setMicroBets(mbRes.bets || [])
    setAviatorState(avRes.state)
    setRecentCrashes(avRes.recentCrashes || [])
    setOverview(ovRes)
  }

  useEffect(() => {
    refreshData()
  }, [userId, sessionToken])

  useEffect(() => {
    let cleanup = () => {}
    subscribeLiveUpdates((msg) => {
      if (msg.type === 'init') {
        setAviatorState(msg.payload.aviator)
      } else if (msg.type === 'aviator:state') {
        setAviatorState(msg.payload)
        if (msg.payload.phase === 'CRASHED') {
          api('/api/games/aviator/state').then((d) => setRecentCrashes(d.recentCrashes || [])).catch(() => {})
          api('/api/me').then((m) => setUser(m.user)).catch(() => {})
        }
      } else if (msg.type === 'aviator:tick') {
        setAviatorState((prev) => (prev ? { ...prev, multiplier: msg.payload.multiplier, bets: msg.payload.bets } : prev))
      } else if (msg.type === 'cricket:update' || msg.type === 'market:bet' || msg.type === 'market:resolved' || msg.type === 'market:created') {
        refreshData()
      }
    }).then((unsub) => {
      cleanup = unsub
    })
    return () => cleanup()
  }, [])

  const posMap = Object.fromEntries(positions.map((p) => [p.market_id, p]))
  const matchMarketMap = markets.reduce((acc, m) => {
    if (!m.matchId) return acc
    if (!acc[m.matchId] || m.slug.includes('winner')) acc[m.matchId] = m
    return acc
  }, {})

  async function handleConfirmBet({ marketId, outcome, amount, limitProb }) {
    try {
      const res = await api(`/api/markets/${marketId}/bet`, {
        method: 'POST',
        body: { outcome, amount, limitProb },
      })
      toast(`Bought ${res.shares.toFixed(1)} ${outcome} shares`)
      await refreshData()
    } catch (err) {
      toast(err.message, true)
      throw err
    }
  }

  async function handleSell(marketId, outcome) {
    try {
      const res = await api(`/api/markets/${marketId}/sell`, {
        method: 'POST',
        body: { outcome },
      })
      toast(`Sold for +Ṁ${res.proceeds}`)
      await refreshData()
    } catch (err) {
      toast(err.message, true)
    }
  }

  async function handleResolve(marketId, resolution) {
    try {
      await api(`/api/markets/${marketId}/resolve`, {
        method: 'POST',
        body: { resolution },
      })
      toast(`Resolved ${resolution}`)
      await refreshData()
    } catch (err) {
      toast(err.message, true)
    }
  }

  async function handleSimBall(matchId, outcome) {
    const res = await api(`/api/cricket/matches/${matchId}/ball`, { method: 'POST', body: { outcome } })
    const uid = authRef.current.userId
    const mineSettled = (res?.settledMicroBets || []).filter((b) => b.user_id === uid || b.user_id === user?.id)
    if (mineSettled.length > 0) {
      const wonSum = mineSettled.reduce((s, b) => s + (b.payout || 0), 0)
      toast(
        wonSum > 0
          ? `Settled ${mineSettled.length} slip(s): Won +Ṁ${Math.round(wonSum)}!`
          : `Settled ${mineSettled.length} slip(s) • 8% Coinback added`,
        wonSum === 0
      )
    }
    await refreshData()
  }

  async function handleSimOver(matchId) {
    const res = await api(`/api/cricket/matches/${matchId}/over`, { method: 'POST' })
    const uid = authRef.current.userId
    const mineSettled = (res?.settledMicroBets || []).filter((b) => b.user_id === uid || b.user_id === user?.id)
    if (mineSettled.length > 0) {
      const wonSum = mineSettled.reduce((s, b) => s + (b.payout || 0), 0)
      toast(
        wonSum > 0
          ? `Over settled: Won +Ṁ${Math.round(wonSum)}!`
          : `Over settled • 8% Coinback added`,
        wonSum === 0
      )
    } else {
      toast('Completed current over')
    }
    await refreshData()
  }

  async function handlePlaceMicroBet({ matchId, scope, targetOver, pick, stake, autoBowl }) {
    try {
      const res = await api(`/api/cricket/matches/${matchId}/micro-bet`, {
        method: 'POST',
        body: { scope, targetOver, pick, stake, autoBowl },
      })
      if (res.user) setUser(res.user)
      if (autoBowl && res.bowlResult) {
        const b = res.bet
        toast(
          b?.status === 'WON'
            ? `${res.bowlResult.bowledBall?.label}: WON +Ṁ${Math.round(b.payout)}!`
            : `${res.bowlResult.bowledBall?.label} • Missed (8% Coinback added)`,
          b?.status !== 'WON'
        )
      } else {
        toast(`Locked ${scope === 'ball' ? 'Next Ball' : `Over #${targetOver}`}: ${pick} (Ṁ${stake})`)
      }
      await refreshData()
    } catch (err) {
      toast(err.message, true)
    }
  }

  async function handleQuickExchangeBet({ marketId, outcome, amount, label }) {
    try {
      const res = await api(`/api/markets/${marketId}/bet`, {
        method: 'POST',
        body: { outcome, amount },
      })
      toast(`${label || outcome}: +${res.shares.toFixed(1)} shares`)
      await refreshData()
    } catch (err) {
      toast(err.message, true)
    }
  }

  async function handleFancyBet({ matchId, fancyKind, pick, stake }) {
    try {
      const res = await api(`/api/cricket/matches/${matchId}/fancy`, {
        method: 'POST',
        body: { fancyKind, pick, stake },
      })
      if (res.user) setUser(res.user)
      if (res.payout > 0) {
        toast(`Fancy Won +Ṁ${Math.round(res.payout)} (${res.multiplier}x)!`)
      } else {
        toast(`Result: ${res.result} • 8% Coinback added`, true)
      }
      await refreshData()
    } catch (err) {
      toast(err.message, true)
    }
  }

  async function handleRefill() {
    try {
      const res = await api('/api/me/refill', { method: 'POST' })
      setUser(res.user)
      toast(`+Ṁ${res.added} added`)
    } catch (err) {
      toast(err.message, true)
    }
  }

  async function handleCreateMarket(e) {
    e.preventDefault()
    try {
      await api('/api/markets', {
        method: 'POST',
        body: {
          category: newMkt.category,
          question: newMkt.question,
          description: newMkt.description,
          initialProb: Number(newMkt.prob) / 100,
        },
      })
      setCreateOpen(false)
      setNewMkt({ category: 'cricket', question: '', description: '', prob: 50 })
      toast('Market created')
      await refreshData()
    } catch (err) {
      toast(err.message, true)
    }
  }

  const cricketMarkets = markets.filter((m) => m.category === 'cricket')
  const shareMarkets = markets.filter((m) => m.category !== 'cricket')
  const liveMatchCount = matches.filter((m) => m.status === 'LIVE').length
  const openMarketCount = markets.filter((m) => !m.isResolved).length
  const filteredHomeMarkets = markets.filter((m) => {
    const matchCat = homeCategory === 'all' || m.category === homeCategory
    const q = marketSearch.trim().toLowerCase()
    const matchText = !q || m.question.toLowerCase().includes(q)
    return matchCat && matchText
  })

  return (
    <div className="min-h-screen overflow-x-hidden text-ink-1000 pb-20 lg:pb-6">
      {/* Clean Sticky Mobile Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-ink-200/80 bg-canvas-0/85 px-3 py-2.5 backdrop-blur-md lg:hidden">
        <button onClick={() => setActiveTab('home')} className="flex items-center gap-2 min-w-0">
          <ManifoldCraneLogo className="h-7 w-7 shrink-0 drop-shadow-sm" />
          <span className="truncate text-base font-black tracking-wide text-primary-600 dark:text-white">
            SUPER BETTI
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => openGuide()}
            aria-label="Game Guides"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-ink-200 bg-canvas-50 text-primary-600 active:scale-95"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
          <a
            href={APK_DOWNLOAD_URL}
            download="superbetti.apk"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1 rounded-full border border-yes-600/30 bg-yes-500/10 px-2.5 text-[11px] font-bold text-yes-600 active:scale-95"
          >
            <Download className="h-3.5 w-3.5" />
            APK
          </a>
          {user && (
            <button
              onClick={() => setAccountOpen(true)}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-primary-600/10 px-2.5 font-mono text-xs font-extrabold text-primary-600 active:scale-95"
            >
              <UserCircle2 className="h-3.5 w-3.5" />
              Ṁ{Math.floor(user.balance).toLocaleString('en-IN')}
            </button>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] lg:grid lg:grid-cols-12 lg:gap-5 lg:px-4">
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          user={user}
          lang={lang}
          setLang={handleChangeLang}
          dark={dark}
          toggleDark={() => setDark((d) => !d)}
          onCreateMarket={() => setCreateOpen(true)}
          onOpenAccount={() => setAccountOpen(true)}
          onOpenGuides={() => openGuide()}
          onRefill={handleRefill}
        />

        {/* Main Column */}
        <main className="col-span-7 min-w-0 py-3 px-3 sm:py-4 lg:px-1">
          {/* Desktop Sleek Top Action Strip */}
          {activeTab !== 'admin' && (
            <div className="sb-card mb-3 hidden items-center justify-between gap-3 rounded-2xl border border-ink-200/80 bg-canvas-0/85 px-4 py-2.5 backdrop-blur-md lg:flex">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex h-2 w-2 rounded-full bg-yes-500" />
                <span className="truncate text-xs font-bold text-ink-800">
                  {t(lang, activeTab) || 'Super Betti'}
                </span>
                <span className="text-[11px] text-ink-400">•</span>
                <span className="truncate text-[11px] font-medium text-ink-500">
                  {liveMatchCount} Live Cricket • Free Play
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {user && (
                  <button
                    type="button"
                    onClick={() => setAccountOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-yes-500/10 px-3 py-1.5 font-mono text-xs font-extrabold text-yes-600 transition hover:bg-yes-500/20"
                  >
                    Ṁ {Math.floor(user.balance).toLocaleString('en-IN')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTutorialOpen(true)}
                  className="rounded-xl px-2.5 py-1.5 text-xs font-bold text-ink-600 transition hover:bg-ink-100 hover:text-ink-900"
                >
                  Tutorial
                </button>
                <button
                  type="button"
                  onClick={() => openGuide()}
                  className="inline-flex items-center gap-1 rounded-xl bg-primary-600/10 px-3 py-1.5 text-xs font-bold text-primary-600 transition hover:bg-primary-600/20"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  Guide
                </button>
              </div>
            </div>
          )}

          {activeTab === 'home' && (
            <div className="sb-fade-up space-y-5">
              <HomeLobby
                user={user}
                liveMatchCount={liveMatchCount}
                openMarketCount={openMarketCount}
                onSelectTab={setActiveTab}
                onOpenAccount={() => setAccountOpen(true)}
                onOpenGuides={() => openGuide('cricket_ball')}
                onOpenTutorial={() => setTutorialOpen(true)}
                onRefill={handleRefill}
                onSpawnMatch={() => api('/api/cricket/matches/spawn', { method: 'POST' }).then(refreshData)}
              />

              {/* Live Cricket Spotlight */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-ink-700">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                    Live Matches
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('cricket')}
                    className="text-xs font-bold text-primary-600 hover:underline"
                  >
                    See All ({matches.length}) →
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {matches.slice(0, 2).map((m) => (
                    <SportsMatchCard
                      key={m.id}
                      match={m}
                      market={matchMarketMap[m.id]}
                      compact
                      microBets={microBets.filter((b) => b.match_id === m.id)}
                      onSimBall={handleSimBall}
                      onSimOver={handleSimOver}
                      onOpenBet={(market, outcome) => setBetModal({ market, outcome })}
                      onQuickExchangeBet={handleQuickExchangeBet}
                      onPlaceMicroBet={handlePlaceMicroBet}
                    />
                  ))}
                </div>
              </div>

              {/* Filterable Prediction Feed */}
              <div className="space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {[
                      ['all', 'All Markets'],
                      ['cricket', '🏏 Cricket'],
                      ['sharemarket', '📈 Share Market'],
                      ['curiosity', '🧠 Mind'],
                    ].map(([cid, label]) => (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => setHomeCategory(cid)}
                        className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                          homeCategory === cid
                            ? 'bg-primary-600 text-white shadow-sm'
                            : 'border border-ink-200 bg-canvas-0 text-ink-700 hover:border-primary-400'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="relative sm:w-56">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400" />
                    <input
                      type="text"
                      value={marketSearch}
                      onChange={(e) => setMarketSearch(e.target.value)}
                      placeholder="Search questions..."
                      className="w-full rounded-xl border border-ink-200 bg-canvas-0 py-1.5 pl-8 pr-3 text-xs font-medium text-ink-900 placeholder:text-ink-400 outline-none focus:border-primary-500"
                    />
                  </div>
                </div>

                {filteredHomeMarkets.length > 0 ? (
                  <div className="space-y-3">
                    {filteredHomeMarkets.map((m) => (
                      <FeedContractCard
                        key={m.id}
                        market={m}
                        position={posMap[m.id]}
                        isAdmin={user?.role === 'admin'}
                        onOpenBet={(market, outcome) => setBetModal({ market, outcome })}
                        onResolve={handleResolve}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-ink-300 bg-canvas-0 p-6 text-center space-y-2">
                    <p className="text-sm font-semibold text-ink-700">No matching questions found.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setMarketSearch('')
                        setHomeCategory('all')
                      }}
                      className="rounded-lg bg-primary-600/10 px-3 py-1.5 text-xs font-bold text-primary-600 hover:bg-primary-600/20"
                    >
                      Clear Filters
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'cricket' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-ink-900">🏏 Cricket Live</h2>
                <button
                  onClick={() => api('/api/cricket/matches/spawn', { method: 'POST' }).then(refreshData)}
                  className="rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-700"
                >
                  + Live Match
                </button>
              </div>
              <div className="grid gap-3">
                {matches.map((m) => (
                  <SportsMatchCard
                    key={m.id}
                    match={m}
                    market={matchMarketMap[m.id]}
                    microBets={microBets.filter((b) => b.match_id === m.id)}
                    onSimBall={handleSimBall}
                    onSimOver={handleSimOver}
                    onOpenBet={(market, outcome) => setBetModal({ market, outcome })}
                    onQuickExchangeBet={handleQuickExchangeBet}
                    onPlaceMicroBet={handlePlaceMicroBet}
                  />
                ))}
              </div>
              <div className="space-y-3">
                {cricketMarkets.map((m) => (
                  <FeedContractCard
                    key={m.id}
                    market={m}
                    position={posMap[m.id]}
                    isAdmin={user?.role === 'admin'}
                    onOpenBet={(market, outcome) => setBetModal({ market, outcome })}
                    onResolve={handleResolve}
                  />
                ))}
              </div>
            </div>
          )}

          {activeTab === 'sharemarket' && (
            <div className="space-y-3">
              <h2 className="text-xl font-bold text-ink-900">📈 Share Market &amp; Mind</h2>
              {shareMarkets.map((m) => (
                <FeedContractCard
                  key={m.id}
                  market={m}
                  position={posMap[m.id]}
                  isAdmin={user?.role === 'admin'}
                  onOpenBet={(market, outcome) => setBetModal({ market, outcome })}
                  onResolve={handleResolve}
                />
              ))}
            </div>
          )}

          {activeTab === 'spin' && (
            <SpinWheelGame api={api} user={user} onUserUpdate={setUser} onToast={toast} />
          )}

          {activeTab === 'aviator' && (
            <AviatorGame
              api={api}
              state={aviatorState}
              recentCrashes={recentCrashes}
              currentUserId={user?.id || userId}
              onUserUpdate={setUser}
              onToast={toast}
            />
          )}

          {activeTab === 'mines' && (
            <MinesGame api={api} onUserUpdate={setUser} onToast={toast} />
          )}

          {activeTab === 'cards' && (
            <CardTablesGame api={api} user={user} onUserUpdate={setUser} onToast={toast} />
          )}

          {activeTab === 'together' && (
            <PlayTogetherPanel
              api={api}
              user={user}
              onUserUpdate={setUser}
              onToast={toast}
            />
          )}

          {activeTab === 'leaderboard' && (
            <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4">
              <h2 className="mb-3 text-lg font-bold text-ink-900">🏆 Top Players</h2>
              <div className="space-y-2">
                {users.map((u, i) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between rounded-lg bg-canvas-50 px-3 py-2 text-sm"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-5 font-mono text-xs font-bold text-ink-500">#{i + 1}</span>
                      <div>
                        <div className="font-semibold text-ink-900">{u.displayName}</div>
                        <div className="text-xs text-ink-500">@{u.username}</div>
                      </div>
                    </div>
                    <span className="font-mono font-bold text-yes-600">
                      Ṁ {Math.floor(u.balance).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'console' && overview && (
            <div className="space-y-4">
              <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4">
                <h2 className="mb-3 text-lg font-bold text-ink-900">Account &amp; Game Controls</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs text-ink-500">
                    Active Profile
                    <select
                      id="console-active-profile"
                      name="activeProfile"
                      value={user?.id || userId}
                      onChange={(e) => setUserId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
                    >
                      <option value={user?.id || userId}>
                        {user ? `${user.displayName} (${user.role})` : 'Aarav (Player)'}
                      </option>
                    </select>
                  </label>
                  <label className="text-xs text-ink-500">
                    Spin House Edge (%)
                    {user?.role === 'admin' ? (
                      <input
                        type="number"
                        step="0.5"
                        defaultValue={Number(overview.config.spin_house_edge) * 100}
                        onBlur={(e) =>
                          api('/api/strategist/config', {
                            method: 'POST',
                            body: { spin_house_edge: Number(e.target.value) / 100 },
                          })
                            .then(() => toast('Updated Spin edge'))
                            .catch((err) => toast(err.message, true))
                        }
                        className="mt-1 w-full rounded-lg border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
                      />
                    ) : (
                      <div className="mt-1 rounded-lg border border-ink-200 bg-canvas-50 px-3 py-2 font-mono text-sm font-semibold text-ink-900">
                        {(Number(overview.config.spin_house_edge) * 100).toFixed(1)}% (96% RTP)
                      </div>
                    )}
                  </label>
                </div>
              </div>

              <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4">
                <h3 className="mb-2 text-sm font-semibold text-ink-900">Actual Game RTP</h3>
                <div className="space-y-1.5 text-xs">
                  {overview.statsByGame.map((g) => (
                    <div key={g.game_type} className="flex justify-between rounded bg-canvas-50 px-3 py-2">
                      <span className="font-semibold uppercase text-ink-800">{g.game_type}</span>
                      <span className="font-mono text-ink-600">
                        {g.rounds} rounds • RTP {(g.actual_rtp * 100).toFixed(1)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'admin' && (
            user?.role === 'admin' ? (
              <AdminDashboard
                api={api}
                onToast={toast}
                onSimBall={(matchId) => handleSimBall(matchId)}
                onSpawnMatch={() => api('/api/cricket/matches/spawn', { method: 'POST' }).then(refreshData)}
                onResolveMarket={handleResolve}
              />
            ) : (
              <div className="rounded-xl border border-ink-200 bg-canvas-0 p-6 text-center space-y-3">
                <Shield className="mx-auto h-8 w-8 text-primary-600" />
                <h2 className="text-lg font-bold text-ink-900">Admin Sign In Required</h2>
                <p className="text-xs text-ink-500">
                  Sign in with your Admin ID and password on the same Super Betti link to view all games, user accounts, and player behaviors.
                </p>
                <button
                  onClick={() => setAccountOpen(true)}
                  className="rounded-xl bg-primary-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-700"
                >
                  Open Admin Sign In
                </button>
              </div>
            )
          )}
        </main>

        {/* Right Sidebar (Live Rooms + Live Feed + Top Traders) */}
        <aside className="sticky top-0 hidden h-screen space-y-4 overflow-y-auto sb-scroll py-4 pr-2 lg:col-span-3 lg:block">
          <div className="sb-card rounded-2xl border border-ink-200/90 bg-canvas-0 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-700">
                Active Rooms
              </h3>
              <button
                type="button"
                onClick={() => setActiveTab('together')}
                className="text-[11px] font-bold text-primary-600 hover:underline"
              >
                Join →
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['SB-IPL1', 'SB-SPIN', 'SB-AV88'].map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setActiveTab('together')}
                  className="rounded-lg border border-primary-500/25 bg-primary-600/8 px-2.5 py-1 font-mono text-[11px] font-bold text-primary-600 transition hover:bg-primary-600 hover:text-white"
                >
                  {code}
                </button>
              ))}
            </div>
          </div>

          <div className="sb-card rounded-2xl border border-ink-200/90 bg-canvas-0 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-700">
                Live Activity
              </h3>
              <span className="h-2 w-2 animate-pulse rounded-full bg-yes-500" />
            </div>
            <div className="space-y-2.5 text-xs">
              {(overview?.recentBets || []).slice(0, 6).map((b) => (
                <div key={b.id} className="flex items-start gap-2.5 border-b border-ink-100 pb-2.5 last:border-none last:pb-0">
                  <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary-600/12 text-[10px] font-extrabold text-primary-600">
                    {(b.display_name || '?').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-ink-900 leading-snug">
                      {b.display_name}{' '}
                      <span className={b.outcome === 'YES' ? 'text-yes-600' : 'text-no-600'}>
                        {b.outcome} Ṁ{Math.abs(Math.round(b.amount))}
                      </span>
                    </div>
                    <div className="truncate text-[11px] text-ink-500">{b.question}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="sb-card rounded-2xl border border-ink-200/90 bg-canvas-0 p-4">
            <h3 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-ink-700">
              Top Forecasters
            </h3>
            <div className="space-y-2 text-xs">
              {users.slice(0, 5).map((u, idx) => (
                <div key={u.id} className="flex items-center justify-between rounded-xl bg-canvas-50 px-2.5 py-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 text-center font-mono text-xs font-bold">
                      {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`}
                    </span>
                    <span className="truncate font-semibold text-ink-800">{u.displayName}</span>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-yes-600">
                    Ṁ{Math.floor(u.balance).toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>

      <MobileBottomBar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        lang={lang}
        menuOpen={mobileMenuOpen}
        onToggleMenu={setMobileMenuOpen}
      />

      {/* Mobile More Menu Sheet */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-40 flex items-end bg-black/55 backdrop-blur-xs lg:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="sb-sheet-up w-full rounded-t-3xl border-t border-ink-200 bg-canvas-0 p-4 pb-20 space-y-3 shadow-2xl"
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-ink-200" />
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-ink-900">All Games &amp; Tools</span>
              <button onClick={() => setMobileMenuOpen(false)} className="rounded-lg p-1 text-ink-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
              {[
                ['cards', t(lang, 'cards'), Spade],
                ['mines', t(lang, 'mines'), Grid3X3],
                ['sharemarket', t(lang, 'sharemarket'), TrendingUp],
                ['together', t(lang, 'together'), Users],
                ['leaderboard', t(lang, 'leaderboard'), Trophy],
                ['console', t(lang, 'console'), SlidersHorizontal],
                ...(user?.role === 'admin' ? [['admin', t(lang, 'adminDashboard'), Shield]] : []),
              ].map(([id, label, Icon]) => (
                <button
                  key={id}
                  onClick={() => {
                    setActiveTab(id)
                    setMobileMenuOpen(false)
                  }}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left ${
                    activeTab === id
                      ? 'border-primary-600 bg-primary-600/10 text-primary-600'
                      : 'border-ink-200 bg-canvas-50 text-ink-800'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
              <button
                onClick={() => {
                  setMobileMenuOpen(false)
                  openGuide()
                }}
                className="flex items-center gap-2 rounded-xl border border-primary-600/30 bg-primary-600/10 px-3 py-2.5 text-primary-600"
              >
                <BookOpen className="h-4 w-4 shrink-0" />
                <span className="truncate">{t(lang, 'guides')}</span>
              </button>
              <button
                onClick={() => {
                  setMobileMenuOpen(false)
                  setCreateOpen(true)
                }}
                className="flex items-center gap-2 rounded-xl border border-yes-500/40 bg-yes-500/10 px-3 py-2.5 text-yes-600"
              >
                <PlusCircle className="h-4 w-4 shrink-0" />
                <span className="truncate">{t(lang, 'createMarket')}</span>
              </button>
              <button
                onClick={() => setDark((d) => !d)}
                className="flex items-center gap-2 rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2.5 text-ink-800"
              >
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                <span>{dark ? 'Light Mode' : 'Dark Mode'}</span>
              </button>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  onClick={() => handleChangeLang(l.code)}
                  className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                    lang === l.code ? 'bg-primary-600 text-white' : 'bg-ink-100 text-ink-700'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <AccountModal
        open={accountOpen}
        lang={lang}
        user={user}
        hasToken={Boolean(sessionToken)}
        api={api}
        onClose={() => setAccountOpen(false)}
        onAuthSuccess={(res) => {
          localStorage.setItem('sb_token', res.token)
          authRef.current = { sessionToken: res.token, userId: res.user?.id || userId }
          setSessionToken(res.token)
          setUser(res.user)
          if (res.user?.preferredLang) handleChangeLang(res.user.preferredLang)
          if (res.user?.role === 'admin') setActiveTab('admin')
        }}
        onLogout={async () => {
          api('/api/auth/logout', { method: 'POST' }).catch(() => {})
          localStorage.removeItem('sb_token')
          authRef.current = { sessionToken: '', userId: 'player-you' }
          setSessionToken('')
          setUserId('player-you')
          setUser(null)
          if (activeTab === 'admin') setActiveTab('home')
          try {
            const guestMe = await callApi('/api/me', {}, { sessionToken: '', userId: 'player-you' })
            setUser(guestMe.user)
            setPositions(guestMe.positions || [])
          } catch {
            // ignore
          }
          toast('Signed out')
        }}
        onProfileUpdated={(updated) => {
          setUser(updated)
          if (updated?.preferredLang) handleChangeLang(updated.preferredLang)
        }}
        onOpenAdmin={() => setActiveTab('admin')}
        onToast={toast}
      />

      {betModal && user && (
        <BetModal
          market={betModal.market}
          initialOutcome={betModal.outcome}
          position={posMap[betModal.market.id]}
          userBalance={user.balance}
          onClose={() => setBetModal(null)}
          onConfirmBet={handleConfirmBet}
          onSell={handleSell}
        />
      )}

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleCreateMarket}
            className="w-full max-w-md space-y-3 rounded-2xl border border-ink-200 bg-canvas-0 p-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-ink-900">Create Question</h3>
              <button type="button" onClick={() => setCreateOpen(false)}>
                <X className="h-5 w-5 text-ink-500" />
              </button>
            </div>
            <select
              value={newMkt.category}
              onChange={(e) => setNewMkt((p) => ({ ...p, category: e.target.value }))}
              className="w-full rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
            >
              <option value="cricket">Cricket / IPL</option>
              <option value="sharemarket">Share Market</option>
              <option value="curiosity">Mind &amp; Science</option>
            </select>
            <input
              required
              placeholder="Question (e.g. Will Nifty close above 25,200?)"
              value={newMkt.question}
              onChange={(e) => setNewMkt((p) => ({ ...p, question: e.target.value }))}
              className="w-full rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
            />
            <textarea
              rows={2}
              placeholder="Resolution criteria"
              value={newMkt.description}
              onChange={(e) => setNewMkt((p) => ({ ...p, description: e.target.value }))}
              className="w-full rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-primary-600 py-2.5 text-sm font-bold text-white hover:bg-primary-700"
            >
              Create Market
            </button>
          </form>
        </div>
      )}

      <GameGuideModal
        open={guideOpen}
        initialGuideId={guideInitialId}
        onClose={() => setGuideOpen(false)}
        onReplayTutorial={() => setTutorialOpen(true)}
      />

      <FirstUserTutorial
        open={tutorialOpen}
        onClose={closeTutorial}
        onOpenGuides={() => openGuide('cricket_ball')}
      />

      {toastMsg && (
        <div
          className={`fixed bottom-20 right-4 z-[60] rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-lg lg:bottom-6 ${
            toastMsg.isError ? 'bg-no-600' : 'bg-primary-600'
          }`}
        >
          {toastMsg.text}
        </div>
      )}
    </div>
  )
}
