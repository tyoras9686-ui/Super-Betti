import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { WebSocketServer } from 'ws'
import { applyAdminUserAction, getAdminDashboard, getAdminUserDetail } from './admin-service.mjs'
import { AviatorEngine } from './aviator-service.mjs'
import {
  getUserHistory,
  loginByIdOnly,
  loginUser,
  loginWithBiometric,
  registerBiometricPasskey,
  registerUser,
  updateProfile,
} from './auth.mjs'
import { BotWorkerService } from './bots.mjs'
import { CARD_GAMES_CATALOG, rollCardGameRound } from './cards.mjs'
import {
  advanceCricketBall,
  advanceCricketOver,
  listCricketMatches,
  listCricketMicroBets,
  placeCricketMicroBet,
  spawnFreshLiveCricketMatch,
} from './cricket.mjs'
import { createDatabase, hashApiKey, seedDatabase, withTransaction } from './db.mjs'
import { buildCricketExchangeBook, resolveCricketFancyRound } from './exchange.mjs'
import { FirebaseBackendAdapter } from './firebase-backend.mjs'
import {
  fairUniform,
  generateMinesBoard,
  generateServerSeed,
  getMinesMultiplier,
  getSpinWheelConfig,
  hashSeed,
  rollSpinWheel,
  simulateBankrollStrategy,
} from './games.mjs'
import {
  createPredictionMarket,
  getMarketDetail,
  listMarkets,
  placeMarketBet,
  resolvePredictionMarket,
  sellMarketShares,
} from './market-service.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DIST_DIR = path.join(__dirname, '..', 'dist')
const PUBLIC_DIR = path.join(__dirname, '..', 'public')

export function createArenaApp({
  dbPath,
  enableBackgroundWorkers = true,
} = {}) {
  const db = createDatabase(dbPath)
  const { botKeys } = seedDatabase(db)

  const app = express()
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-User-Id')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS')
    if (req.method === 'OPTIONS') return res.sendStatus(204)
    next()
  })
  app.use(express.json())
  app.use(express.static(DIST_DIR))
  app.use(express.static(PUBLIC_DIR))

  const server = http.createServer(app)
  const wss = new WebSocketServer({ server, path: '/ws' })

  const broadcast = (type, payload) => {
    const msg = JSON.stringify({ type, payload, ts: Date.now() })
    for (const client of wss.clients) {
      if (client.readyState === 1) {
        client.send(msg)
      }
    }
  }

  const getConfig = () => {
    const rows = db.prepare('SELECT key, value FROM strategy_config').all()
    return Object.fromEntries(rows.map((r) => [r.key, r.value]))
  }

  const aviator = new AviatorEngine(db, broadcast, getConfig)
  const bots = new BotWorkerService({ db, aviator, broadcast, getConfig })
  const firebaseBackend = new FirebaseBackendAdapter()
  const activeMinesGames = new Map() // userId -> active board state

  if (enableBackgroundWorkers) {
    aviator.start()
    bots.start()
  }

  wss.on('connection', (ws) => {
    ws.send(
      JSON.stringify({
        type: 'init',
        payload: { aviator: aviator.getPublicState() },
        ts: Date.now(),
      })
    )
  })

  // Auth helper: supports Bearer <sessionToken>, Key <apiKey>, or X-User-Id (for quick local testing)
  function resolveAuthUser(req) {
    const authHeader = req.get('Authorization')
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim()
      const session = db
        .prepare('SELECT user_id, expires_at FROM sessions WHERE token = ?')
        .get(token)
      if (!session || session.expires_at < Date.now()) return null
      return db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id) || null
    }
    if (authHeader && authHeader.startsWith('Key ')) {
      const rawKey = authHeader.slice(4).trim()
      const keyHash = hashApiKey(rawKey)
      const user = db.prepare('SELECT * FROM users WHERE api_key_hash = ?').get(keyHash)
      if (!user) return null
      return user
    }
    const uid = req.get('X-User-Id') || 'player-you'
    return db.prepare('SELECT * FROM users WHERE id = ?').get(uid) || null
  }

  function requireUser(req, res) {
    const user = resolveAuthUser(req)
    if (!user) {
      res.status(401).json({ error: 'Unauthorized user or invalid API key' })
      return null
    }
    if (user.status === 'suspended') {
      res.status(403).json({ error: 'Account is suspended by Admin' })
      return null
    }
    return user
  }

  function requireAdmin(req, res) {
    const user = requireUser(req, res)
    if (!user) return null
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Admin privileges required' })
      return null
    }
    return user
  }

  function formatPublicUser(u) {
    if (!u) return null
    return {
      id: u.id,
      username: u.username,
      displayName: u.display_name,
      email: u.email || null,
      phone: u.phone || null,
      bio: u.bio || '',
      avatarUrl: u.avatar_url || '',
      preferredLang: u.preferred_lang || 'en',
      biometricEnabled: Boolean(u.biometric_enabled),
      status: u.status || 'active',
      balance: Math.round(u.balance * 100) / 100,
      role: u.role,
      totalWagered: Math.round((u.total_wagered ?? 0) * 100) / 100,
      totalWon: Math.round((u.total_won ?? 0) * 100) / 100,
      cashbackVault: Math.round((u.cashback_vault ?? 0) * 100) / 100,
      winStreak: u.win_streak || 0,
      lastRefillAt: u.last_refill_at,
      lastActiveAt: u.last_active_at || u.created_at,
      sessionStartedAt: u.session_started_at,
    }
  }

  app.get('/downloads/superbetti.apk', (_req, res) => {
    const candidates = [
      path.join(DIST_DIR, 'downloads', 'superbetti.apk'),
      path.join(PUBLIC_DIR, 'downloads', 'superbetti.apk'),
      path.join(__dirname, '..', '..', 'superbetti.apk'),
    ]
    const apkPath = candidates.find((p) => fs.existsSync(p))
    if (!apkPath) {
      return res.status(404).json({ error: 'APK file not yet built on server' })
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive')
    res.setHeader('Content-Disposition', 'attachment; filename="superbetti.apk"')
    res.sendFile(apkPath)
  })

  app.get('/healthz', (_req, res) => {
    res.json({ ok: true, mode: 'PLAY_ONLY_NO_KYC_INDIA', firebase: firebaseBackend.getStatus() })
  })

  // --- Accounts & Auth Endpoints ---
  app.post('/api/auth/quick-id', (req, res) => {
    try {
      const result = loginByIdOnly(db, req.body || {})
      res.status(201).json({
        user: formatPublicUser(result.user),
        token: result.token,
        expiresAt: result.expiresAt,
      })
    } catch (err) {
      res.status(400).json({ error: err.message })
    }
  })

  app.get('/api/players/:playerId', (req, res) => {
    const clean = String(req.params.playerId || '').trim().toLowerCase()
    const u = db
      .prepare('SELECT * FROM users WHERE lower(id) = ? OR lower(username) = ? LIMIT 1')
      .get(clean, clean)
    if (!u) return res.status(404).json({ error: 'Player ID not found' })
    res.json({ player: formatPublicUser(u) })
  })

  function formatRoom(r) {
    return {
      code: r.code,
      title: r.title,
      hostUserId: r.host_user_id,
      category: r.category,
      gameType: r.game_type || r.category || 'cricket',
      entryStake: r.entry_stake ?? 50,
      maxPlayers: r.max_players ?? 20,
      status: r.status || 'open',
      members: JSON.parse(r.members_json || '[]'),
      plays: JSON.parse(r.plays_json || '[]'),
      createdAt: r.created_at,
    }
  }

  app.get('/api/rooms', (_req, res) => {
    const rows = db.prepare('SELECT * FROM rooms ORDER BY created_at DESC LIMIT 30').all()
    res.json({ rooms: rows.map(formatRoom) })
  })

  app.post('/api/rooms', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    const rawCode = String(req.body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')
    const code = rawCode.length >= 4 ? rawCode.slice(0, 14) : `SB-${Math.floor(1000 + Math.random() * 9000)}`
    const title = String(req.body?.title || `${user.display_name}'s Game Room`).trim().slice(0, 50)
    const gameType = ['cricket', 'spin', 'aviator', 'mines'].includes(req.body?.gameType)
      ? req.body.gameType
      : 'cricket'
    const entryStake = Math.max(5, Math.min(5000, Number(req.body?.entryStake) || 50))
    const maxPlayers = Math.max(2, Math.min(100, Number(req.body?.maxPlayers) || 25))
    const status = ['open', 'locked', 'closed'].includes(req.body?.status) ? req.body.status : 'open'
    const members = [{ id: user.id, username: user.username, displayName: user.display_name }]
    const now = Date.now()
    try {
      db.prepare(
        `INSERT INTO rooms (code, title, host_user_id, category, game_type, entry_stake, max_players, status, members_json, plays_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?)`
      ).run(code, title, user.id, gameType, gameType, entryStake, maxPlayers, status, JSON.stringify(members), now)
    } catch (err) {
      return res.status(400).json({ error: 'Room code already exists' })
    }
    const room = formatRoom(db.prepare('SELECT * FROM rooms WHERE code = ?').get(code))
    broadcast('room:update', room)
    res.status(201).json({ room })
  })

  app.patch('/api/admin/rooms/:code', (req, res) => {
    const admin = requireAdmin(req, res)
    if (!admin) return
    const code = String(req.params.code || '').trim().toUpperCase()
    const row = db.prepare('SELECT * FROM rooms WHERE code = ?').get(code)
    if (!row) return res.status(404).json({ error: 'Room not found' })
    const nextTitle = req.body?.title ? String(req.body.title).trim().slice(0, 50) : row.title
    const nextGame = ['cricket', 'spin', 'aviator', 'mines'].includes(req.body?.gameType) ? req.body.gameType : row.game_type
    const nextStake = req.body?.entryStake != null ? Math.max(5, Math.min(5000, Number(req.body.entryStake))) : row.entry_stake
    const nextMax = req.body?.maxPlayers != null ? Math.max(2, Math.min(100, Number(req.body.maxPlayers))) : row.max_players
    const nextStatus = ['open', 'locked', 'closed'].includes(req.body?.status) ? req.body.status : row.status
    db.prepare(
      'UPDATE rooms SET title = ?, category = ?, game_type = ?, entry_stake = ?, max_players = ?, status = ? WHERE code = ?'
    ).run(nextTitle, nextGame, nextGame, nextStake, nextMax, nextStatus, code)
    const room = formatRoom(db.prepare('SELECT * FROM rooms WHERE code = ?').get(code))
    broadcast('room:update', room)
    res.json({ room })
  })

  app.post('/api/rooms/:code/join', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    const code = String(req.params.code || '').trim().toUpperCase()
    const row = db.prepare('SELECT * FROM rooms WHERE code = ?').get(code)
    if (!row) return res.status(404).json({ error: 'Room code not found' })
    if (row.status === 'closed') return res.status(400).json({ error: 'Room is closed by Admin' })
    const members = JSON.parse(row.members_json || '[]')
    if (!members.some((m) => m.id === user.id)) {
      if (row.status === 'locked') return res.status(400).json({ error: 'Room is locked' })
      if (members.length >= (row.max_players || 25)) return res.status(400).json({ error: 'Room is full' })
      members.push({ id: user.id, username: user.username, displayName: user.display_name })
      db.prepare('UPDATE rooms SET members_json = ? WHERE code = ?').run(JSON.stringify(members), code)
    }
    const room = formatRoom(db.prepare('SELECT * FROM rooms WHERE code = ?').get(code))
    broadcast('room:update', room)
    res.json({ room })
  })

  app.post('/api/rooms/:code/play', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    const code = String(req.params.code || '').trim().toUpperCase()
    const row = db.prepare('SELECT * FROM rooms WHERE code = ?').get(code)
    if (!row) return res.status(404).json({ error: 'Room not found' })
    if (row.status !== 'open') return res.status(400).json({ error: `Room is ${row.status}` })

    const stake = Math.max(5, Math.min(5000, Math.round(Number(req.body?.stake || row.entry_stake || 50) * 100) / 100))
    const pick = String(req.body?.pick || 'Play').trim().slice(0, 30)
    const now = Date.now()

    try {
      const result = withTransaction(db, () => {
        const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)
        if (!fresh || fresh.balance < stake) {
          throw new Error(`Insufficient Curiosity Coins (balance: ${Math.floor(fresh?.balance ?? 0)} CC)`)
        }
        const members = JSON.parse(row.members_json || '[]')
        if (!members.some((m) => m.id === user.id)) {
          members.push({ id: user.id, username: user.username, displayName: user.display_name })
        }

        let mult = 0
        if (row.game_type === 'spin') {
          const roll = rollSpinWheel({
            riskMode: 'balanced',
            houseEdge: 0.04,
            serverSeed: generateServerSeed(),
            clientSeed: `${code}-${user.id}`,
            nonce: now % 100000,
          })
          mult = roll.segment.multiplier
        } else if (row.game_type === 'aviator') {
          mult = Math.random() < 0.55 ? Math.round((1.2 + Math.random() * 1.9) * 100) / 100 : 0
        } else if (row.game_type === 'mines') {
          mult = Math.random() < 0.6 ? Math.round((1.3 + Math.random() * 1.5) * 100) / 100 : 0
        } else {
          // Cricket quick over challenge inside room
          mult = Math.random() < 0.52 ? 1.85 : 0
        }

        const payout = Math.round(stake * mult * 100) / 100
        const cashbackEarned = payout < stake ? Math.round((stake - payout) * 0.08 * 100) / 100 : 0
        db.prepare(
          'UPDATE users SET balance = balance - ? + ?, total_wagered = total_wagered + ?, total_won = total_won + ?, cashback_vault = cashback_vault + ?, last_active_at = ? WHERE id = ?'
        ).run(stake, payout, stake, payout, cashbackEarned, now, user.id)

        const plays = JSON.parse(row.plays_json || '[]')
        const playEntry = {
          id: `rp-${crypto.randomUUID().slice(0, 6)}`,
          userId: user.id,
          displayName: user.display_name,
          pick,
          stake,
          multiplier: mult,
          payout,
          createdAt: now,
        }
        const nextPlays = [playEntry, ...plays].slice(0, 25)
        db.prepare('UPDATE rooms SET members_json = ?, plays_json = ? WHERE code = ?').run(
          JSON.stringify(members),
          JSON.stringify(nextPlays),
          code
        )
        return {
          play: playEntry,
          room: formatRoom(db.prepare('SELECT * FROM rooms WHERE code = ?').get(code)),
          user: formatPublicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)),
        }
      })
      broadcast('room:update', result.room)
      res.json(result)
    } catch (err) {
      res.status(400).json({ error: err.message })
    }
  })

  app.post('/api/auth/register', (req, res) => {
    try {
      const result = registerUser(db, req.body || {})
      res.status(201).json({
        user: formatPublicUser(result.user),
        token: result.token,
        expiresAt: result.expiresAt,
      })
    } catch (err) {
      res.status(400).json({ error: err.message })
    }
  })

  app.post('/api/auth/login', (req, res) => {
    try {
      const result = loginUser(db, req.body || {})
      res.json({
        user: formatPublicUser(result.user),
        token: result.token,
        expiresAt: result.expiresAt,
      })
    } catch (err) {
      res.status(401).json({ error: err.message })
    }
  })

  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.get('Authorization')
    if (authHeader && authHeader.startsWith('Bearer ')) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(authHeader.slice(7).trim())
    }
    res.json({ ok: true })
  })

  app.post('/api/auth/biometric/register', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    try {
      const updated = registerBiometricPasskey(db, user.id, req.body || {})
      res.json({ user: formatPublicUser(updated) })
    } catch (err) {
      res.status(400).json({ error: err.message })
    }
  })

  app.post('/api/auth/biometric/login', (req, res) => {
    try {
      const result = loginWithBiometric(db, req.body || {})
      res.json({
        user: formatPublicUser(result.user),
        token: result.token,
        expiresAt: result.expiresAt,
      })
    } catch (err) {
      res.status(401).json({ error: err.message })
    }
  })

  // --- Admin Dashboard Endpoints (Admin role only) ---
  app.get('/api/admin/dashboard', (req, res) => {
    const admin = requireAdmin(req, res)
    if (!admin) return
    res.json(getAdminDashboard(db, getConfig, listMarkets, listCricketMatches))
  })

  app.get('/api/admin/users/:userId', (req, res) => {
    const admin = requireAdmin(req, res)
    if (!admin) return
    try {
      res.json(getAdminUserDetail(db, req.params.userId))
    } catch (err) {
      res.status(404).json({ error: err.message })
    }
  })

  app.post('/api/admin/users/:userId/action', (req, res) => {
    const admin = requireAdmin(req, res)
    if (!admin) return
    try {
      const detail = applyAdminUserAction(db, req.params.userId, req.body || {})
      res.json(detail)
    } catch (err) {
      res.status(400).json({ error: err.message })
    }
  })

  app.patch('/api/me/profile', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    try {
      const updated = updateProfile(db, user.id, req.body || {})
      res.json({ user: formatPublicUser(updated) })
    } catch (err) {
      res.status(400).json({ error: err.message })
    }
  })

  app.get('/api/me/history', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    res.json(getUserHistory(db, user.id))
  })

  app.get('/api/firebase/status', (_req, res) => {
    res.json(firebaseBackend.getStatus())
  })

  // --- User & Compliance Refill Endpoints ---
  app.get('/api/me', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    const positions = db
      .prepare(
        `SELECT p.*, m.question, m.category, m.is_resolved, m.resolution
         FROM positions p
         JOIN markets m ON m.id = p.market_id
         WHERE p.user_id = ? AND (p.yes_shares > 0.01 OR p.no_shares > 0.01 OR p.payout > 0)`
      )
      .all(user.id)
    res.json({
      user: formatPublicUser(user),
      positions,
      config: getConfig(),
    })
  })

  app.get('/api/users', (_req, res) => {
    const users = db
      .prepare('SELECT * FROM users ORDER BY is_bot ASC, balance DESC')
      .all()
      .map(formatPublicUser)
    res.json({ users })
  })

  app.post('/api/me/refill', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    const cfg = getConfig()
    const refillAmount = Number(cfg.daily_refill_amount ?? 1000)
    if (user.balance >= 500) {
      return res.status(400).json({
        error: 'Free Mind Refill is available when your Curiosity Coins drop below 500 CC.',
      })
    }
    const now = Date.now()
    withTransaction(db, () => {
      db.prepare('UPDATE users SET balance = balance + ?, last_refill_at = ? WHERE id = ?').run(
        refillAmount,
        now,
        user.id
      )
      db.prepare(
        `INSERT INTO txns (id, from_id, to_id, amount, category, meta_json, created_at)
         VALUES (?, 'BANK', ?, ?, 'FREE_MIND_REFILL', '{}', ?)`
      ).run(`txn-${crypto.randomUUID().slice(0, 8)}`, user.id, refillAmount, now)
    })
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)
    res.json({ user: formatPublicUser(updated), added: refillAmount })
  })

  app.post('/api/me/cashback', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    const vault = Math.round((user.cashback_vault ?? 0) * 100) / 100
    if (vault < 5) {
      return res.status(400).json({ error: 'Minimum 5 Ṁ Coinback required to claim.' })
    }
    const now = Date.now()
    const updated = withTransaction(db, () => {
      db.prepare('UPDATE users SET balance = balance + ?, cashback_vault = 0, last_active_at = ? WHERE id = ?').run(
        vault,
        now,
        user.id
      )
      db.prepare(
        `INSERT INTO txns (id, from_id, to_id, amount, category, meta_json, created_at)
         VALUES (?, 'BANK', ?, ?, 'COINBACK_CLAIM', '{}', ?)`
      ).run(`txn-${crypto.randomUUID().slice(0, 8)}`, user.id, vault, now)
      return db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)
    })
    res.json({ user: formatPublicUser(updated), claimed: vault })
  })

  // --- Prediction Markets (Cricket, Share Market, Mind Curiosity ONLY) ---
  app.get('/api/markets', (req, res) => {
    const category = req.query.category ? String(req.query.category) : null
    res.json({ markets: listMarkets(db, category) })
  })

  app.get('/api/markets/:id', (req, res) => {
    const detail = getMarketDetail(db, req.params.id)
    if (!detail) return res.status(404).json({ error: 'Market not found' })
    res.json(detail)
  })

  app.post('/api/markets', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    try {
      const mkt = createPredictionMarket(db, req.body || {})
      broadcast('market:created', mkt)
      res.status(201).json({ market: mkt })
    } catch (err) {
      res.status(400).json({ error: err.message })
    }
  })

  app.post('/api/markets/:id/bet', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    try {
      const { outcome, amount, limitProb } = req.body || {}
      const trade = placeMarketBet(db, {
        userId: user.id,
        marketId: req.params.id,
        outcome,
        amount,
        limitProb,
      })
      broadcast('market:bet', trade)
      res.json(trade)
    } catch (err) {
      res.status(400).json({ error: err.message })
    }
  })

  app.post('/api/markets/:id/sell', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    try {
      const { outcome, shares } = req.body || {}
      const result = sellMarketShares(db, {
        userId: user.id,
        marketId: req.params.id,
        outcome,
        shares,
      })
      broadcast('market:bet', result)
      res.json(result)
    } catch (err) {
      res.status(400).json({ error: err.message })
    }
  })

  app.post('/api/markets/:id/resolve', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    if (user.role !== 'admin' && !user.is_bot) {
      return res.status(403).json({ error: 'Admin strategist role required to resolve markets' })
    }
    try {
      const { resolution, resolutionProb } = req.body || {}
      const result = resolvePredictionMarket(db, {
        marketId: req.params.id,
        resolution,
        resolutionProb,
      })
      broadcast('market:resolved', result)
      res.json(result)
    } catch (err) {
      res.status(400).json({ error: err.message })
    }
  })

  // --- Cricket Live Match Endpoints ---
  app.get('/api/cricket/matches', (_req, res) => {
    res.json({ matches: listCricketMatches(db) })
  })

  app.post('/api/cricket/matches/:id/ball', (req, res) => {
    const outcome = req.body?.outcome || null
    const result = advanceCricketBall(db, req.params.id, outcome)
    if (!result) return res.status(404).json({ error: 'Live cricket match not found' })
    broadcast('cricket:update', result)
    res.json(result)
  })

  app.post('/api/cricket/matches/:id/over', (req, res) => {
    const result = advanceCricketOver(db, req.params.id)
    if (!result) return res.status(404).json({ error: 'Live cricket match not found' })
    broadcast('cricket:update', result)
    res.json(result)
  })

  app.get('/api/cricket/micro-bets', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    const matchId = req.query.matchId ? String(req.query.matchId) : null
    res.json({ bets: listCricketMicroBets(db, user.id, matchId) })
  })

  app.post('/api/cricket/matches/:id/micro-bet', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    const { scope = 'ball', targetOver = null, pick, stake = 50, autoBowl = false } = req.body || {}
    try {
      const placed = placeCricketMicroBet(db, {
        userId: user.id,
        matchId: req.params.id,
        scope,
        targetOver,
        pick,
        stake,
      })

      let bowlResult = null
      let updatedBet = placed.bet
      let updatedUser = placed.userRow

      if (autoBowl && scope === 'ball') {
        bowlResult = advanceCricketBall(db, req.params.id, null)
        if (bowlResult) {
          broadcast('cricket:update', bowlResult)
          const matchSettled = bowlResult.settledMicroBets?.find((s) => s.id === placed.bet.id)
          if (matchSettled) updatedBet = matchSettled
          updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)
        }
      }

      res.status(201).json({
        bet: updatedBet,
        bowlResult,
        user: formatPublicUser(updatedUser),
      })
    } catch (err) {
      res.status(400).json({ error: err.message })
    }
  })

  app.post('/api/cricket/matches/spawn', (_req, res) => {
    const spawned = spawnFreshLiveCricketMatch(db)
    broadcast('cricket:update', spawned)
    res.status(201).json(spawned)
  })

  app.get('/api/cricket/matches/:id/book', (req, res) => {
    const match = db.prepare('SELECT * FROM cricket_matches WHERE id = ?').get(req.params.id)
    if (!match) return res.status(404).json({ error: 'Cricket match not found' })
    const mkt = db
      .prepare("SELECT * FROM markets WHERE match_id = ? ORDER BY CASE WHEN slug LIKE '%winner%' THEN 0 ELSE 1 END LIMIT 1")
      .get(match.id)
    const linked = mkt
      ? { id: mkt.id, prob: mkt.pool_no / Math.max(1e-6, mkt.pool_yes + mkt.pool_no), volume: mkt.volume, isResolved: Boolean(mkt.is_resolved) }
      : null
    res.json({ book: buildCricketExchangeBook(match, linked) })
  })

  app.post('/api/cricket/matches/:id/fancy', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    const match = db.prepare('SELECT * FROM cricket_matches WHERE id = ?').get(req.params.id)
    if (!match) return res.status(404).json({ error: 'Match not found' })
    const { fancyKind = 'ballbyball', pick, stake = 50, clientSeed = 'cricket-fancy' } = req.body || {}
    const cleanStake = Math.round(Number(stake) * 100) / 100
    const maxStake = Number(getConfig().max_single_stake ?? 5000)
    if (!Number.isFinite(cleanStake) || cleanStake < 10 || cleanStake > maxStake) {
      return res.status(400).json({ error: `Stake must be between 10 and ${maxStake} CC` })
    }
    const serverSeed = generateServerSeed()
    const serverSeedHash = hashSeed(serverSeed)
    const nonce = db.prepare("SELECT COUNT(*) as c FROM game_rounds WHERE game_type = 'cricket_fancy' AND user_id = ?").get(user.id).c + 1
    try {
      const outcome = resolveCricketFancyRound({
        fancyKind,
        pick,
        stake: cleanStake,
        serverSeed,
        serverSeedHash,
        clientSeed: String(clientSeed),
        nonce,
        uniformFn: fairUniform,
      })
      const settled = settleInstantRound({
        db,
        user,
        gameType: 'cricket_fancy',
        stake: cleanStake,
        basePayout: outcome.payout,
        multiplier: outcome.multiplier,
        riskMode: `${fancyKind}:${pick}`,
        serverSeedHash: outcome.serverSeedHash,
        serverSeed: outcome.serverSeed,
        clientSeed: String(clientSeed),
        nonce,
        details: { matchId: match.id, ...outcome },
        broadcast,
        formatPublicUser,
      })
      res.json({ ...outcome, ...settled })
    } catch (err) {
      res.status(400).json({ error: err.message })
    }
  })

  // --- Indian Table & Card Games (Teenpatti, Andar Bahar, Dragon Tiger, Lucky 7, Heads & Tails) ---
  app.get('/api/games/cards/catalog', (_req, res) => {
    res.json({ games: CARD_GAMES_CATALOG })
  })

  app.get('/api/games/cards/history', (req, res) => {
    const gameType = req.query.gameType ? String(req.query.gameType) : null
    const rows = gameType
      ? db
          .prepare(
            `SELECT g.id, g.game_type, g.stake, g.payout, g.multiplier, g.risk_mode, g.details_json, g.created_at, u.display_name
             FROM game_rounds g JOIN users u ON u.id = g.user_id
             WHERE g.game_type = ? ORDER BY g.created_at DESC LIMIT 20`
          )
          .all(gameType)
      : db
          .prepare(
            `SELECT g.id, g.game_type, g.stake, g.payout, g.multiplier, g.risk_mode, g.details_json, g.created_at, u.display_name
             FROM game_rounds g JOIN users u ON u.id = g.user_id
             WHERE g.game_type IN ('teenpatti', 'andarbahar', 'dragontiger', 'lucky7', 'coinflip')
             ORDER BY g.created_at DESC LIMIT 24`
          )
          .all()
    res.json({ recentRounds: rows })
  })

  app.post('/api/games/cards/play', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    const { gameType = 'teenpatti', pick, stake = 50, clientSeed = 'card-seed' } = req.body || {}
    const cleanStake = Math.round(Number(stake) * 100) / 100
    const maxStake = Number(getConfig().max_single_stake ?? 5000)
    if (!Number.isFinite(cleanStake) || cleanStake < 1 || cleanStake > maxStake) {
      return res.status(400).json({ error: `Stake must be between 1 and ${maxStake} CC` })
    }
    const serverSeed = generateServerSeed()
    const serverSeedHash = hashSeed(serverSeed)
    const nonce =
      db.prepare('SELECT COUNT(*) as c FROM game_rounds WHERE game_type = ? AND user_id = ?').get(gameType, user.id).c + 1
    try {
      const round = rollCardGameRound({
        gameType,
        pick,
        stake: cleanStake,
        serverSeed,
        clientSeed: String(clientSeed),
        nonce,
        uniformFn: fairUniform,
      })
      const settled = settleInstantRound({
        db,
        user,
        gameType,
        stake: cleanStake,
        basePayout: round.payout,
        multiplier: round.multiplier,
        riskMode: pick,
        serverSeedHash,
        serverSeed,
        clientSeed: String(clientSeed),
        nonce,
        details: { pick: round.pick, pickLabel: round.pickLabel, ...round.details },
        broadcast,
        formatPublicUser,
      })
      res.json({ ...round, ...settled, fairness: { serverSeedHash, serverSeed, clientSeed: String(clientSeed), nonce } })
    } catch (err) {
      res.status(400).json({ error: err.message })
    }
  })

  // --- Spin & Win Endpoints ---
  app.get('/api/games/spin/config', (req, res) => {
    const riskMode = String(req.query.riskMode || 'balanced')
    const cfg = getConfig()
    res.json(getSpinWheelConfig(riskMode, Number(cfg.spin_house_edge ?? 0.04)))
  })

  app.get('/api/games/spin/history', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT g.id, g.stake, g.payout, g.multiplier, g.risk_mode, g.created_at, u.display_name
         FROM game_rounds g JOIN users u ON u.id = g.user_id
         WHERE g.game_type = 'spin' ORDER BY g.created_at DESC LIMIT 16`
      )
      .all()
    res.json({ recentSpins: rows })
  })

  app.post('/api/games/spin/play', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    const { stake, riskMode = 'balanced', clientSeed = 'player-seed' } = req.body || {}
    const cleanStake = Math.round(Number(stake) * 100) / 100
    const cfg = getConfig()
    const maxStake = Number(cfg.max_single_stake ?? 5000)
    if (!Number.isFinite(cleanStake) || cleanStake < 1 || cleanStake > maxStake) {
      return res.status(400).json({ error: `Stake must be between 1 and ${maxStake} CC` })
    }

    const serverSeed = generateServerSeed()
    const serverSeedHash = hashSeed(serverSeed)
    const nonce = db
      .prepare("SELECT COUNT(*) as c FROM game_rounds WHERE game_type = 'spin' AND user_id = ?")
      .get(user.id).c + 1
    const houseEdge = Number(cfg.spin_house_edge ?? 0.04)

    const roll = rollSpinWheel({
      riskMode,
      houseEdge,
      serverSeed,
      clientSeed: String(clientSeed),
      nonce,
    })
    const basePayout = Math.round(cleanStake * roll.segment.multiplier * 100) / 100
    const now = Date.now()
    const roundId = `spin-${crypto.randomUUID().slice(0, 8)}`
    let finalPayout = basePayout
    let streakBonus = 0
    let cashbackEarned = 0

    try {
      const updatedUser = withTransaction(db, () => {
        const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)
        if (!fresh || fresh.balance < cleanStake) {
          throw new Error(`Insufficient Curiosity Coins (balance: ${Math.floor(fresh?.balance ?? 0)} CC)`)
        }
        const isWin = roll.segment.multiplier >= 1.0
        const nextStreak = isWin ? (fresh.win_streak || 0) + 1 : 0
        if (isWin && nextStreak >= 3) {
          streakBonus = Math.round(basePayout * 0.05 * 100) / 100
        }
        finalPayout = Math.min(25000, Math.round((basePayout + streakBonus) * 100) / 100)
        if (finalPayout < cleanStake) {
          cashbackEarned = Math.round((cleanStake - finalPayout) * 0.08 * 100) / 100
        }

        db.prepare(
          `UPDATE users
           SET balance = balance - ? + ?,
               total_wagered = total_wagered + ?,
               total_won = total_won + ?,
               win_streak = ?,
               cashback_vault = cashback_vault + ?,
               last_active_at = ?
           WHERE id = ?`
        ).run(cleanStake, finalPayout, cleanStake, finalPayout, nextStreak, cashbackEarned, now, user.id)

        db.prepare(
          `INSERT INTO game_rounds (
            id, game_type, user_id, stake, payout, multiplier, risk_mode,
            server_seed_hash, server_seed, client_seed, nonce, details_json, created_at
          ) VALUES (?, 'spin', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          roundId,
          user.id,
          cleanStake,
          finalPayout,
          roll.segment.multiplier,
          roll.config.riskMode,
          serverSeedHash,
          serverSeed,
          String(clientSeed),
          nonce,
          JSON.stringify({ segmentIndex: roll.segment.index, label: roll.segment.label, streakBonus, cashbackEarned }),
          now
        )

        db.prepare(
          `INSERT INTO txns (id, from_id, to_id, amount, category, meta_json, created_at)
           VALUES (?, ?, 'spin-house', ?, 'SPIN_STAKE', ?, ?)`
        ).run(`txn-${crypto.randomUUID().slice(0, 8)}`, user.id, cleanStake, JSON.stringify({ roundId }), now)

        if (finalPayout > 0) {
          db.prepare(
            `INSERT INTO txns (id, from_id, to_id, amount, category, meta_json, created_at)
             VALUES (?, 'spin-house', ?, ?, 'SPIN_PAYOUT', ?, ?)`
          ).run(`txn-${crypto.randomUUID().slice(0, 8)}`, user.id, finalPayout, JSON.stringify({ roundId }), now)
        }

        return db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)
      })

      broadcast('game:activity', {
        game: 'spin',
        username: user.username,
        isBot: Boolean(user.is_bot),
        stake: cleanStake,
        multiplier: roll.segment.multiplier,
        payout: finalPayout,
        riskMode: roll.config.riskMode,
        createdAt: now,
      })

      res.json({
        roundId,
        segment: roll.segment,
        stake: cleanStake,
        payout: finalPayout,
        streakBonus,
        cashbackEarned,
        netProfit: Math.round((finalPayout - cleanStake) * 100) / 100,
        user: formatPublicUser(updatedUser),
        fairness: { serverSeedHash, serverSeed, clientSeed: String(clientSeed), nonce, u: roll.u },
      })
    } catch (err) {
      res.status(400).json({ error: err.message })
    }
  })

  // --- Aviator Crash Endpoints ---
  app.get('/api/games/aviator/state', (_req, res) => {
    const history = db
      .prepare(
        `SELECT details_json, server_seed_hash, server_seed, client_seed, nonce, created_at
         FROM game_rounds WHERE game_type = 'aviator' ORDER BY created_at DESC LIMIT 30`
      )
      .all()
    const seen = new Set()
    const recentCrashes = []
    for (const h of history) {
      if (seen.has(h.server_seed_hash)) continue
      seen.add(h.server_seed_hash)
      try {
        const d = JSON.parse(h.details_json)
        if (d.crashPoint != null) {
          recentCrashes.push({
            crashPoint: d.crashPoint,
            serverSeedHash: h.server_seed_hash,
            nonce: h.nonce,
          })
        }
      } catch {
        // ignore
      }
      if (recentCrashes.length >= 14) break
    }
    res.json({ state: aviator.getPublicState(), recentCrashes })
  })

  app.post('/api/games/aviator/bet', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    try {
      const { stake, autoCashout, slot = 'main' } = req.body || {}
      const bet = aviator.placeBet({ userId: user.id, stake, autoCashout, slot })
      const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)
      res.json({ bet, user: formatPublicUser(fresh) })
    } catch (err) {
      res.status(400).json({ error: err.message })
    }
  })

  app.post('/api/games/aviator/cashout', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    try {
      const cashed = aviator.cashOut({ userId: user.id, betId: req.body?.betId || null })
      const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)
      res.json({ cashed, user: formatPublicUser(fresh) })
    } catch (err) {
      res.status(400).json({ error: err.message })
    }
  })

  // --- Mines Endpoints ---
  app.get('/api/games/mines/state', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    const game = activeMinesGames.get(user.id)
    if (!game) return res.json({ active: null })
    const stats = getMinesMultiplier(game.minesCount, game.revealed.length, game.houseEdge)
    res.json({
      active: {
        roundId: game.roundId,
        stake: game.stake,
        minesCount: game.minesCount,
        revealed: game.revealed,
        serverSeedHash: game.serverSeedHash,
        currentMultiplier: game.revealed.length > 0 ? stats.multiplier : 1.0,
        nextTileProb: stats.nextTileProb,
      },
    })
  })

  app.post('/api/games/mines/start', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    if (activeMinesGames.has(user.id)) {
      return res.status(400).json({ error: 'Finish or cash out your current Mines board first.' })
    }
    const { stake = 50, minesCount = 3, clientSeed = 'mines-seed' } = req.body || {}
    const cleanStake = Math.round(Number(stake) * 100) / 100
    const cleanMines = Math.max(1, Math.min(20, Math.floor(Number(minesCount))))
    const cfg = getConfig()
    const houseEdge = Number(cfg.mines_house_edge ?? 0.03)
    if (!Number.isFinite(cleanStake) || cleanStake < 1) {
      return res.status(400).json({ error: 'Stake must be at least 1 CC' })
    }

    const serverSeed = generateServerSeed()
    const serverSeedHash = hashSeed(serverSeed)
    const nonce = Date.now()
    const mines = generateMinesBoard(cleanMines, serverSeed, String(clientSeed), nonce)
    const roundId = `mines-${crypto.randomUUID().slice(0, 8)}`

    try {
      const updatedUser = withTransaction(db, () => {
        const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)
        if (!fresh || fresh.balance < cleanStake) {
          throw new Error(`Insufficient Curiosity Coins (balance: ${Math.floor(fresh?.balance ?? 0)} CC)`)
        }
        db.prepare('UPDATE users SET balance = balance - ?, total_wagered = total_wagered + ?, last_active_at = ? WHERE id = ?').run(
          cleanStake,
          cleanStake,
          Date.now(),
          user.id
        )
        return db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)
      })

      activeMinesGames.set(user.id, {
        roundId,
        stake: cleanStake,
        minesCount: cleanMines,
        mines,
        revealed: [],
        serverSeed,
        serverSeedHash,
        clientSeed: String(clientSeed),
        nonce,
        houseEdge,
      })

      const stats = getMinesMultiplier(cleanMines, 0, houseEdge)
      res.json({
        roundId,
        stake: cleanStake,
        minesCount: cleanMines,
        revealed: [],
        currentMultiplier: 1.0,
        nextTileProb: (25 - cleanMines) / 25,
        serverSeedHash,
        user: formatPublicUser(updatedUser),
        stats,
      })
    } catch (err) {
      res.status(400).json({ error: err.message })
    }
  })

  app.post('/api/games/mines/reveal', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    const game = activeMinesGames.get(user.id)
    if (!game) return res.status(400).json({ error: 'No active Mines game' })

    const tile = Number(req.body?.tile)
    if (!Number.isInteger(tile) || tile < 0 || tile > 24) {
      return res.status(400).json({ error: 'Tile must be 0..24' })
    }
    if (game.revealed.includes(tile)) {
      return res.status(400).json({ error: 'Tile already revealed' })
    }

    if (game.mines.has(tile)) {
      // Hit mine -> busted! Grant 8% Coinback cushion
      activeMinesGames.delete(user.id)
      const coinback = Math.round(game.stake * 0.08 * 100) / 100
      db.prepare('UPDATE users SET cashback_vault = cashback_vault + ?, win_streak = 0, last_active_at = ? WHERE id = ?').run(
        coinback,
        Date.now(),
        user.id
      )
      db.prepare(
        `INSERT INTO game_rounds (
          id, game_type, user_id, stake, payout, multiplier, risk_mode,
          server_seed_hash, server_seed, client_seed, nonce, details_json, created_at
        ) VALUES (?, 'mines', ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        game.roundId,
        user.id,
        game.stake,
        `${game.minesCount}-mines`,
        game.serverSeedHash,
        game.serverSeed,
        game.clientSeed,
        game.nonce,
        JSON.stringify({ mines: Array.from(game.mines), revealed: game.revealed }),
        Date.now()
      )
      return res.json({
        status: 'BUSTED',
        hitTile: tile,
        mines: Array.from(game.mines),
        revealed: game.revealed,
        payout: 0,
        user: formatPublicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)),
      })
    }

    game.revealed.push(tile)
    const stats = getMinesMultiplier(game.minesCount, game.revealed.length, game.houseEdge)
    const safeTotal = 25 - game.minesCount

    if (game.revealed.length >= safeTotal) {
      // Cleared entire board -> auto-cashout!
      return settleMinesWin(db, activeMinesGames, user.id, game, stats.multiplier, res, formatPublicUser)
    }

    res.json({
      status: 'SAFE',
      tile,
      revealed: game.revealed,
      currentMultiplier: stats.multiplier,
      potentialPayout: Math.round(game.stake * stats.multiplier * 100) / 100,
      nextTileProb: stats.nextTileProb,
    })
  })

  app.post('/api/games/mines/cashout', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    const game = activeMinesGames.get(user.id)
    if (!game) return res.status(400).json({ error: 'No active Mines game' })
    if (game.revealed.length === 0) {
      return res.status(400).json({ error: 'Reveal at least 1 safe tile before cashing out' })
    }
    const stats = getMinesMultiplier(game.minesCount, game.revealed.length, game.houseEdge)
    return settleMinesWin(db, activeMinesGames, user.id, game, stats.multiplier, res, formatPublicUser)
  })

  // --- Mind Power Calibration Quiz ---
  app.get('/api/games/calibration/questions', (_req, res) => {
    const rows = db.prepare('SELECT * FROM calibration_questions').all()
    res.json({ questions: rows })
  })

  app.post('/api/games/calibration/answer', (req, res) => {
    const user = requireUser(req, res)
    if (!user) return
    const { questionId, prob } = req.body || {}
    const q = db.prepare('SELECT * FROM calibration_questions WHERE id = ?').get(questionId)
    if (!q) return res.status(404).json({ error: 'Question not found' })
    const p = Math.max(0.01, Math.min(0.99, Number(prob)))
    const outcome = q.actual_outcome
    // Brier score: 0 is perfect, 0.25 is coin-flip 50%, 1.0 is maximally wrong
    const brier = Math.round((p - outcome) ** 2 * 10000) / 10000
    // Reward mind skill: up to +60 CC for sharp calibrated forecasts!
    const reward = Math.max(5, Math.round((0.35 - brier) * 200))
    const now = Date.now()
    const updatedUser = withTransaction(db, () => {
      db.prepare('UPDATE users SET balance = balance + ?, total_won = total_won + ? WHERE id = ?').run(
        reward,
        reward,
        user.id
      )
      db.prepare(
        `INSERT INTO game_rounds (
          id, game_type, user_id, stake, payout, multiplier, risk_mode,
          server_seed_hash, server_seed, client_seed, nonce, details_json, created_at
        ) VALUES (?, 'calibration', ?, 0, ?, 1, ?, 'skill', 'skill', 'skill', 1, ?, ?)`
      ).run(
        `cal-${crypto.randomUUID().slice(0, 8)}`,
        user.id,
        reward,
        q.topic,
        JSON.stringify({ questionId, forecast: p, actual: outcome, brier }),
        now
      )
      return db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)
    })

    res.json({
      questionId,
      forecast: p,
      actualOutcome: outcome,
      brierScore: brier,
      rewardCC: reward,
      explanation: q.explanation,
      user: formatPublicUser(updatedUser),
    })
  })

  // --- Provably-Fair Seed Verifier & Strategy Simulator ---
  app.post('/api/games/verify', (req, res) => {
    const { serverSeed, clientSeed, nonce, game = 'spin', riskMode = 'balanced', houseEdge = 0.04 } = req.body || {}
    if (!serverSeed || clientSeed === undefined || nonce === undefined) {
      return res.status(400).json({ error: 'serverSeed, clientSeed, and nonce are required' })
    }
    const serverSeedHash = hashSeed(String(serverSeed))
    const u = fairUniform(String(serverSeed), String(clientSeed), Number(nonce))
    if (game === 'aviator') {
      const edge = Math.max(0.01, Math.min(0.12, Number(houseEdge) || 0.03))
      const crashPoint = u < edge ? 1.0 : Math.max(1.0, Math.min(100, Math.floor(((1 - edge) / Math.max(1 - u, 1e-9)) * 100) / 100))
      return res.json({ serverSeedHash, u, crashPoint })
    }
    const roll = rollSpinWheel({ riskMode, houseEdge, serverSeed: String(serverSeed), clientSeed: String(clientSeed), nonce: Number(nonce) })
    res.json({ serverSeedHash, u, segment: roll.segment })
  })

  app.post('/api/strategy/simulate', (req, res) => {
    const sim = simulateBankrollStrategy(req.body || {})
    res.json(sim)
  })

  // --- Gamer & Ad Strategist Console Endpoints ---
  app.get('/api/strategist/overview', (_req, res) => {
    const cfg = getConfig()
    const statsByGame = db
      .prepare(
        `SELECT game_type,
                COUNT(*) as rounds,
                ROUND(SUM(stake), 2) as total_staked,
                ROUND(SUM(payout), 2) as total_payout,
                ROUND(CASE WHEN SUM(stake) > 0 THEN SUM(payout) / SUM(stake) ELSE 0 END, 4) as actual_rtp
         FROM game_rounds
         GROUP BY game_type`
      )
      .all()

    const supply = db
      .prepare(
        `SELECT
           SUM(CASE WHEN is_bot = 0 THEN balance ELSE 0 END) as human_supply,
           SUM(CASE WHEN is_bot = 1 THEN balance ELSE 0 END) as bot_supply,
           SUM(total_wagered) as total_wagered
         FROM users`
      )
      .get()

    const recentRounds = db
      .prepare(
        `SELECT g.id, g.game_type, g.stake, g.payout, g.multiplier, g.risk_mode, g.created_at,
                u.username, u.display_name
         FROM game_rounds g
         JOIN users u ON u.id = g.user_id
         ORDER BY g.created_at DESC
         LIMIT 25`
      )
      .all()

    const recentBets = db
      .prepare(
        `SELECT b.id, b.outcome, b.amount, b.prob_after, b.created_at,
                m.question, u.username, u.display_name
         FROM bets b
         JOIN markets m ON m.id = b.market_id
         JOIN users u ON u.id = b.user_id
         ORDER BY b.created_at DESC
         LIMIT 15`
      )
      .all()

    res.json({
      config: cfg,
      statsByGame,
      supply,
      recentRounds,
      recentBets,
    })
  })

  app.post('/api/strategist/config', (req, res) => {
    const admin = requireAdmin(req, res)
    if (!admin) return
    const updates = req.body || {}
    const allowed = new Set([
      'spin_house_edge',
      'aviator_house_edge',
      'mines_house_edge',
      'bots_enabled',
      'daily_refill_amount',
      'max_single_stake',
    ])
    const upsert = db.prepare('INSERT OR REPLACE INTO strategy_config (key, value) VALUES (?, ?)')
    for (const [k, v] of Object.entries(updates)) {
      if (allowed.has(k)) {
        upsert.run(k, String(v))
      }
    }
    const cfg = getConfig()
    broadcast('config:update', cfg)
    res.json({ config: cfg })
  })

  return { app, server, db, aviator, bots, wss }
}

function settleInstantRound({
  db,
  user,
  gameType,
  stake,
  basePayout,
  multiplier,
  riskMode,
  serverSeedHash,
  serverSeed,
  clientSeed,
  nonce,
  details,
  broadcast,
  formatPublicUser,
}) {
  const now = Date.now()
  const roundId = `${gameType}-${crypto.randomUUID().slice(0, 8)}`
  let finalPayout = basePayout
  let streakBonus = 0
  let cashbackEarned = 0

  const updatedUser = withTransaction(db, () => {
    const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)
    if (!fresh || fresh.balance < stake) {
      throw new Error(`Insufficient Curiosity Coins (balance: ${Math.floor(fresh?.balance ?? 0)} CC)`)
    }
    const isWin = multiplier >= 1.0
    const nextStreak = isWin ? (fresh.win_streak || 0) + 1 : 0
    if (isWin && nextStreak >= 3) {
      streakBonus = Math.round(basePayout * 0.05 * 100) / 100
    }
    finalPayout = Math.min(25000, Math.round((basePayout + streakBonus) * 100) / 100)
    if (finalPayout < stake) {
      cashbackEarned = Math.round((stake - finalPayout) * 0.08 * 100) / 100
    }

    db.prepare(
      `UPDATE users
       SET balance = balance - ? + ?,
           total_wagered = total_wagered + ?,
           total_won = total_won + ?,
           win_streak = ?,
           cashback_vault = cashback_vault + ?,
           last_active_at = ?
       WHERE id = ?`
    ).run(stake, finalPayout, stake, finalPayout, nextStreak, cashbackEarned, now, user.id)

    db.prepare(
      `INSERT INTO game_rounds (
        id, game_type, user_id, stake, payout, multiplier, risk_mode,
        server_seed_hash, server_seed, client_seed, nonce, details_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      roundId,
      gameType,
      user.id,
      stake,
      finalPayout,
      multiplier,
      String(riskMode || ''),
      serverSeedHash,
      serverSeed,
      clientSeed,
      nonce,
      JSON.stringify({ ...details, streakBonus, cashbackEarned }),
      now
    )

    db.prepare(
      `INSERT INTO txns (id, from_id, to_id, amount, category, meta_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(`txn-${crypto.randomUUID().slice(0, 8)}`, user.id, `${gameType}-house`, stake, 'GAME_STAKE', JSON.stringify({ roundId }), now)

    if (finalPayout > 0) {
      db.prepare(
        `INSERT INTO txns (id, from_id, to_id, amount, category, meta_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(`txn-${crypto.randomUUID().slice(0, 8)}`, `${gameType}-house`, user.id, finalPayout, 'GAME_PAYOUT', JSON.stringify({ roundId }), now)
    }

    return db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)
  })

  broadcast('game:activity', {
    game: gameType,
    username: user.username,
    isBot: Boolean(user.is_bot),
    stake,
    multiplier,
    payout: finalPayout,
    riskMode,
    createdAt: now,
  })

  return {
    roundId,
    payout: finalPayout,
    streakBonus,
    cashbackEarned,
    netProfit: Math.round((finalPayout - stake) * 100) / 100,
    user: formatPublicUser(updatedUser),
  }
}

function settleMinesWin(db, activeMinesGames, userId, game, mult, res, formatPublicUser) {
  activeMinesGames.delete(userId)
  const payout = Math.round(game.stake * mult * 100) / 100
  const now = Date.now()
  const updatedUser = withTransaction(db, () => {
    db.prepare('UPDATE users SET balance = balance + ?, total_won = total_won + ? WHERE id = ?').run(
      payout,
      payout,
      userId
    )
    db.prepare(
      `INSERT INTO game_rounds (
        id, game_type, user_id, stake, payout, multiplier, risk_mode,
        server_seed_hash, server_seed, client_seed, nonce, details_json, created_at
      ) VALUES (?, 'mines', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      game.roundId,
      userId,
      game.stake,
      payout,
      mult,
      `${game.minesCount}-mines`,
      game.serverSeedHash,
      game.serverSeed,
      game.clientSeed,
      game.nonce,
      JSON.stringify({ mines: Array.from(game.mines), revealed: game.revealed }),
      now
    )
    return db.prepare('SELECT * FROM users WHERE id = ?').get(userId)
  })
  return res.json({
    status: 'CASHED',
    multiplier: mult,
    payout,
    mines: Array.from(game.mines),
    revealed: game.revealed,
    user: formatPublicUser(updatedUser),
  })
}

// Start server when run directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
if (isMain) {
  const PORT = Number(process.env.PORT || 3080)
  const { server } = createArenaApp()
  server.listen(PORT, () => {
    console.log(`CuriosityArena (India Free-to-Play IPL + Games + Bots) running at http://localhost:${PORT}`)
  })
}
