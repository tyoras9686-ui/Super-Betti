import crypto from 'node:crypto'
import { advanceCricketBall, spawnFreshLiveCricketMatch } from './cricket.mjs'
import { withTransaction } from './db.mjs'
import { generateServerSeed, hashSeed, rollSpinWheel } from './games.mjs'
import { listMarkets, placeMarketBet } from './market-service.mjs'

/**
 * Autonomous Bot Worker Engine (IPL Odds Market-Maker + Sharemarket Quant + Arcade Bots).
 * Mirrors how production prediction & gaming backends run market-making & liquidity bots:
 *  - Every bot user has is_bot = 1 and its own coin ledger.
 *  - @IPL_OddsMaker monitors live match win probability and keeps CPMM + limit book sharp.
 *  - @NiftyQuant trades sharemarket & mind curiosity markets.
 *  - @SpinProBot & @AviatorAce enter live game rounds so multiplayer feeds stay dynamic.
 */
export class BotWorkerService {
  constructor({ db, aviator, broadcast, getConfig }) {
    this.db = db
    this.aviator = aviator
    this.broadcast = broadcast
    this.getConfig = getConfig
    this.timer = null
    this.cricketTimer = null
    this.tickCount = 0
  }

  start() {
    if (!this.timer) {
      this.timer = setInterval(() => this.runBotTick(), 3500)
    }
    if (!this.cricketTimer) {
      this.cricketTimer = setInterval(() => this.runCricketTick(), 6000)
    }
  }

  stop() {
    if (this.timer) clearInterval(this.timer)
    if (this.cricketTimer) clearInterval(this.cricketTimer)
    this.timer = null
    this.cricketTimer = null
  }

  runCricketTick() {
    try {
      const liveMatches = this.db
        .prepare("SELECT * FROM cricket_matches WHERE status = 'LIVE'")
        .all()

      if (liveMatches.length === 0) {
        const spawned = spawnFreshLiveCricketMatch(this.db)
        this.broadcast('cricket:update', spawned)
        return
      }

      // Advance one live match per tick
      const targetMatch = liveMatches[this.tickCount % liveMatches.length]
      const res = advanceCricketBall(this.db, targetMatch.id)
      if (res) {
        this.broadcast('cricket:update', res)
        if (res.resolvedEvents?.length) {
          for (const ev of res.resolvedEvents) {
            this.broadcast('market:resolved', ev)
          }
        }
      }
    } catch (err) {
      console.error('[cricket-tick error]', err.message)
    }
  }

  runBotTick() {
    const cfg = this.getConfig()
    if (cfg.bots_enabled !== 'true') return

    this.tickCount += 1
    try {
      // 1. IPL Odds Market-Maker Bot: align live cricket markets toward model probability
      this.runCricketMarketMaker()

      // 2. Share Market & Curiosity Quant Bot: keep market charts active
      if (this.tickCount % 2 === 0) {
        this.runQuantBot()
      }

      // 3. Arcade Bots: join Aviator BETTING windows and spin occasionally
      this.runAviatorBots()
      if (this.tickCount % 3 === 0) {
        this.runSpinBot(cfg)
      }
    } catch (err) {
      console.error('[bot-tick error]', err.message)
    }
  }

  runCricketMarketMaker() {
    const markets = listMarkets(this.db, 'cricket').filter((m) => !m.isResolved && m.matchId)
    for (const mkt of markets) {
      const match = this.db.prepare('SELECT * FROM cricket_matches WHERE id = ?').get(mkt.matchId)
      if (!match || match.status !== 'LIVE') continue

      let targetProb = match.fair_win_prob_a
      if (mkt.slug.includes('200')) {
        const proj = match.balls_a > 0 ? (match.score_a / match.balls_a) * 120 : 180
        targetProb = Math.max(0.1, Math.min(0.92, 0.5 + (proj - 200) / 70))
      } else if (mkt.slug.includes('last-over')) {
        targetProb = Math.max(0.2, Math.min(0.85, 1 - Math.abs(match.fair_win_prob_a - 0.5) * 1.1))
      }

      const diff = targetProb - mkt.prob
      if (Math.abs(diff) > 0.025) {
        const outcome = diff > 0 ? 'YES' : 'NO'
        const stake = Math.min(180, Math.max(25, Math.round(Math.abs(diff) * 600)))
        const limitProb = Math.max(0.05, Math.min(0.95, Math.round(targetProb * 100) / 100))
        try {
          const trade = placeMarketBet(this.db, {
            userId: 'bot-odds-maker',
            marketId: mkt.id,
            outcome,
            amount: stake,
            limitProb,
          })
          this.broadcast('market:bet', trade)
        } catch {
          // ignore if bot low on balance
        }
      }
    }
  }

  runQuantBot() {
    const mkts = listMarkets(this.db).filter((m) => !m.isResolved && m.category !== 'cricket')
    if (mkts.length === 0) return
    const mkt = mkts[Math.floor(Math.random() * mkts.length)]
    // Mean-reverting + slight random walk
    const nudge = (Math.random() - 0.5) * 0.08 + (0.52 - mkt.prob) * 0.1
    const outcome = nudge >= 0 ? 'YES' : 'NO'
    const stake = 15 + Math.floor(Math.random() * 65)
    const botId = Math.random() < 0.6 ? 'bot-nifty-quant' : 'bot-cricket-guru'
    try {
      const trade = placeMarketBet(this.db, {
        userId: botId,
        marketId: mkt.id,
        outcome,
        amount: stake,
      })
      this.broadcast('market:bet', trade)
    } catch {
      // ignore
    }
  }

  runAviatorBots() {
    const s = this.aviator.getPublicState()
    if (!s || s.phase !== 'BETTING') return

    const bots = [
      { id: 'bot-aviator-ace', stakeRange: [20, 90], autoRange: [1.35, 2.2] },
      { id: 'bot-spin-pro', stakeRange: [150, 450], autoRange: [2.2, 4.8] },
    ]
    for (const b of bots) {
      if (s.bets.some((x) => x.userId === b.id)) continue
      if (Math.random() < 0.75) {
        const stake = Math.round(
          b.stakeRange[0] + Math.random() * (b.stakeRange[1] - b.stakeRange[0])
        )
        const autoCashout =
          Math.round(
            (b.autoRange[0] + Math.random() * (b.autoRange[1] - b.autoRange[0])) * 100
          ) / 100
        try {
          this.aviator.placeBet({ userId: b.id, stake, autoCashout, slot: 'main' })
        } catch {
          // ignore
        }
      }
    }
  }

  runSpinBot(cfg) {
    const botId = 'bot-spin-pro'
    const riskModes = ['safe', 'balanced', 'high_roller']
    const riskMode = riskModes[Math.floor(Math.random() * riskModes.length)]
    const stake = riskMode === 'high_roller' ? 250 : 40
    const serverSeed = generateServerSeed()
    const serverSeedHash = hashSeed(serverSeed)
    const nonce = this.tickCount
    const houseEdge = Number(cfg.spin_house_edge ?? 0.04)
    const roll = rollSpinWheel({
      riskMode,
      houseEdge,
      serverSeed,
      clientSeed: 'bot-spin-client',
      nonce,
    })
    const payout = Math.round(stake * roll.segment.multiplier * 100) / 100

    const botUser = withTransaction(this.db, () => {
      const user = this.db.prepare('SELECT * FROM users WHERE id = ?').get(botId)
      if (!user || user.balance < stake) return null
      const now = Date.now()
      this.db
        .prepare('UPDATE users SET balance = balance - ? + ?, total_wagered = total_wagered + ?, total_won = total_won + ? WHERE id = ?')
        .run(stake, payout, stake, payout, botId)
      this.db
        .prepare(
          `INSERT INTO game_rounds (
            id, game_type, user_id, stake, payout, multiplier, risk_mode,
            server_seed_hash, server_seed, client_seed, nonce, details_json, created_at
          ) VALUES (?, 'spin', ?, ?, ?, ?, ?, ?, ?, 'bot-spin-client', ?, ?, ?)`
        )
        .run(
          `spin-${crypto.randomUUID().slice(0, 8)}`,
          botId,
          stake,
          payout,
          roll.segment.multiplier,
          riskMode,
          serverSeedHash,
          serverSeed,
          nonce,
          JSON.stringify({ segment: roll.segment.label }),
          now
        )
      return user
    })

    if (botUser) {
      this.broadcast('game:activity', {
        game: 'spin',
        username: botUser.username,
        displayName: botUser.display_name,
        stake,
        multiplier: roll.segment.multiplier,
        payout,
        riskMode,
        createdAt: Date.now(),
      })
    }
  }
}
