import crypto from 'node:crypto'
import { withTransaction } from './db.mjs'
import {
  computeAviatorCrashPoint,
  generateServerSeed,
  hashSeed,
} from './games.mjs'

/**
 * Shared Multiplayer Aviator (Crash) Engine.
 * Lifecycle: BETTING (7s) -> FLYING (ticks every 80ms up to crashPoint) -> CRASHED (4s) -> repeat.
 * Guarantees atomic virtual coin deduction on bet placement and atomic payout on cashout.
 */
export class AviatorEngine {
  constructor(db, broadcastFn, getConfigFn) {
    this.db = db
    this.broadcast = broadcastFn
    this.getConfig = getConfigFn
    this.timer = null
    this.roundNumber = 0
    this.state = null
    this.startNewRound()
  }

  start() {
    if (this.timer) return
    this.timer = setInterval(() => this.tick(), 80)
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  startNewRound() {
    this.roundNumber += 1
    const cfg = this.getConfig()
    const houseEdge = Number(cfg.aviator_house_edge ?? 0.03)
    const serverSeed = generateServerSeed()
    const serverSeedHash = hashSeed(serverSeed)
    const clientSeed = 'curiosity-arena-aviator'
    const nonce = this.roundNumber
    const crashPoint = computeAviatorCrashPoint({
      serverSeed,
      clientSeed,
      nonce,
      houseEdge,
    })

    const now = Date.now()
    this.state = {
      roundId: `av-${this.roundNumber}-${crypto.randomUUID().slice(0, 6)}`,
      roundNumber: this.roundNumber,
      phase: 'BETTING', // BETTING | FLYING | CRASHED
      bettingEndsAt: now + 7000,
      flightStartedAt: null,
      crashedAt: null,
      multiplier: 1.0,
      crashPoint,
      houseEdge,
      serverSeedHash,
      serverSeed, // kept private until CRASHED
      clientSeed,
      nonce,
      bets: [], // { betId, userId, username, isBot, stake, autoCashout, cashedOutAt, payout, status: 'ACTIVE'|'CASHED'|'BUSTED' }
    }

    this.broadcast('aviator:state', this.getPublicState())
  }

  getPublicState() {
    const s = this.state
    if (!s) return null
    const now = Date.now()
    return {
      roundId: s.roundId,
      roundNumber: s.roundNumber,
      phase: s.phase,
      multiplier: s.multiplier,
      bettingCountdownMs: s.phase === 'BETTING' ? Math.max(0, s.bettingEndsAt - now) : 0,
      serverSeedHash: s.serverSeedHash,
      serverSeed: s.phase === 'CRASHED' ? s.serverSeed : null,
      crashPoint: s.phase === 'CRASHED' ? s.crashPoint : null,
      houseEdge: s.houseEdge,
      bets: s.bets.map((b) => ({
        betId: b.betId,
        userId: b.userId,
        username: b.username,
        displayName: b.displayName || b.username,
        stake: b.stake,
        autoCashout: b.autoCashout,
        cashedOutAt: b.cashedOutAt,
        payout: b.payout,
        status: b.status,
      })),
    }
  }

  placeBet({ userId, stake, autoCashout = null, slot = 'main' }) {
    const s = this.state
    if (!s || s.phase !== 'BETTING') {
      throw new Error('Wait for the next betting countdown (7s) to place an Aviator bet.')
    }
    const cleanStake = Math.round(Number(stake) * 100) / 100
    if (!Number.isFinite(cleanStake) || cleanStake < 1) {
      throw new Error('Minimum stake is 1 CC')
    }
    const maxStake = Number(this.getConfig().max_single_stake ?? 5000)
    if (cleanStake > maxStake) {
      throw new Error(`Maximum stake per Aviator slot is ${maxStake} CC`)
    }
    const cleanAuto =
      autoCashout != null && Number(autoCashout) >= 1.05
        ? Math.round(Number(autoCashout) * 100) / 100
        : null

    // Allow up to 2 slots per user (Small Safe + Big Moonshot!)
    const existingForUser = s.bets.filter((b) => b.userId === userId)
    if (existingForUser.some((b) => b.slot === slot)) {
      throw new Error(`You already placed a bet in the ${slot} slot this round.`)
    }

    const betEntry = withTransaction(this.db, () => {
      const user = this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId)
      if (!user) throw new Error('User not found')
      if (user.balance < cleanStake) {
        throw new Error(`Insufficient Curiosity Coins (balance: ${Math.floor(user.balance)} CC)`)
      }

      this.db
        .prepare('UPDATE users SET balance = balance - ?, total_wagered = total_wagered + ? WHERE id = ?')
        .run(cleanStake, cleanStake, userId)

      const betId = `avb-${crypto.randomUUID().slice(0, 8)}`
      this.db
        .prepare(
          `INSERT INTO txns (id, from_id, to_id, amount, category, meta_json, created_at)
           VALUES (?, ?, 'aviator-house', ?, 'AVIATOR_STAKE', ?, ?)`
        )
        .run(
          `txn-${crypto.randomUUID().slice(0, 8)}`,
          userId,
          cleanStake,
          JSON.stringify({ roundId: s.roundId, slot }),
          Date.now()
        )

      return {
        betId,
        slot,
        userId,
        username: user.username,
        displayName: user.display_name,
        stake: cleanStake,
        autoCashout: cleanAuto,
        cashedOutAt: null,
        payout: 0,
        status: 'ACTIVE',
      }
    })

    s.bets.push(betEntry)
    this.broadcast('aviator:state', this.getPublicState())
    return betEntry
  }

  cashOut({ userId, betId = null }) {
    const s = this.state
    if (!s || s.phase !== 'FLYING') {
      throw new Error('Can only cash out while the plane is flying!')
    }

    const targets = s.bets.filter(
      (b) => b.userId === userId && b.status === 'ACTIVE' && (!betId || b.betId === betId)
    )
    if (targets.length === 0) {
      throw new Error('No active bet to cash out')
    }

    const currentMult = s.multiplier
    const cashed = []
    for (const bet of targets) {
      this.settleBetWin(bet, currentMult)
      cashed.push(bet)
    }
    this.broadcast('aviator:state', this.getPublicState())
    return cashed
  }

  settleBetWin(bet, mult) {
    if (bet.status !== 'ACTIVE') return
    const payout = Math.round(bet.stake * mult * 100) / 100
    bet.status = 'CASHED'
    bet.cashedOutAt = mult
    bet.payout = payout

    const s = this.state
    withTransaction(this.db, () => {
      this.db
        .prepare('UPDATE users SET balance = balance + ?, total_won = total_won + ? WHERE id = ?')
        .run(payout, payout, bet.userId)
      this.db
        .prepare(
          `INSERT INTO txns (id, from_id, to_id, amount, category, meta_json, created_at)
           VALUES (?, 'aviator-house', ?, ?, 'AVIATOR_PAYOUT', ?, ?)`
        )
        .run(
          `txn-${crypto.randomUUID().slice(0, 8)}`,
          bet.userId,
          payout,
          JSON.stringify({ roundId: s.roundId, mult }),
          Date.now()
        )
      this.db
        .prepare(
          `INSERT INTO game_rounds (
            id, game_type, user_id, stake, payout, multiplier, risk_mode,
            server_seed_hash, server_seed, client_seed, nonce, details_json, created_at
          ) VALUES (?, 'aviator', ?, ?, ?, ?, 'live', ?, ?, ?, ?, ?, ?)`
        )
        .run(
          bet.betId,
          bet.userId,
          bet.stake,
          payout,
          mult,
          s.serverSeedHash,
          s.serverSeed,
          s.clientSeed,
          s.nonce,
          JSON.stringify({ crashPoint: s.crashPoint, slot: bet.slot }),
          Date.now()
        )
    })
  }

  tick() {
    const s = this.state
    if (!s) return
    const now = Date.now()

    if (s.phase === 'BETTING') {
      if (now >= s.bettingEndsAt) {
        s.phase = 'FLYING'
        s.flightStartedAt = now
        s.multiplier = 1.0
        // Immediate check if crashPoint === 1.00
        if (s.crashPoint <= 1.0) {
          this.crashRound(now)
        } else {
          this.broadcast('aviator:state', this.getPublicState())
        }
      }
      return
    }

    if (s.phase === 'FLYING') {
      const elapsedSec = (now - s.flightStartedAt) / 1000
      const nextMult = Math.floor(Math.exp(0.09 * elapsedSec) * 100) / 100

      // Process auto-cashouts up to min(nextMult, crashPoint)
      const cap = Math.min(nextMult, s.crashPoint)
      for (const bet of s.bets) {
        if (bet.status === 'ACTIVE' && bet.autoCashout && bet.autoCashout <= cap && bet.autoCashout < s.crashPoint) {
          this.settleBetWin(bet, bet.autoCashout)
        }
      }

      if (nextMult >= s.crashPoint) {
        this.crashRound(now)
      } else {
        s.multiplier = nextMult
        this.broadcast('aviator:tick', {
          roundId: s.roundId,
          multiplier: s.multiplier,
          bets: s.bets,
        })
      }
      return
    }

    if (s.phase === 'CRASHED') {
      if (now - s.crashedAt >= 3800) {
        this.startNewRound()
      }
    }
  }

  crashRound(now) {
    const s = this.state
    s.phase = 'CRASHED'
    s.multiplier = s.crashPoint
    s.crashedAt = now

    for (const bet of s.bets) {
      if (bet.status === 'ACTIVE') {
        bet.status = 'BUSTED'
        bet.payout = 0
        const coinback = Math.round(bet.stake * 0.08 * 100) / 100
        this.db.prepare('UPDATE users SET cashback_vault = cashback_vault + ?, win_streak = 0 WHERE id = ?').run(
          coinback,
          bet.userId
        )
        this.db
          .prepare(
            `INSERT INTO game_rounds (
              id, game_type, user_id, stake, payout, multiplier, risk_mode,
              server_seed_hash, server_seed, client_seed, nonce, details_json, created_at
            ) VALUES (?, 'aviator', ?, ?, 0, 0, 'live', ?, ?, ?, ?, ?, ?)`
          )
          .run(
            bet.betId,
            bet.userId,
            bet.stake,
            s.serverSeedHash,
            s.serverSeed,
            s.clientSeed,
            s.nonce,
            JSON.stringify({ crashPoint: s.crashPoint, slot: bet.slot }),
            now
          )
      }
    }

    this.broadcast('aviator:state', this.getPublicState())
  }
}
