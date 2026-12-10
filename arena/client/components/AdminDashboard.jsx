import { useEffect, useState } from 'react'
import { Activity, Fingerprint, Gamepad2, RefreshCw, Shield, Users, X } from 'lucide-react'

export function AdminDashboard({
  api,
  onToast,
  onSimBall,
  onSpawnMatch,
  onResolveMarket,
}) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [subTab, setSubTab] = useState('overview')
  const [search, setSearch] = useState('')
  const [userFilter, setUserFilter] = useState('all')
  const [selectedUser, setSelectedUser] = useState(null)
  const [deltaInput, setDeltaInput] = useState('500')
  const [newRoom, setNewRoom] = useState({
    title: '',
    code: '',
    gameType: 'cricket',
    entryStake: '50',
    maxPlayers: '25',
  })

  async function createAdminRoom(e) {
    e.preventDefault()
    try {
      const res = await api('/api/rooms', {
        method: 'POST',
        body: {
          title: newRoom.title || 'Admin VIP Room',
          code: newRoom.code || undefined,
          gameType: newRoom.gameType,
          entryStake: Number(newRoom.entryStake) || 50,
          maxPlayers: Number(newRoom.maxPlayers) || 25,
          status: 'open',
        },
      })
      setNewRoom({ title: '', code: '', gameType: 'cricket', entryStake: '50', maxPlayers: '25' })
      onToast(`Created room ${res.room.code}`)
      await loadDashboard()
    } catch (err) {
      onToast(err.message, true)
    }
  }

  async function updateRoomStatus(code, status) {
    try {
      await api(`/api/admin/rooms/${encodeURIComponent(code)}`, {
        method: 'PATCH',
        body: { status },
      })
      onToast(`Room ${code} set to ${status}`)
      await loadDashboard()
    } catch (err) {
      onToast(err.message, true)
    }
  }

  async function loadDashboard() {
    try {
      setLoading(true)
      const res = await api('/api/admin/dashboard')
      setData(res)
    } catch (err) {
      onToast(err.message, true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDashboard()
  }, [])

  async function inspectUser(userId) {
    try {
      const detail = await api(`/api/admin/users/${encodeURIComponent(userId)}`)
      setSelectedUser(detail)
    } catch (err) {
      onToast(err.message, true)
    }
  }

  async function handleUserAction(userId, payload) {
    try {
      const detail = await api(`/api/admin/users/${encodeURIComponent(userId)}/action`, {
        method: 'POST',
        body: payload,
      })
      if (selectedUser?.user?.id === userId) setSelectedUser(detail)
      onToast('User updated')
      await loadDashboard()
    } catch (err) {
      onToast(err.message, true)
    }
  }

  async function updateConfig(key, value) {
    try {
      await api('/api/strategist/config', { method: 'POST', body: { [key]: value } })
      onToast(`Updated ${key}`)
      await loadDashboard()
    } catch (err) {
      onToast(err.message, true)
    }
  }

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-ink-200 bg-canvas-0 p-6 text-sm text-ink-500">
        Loading Admin Dashboard...
      </div>
    )
  }

  if (!data) return null

  const { summary, users = [], games, markets = [], matches = [], rooms = [], config = {} } = data

  const filteredUsers = users.filter((u) => {
    const q = search.trim().toLowerCase()
    const matchesQuery =
      !q ||
      u.id.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.displayName.toLowerCase().includes(q) ||
      (u.email && u.email.toLowerCase().includes(q))
    if (!matchesQuery) return false
    if (userFilter === 'human') return !u.isBot
    if (userFilter === 'biometric') return u.biometricEnabled
    if (userFilter === 'highroller') return u.riskTier === 'High-Roller'
    return true
  })

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-200 bg-canvas-0 p-4">
        <div className="flex items-center gap-2.5">
          <div className="rounded-lg bg-primary-600/10 p-2 text-primary-600">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-ink-900">Super Betti Admin Console</h2>
            <p className="text-xs text-ink-500">
              All Users, Behavior Analytics, Live Cricket, Arcade RTP &amp; Play-Together Rooms
            </p>
          </div>
        </div>
        <button
          onClick={loadDashboard}
          className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-canvas-50 px-3 py-1.5 text-xs font-semibold text-ink-800 hover:bg-ink-100"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {/* Sub-Navigation */}
      <div className="flex flex-wrap gap-1.5">
        {[
          ['overview', 'Overview & Controls'],
          ['users', `Users & Behaviors (${users.length})`],
          ['games', `All Games & Markets (${markets.length})`],
          ['rooms', `Rooms (${rooms.length})`],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setSubTab(id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              subTab === id ? 'bg-primary-600 text-white' : 'bg-canvas-0 border border-ink-200 text-ink-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* OVERVIEW */}
      {subTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              ['Total Players', `${summary.humanUsers} human / ${summary.totalUsers} total`],
              ['Fingerprint Enabled', `${summary.biometricUsers} accounts`],
              ['Live Cricket', `${summary.liveMatches} live / ${summary.totalMatches} total`],
              ['Prediction Markets', `${summary.openMarkets} open / ${summary.totalMarkets} total`],
              ['Game Rounds + Bets', `${summary.totalRoundsCount} rounds • ${summary.totalBetsCount} bets`],
              ['Total Wagered Volume', `Ṁ ${Number(summary.totalVolume || 0).toLocaleString('en-IN')}`],
            ].map(([label, val]) => (
              <div key={label} className="rounded-xl border border-ink-200 bg-canvas-0 p-3.5">
                <div className="text-[11px] font-medium text-ink-500">{label}</div>
                <div className="mt-1 text-base font-bold text-ink-900">{val}</div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4">
            <h3 className="mb-3 text-sm font-bold text-ink-900">Live Game Engine Configuration</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-xs text-ink-600">
                Spin House Edge (%)
                <input
                  type="number"
                  step="0.5"
                  defaultValue={Number(config.spin_house_edge ?? 0.04) * 100}
                  onBlur={(e) => updateConfig('spin_house_edge', Number(e.target.value) / 100)}
                  className="mt-1 w-full rounded-lg border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
                />
              </label>
              <label className="text-xs text-ink-600">
                Aviator House Edge (%)
                <input
                  type="number"
                  step="0.5"
                  defaultValue={Number(config.aviator_house_edge ?? 0.03) * 100}
                  onBlur={(e) => updateConfig('aviator_house_edge', Number(e.target.value) / 100)}
                  className="mt-1 w-full rounded-lg border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
                />
              </label>
              <label className="text-xs text-ink-600">
                Max Single Stake (Ṁ)
                <input
                  type="number"
                  step="100"
                  defaultValue={Number(config.max_single_stake ?? 5000)}
                  onBlur={(e) => updateConfig('max_single_stake', Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* USERS & BEHAVIORS */}
      {subTab === 'users' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ink-200 bg-canvas-0 p-3">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Player ID, name, or email..."
              className="min-w-[200px] flex-1 rounded-lg border border-ink-200 bg-canvas-50 px-3 py-2 text-xs text-ink-900"
            />
            {[
              ['all', 'All'],
              ['human', 'Human Only'],
              ['biometric', 'Fingerprint'],
              ['highroller', 'High-Roller'],
            ].map(([f, label]) => (
              <button
                key={f}
                onClick={() => setUserFilter(f)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                  userFilter === f ? 'bg-primary-600 text-white' : 'bg-ink-100 text-ink-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            {filteredUsers.map((u) => (
              <div
                key={u.id}
                className="flex flex-col gap-2 rounded-xl border border-ink-200 bg-canvas-0 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-sm text-ink-900">{u.displayName}</span>
                    <span className="rounded bg-ink-100 px-1.5 py-0.5 font-mono text-[11px] text-ink-700">
                      ID: {u.id}
                    </span>
                    {u.role === 'admin' && (
                      <span className="rounded bg-primary-600/15 px-1.5 py-0.5 text-[10px] font-bold text-primary-600">
                        ADMIN
                      </span>
                    )}
                    {u.biometricEnabled && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-yes-500/15 px-1.5 py-0.5 text-[10px] font-bold text-yes-600">
                        <Fingerprint className="h-3 w-3" /> Biometric
                      </span>
                    )}
                    {u.status === 'suspended' && (
                      <span className="rounded bg-no-500/15 px-1.5 py-0.5 text-[10px] font-bold text-no-600">
                        SUSPENDED
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-600">
                    <span>Balance: <strong className="text-yes-600">Ṁ{Math.floor(u.balance)}</strong></span>
                    <span>Wagered: Ṁ{Math.round(u.totalWagered)}</span>
                    <span>
                      Net PnL:{' '}
                      <strong className={u.netPnl >= 0 ? 'text-yes-600' : 'text-no-600'}>
                        {u.netPnl >= 0 ? '+' : ''}Ṁ{Math.round(u.netPnl)}
                      </strong>
                    </span>
                    <span>Behavior: <strong>{u.riskTier}</strong> ({u.roundsCount} rounds, {u.betsCount} bets)</span>
                    <span>Win Rate: <strong>{u.winRatePct}%</strong> • Top: <strong>{u.favoriteGame}</strong></span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => inspectUser(u.id)}
                    className="rounded-lg border border-ink-200 bg-canvas-50 px-2.5 py-1.5 text-xs font-semibold text-ink-800 hover:bg-ink-100"
                  >
                    Behavior Log
                  </button>
                  <button
                    onClick={() => handleUserAction(u.id, { action: 'adjust_balance', amount: 500 })}
                    className="rounded-lg bg-yes-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-yes-500"
                  >
                    +Ṁ500
                  </button>
                  {u.id !== 'superadmin' && (
                    <button
                      onClick={() =>
                        handleUserAction(u.id, {
                          action: 'set_status',
                          status: u.status === 'suspended' ? 'active' : 'suspended',
                        })
                      }
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white ${
                        u.status === 'suspended' ? 'bg-primary-600' : 'bg-no-600'
                      }`}
                    >
                      {u.status === 'suspended' ? 'Activate' : 'Suspend'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ALL GAMES & MARKETS */}
      {subTab === 'games' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink-900">
                <Gamepad2 className="h-4 w-4 text-primary-600" /> Arcade &amp; Skill Game Telemetry
              </h3>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {(games?.statsByGame || []).map((g) => (
                <div key={g.game_type} className="rounded-lg bg-canvas-50 p-3 text-xs">
                  <div className="flex justify-between font-bold text-ink-900">
                    <span className="uppercase">{g.game_type}</span>
                    <span>RTP {(Number(g.actual_rtp || 0) * 100).toFixed(1)}%</span>
                  </div>
                  <div className="mt-1 text-ink-600">
                    {g.rounds} rounds • Staked Ṁ{Math.round(g.total_staked || 0)} • Paid Ṁ{Math.round(g.total_payout || 0)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink-900">Live Cricket Matches ({matches.length})</h3>
              <button
                onClick={onSpawnMatch}
                className="rounded-lg bg-primary-600 px-2.5 py-1 text-xs font-semibold text-white"
              >
                + Spawn Match
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {matches.map((m) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-canvas-50 px-3 py-2">
                  <div>
                    <div className="font-semibold text-ink-900">{m.title} ({m.status})</div>
                    <div className="text-ink-500">
                      {m.team_a_short} {m.score_a}/{m.wickets_a} • {m.team_b_short} {m.score_b}/{m.wickets_b} • CRR {m.crr}
                    </div>
                  </div>
                  <button
                    onClick={() => onSimBall(m.id)}
                    className="rounded bg-primary-600 px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    +1 Ball
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4">
            <h3 className="mb-2 text-sm font-bold text-ink-900">All Markets ({markets.length})</h3>
            <div className="space-y-2 text-xs">
              {markets.map((mkt) => (
                <div key={mkt.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-canvas-50 px-3 py-2">
                  <div className="min-w-[200px] flex-1">
                    <div className="font-semibold text-ink-900">{mkt.question}</div>
                    <div className="text-ink-500">
                      {mkt.category} • Prob {Math.round(mkt.prob * 100)}% • Vol Ṁ{Math.round(mkt.volume || 0)}
                    </div>
                  </div>
                  {mkt.isResolved ? (
                    <span className="rounded bg-ink-200 px-2 py-0.5 font-bold text-ink-800">{mkt.resolution}</span>
                  ) : (
                    <div className="flex gap-1">
                      <button
                        onClick={() => onResolveMarket(mkt.id, 'YES').then(loadDashboard)}
                        className="rounded bg-yes-600 px-2 py-1 font-semibold text-white"
                      >
                        YES
                      </button>
                      <button
                        onClick={() => onResolveMarket(mkt.id, 'NO').then(loadDashboard)}
                        className="rounded bg-no-600 px-2 py-1 font-semibold text-white"
                      >
                        NO
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4">
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-ink-900">
              <Activity className="h-4 w-4 text-yes-600" /> Recent Game Rounds Across All Players
            </h3>
            <div className="max-h-64 space-y-1.5 overflow-y-auto text-xs">
              {(games?.recentRounds || []).map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded bg-canvas-50 px-3 py-1.5">
                  <span>
                    <strong>{r.display_name || r.user_id}</strong> played <strong className="uppercase">{r.game_type}</strong>
                  </span>
                  <span className="font-mono">
                    Ṁ{r.stake} → <strong className={r.payout > 0 ? 'text-yes-600' : 'text-ink-500'}>Ṁ{r.payout}</strong> ({r.multiplier}x)
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ROOMS MANAGER */}
      {subTab === 'rooms' && (
        <div className="space-y-4">
          <form onSubmit={createAdminRoom} className="rounded-xl border border-ink-200 bg-canvas-0 p-4 space-y-3">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink-900">
              <Users className="h-4 w-4 text-primary-600" /> Create New Play-Together Room
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                required
                placeholder="Room Title (e.g. IPL Finals Squad)"
                value={newRoom.title}
                onChange={(e) => setNewRoom((p) => ({ ...p, title: e.target.value }))}
                className="rounded-lg border border-ink-200 bg-canvas-50 px-3 py-2 text-xs text-ink-900"
              />
              <input
                placeholder="Custom Code (optional, e.g. VIP-07)"
                value={newRoom.code}
                onChange={(e) => setNewRoom((p) => ({ ...p, code: e.target.value }))}
                className="rounded-lg border border-ink-200 bg-canvas-50 px-3 py-2 text-xs uppercase text-ink-900"
              />
              <select
                value={newRoom.gameType}
                onChange={(e) => setNewRoom((p) => ({ ...p, gameType: e.target.value }))}
                className="rounded-lg border border-ink-200 bg-canvas-50 px-3 py-2 text-xs font-semibold text-ink-900"
              >
                <option value="cricket">🏏 Cricket Challenge</option>
                <option value="spin">🎡 Spin &amp; Win Lounge</option>
                <option value="aviator">✈️ Aviator Squad Flight</option>
                <option value="mines">💎 Mines Vault Table</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min="5"
                  placeholder="Stake Ṁ"
                  value={newRoom.entryStake}
                  onChange={(e) => setNewRoom((p) => ({ ...p, entryStake: e.target.value }))}
                  className="rounded-lg border border-ink-200 bg-canvas-50 px-3 py-2 text-xs text-ink-900"
                />
                <input
                  type="number"
                  min="2"
                  max="100"
                  placeholder="Max Players"
                  value={newRoom.maxPlayers}
                  onChange={(e) => setNewRoom((p) => ({ ...p, maxPlayers: e.target.value }))}
                  className="rounded-lg border border-ink-200 bg-canvas-50 px-3 py-2 text-xs text-ink-900"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-primary-600 py-2.5 text-xs font-bold text-white hover:bg-primary-700"
            >
              Create &amp; Open Room for Players
            </button>
          </form>

          <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4">
            <h3 className="mb-3 text-sm font-bold text-ink-900">Manage Active Rooms ({rooms.length})</h3>
            {rooms.length === 0 ? (
              <div className="text-xs text-ink-500">No rooms created yet.</div>
            ) : (
              <div className="space-y-2 text-xs">
                {rooms.map((r) => (
                  <div key={r.code} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-canvas-50 p-3">
                    <div>
                      <div className="flex items-center gap-2 font-bold text-ink-900">
                        <span>{r.title}</span>
                        <span className="font-mono text-primary-600">{r.code}</span>
                        <span className="rounded bg-ink-100 px-1.5 py-0.5 text-[10px] uppercase text-ink-700">
                          {r.gameType || r.category} • Ṁ{r.entryStake || 50}
                        </span>
                        <span className={`text-[10px] font-bold uppercase ${r.status === 'open' ? 'text-yes-600' : 'text-no-600'}`}>
                          {r.status || 'open'}
                        </span>
                      </div>
                      <div className="mt-1 text-ink-600">
                        Members ({r.members?.length || 0}/{r.maxPlayers || 25}):{' '}
                        {(r.members || []).map((m) => `${m.displayName} (@${m.id})`).join(', ')}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      {['open', 'locked', 'closed'].map((st) => (
                        <button
                          key={st}
                          onClick={() => updateRoomStatus(r.code, st)}
                          className={`rounded px-2 py-1 text-[11px] font-bold uppercase ${
                            (r.status || 'open') === st
                              ? 'bg-primary-600 text-white'
                              : 'border border-ink-200 bg-canvas-0 text-ink-700'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* INSPECT USER BEHAVIOR MODAL */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-ink-200 bg-canvas-0 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-ink-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-ink-900">
                  {selectedUser.user.displayName} (@{selectedUser.user.id})
                </h3>
                <p className="text-xs text-ink-500">
                  Risk Tier: {selectedUser.user.riskTier} • Avg Stake: Ṁ{selectedUser.user.avgStake} • Win Rate: {selectedUser.user.winRatePct}%
                </p>
              </div>
              <button onClick={() => setSelectedUser(null)} className="rounded-lg p-1 text-ink-500 hover:bg-ink-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-canvas-50 p-3 text-xs">
              <span>Current Balance: <strong className="text-yes-600">Ṁ{Math.floor(selectedUser.user.balance)}</strong></span>
              <input
                type="number"
                value={deltaInput}
                onChange={(e) => setDeltaInput(e.target.value)}
                className="w-24 rounded border border-ink-200 bg-canvas-0 px-2 py-1 text-xs text-ink-900"
              />
              <button
                onClick={() => handleUserAction(selectedUser.user.id, { action: 'adjust_balance', amount: Number(deltaInput) })}
                className="rounded bg-primary-600 px-2.5 py-1 font-semibold text-white"
              >
                Adjust Coins
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 text-xs">
              <div>
                <h4 className="mb-1.5 font-bold text-ink-900">Recent Game Rounds ({selectedUser.gameRounds?.length || 0})</h4>
                <div className="max-h-48 space-y-1 overflow-y-auto">
                  {(selectedUser.gameRounds || []).map((g) => (
                    <div key={g.id} className="flex justify-between rounded bg-canvas-50 px-2.5 py-1.5">
                      <span className="uppercase font-semibold">{g.game_type}</span>
                      <span className="font-mono">Ṁ{g.stake} → Ṁ{g.payout}</span>
                    </div>
                  ))}
                  {(!selectedUser.gameRounds || selectedUser.gameRounds.length === 0) && (
                    <div className="text-ink-500">No arcade rounds yet.</div>
                  )}
                </div>
              </div>
              <div>
                <h4 className="mb-1.5 font-bold text-ink-900">Recent Market Bets ({selectedUser.bets?.length || 0})</h4>
                <div className="max-h-48 space-y-1 overflow-y-auto">
                  {(selectedUser.bets || []).map((b) => (
                    <div key={b.id} className="rounded bg-canvas-50 px-2.5 py-1.5">
                      <div className="truncate font-medium text-ink-800">{b.question}</div>
                      <div className="font-mono text-primary-600">{b.outcome} Ṁ{Math.round(Math.abs(b.amount))}</div>
                    </div>
                  ))}
                  {(!selectedUser.bets || selectedUser.bets.length === 0) && (
                    <div className="text-ink-500">No market bets yet.</div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
