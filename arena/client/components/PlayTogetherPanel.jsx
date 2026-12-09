import { useEffect, useState } from 'react'
import { Copy, Plus, Search, Users } from 'lucide-react'

export function PlayTogetherPanel({ api, user, onAuthSuccess, onToast }) {
  const [rooms, setRooms] = useState([])
  const [joinCode, setJoinCode] = useState('')
  const [roomTitle, setRoomTitle] = useState('')
  const [friendId, setFriendId] = useState('')
  const [foundFriend, setFoundFriend] = useState(null)
  const [quickId, setQuickId] = useState('')
  const [quickName, setQuickName] = useState('')

  async function loadRooms() {
    const res = await api('/api/rooms')
    setRooms(res.rooms || [])
  }

  useEffect(() => {
    loadRooms()
  }, [])

  async function handleQuickId(e) {
    e.preventDefault()
    try {
      const res = await api('/api/auth/quick-id', {
        method: 'POST',
        body: { playerId: quickId, displayName: quickName || quickId },
      })
      onAuthSuccess(res)
      setQuickId('')
      setQuickName('')
      onToast(`Playing as ${res.user.displayName} (ID: ${res.user.id})`)
      loadRooms()
    } catch (err) {
      onToast(err.message, true)
    }
  }

  async function handleCreateRoom(e) {
    e.preventDefault()
    try {
      const res = await api('/api/rooms', {
        method: 'POST',
        body: { title: roomTitle || `${user?.displayName}'s Room`, category: 'cricket' },
      })
      setRoomTitle('')
      onToast(`Room created: ${res.room.code}`)
      loadRooms()
    } catch (err) {
      onToast(err.message, true)
    }
  }

  async function handleJoinRoom(codeInput) {
    const code = (codeInput || joinCode).trim().toUpperCase()
    if (!code) return
    try {
      const res = await api(`/api/rooms/${code}/join`, { method: 'POST' })
      setJoinCode('')
      onToast(`Joined ${res.room.title} (${res.room.code})`)
      loadRooms()
    } catch (err) {
      onToast(err.message, true)
    }
  }

  async function handleLookupFriend(e) {
    e.preventDefault()
    try {
      const res = await api(`/api/players/${encodeURIComponent(friendId.trim())}`)
      setFoundFriend(res.player)
    } catch (err) {
      setFoundFriend(null)
      onToast(err.message, true)
    }
  }

  return (
    <div className="space-y-4">
      {/* My Shareable Player ID */}
      {user && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-200 bg-canvas-0 p-4">
          <div>
            <div className="text-xs font-medium text-ink-500">Your Player ID</div>
            <div className="font-mono text-lg font-bold text-ink-900">{user.id}</div>
          </div>
          <button
            onClick={() => {
              navigator.clipboard?.writeText(user.id)
              onToast(`Copied ID: ${user.id}`)
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-700"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy ID
          </button>
        </div>
      )}

      {/* Instant Create / Switch by Only ID */}
      <form onSubmit={handleQuickId} className="rounded-xl border border-ink-200 bg-canvas-0 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-ink-900">Create / Switch Account by ID Only</h3>
          <button
            type="button"
            onClick={() => setQuickId(`sb_${Math.floor(1000 + Math.random() * 9000)}`)}
            className="text-xs font-semibold text-primary-600 hover:underline"
          >
            Generate ID
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            required
            placeholder="Player ID (e.g. rohit_07)"
            value={quickId}
            onChange={(e) => setQuickId(e.target.value)}
            className="rounded-lg border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
          />
          <input
            placeholder="Display Name (optional)"
            value={quickName}
            onChange={(e) => setQuickName(e.target.value)}
            className="rounded-lg border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
          />
        </div>
        <button
          type="submit"
          className="w-full rounded-lg bg-yes-600 py-2 text-xs font-bold text-white hover:bg-yes-500"
        >
          Start Playing with This ID (+Ṁ2,500)
        </button>
      </form>

      {/* Find Friend by ID */}
      <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4 space-y-3">
        <h3 className="text-sm font-bold text-ink-900">Find Player by ID</h3>
        <form onSubmit={handleLookupFriend} className="flex gap-2">
          <input
            required
            placeholder="Enter friend ID (e.g. rohan_mehta)"
            value={friendId}
            onChange={(e) => setFriendId(e.target.value)}
            className="flex-1 rounded-lg border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-lg bg-ink-100 px-3 py-2 text-xs font-semibold text-ink-800 hover:bg-ink-200"
          >
            <Search className="h-3.5 w-3.5" />
            Find
          </button>
        </form>
        {foundFriend && (
          <div className="flex items-center justify-between rounded-lg bg-canvas-50 px-3 py-2 text-xs">
            <div>
              <div className="font-bold text-ink-900">{foundFriend.displayName}</div>
              <div className="font-mono text-ink-500">ID: {foundFriend.id}</div>
            </div>
            <span className="font-mono font-bold text-yes-600">
              Ṁ{Math.floor(foundFriend.balance).toLocaleString('en-IN')}
            </span>
          </div>
        )}
      </div>

      {/* Play Together Rooms */}
      <div className="rounded-xl border border-ink-200 bg-canvas-0 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink-900">
            <Users className="h-4 w-4 text-primary-600" />
            Play Together Rooms
          </h3>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <form onSubmit={handleCreateRoom} className="flex gap-1.5">
            <input
              placeholder="Room name"
              value={roomTitle}
              onChange={(e) => setRoomTitle(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-ink-200 bg-canvas-50 px-2.5 py-2 text-xs text-ink-900"
            />
            <button
              type="submit"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-primary-600 px-3 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Create
            </button>
          </form>

          <div className="flex gap-1.5">
            <input
              placeholder="Room code (IPL-7070)"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-ink-200 bg-canvas-50 px-2.5 py-2 text-xs uppercase text-ink-900"
            />
            <button
              onClick={() => handleJoinRoom()}
              className="shrink-0 rounded-lg bg-yes-600 px-3 py-2 text-xs font-semibold text-white"
            >
              Join
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {rooms.map((r) => (
            <div
              key={r.code}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-100 bg-canvas-50 px-3 py-2.5 text-xs"
            >
              <div>
                <div className="font-semibold text-ink-900">
                  {r.title}{' '}
                  <span className="ml-1 rounded bg-primary-500/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-primary-600">
                    {r.code}
                  </span>
                </div>
                <div className="mt-0.5 text-ink-500">
                  {r.members.map((m) => m.displayName).join(', ')}
                </div>
              </div>
              <button
                onClick={() => handleJoinRoom(r.code)}
                className="rounded-lg border border-primary-500/40 px-3 py-1 font-semibold text-primary-600 hover:bg-primary-600 hover:text-white"
              >
                Join Room
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
