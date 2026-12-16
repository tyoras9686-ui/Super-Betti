import { useEffect, useState } from 'react'
import { ArrowLeft, Copy, DoorOpen, Lock, Play, RefreshCw, Users } from 'lucide-react'

const GAME_META = {
  cricket: { icon: '🏏', label: 'Cricket Over Challenge', picks: ['Team A Six/Win', 'Team B Defend'] },
  spin: { icon: '🎡', label: 'Spin & Win Lounge', picks: ['Balanced Spin', 'Lucky Spin'] },
  aviator: { icon: '✈️', label: 'Aviator Squad Flight', picks: ['Safe Auto 1.8x', 'High Flight'] },
  mines: { icon: '💎', label: 'Mines Vault Table', picks: ['Safe Gem Run', 'Deep Vault'] },
}

export function PlayTogetherPanel({ api, user, onUserUpdate, onToast }) {
  const [rooms, setRooms] = useState([])
  const [activeCode, setActiveCode] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [stake, setStake] = useState(50)
  const [pick, setPick] = useState('')
  const [busy, setBusy] = useState(false)
  const [joinError, setJoinError] = useState('')

  async function loadRooms() {
    try {
      const res = await api('/api/rooms')
      setRooms(res.rooms || [])
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadRooms()
  }, [])

  const activeRoom = rooms.find((r) => r.code === activeCode) || null

  async function handleEnterRoom(codeInput) {
    const code = (codeInput || joinCode).trim().toUpperCase()
    if (!code) {
      setJoinError('Enter a room code first (e.g. SB-IPL1)')
      return
    }
    setJoinError('')
    try {
      const res = await api(`/api/rooms/${encodeURIComponent(code)}/join`, { method: 'POST' })
      setJoinCode('')
      setActiveCode(res.room.code)
      setStake(res.room.entryStake || 50)
      const meta = GAME_META[res.room.gameType] || GAME_META.cricket
      setPick(meta.picks[0])
      onToast(`Entered ${res.room.title}`)
      loadRooms()
    } catch (err) {
      setJoinError(err.message || 'Room code not found')
      onToast(err.message, true)
    }
  }

  async function handlePlayInRoom() {
    if (!activeRoom || busy) return
    setBusy(true)
    try {
      const res = await api(`/api/rooms/${encodeURIComponent(activeRoom.code)}/play`, {
        method: 'POST',
        body: { stake: Number(stake), pick: pick || 'Play' },
      })
      if (res.user && onUserUpdate) onUserUpdate(res.user)
      setRooms((prev) => prev.map((r) => (r.code === res.room.code ? res.room : r)))
      const p = res.play
      onToast(p.payout > 0 ? `Room Win! ${p.multiplier}x -> +Ṁ${p.payout}` : `Missed (${p.multiplier}x) — 8% Coinback added`)
    } catch (err) {
      onToast(err.message, true)
    } finally {
      setBusy(false)
    }
  }

  if (activeRoom) {
    const gType = activeRoom.gameType || activeRoom.category || 'cricket'
    const meta = GAME_META[gType] || GAME_META.cricket
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-200 bg-canvas-0 p-4">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setActiveCode('')}
              className="rounded-lg border border-ink-200 bg-canvas-50 p-2 text-ink-700 hover:bg-ink-100"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-ink-900">
                  {meta.icon} {activeRoom.title}
                </h2>
                <span className="rounded bg-primary-600/15 px-2 py-0.5 font-mono text-xs font-bold text-primary-600">
                  {activeRoom.code}
                </span>
              </div>
              <p className="text-xs text-ink-500">
                {meta.label} • {activeRoom.members?.length || 0}/{activeRoom.maxPlayers || 25} Players
              </p>
            </div>
          </div>
          <button
            onClick={loadRooms}
            className="inline-flex items-center gap-1 rounded-lg border border-ink-200 bg-canvas-50 px-2.5 py-1.5 text-xs font-semibold text-ink-700"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Sync
          </button>
        </div>

        {/* Members Strip */}
        <div className="rounded-xl border border-ink-200 bg-canvas-0 p-3">
          <div className="mb-2 text-xs font-semibold text-ink-500">Players Inside This Room</div>
          <div className="flex flex-wrap gap-1.5">
            {(activeRoom.members || []).map((m) => (
              <span
                key={m.id}
                className="rounded-full border border-ink-200 bg-canvas-50 px-2.5 py-1 text-xs font-semibold text-ink-800"
              >
                {m.displayName} <span className="text-ink-400">@{m.id}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Play Together Action Card */}
        <div className="rounded-2xl border border-slate-800 bg-[#0b1120] p-4 text-white space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-teal-400">{meta.label}</span>
            <span className="font-mono text-slate-300">Balance: Ṁ{Math.floor(user?.balance || 0)}</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {meta.picks.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setPick(option)}
                className={`rounded-xl border py-2.5 px-3 text-xs font-bold transition ${
                  (pick || meta.picks[0]) === option
                    ? 'border-teal-400 bg-teal-500/20 text-teal-300'
                    : 'border-slate-700 bg-slate-800/70 text-slate-300'
                }`}
              >
                {option}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {[25, 50, 100, 250].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setStake(v)}
                className={`rounded-lg py-2 font-mono text-xs font-bold ${
                  Number(stake) === v ? 'bg-primary-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                Ṁ{v}
              </button>
            ))}
          </div>

          <button
            onClick={handlePlayInRoom}
            disabled={busy || activeRoom.status !== 'open'}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-yes-600 py-3.5 text-sm font-extrabold text-white hover:bg-yes-500 disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {busy ? 'PLAYING...' : `PLAY TOGETHER • Ṁ${stake}`}
          </button>
        </div>

        {/* Live Room Scoreboard */}
        <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4">
          <h3 className="mb-2 text-sm font-bold text-ink-900">Room Activity Feed</h3>
          {(!activeRoom.plays || activeRoom.plays.length === 0) ? (
            <div className="text-xs text-ink-500">No plays in this room yet — make the first play!</div>
          ) : (
            <div className="space-y-1.5 text-xs">
              {activeRoom.plays.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-lg bg-canvas-50 px-3 py-2">
                  <div>
                    <span className="font-bold text-ink-900">{p.displayName}</span>{' '}
                    <span className="text-ink-500">• {p.pick}</span>
                  </div>
                  <span className="font-mono font-bold">
                    Ṁ{p.stake} →{' '}
                    <strong className={p.payout > 0 ? 'text-yes-600' : 'text-no-600'}>
                      {p.payout > 0 ? `+Ṁ${p.payout} (${p.multiplier}x)` : '0x'}
                    </strong>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {/* Player ID + Quick Room Code */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-200 bg-canvas-0 p-4">
        <div>
          <div className="text-[11px] font-medium text-ink-500">Your Player ID (Share with friends)</div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-base font-bold text-ink-900">{user?.id || 'player-you'}</span>
            <button
              onClick={() => {
                navigator.clipboard?.writeText(user?.id || '')
                onToast(`Copied ID: ${user?.id}`)
              }}
              className="rounded-md bg-ink-100 p-1 text-ink-700 hover:bg-ink-200"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleEnterRoom()
          }}
          className="flex flex-col gap-1"
        >
          <div className="flex gap-1.5">
            <input
              id="room-code-input"
              name="roomCode"
              placeholder="Code (e.g. SB-IPL1)"
              value={joinCode}
              onChange={(e) => {
                setJoinCode(e.target.value)
                if (joinError) setJoinError('')
              }}
              className="w-44 rounded-lg border border-ink-200 bg-canvas-50 px-2.5 py-2 text-xs uppercase text-ink-900"
            />
            <button
              type="submit"
              className="rounded-lg bg-primary-600 px-3 py-2 text-xs font-bold text-white hover:bg-primary-700"
            >
              Enter
            </button>
          </div>
          {joinError && <span className="text-[11px] font-semibold text-no-600">{joinError}</span>}
        </form>
      </div>

      {/* Admin-Created Game Rooms Directory */}
      <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-1.5 text-base font-bold text-ink-900">
              <Users className="h-4 w-4 text-primary-600" /> Game Rooms (Play Together)
            </h2>
            <p className="text-xs text-ink-500">Pick any Admin-hosted room below or enter a code to play together</p>
          </div>
          <button onClick={loadRooms} className="rounded-lg bg-ink-100 p-2 text-ink-700 hover:bg-ink-200">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="space-y-2">
          {rooms.map((r) => {
            const gType = r.gameType || r.category || 'cricket'
            const meta = GAME_META[gType] || GAME_META.cricket
            const status = r.status || 'open'
            return (
              <div
                key={r.code}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-200 bg-canvas-50 p-3.5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span>{meta.icon}</span>
                    <span className="font-bold text-sm text-ink-900">{r.title}</span>
                    <span className="rounded bg-primary-600/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-primary-600">
                      {r.code}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        status === 'open'
                          ? 'bg-yes-500/15 text-yes-600'
                          : 'bg-no-500/15 text-no-600'
                      }`}
                    >
                      {status}
                    </span>
                  </div>
                  <div className="text-xs text-ink-500">
                    {meta.label} • Entry Ṁ{r.entryStake || 50} • {r.members?.length || 0}/{r.maxPlayers || 25} joined
                  </div>
                </div>

                <button
                  disabled={status !== 'open'}
                  onClick={() => handleEnterRoom(r.code)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-yes-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-yes-500 disabled:opacity-45"
                >
                  {status === 'open' ? <DoorOpen className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                  {status === 'open' ? 'Enter Room' : status.toUpperCase()}
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
