import crypto from 'node:crypto'
import { withTransaction } from './db.mjs'

export function buildUserBehaviorRow(u, betStats, gameStats) {
  const totalWagered = Math.round((u.total_wagered ?? 0) * 100) / 100
  const totalWon = Math.round((u.total_won ?? 0) * 100) / 100
  const roundsCount = gameStats?.rounds || 0
  const betsCount = betStats?.bets || 0
  const winsCount = gameStats?.wins || 0
  const avgGameStake = gameStats?.avg_stake || 0
  const avgBetStake = betStats?.avg_amount || 0
  const totalEvents = roundsCount + betsCount
  const avgStake = totalEvents > 0
    ? Math.round((((avgGameStake * roundsCount) + (avgBetStake * betsCount)) / totalEvents) * 100) / 100
    : 0
  const winRatePct = roundsCount > 0 ? Math.round((winsCount / roundsCount) * 1000) / 10 : 0
  const netPnl = Math.round((totalWon - totalWagered) * 100) / 100

  let riskTier = 'Steady'
  if (avgStake >= 250) riskTier = 'High-Roller'
  else if (avgStake >= 50) riskTier = 'Balanced'

  const favoriteGame = gameStats?.top_game || (betsCount > 0 ? 'markets' : 'none')

  return {
    id: u.id,
    username: u.username,
    displayName: u.display_name,
    email: u.email || null,
    phone: u.phone || null,
    role: u.role,
    status: u.status || 'active',
    isBot: Boolean(u.is_bot),
    biometricEnabled: Boolean(u.biometric_enabled),
    preferredLang: u.preferred_lang || 'en',
    balance: Math.round((u.balance ?? 0) * 100) / 100,
    totalWagered,
    totalWon,
    netPnl,
    betsCount,
    roundsCount,
    avgStake,
    winRatePct,
    favoriteGame,
    riskTier,
    lastActiveAt: u.last_active_at || u.created_at,
    createdAt: u.created_at,
  }
}

export function getAdminDashboard(db, getConfig, listMarketsFn, listCricketFn) {
  const usersRaw = db.prepare('SELECT * FROM users ORDER BY is_bot ASC, last_active_at DESC, created_at DESC').all()
  const betAgg = db
    .prepare(
      `SELECT user_id, COUNT(*) as bets, AVG(ABS(amount)) as avg_amount
       FROM bets GROUP BY user_id`
    )
    .all()
  const gameAgg = db
    .prepare(
      `SELECT user_id,
              COUNT(*) as rounds,
              SUM(CASE WHEN payout > stake THEN 1 ELSE 0 END) as wins,
              AVG(stake) as avg_stake
       FROM game_rounds GROUP BY user_id`
    )
    .all()
  const favGames = db
    .prepare(
      `SELECT user_id, game_type, COUNT(*) as cnt
       FROM game_rounds GROUP BY user_id, game_type ORDER BY cnt DESC`
    )
    .all()

  const betMap = Object.fromEntries(betAgg.map((r) => [r.user_id, r]))
  const gameMap = Object.fromEntries(gameAgg.map((r) => [r.user_id, { ...r }]))
  for (const fg of favGames) {
    if (gameMap[fg.user_id] && !gameMap[fg.user_id].top_game) {
      gameMap[fg.user_id].top_game = fg.game_type
    }
  }

  const users = usersRaw.map((u) => buildUserBehaviorRow(u, betMap[u.id], gameMap[u.id]))
  const markets = listMarketsFn(db)
  const matches = listCricketFn(db)
  const rooms = db.prepare('SELECT * FROM rooms ORDER BY created_at DESC LIMIT 30').all().map((r) => ({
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
  }))

  const statsByGame = db
    .prepare(
      `SELECT game_type,
              COUNT(*) as rounds,
              ROUND(SUM(stake), 2) as total_staked,
              ROUND(SUM(payout), 2) as total_payout,
              ROUND(MAX(multiplier), 2) as top_multiplier,
              ROUND(CASE WHEN SUM(stake) > 0 THEN SUM(payout) / SUM(stake) ELSE 0 END, 4) as actual_rtp
       FROM game_rounds
       GROUP BY game_type`
    )
    .all()

  const recentRounds = db
    .prepare(
      `SELECT g.id, g.game_type, g.user_id, g.stake, g.payout, g.multiplier, g.risk_mode, g.created_at,
              u.username, u.display_name, u.is_bot
       FROM game_rounds g
       JOIN users u ON u.id = g.user_id
       ORDER BY g.created_at DESC
       LIMIT 35`
    )
    .all()

  const recentBets = db
    .prepare(
      `SELECT b.id, b.user_id, b.market_id, b.outcome, b.amount, b.prob_after, b.created_at,
              m.question, u.username, u.display_name
       FROM bets b
       JOIN markets m ON m.id = b.market_id
       JOIN users u ON u.id = b.user_id
       ORDER BY b.created_at DESC
       LIMIT 30`
    )
    .all()

  const dayAgo = Date.now() - 86400_000
  const humanUsers = users.filter((u) => !u.isBot)
  const summary = {
    totalUsers: users.length,
    humanUsers: humanUsers.length,
    biometricUsers: users.filter((u) => u.biometricEnabled).length,
    active24h: users.filter((u) => (u.lastActiveAt || 0) >= dayAgo).length,
    totalMarkets: markets.length,
    openMarkets: markets.filter((m) => !m.isResolved).length,
    liveMatches: matches.filter((m) => m.status === 'LIVE').length,
    totalMatches: matches.length,
    totalRooms: rooms.length,
    totalRoundsCount: statsByGame.reduce((s, g) => s + (g.rounds || 0), 0),
    totalBetsCount: betAgg.reduce((s, b) => s + (b.bets || 0), 0),
    totalHumanSupply: Math.round(humanUsers.reduce((s, u) => s + u.balance, 0)),
    totalVolume: Math.round(users.reduce((s, u) => s + u.totalWagered, 0)),
  }

  return {
    summary,
    users,
    games: { statsByGame, recentRounds },
    markets,
    matches,
    rooms,
    recentBets,
    config: getConfig(),
  }
}

export function getAdminUserDetail(db, userId) {
  const user = db.prepare('SELECT * FROM users WHERE id = ? OR lower(username) = ? LIMIT 1').get(userId, String(userId).toLowerCase())
  if (!user) throw new Error('User not found')

  const betAgg = db.prepare('SELECT COUNT(*) as bets, AVG(ABS(amount)) as avg_amount FROM bets WHERE user_id = ?').get(user.id)
  const gameAgg = db
    .prepare(
      `SELECT COUNT(*) as rounds, SUM(CASE WHEN payout > stake THEN 1 ELSE 0 END) as wins, AVG(stake) as avg_stake
       FROM game_rounds WHERE user_id = ?`
    )
    .get(user.id)
  const top = db
    .prepare('SELECT game_type, COUNT(*) as cnt FROM game_rounds WHERE user_id = ? GROUP BY game_type ORDER BY cnt DESC LIMIT 1')
    .get(user.id)

  const summary = buildUserBehaviorRow(user, betAgg, { ...gameAgg, top_game: top?.game_type })

  const bets = db
    .prepare(
      `SELECT b.id, b.market_id, b.outcome, b.amount, b.shares, b.prob_after, b.created_at, m.question
       FROM bets b JOIN markets m ON m.id = b.market_id
       WHERE b.user_id = ? ORDER BY b.created_at DESC LIMIT 30`
    )
    .all(user.id)

  const gameRounds = db
    .prepare(
      `SELECT id, game_type, stake, payout, multiplier, risk_mode, created_at
       FROM game_rounds WHERE user_id = ? ORDER BY created_at DESC LIMIT 30`
    )
    .all(user.id)

  const txns = db
    .prepare(
      `SELECT id, from_id, to_id, amount, category, created_at
       FROM txns WHERE from_id = ? OR to_id = ? ORDER BY created_at DESC LIMIT 30`
    )
    .all(user.id, user.id)

  const passkeys = db
    .prepare('SELECT credential_id, device_label, created_at FROM user_passkeys WHERE user_id = ? ORDER BY created_at DESC')
    .all(user.id)

  return { user: summary, bets, gameRounds, txns, passkeys }
}

export function applyAdminUserAction(db, userId, { action, amount, status, role }) {
  const user = db.prepare('SELECT * FROM users WHERE id = ? OR lower(username) = ? LIMIT 1').get(userId, String(userId).toLowerCase())
  if (!user) throw new Error('User not found')
  const now = Date.now()

  return withTransaction(db, () => {
    if (action === 'adjust_balance') {
      const delta = Math.round(Number(amount) * 100) / 100
      if (!Number.isFinite(delta) || delta === 0) throw new Error('Non-zero balance delta required')
      const nextBal = Math.max(0, Math.round((user.balance + delta) * 100) / 100)
      db.prepare('UPDATE users SET balance = ? WHERE id = ?').run(nextBal, user.id)
      db.prepare(
        `INSERT INTO txns (id, from_id, to_id, amount, category, meta_json, created_at)
         VALUES (?, ?, ?, ?, 'ADMIN_ADJUSTMENT', '{}', ?)`
      ).run(`txn-${crypto.randomUUID().slice(0, 8)}`, delta > 0 ? 'ADMIN' : user.id, delta > 0 ? user.id : 'ADMIN', Math.abs(delta), now)
    } else if (action === 'set_status') {
      const nextStatus = status === 'suspended' ? 'suspended' : 'active'
      db.prepare('UPDATE users SET status = ? WHERE id = ?').run(nextStatus, user.id)
    } else if (action === 'set_role') {
      const nextRole = role === 'admin' ? 'admin' : 'player'
      db.prepare('UPDATE users SET role = ? WHERE id = ?').run(nextRole, user.id)
    } else {
      throw new Error('Unknown admin action')
    }
    return getAdminUserDetail(db, user.id)
  })
}
