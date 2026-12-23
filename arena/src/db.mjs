import { DatabaseSync } from 'node:sqlite'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

export function hashApiKey(key) {
  return crypto.createHash('sha256').update(key).digest('hex')
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function createDatabase(dbPath = path.join(process.cwd(), 'data', 'arena.sqlite')) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  }
  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA journal_mode = WAL;')
  db.exec('PRAGMA foreign_keys = ON;')

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      bio TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      preferred_lang TEXT NOT NULL DEFAULT 'en',
      password_hash TEXT,
      biometric_enabled INTEGER NOT NULL DEFAULT 0,
      biometric_cred_id TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      balance REAL NOT NULL DEFAULT 1000,
      is_bot INTEGER NOT NULL DEFAULT 0,
      role TEXT NOT NULL DEFAULT 'player',
      api_key_hash TEXT,
      total_wagered REAL NOT NULL DEFAULT 0,
      total_won REAL NOT NULL DEFAULT 0,
      cashback_vault REAL NOT NULL DEFAULT 0,
      win_streak INTEGER NOT NULL DEFAULT 0,
      last_refill_at INTEGER NOT NULL DEFAULT 0,
      last_active_at INTEGER NOT NULL DEFAULT 0,
      session_started_at INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_passkeys (
      credential_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      public_key_b64 TEXT NOT NULL DEFAULT '',
      device_label TEXT NOT NULL DEFAULT 'Device Biometric',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS rooms (
      code TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      host_user_id TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'cricket',
      game_type TEXT NOT NULL DEFAULT 'cricket',
      entry_stake REAL NOT NULL DEFAULT 50,
      max_players INTEGER NOT NULL DEFAULT 20,
      status TEXT NOT NULL DEFAULT 'open',
      members_json TEXT NOT NULL DEFAULT '[]',
      plays_json TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cricket_matches (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      league TEXT NOT NULL,
      team_a TEXT NOT NULL,
      team_b TEXT NOT NULL,
      team_a_short TEXT NOT NULL,
      team_b_short TEXT NOT NULL,
      venue TEXT NOT NULL,
      status TEXT NOT NULL, -- LIVE, UPCOMING, FINISHED
      score_a INTEGER NOT NULL DEFAULT 0,
      wickets_a INTEGER NOT NULL DEFAULT 0,
      balls_a INTEGER NOT NULL DEFAULT 0,
      score_b INTEGER NOT NULL DEFAULT 0,
      wickets_b INTEGER NOT NULL DEFAULT 0,
      balls_b INTEGER NOT NULL DEFAULT 0,
      innings INTEGER NOT NULL DEFAULT 1,
      batting_team TEXT NOT NULL,
      target INTEGER,
      fair_win_prob_a REAL NOT NULL DEFAULT 0.52,
      last_ball_event TEXT NOT NULL DEFAULT 'Match about to begin',
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS markets (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      category TEXT NOT NULL, -- cricket, sharemarket, curiosity
      question TEXT NOT NULL,
      description TEXT NOT NULL,
      match_id TEXT,
      pool_yes REAL NOT NULL,
      pool_no REAL NOT NULL,
      p REAL NOT NULL DEFAULT 0.5,
      liquidity REAL NOT NULL,
      volume REAL NOT NULL DEFAULT 0,
      is_resolved INTEGER NOT NULL DEFAULT 0,
      resolution TEXT, -- YES, NO, MKT, CANCEL
      resolution_prob REAL,
      close_time INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bets (
      id TEXT PRIMARY KEY,
      market_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      outcome TEXT NOT NULL, -- YES, NO
      amount REAL NOT NULL,
      remaining_amount REAL NOT NULL DEFAULT 0,
      shares REAL NOT NULL,
      prob_before REAL NOT NULL,
      prob_after REAL NOT NULL,
      limit_prob REAL,
      is_filled INTEGER NOT NULL DEFAULT 1,
      is_cancelled INTEGER NOT NULL DEFAULT 0,
      is_redemption INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (market_id) REFERENCES markets(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS positions (
      market_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      yes_shares REAL NOT NULL DEFAULT 0,
      no_shares REAL NOT NULL DEFAULT 0,
      invested REAL NOT NULL DEFAULT 0,
      payout REAL NOT NULL DEFAULT 0,
      PRIMARY KEY (market_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS txns (
      id TEXT PRIMARY KEY,
      from_id TEXT NOT NULL,
      to_id TEXT NOT NULL,
      amount REAL NOT NULL,
      category TEXT NOT NULL,
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS game_rounds (
      id TEXT PRIMARY KEY,
      game_type TEXT NOT NULL, -- spin, aviator, mines, calibration
      user_id TEXT NOT NULL,
      stake REAL NOT NULL,
      payout REAL NOT NULL,
      multiplier REAL NOT NULL,
      risk_mode TEXT NOT NULL,
      server_seed_hash TEXT NOT NULL,
      server_seed TEXT NOT NULL,
      client_seed TEXT NOT NULL,
      nonce INTEGER NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS calibration_questions (
      id TEXT PRIMARY KEY,
      topic TEXT NOT NULL, -- cricket, sharemarket, science
      prompt TEXT NOT NULL,
      actual_outcome INTEGER NOT NULL, -- 1 or 0
      explanation TEXT NOT NULL,
      difficulty TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS strategy_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cricket_micro_bets (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      scope TEXT NOT NULL, -- ball | over
      innings INTEGER NOT NULL,
      target_over INTEGER NOT NULL,
      target_ball INTEGER,
      pick TEXT NOT NULL,
      stake REAL NOT NULL,
      multiplier REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING', -- PENDING | WON | LOST | VOID
      payout REAL NOT NULL DEFAULT 0,
      actual_outcome TEXT,
      created_at INTEGER NOT NULL,
      settled_at INTEGER
    );
  `)

  // Safe migrations for pre-existing local SQLite databases
  const existingCols = new Set(db.prepare('PRAGMA table_info(users)').all().map((r) => r.name))
  const migrations = [
    ['email', 'ALTER TABLE users ADD COLUMN email TEXT'],
    ['phone', 'ALTER TABLE users ADD COLUMN phone TEXT'],
    ['bio', "ALTER TABLE users ADD COLUMN bio TEXT NOT NULL DEFAULT ''"],
    ['avatar_url', "ALTER TABLE users ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''"],
    ['preferred_lang', "ALTER TABLE users ADD COLUMN preferred_lang TEXT NOT NULL DEFAULT 'en'"],
    ['password_hash', 'ALTER TABLE users ADD COLUMN password_hash TEXT'],
    ['biometric_enabled', 'ALTER TABLE users ADD COLUMN biometric_enabled INTEGER NOT NULL DEFAULT 0'],
    ['biometric_cred_id', 'ALTER TABLE users ADD COLUMN biometric_cred_id TEXT'],
    ['status', "ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active'"],
    ['last_active_at', 'ALTER TABLE users ADD COLUMN last_active_at INTEGER NOT NULL DEFAULT 0'],
    ['cashback_vault', 'ALTER TABLE users ADD COLUMN cashback_vault REAL NOT NULL DEFAULT 0'],
    ['win_streak', 'ALTER TABLE users ADD COLUMN win_streak INTEGER NOT NULL DEFAULT 0'],
  ]
  for (const [col, sql] of migrations) {
    if (!existingCols.has(col)) {
      db.exec(sql)
    }
  }

  const matchCols = new Set(db.prepare('PRAGMA table_info(cricket_matches)').all().map((r) => r.name))
  const matchMigrations = [
    ['recent_balls_json', "ALTER TABLE cricket_matches ADD COLUMN recent_balls_json TEXT NOT NULL DEFAULT '[\"1\",\"4\",\"•\",\"6\",\"2\",\"1\"]'"],
    ['over_balls_json', "ALTER TABLE cricket_matches ADD COLUMN over_balls_json TEXT NOT NULL DEFAULT '[]'"],
    ['over_summary_json', "ALTER TABLE cricket_matches ADD COLUMN over_summary_json TEXT NOT NULL DEFAULT '[]'"],
  ]
  for (const [col, sql] of matchMigrations) {
    if (!matchCols.has(col)) db.exec(sql)
  }

  const roomCols = new Set(db.prepare('PRAGMA table_info(rooms)').all().map((r) => r.name))
  const roomMigrations = [
    ['game_type', "ALTER TABLE rooms ADD COLUMN game_type TEXT NOT NULL DEFAULT 'cricket'"],
    ['entry_stake', 'ALTER TABLE rooms ADD COLUMN entry_stake REAL NOT NULL DEFAULT 50'],
    ['max_players', 'ALTER TABLE rooms ADD COLUMN max_players INTEGER NOT NULL DEFAULT 20'],
    ['status', "ALTER TABLE rooms ADD COLUMN status TEXT NOT NULL DEFAULT 'open'"],
    ['plays_json', "ALTER TABLE rooms ADD COLUMN plays_json TEXT NOT NULL DEFAULT '[]'"],
  ]
  for (const [col, sql] of roomMigrations) {
    if (!roomCols.has(col)) db.exec(sql)
  }

  return db
}

const txDepths = new WeakMap()

export function withTransaction(db, fn) {
  const depth = txDepths.get(db) || 0
  txDepths.set(db, depth + 1)
  const spName = `sp_${depth}`
  if (depth === 0) {
    db.exec('BEGIN IMMEDIATE')
  } else {
    db.exec(`SAVEPOINT ${spName}`)
  }
  try {
    const result = fn()
    if (depth === 0) {
      db.exec('COMMIT')
    } else {
      db.exec(`RELEASE ${spName}`)
    }
    return result
  } catch (err) {
    if (depth === 0) {
      db.exec('ROLLBACK')
    } else {
      db.exec(`ROLLBACK TO ${spName}`)
      db.exec(`RELEASE ${spName}`)
    }
    throw err
  } finally {
    if (depth === 0) txDepths.delete(db)
    else txDepths.set(db, depth)
  }
}

export function ensureAdminAccount(db) {
  const adminPass = process.env.ADMIN_PASSWORD || 'BettiAdmin@2026'
  const existing = db.prepare("SELECT id, password_hash FROM users WHERE id = 'superadmin' OR username = 'superadmin'").get()
  const now = Date.now()
  if (!existing) {
    db.prepare(`
      INSERT INTO users (
        id, username, display_name, password_hash, balance, is_bot, role, status,
        api_key_hash, last_refill_at, last_active_at, session_started_at, created_at
      ) VALUES ('superadmin', 'superadmin', 'Super Admin', ?, 250000, 0, 'admin', 'active', ?, ?, ?, ?, ?)
    `).run(hashPassword(adminPass), hashApiKey('superadmin-local-key'), now, now, now, now)
  } else if (!existing.password_hash) {
    db.prepare("UPDATE users SET password_hash = ?, role = 'admin', status = 'active' WHERE id = ?").run(
      hashPassword(adminPass),
      existing.id
    )
  }

  const roomCount = db.prepare('SELECT COUNT(*) as cnt FROM rooms').get().cnt
  if (roomCount === 0) {
    const insRoom = db.prepare(`
      INSERT INTO rooms (code, title, host_user_id, category, game_type, entry_stake, max_players, status, members_json, plays_json, created_at)
      VALUES (?, ?, 'superadmin', ?, ?, ?, ?, 'open', ?, '[]', ?)
    `)
    const starterMembers = JSON.stringify([
      { id: 'superadmin', username: 'superadmin', displayName: 'Super Admin' },
      { id: 'p-rohan', username: 'rohan_mehta', displayName: 'Rohan Mehta' },
    ])
    insRoom.run('SB-IPL1', 'IPL MI vs CSK Watch Room', 'cricket', 'cricket', 50, 30, starterMembers, now)
    insRoom.run('SB-SPIN', 'Spin & Win VIP Lounge', 'spin', 'spin', 50, 25, starterMembers, now - 60000)
    insRoom.run('SB-AV88', 'Aviator Squad Flight', 'aviator', 'aviator', 100, 25, starterMembers, now - 120000)
  }
}

export function seedDatabase(db) {
  ensureAdminAccount(db)
  const userCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get().cnt
  if (userCount > 1) return { botKeys: {} }

  const now = Date.now()
  const botAccounts = [
    { id: 'bot-odds-maker', username: 'rohan_mehta', displayName: 'Rohan Mehta', balance: 500000, role: 'player' },
    { id: 'bot-nifty-quant', username: 'ananya_v', displayName: 'Ananya Verma', balance: 250000, role: 'player' },
    { id: 'bot-spin-pro', username: 'vikram_singh', displayName: 'Vikram Singh', balance: 120000, role: 'player' },
    { id: 'bot-aviator-ace', username: 'priya_nair', displayName: 'Priya Nair', balance: 150000, role: 'player' },
    { id: 'bot-cricket-guru', username: 'karthik_iyer', displayName: 'Karthik Iyer', balance: 180000, role: 'player' },
  ]

  const botKeys = {}
  const insertUser = db.prepare(`
    INSERT INTO users (id, username, display_name, balance, is_bot, role, api_key_hash, last_refill_at, session_started_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  // Human default player + strategist admin
  insertUser.run('player-you', 'aarav_play', 'Aarav (You)', 2500, 0, 'player', hashApiKey('player-local-key'), now, now, now)
  insertUser.run('admin-strategist', 'strategist', 'Lead Strategist', 100000, 0, 'admin', hashApiKey('admin-local-key'), now, now, now)

  for (const b of botAccounts) {
    const rawKey = `bot-key-${b.id}`
    botKeys[b.id] = rawKey
    insertUser.run(b.id, b.username, b.displayName, b.balance, 1, b.role, hashApiKey(rawKey), now, now, now)
  }

  // Seed default strategy configuration
  const defaultConfig = {
    spin_house_edge: '0.04',
    aviator_house_edge: '0.03',
    mines_house_edge: '0.03',
    bots_enabled: 'true',
    bot_tick_ms: '3500',
    daily_refill_amount: '1000',
    small_stake_cap: '100',
    big_stake_threshold: '500',
    max_single_stake: '5000',
  }
  const insertCfg = db.prepare('INSERT OR REPLACE INTO strategy_config (key, value) VALUES (?, ?)')
  for (const [k, v] of Object.entries(defaultConfig)) {
    insertCfg.run(k, v)
  }

  // Seed live + upcoming Cricket matches (IPL & International Cricket currently live/active style)
  const insertMatch = db.prepare(`
    INSERT INTO cricket_matches (
      id, title, league, team_a, team_b, team_a_short, team_b_short, venue,
      status, score_a, wickets_a, balls_a, score_b, wickets_b, balls_b,
      innings, batting_team, target, fair_win_prob_a, last_ball_event, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  insertMatch.run(
    'ipl-mi-csk-live',
    'Mumbai Indians vs Chennai Super Kings',
    'IPL T20',
    'Mumbai Indians',
    'Chennai Super Kings',
    'MI',
    'CSK',
    'Wankhede Stadium, Mumbai',
    'LIVE',
    186, 6, 120, // MI 186/6 in 20.0 overs
    118, 3, 78,  // CSK 118/3 in 13.0 overs (needs 69 off 42 balls)
    2,
    'CSK',
    187,
    0.46, // MI win prob ~46%, CSK ~54%
    '13.0 ov: FOUR! Ruturaj drives through covers — CSK need 69 off 42 balls',
    now
  )

  insertMatch.run(
    'ipl-rcb-kkr-live',
    'Royal Challengers Bengaluru vs Kolkata Knight Riders',
    'IPL T20',
    'Royal Challengers Bengaluru',
    'Kolkata Knight Riders',
    'RCB',
    'KKR',
    'M. Chinnaswamy Stadium, Bengaluru',
    'LIVE',
    92, 2, 54, // RCB 92/2 in 9.0 overs
    0, 0, 0,
    1,
    'RCB',
    null,
    0.58,
    '9.0 ov: SIX! Kohli flicks over deep square leg — Run Rate 10.22',
    now
  )

  insertMatch.run(
    'ind-aus-t20-upcoming',
    'India vs Australia — T20 International Series',
    'ICC T20I',
    'India',
    'Australia',
    'IND',
    'AUS',
    'Narendra Modi Stadium, Ahmedabad',
    'UPCOMING',
    0, 0, 0,
    0, 0, 0,
    1,
    'IND',
    null,
    0.61,
    'Toss at 7:00 PM IST — Dew expected in 2nd innings',
    now
  )

  // Seed Prediction Markets: ONLY Cricket Live, Share Market, and Mind Curiosity (ZERO Politics!)
  const insertMarket = db.prepare(`
    INSERT INTO markets (
      id, slug, category, question, description, match_id,
      pool_yes, pool_no, p, liquidity, volume, is_resolved, close_time, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `)

  const day = 86400_000
  const seedMarkets = [
    // Cricket live markets
    {
      id: 'mkt-mi-csk-win',
      slug: 'mi-vs-csk-winner-live',
      category: 'cricket',
      question: 'IPL LIVE: Will Mumbai Indians beat Chennai Super Kings?',
      description: 'Resolves YES if MI defends 186/6 at Wankhede. Live CPMM odds track chasing run-rate & wickets in hand.',
      matchId: 'ipl-mi-csk-live',
      yesProb: 0.46,
      liq: 2000,
    },
    {
      id: 'mkt-mi-csk-lastover',
      slug: 'mi-csk-finish-last-over',
      category: 'cricket',
      question: 'MI vs CSK: Will the chase go into the 20th over?',
      description: 'Resolves YES if at least 1 ball of over 19.1–20.0 is bowled in the 2nd innings.',
      matchId: 'ipl-mi-csk-live',
      yesProb: 0.64,
      liq: 1200,
    },
    {
      id: 'mkt-rcb-200',
      slug: 'rcb-score-200-plus-vs-kkr',
      category: 'cricket',
      question: 'RCB vs KKR LIVE: Will RCB score 200+ runs in 1st innings?',
      description: 'Chinnaswamy batting paradise — RCB currently 92/2 after 9 overs. Resolves YES if 1st innings total >= 200.',
      matchId: 'ipl-rcb-kkr-live',
      yesProb: 0.62,
      liq: 1500,
    },
    {
      id: 'mkt-rcb-kkr-win',
      slug: 'rcb-vs-kkr-winner-live',
      category: 'cricket',
      question: 'IPL LIVE: Will Royal Challengers Bengaluru defeat KKR?',
      description: 'Resolves YES if RCB wins tonight’s match (Super Over counts).',
      matchId: 'ipl-rcb-kkr-live',
      yesProb: 0.58,
      liq: 1800,
    },
    {
      id: 'mkt-ind-aus-win',
      slug: 'india-beat-australia-t20i',
      category: 'cricket',
      question: 'ICC T20I: Will India defeat Australia in Ahmedabad?',
      description: 'Pre-match market for India vs Australia T20I clash.',
      matchId: 'ind-aus-t20-upcoming',
      yesProb: 0.61,
      liq: 1500,
    },

    // Share Market & Macro Predictions
    {
      id: 'mkt-nifty-25k',
      slug: 'nifty-50-close-above-25000-friday',
      category: 'sharemarket',
      question: 'Share Market: Will NIFTY 50 close above 25,000 this Friday?',
      description: 'NSE official closing print on Friday 3:30 PM IST. Great for practicing market trend & volatility estimation.',
      matchId: null,
      yesProb: 0.54,
      liq: 2000,
    },
    {
      id: 'mkt-banknifty-gain',
      slug: 'bank-nifty-outperform-nifty-week',
      category: 'sharemarket',
      question: 'Share Market: Will BANK NIFTY beat NIFTY 50 % return this week?',
      description: 'Compares weekly percentage gain of BANKNIFTY vs NIFTY50.',
      matchId: null,
      yesProb: 0.48,
      liq: 1200,
    },
    {
      id: 'mkt-gold-mcx',
      slug: 'mcx-gold-hit-new-high-this-month',
      category: 'sharemarket',
      question: 'Commodities: Will Gold break a fresh all-time high this month?',
      description: 'Spot & MCX Gold macro hedge sentiment forecast.',
      matchId: null,
      yesProb: 0.57,
      liq: 1000,
    },
    {
      id: 'mkt-tata-ev',
      slug: 'indian-auto-index-green-next-session',
      category: 'sharemarket',
      question: 'NSE Auto Index: Will Nifty Auto close in green next trading day?',
      description: 'Daily directional forecasting practice based on global cues & domestic auto sales.',
      matchId: null,
      yesProb: 0.52,
      liq: 1000,
    },

    // Mind Power & Science / Tech Curiosity Predictions
    {
      id: 'mkt-isro-launch',
      slug: 'isro-next-orbital-mission-success',
      category: 'curiosity',
      question: 'Space & Mind: Will ISRO’s next scheduled orbital launch succeed on first attempt?',
      description: 'Base-rate reasoning exercise using PSLV/LVM3 historical reliability.',
      matchId: null,
      yesProb: 0.88,
      liq: 1200,
    },
    {
      id: 'mkt-ai-benchmark',
      slug: 'open-weight-model-top-coding-arena',
      category: 'curiosity',
      question: 'Tech Curiosity: Will an open-weight AI model enter Top-3 on Coding Arena this quarter?',
      description: 'Track AI progress using calibrated forecasting.',
      matchId: null,
      yesProb: 0.67,
      liq: 1000,
    },
  ]

  for (const m of seedMarkets) {
    // At p=0.5, P = NO / (YES + NO). To initialize pool at yesProb with liquidity L:
    // keep k = YES * NO = L^2, so YES = L * sqrt((1 - P)/P), NO = L * sqrt(P/(1 - P))
    const poolYes = m.liq * Math.sqrt((1 - m.yesProb) / m.yesProb)
    const poolNo = m.liq * Math.sqrt(m.yesProb / (1 - m.yesProb))
    insertMarket.run(
      m.id,
      m.slug,
      m.category,
      m.question,
      m.description,
      m.matchId,
      poolYes,
      poolNo,
      0.5,
      m.liq,
      Math.round(m.liq * 0.4),
      now + 7 * day,
      now
    )
  }

  // Seed Calibration / Mind-Power Quiz Questions (for Brier Score training)
  const insertCal = db.prepare(`
    INSERT INTO calibration_questions (id, topic, prompt, actual_outcome, explanation, difficulty)
    VALUES (?, ?, ?, ?, ?, ?)
  `)
  const calQuestions = [
    ['cal-1', 'cricket', 'Historically in IPL at Wankhede Stadium (Mumbai), does the chasing team win more than 50% of completed T20 matches?', 1, 'Due to dew and true bounce under lights, chasing teams at Wankhede have won ~55% of IPL games.', 'Medium'],
    ['cal-2', 'sharemarket', 'Over a rolling 10-year window in India, has the NIFTY 50 Total Return Index beaten fixed-deposit returns more than 75% of the time?', 1, 'Across 10-year rolling horizons since 1999, NIFTY 50 TRI outperformed 7% FDs in over 85% of windows.', 'Easy'],
    ['cal-3', 'cricket', 'In T20 cricket, if a chasing team needs 12 runs per over for the last 4 overs with 5 wickets left, is their historical win probability above 50%?', 0, 'Asking rate of 12 RPO in death overs typically yields ~28–36% win probability depending on batters set at the crease.', 'Hard'],
    ['cal-4', 'science', 'If you flip a fair coin 10 times and get 7 Heads, is the probability that the 11th flip is Tails greater than 50%?', 0, 'Classic Gambler’s Fallacy trap! Independent fair coin flips are always exactly 50% Heads / 50% Tails.', 'Easy'],
    ['cal-5', 'sharemarket', 'If a stock drops 50% on Monday and gains 50% on Tuesday, does it return to its starting price?', 0, '100 -> 50 (-50%) -> 75 (+50%). Asymmetric percentage math means you are still down 25%!', 'Easy'],
    ['cal-6', 'cricket', 'Does winning the toss in a day-night IPL game with heavy dew typically give a >5% probability edge if the winner chooses to bowl first?', 1, 'Bowl-first decisions in high-dew venues consistently shift win expectancy by roughly +5% to +8%.', 'Medium'],
  ]
  for (const q of calQuestions) {
    insertCal.run(...q)
  }

  return { botKeys }
}
