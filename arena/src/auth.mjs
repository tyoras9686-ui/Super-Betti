import crypto from 'node:crypto'
import { withTransaction } from './db.mjs'

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false
  const [salt, expectedHex] = stored.split(':')
  const actual = crypto.scryptSync(password, salt, 64)
  const expected = Buffer.from(expectedHex, 'hex')
  if (actual.length !== expected.length) return false
  return crypto.timingSafeEqual(actual, expected)
}

export function issueSession(db, userId) {
  const token = `sb_${crypto.randomBytes(24).toString('hex')}`
  const now = Date.now()
  const expiresAt = now + 30 * 86400_000
  db.prepare(
    'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
  ).run(token, userId, now, expiresAt)
  return { token, expiresAt }
}

export function registerUser(db, { username, displayName, email, phone, password, preferredLang = 'en' }) {
  const cleanUser = String(username || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
  if (cleanUser.length < 3 || cleanUser.length > 24) {
    throw new Error('Username must be 3–24 letters, numbers, or underscores')
  }
  if (!password || String(password).length < 6) {
    throw new Error('Password must be at least 6 characters')
  }
  const cleanName = String(displayName || cleanUser).trim().slice(0, 40)
  const cleanEmail = email ? String(email).trim().toLowerCase() : null
  const cleanPhone = phone ? String(phone).trim() : null
  const lang = ['en', 'hi', 'ta', 'te'].includes(preferredLang) ? preferredLang : 'en'

  return withTransaction(db, () => {
    const existing = db
      .prepare('SELECT id FROM users WHERE username = ? OR (email IS NOT NULL AND email = ?)')
      .get(cleanUser, cleanEmail)
    if (existing) {
      throw new Error('Username or email is already registered')
    }

    const id = `usr-${crypto.randomUUID().slice(0, 10)}`
    const now = Date.now()
    const startBalance = 2500
    const passHash = hashPassword(String(password))

    db.prepare(`
      INSERT INTO users (
        id, username, display_name, email, phone, password_hash, preferred_lang,
        balance, is_bot, role, last_refill_at, session_started_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'player', ?, ?, ?)
    `).run(id, cleanUser, cleanName, cleanEmail, cleanPhone, passHash, lang, startBalance, now, now, now)

    db.prepare(`
      INSERT INTO txns (id, from_id, to_id, amount, category, meta_json, created_at)
      VALUES (?, 'BANK', ?, ?, 'SIGNUP_BONUS', '{}', ?)
    `).run(`txn-${crypto.randomUUID().slice(0, 8)}`, id, startBalance, now)

    const session = issueSession(db, id)
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id)
    return { user, token: session.token, expiresAt: session.expiresAt }
  })
}

export function loginUser(db, { identifier, password }) {
  const idClean = String(identifier || '').trim().toLowerCase()
  if (!idClean || !password) {
    throw new Error('Username/email and password are required')
  }
  const user = db
    .prepare('SELECT * FROM users WHERE lower(username) = ? OR lower(email) = ? OR phone = ? LIMIT 1')
    .get(idClean, idClean, String(identifier).trim())

  if (!user || !user.password_hash || !verifyPassword(String(password), user.password_hash)) {
    throw new Error('Invalid username/email or password')
  }

  const session = issueSession(db, user.id)
  return { user, token: session.token, expiresAt: session.expiresAt }
}

export function loginByIdOnly(db, { playerId, displayName, preferredLang = 'en' }) {
  const cleanId = String(playerId || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
  if (cleanId.length < 3 || cleanId.length > 24) {
    throw new Error('Player ID must be 3–24 letters, numbers, - or _')
  }
  const lang = ['en', 'hi', 'ta', 'te'].includes(preferredLang) ? preferredLang : 'en'

  return withTransaction(db, () => {
    let user = db
      .prepare('SELECT * FROM users WHERE lower(id) = ? OR lower(username) = ? LIMIT 1')
      .get(cleanId, cleanId)

    if (!user) {
      const now = Date.now()
      const startBalance = 2500
      const cleanName = String(displayName || cleanId.toUpperCase()).trim().slice(0, 40)
      db.prepare(`
        INSERT INTO users (
          id, username, display_name, preferred_lang,
          balance, is_bot, role, last_refill_at, session_started_at, created_at
        ) VALUES (?, ?, ?, ?, ?, 0, 'player', ?, ?, ?)
      `).run(cleanId, cleanId, cleanName, lang, startBalance, now, now, now)

      db.prepare(`
        INSERT INTO txns (id, from_id, to_id, amount, category, meta_json, created_at)
        VALUES (?, 'BANK', ?, ?, 'SIGNUP_BONUS', '{}', ?)
      `).run(`txn-${crypto.randomUUID().slice(0, 8)}`, cleanId, startBalance, now)

      user = db.prepare('SELECT * FROM users WHERE id = ?').get(cleanId)
    }

    const session = issueSession(db, user.id)
    return { user, token: session.token, expiresAt: session.expiresAt, isNew: true }
  })
}

export function updateProfile(db, userId, { displayName, bio, preferredLang, avatarUrl }) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId)
  if (!user) throw new Error('User not found')

  const nextName = displayName !== undefined ? String(displayName).trim().slice(0, 40) : user.display_name
  if (!nextName) throw new Error('Display name cannot be empty')
  const nextBio = bio !== undefined ? String(bio).trim().slice(0, 160) : (user.bio || '')
  const nextLang =
    preferredLang && ['en', 'hi', 'ta', 'te'].includes(preferredLang)
      ? preferredLang
      : user.preferred_lang || 'en'
  const nextAvatar =
    avatarUrl !== undefined ? String(avatarUrl).trim().slice(0, 300) : (user.avatar_url || '')

  db.prepare(
    'UPDATE users SET display_name = ?, bio = ?, preferred_lang = ?, avatar_url = ? WHERE id = ?'
  ).run(nextName, nextBio, nextLang, nextAvatar, userId)

  return db.prepare('SELECT * FROM users WHERE id = ?').get(userId)
}

export function getUserHistory(db, userId) {
  const bets = db
    .prepare(
      `SELECT b.id, b.market_id, b.outcome, b.amount, b.shares, b.prob_after, b.created_at, m.question
       FROM bets b
       JOIN markets m ON m.id = b.market_id
       WHERE b.user_id = ?
       ORDER BY b.created_at DESC
       LIMIT 25`
    )
    .all(userId)

  const games = db
    .prepare(
      `SELECT id, game_type, stake, payout, multiplier, risk_mode, created_at
       FROM game_rounds
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 25`
    )
    .all(userId)

  const txns = db
    .prepare(
      `SELECT id, from_id, to_id, amount, category, created_at
       FROM txns
       WHERE from_id = ? OR to_id = ?
       ORDER BY created_at DESC
       LIMIT 25`
    )
    .all(userId, userId)

  return { bets, games, txns }
}
