import { calculateCpmmPurchase, calculateCpmmSaleProceeds, getCpmmProbability } from '../src/cpmm.mjs'
import { CARD_GAMES_CATALOG, rollCardGameRound } from '../src/cards.mjs'
import {
  buildOverMarketOptions,
  CRICKET_BALL_OPTIONS,
  evaluateBallPick,
  evaluateOverPick,
  getBallOption,
  getMatchClock,
  parseBallTag,
} from '../src/cricket-micro.mjs'
import { buildCricketExchangeBook, resolveCricketFancyRound } from '../src/exchange.mjs'

/**
 * Self-contained browser runtime engine for static hosting (Firebase Hosting)
 * when no remote Node API server (VITE_API_BASE) is attached yet.
 * Uses the exact same Manifold CPMM math, Spin/Aviator/Mines/Card formulas,
 * Exchange/Bookmaker/Fancy books, and realistic Indian player profiles.
 */

const STORAGE_KEY = 'super_betti_local_v2'

const SPIN_BASE_MODES = {
  safe: {
    label: 'Steady Compound',
    description: '66% win rate across 10 alternating wedges with frequent 1.1x–2.0x hits.',
    segments: [
      { id: 's1', weight: 14, baseMult: 0, color: '#1e293b' },
      { id: 's2', weight: 18, baseMult: 1.1, color: '#0ea5e9' },
      { id: 's3', weight: 10, baseMult: 0.6, color: '#475569' },
      { id: 's4', weight: 18, baseMult: 1.2, color: '#10b981' },
      { id: 's5', weight: 8, baseMult: 0, color: '#1e293b' },
      { id: 's6', weight: 14, baseMult: 1.5, color: '#6366f1' },
      { id: 's7', weight: 8, baseMult: 1.1, color: '#0284c7' },
      { id: 's8', weight: 6, baseMult: 2.0, color: '#14b8a6' },
      { id: 's9', weight: 2, baseMult: 0, color: '#334155' },
      { id: 's10', weight: 2, baseMult: 5.4, color: '#f59e0b' },
    ],
  },
  balanced: {
    label: 'Classic Studio',
    description: '10-wedge near-miss wheel with 1.2x–3.5x runs and an 8x gold crown.',
    segments: [
      { id: 'b1', weight: 20, baseMult: 0, color: '#1e293b' },
      { id: 'b2', weight: 18, baseMult: 1.2, color: '#0ea5e9' },
      { id: 'b3', weight: 12, baseMult: 0.4, color: '#475569' },
      { id: 'b4', weight: 14, baseMult: 1.6, color: '#10b981' },
      { id: 'b5', weight: 14, baseMult: 0, color: '#1e293b' },
      { id: 'b6', weight: 8, baseMult: 2.2, color: '#6366f1' },
      { id: 'b7', weight: 6, baseMult: 0.5, color: '#475569' },
      { id: 'b8', weight: 4, baseMult: 3.5, color: '#a855f7' },
      { id: 'b9', weight: 2, baseMult: 0, color: '#334155' },
      { id: 'b10', weight: 2, baseMult: 8.3, color: '#f59e0b' },
    ],
  },
  high_roller: {
    label: 'High Surge',
    description: 'High-adrenaline 15x peak surrounded by near-miss 0x traps.',
    segments: [
      { id: 'h1', weight: 14, baseMult: 0, color: '#1e293b' },
      { id: 'h2', weight: 14, baseMult: 1.5, color: '#0ea5e9' },
      { id: 'h3', weight: 18, baseMult: 0, color: '#0f172a' },
      { id: 'h4', weight: 10, baseMult: 2.5, color: '#10b981' },
      { id: 'h5', weight: 10, baseMult: 0.3, color: '#475569' },
      { id: 'h6', weight: 12, baseMult: 0, color: '#1e293b' },
      { id: 'h7', weight: 12, baseMult: 0, color: '#0f172a' },
      { id: 'h8', weight: 5, baseMult: 4.0, color: '#8b5cf6' },
      { id: 'h9', weight: 3, baseMult: 0, color: '#334155' },
      { id: 'h10', weight: 2, baseMult: 15.5, color: '#ef4444' },
    ],
  },
}

function getSpinConfig(riskMode = 'balanced', houseEdge = 0.04) {
  const mode = SPIN_BASE_MODES[riskMode] ?? SPIN_BASE_MODES.balanced
  const edge = Math.max(0.01, Math.min(0.15, Number(houseEdge) || 0.04))
  const totalWeight = mode.segments.reduce((s, x) => s + x.weight, 0)
  const rawRtp = mode.segments.reduce((s, x) => s + (x.weight / totalWeight) * x.baseMult, 0)
  const scale = (1 - edge) / rawRtp
  const segments = mode.segments.map((seg, index) => {
    const multiplier = seg.baseMult === 0 ? 0 : Math.round(seg.baseMult * scale * 100) / 100
    return {
      index,
      id: seg.id,
      weight: seg.weight,
      probability: seg.weight / totalWeight,
      multiplier,
      label: `${multiplier}x`,
      color: seg.color,
    }
  })
  const actualRtp = segments.reduce((s, x) => s + x.probability * x.multiplier, 0)
  const variance = segments.reduce((s, x) => s + x.probability * (x.multiplier - actualRtp) ** 2, 0)
  return {
    riskMode,
    label: mode.label,
    description: mode.description,
    houseEdge: 1 - actualRtp,
    theoreticalRtp: actualRtp,
    stdDev: Math.sqrt(variance),
    segments,
  }
}

function computeBookieQuote(prob) {
  const p = Math.max(0.02, Math.min(0.98, prob))
  const spread = 0.015
  const backYes = Math.max(1.02, Math.round((1 / Math.min(0.98, p + spread)) * 100) / 100)
  const layYes = Math.max(1.03, Math.round((1 / Math.max(0.02, p - spread)) * 100) / 100)
  const backNo = Math.max(1.02, Math.round((1 / Math.min(0.98, 1 - p + spread)) * 100) / 100)
  const layNo = Math.max(1.03, Math.round((1 / Math.max(0.02, 1 - p - spread)) * 100) / 100)
  const overroundPct = Math.round((1 / backYes + 1 / backNo) * 1000) / 10
  return { backYes, layYes, backNo, layNo, overroundPct }
}

function getCpmmProb(yes, no) {
  return no / (yes + no)
}

function initPool(prob, liq = 1500) {
  return {
    poolYes: liq * Math.sqrt((1 - prob) / prob),
    poolNo: liq * Math.sqrt(prob / (1 - prob)),
  }
}

function createInitialState() {
  const now = Date.now()
  const mkts = [
    ['mkt-mi-csk-win', 'mi-vs-csk-winner-live', 'cricket', 'IPL LIVE: Will Mumbai Indians beat Chennai Super Kings?', 'Resolves YES if MI defends 186/6 at Wankhede.', 'ipl-mi-csk-live', 0.46, 2000],
    ['mkt-mi-csk-lastover', 'mi-csk-finish-last-over', 'cricket', 'MI vs CSK: Will the chase go into the 20th over?', 'Resolves YES if ball 19.1+ is bowled.', 'ipl-mi-csk-live', 0.64, 1200],
    ['mkt-rcb-200', 'rcb-score-200-plus-vs-kkr', 'cricket', 'RCB vs KKR LIVE: Will RCB score 200+ runs in 1st innings?', 'Chinnaswamy batting pitch.', 'ipl-rcb-kkr-live', 0.62, 1500],
    ['mkt-rcb-kkr-win', 'rcb-vs-kkr-winner-live', 'cricket', 'IPL LIVE: Will Royal Challengers Bengaluru defeat KKR?', 'Resolves YES if RCB wins tonight.', 'ipl-rcb-kkr-live', 0.58, 1800],
    ['mkt-ind-aus-win', 'india-beat-australia-t20i', 'cricket', 'ICC T20I: Will India defeat Australia in Ahmedabad?', 'Pre-match market.', 'ind-aus-t20-upcoming', 0.61, 1500],
    ['mkt-nifty-25k', 'nifty-50-close-above-25000-friday', 'sharemarket', 'Share Market: Will NIFTY 50 close above 25,000 this Friday?', 'NSE official closing print.', null, 0.54, 2000],
    ['mkt-banknifty-gain', 'bank-nifty-outperform-nifty-week', 'sharemarket', 'Share Market: Will BANK NIFTY beat NIFTY 50 % return this week?', 'Weekly % return.', null, 0.48, 1200],
    ['mkt-gold-mcx', 'mcx-gold-hit-new-high-this-month', 'sharemarket', 'Commodities: Will Gold break a fresh all-time high this month?', 'MCX Gold.', null, 0.57, 1000],
    ['mkt-isro-launch', 'isro-next-orbital-mission-success', 'curiosity', 'Space & Mind: Will ISRO’s next orbital launch succeed on first attempt?', 'PSLV/LVM3 reliability.', null, 0.88, 1200],
  ].map(([id, slug, category, question, description, matchId, prob, liquidity]) => {
    const { poolYes, poolNo } = initPool(prob, liquidity)
    return {
      id,
      slug,
      category,
      question,
      description,
      matchId,
      poolYes,
      poolNo,
      p: 0.5,
      prob,
      bookie: computeBookieQuote(prob),
      liquidity,
      volume: Math.round(liquidity * 0.45),
      isResolved: false,
      resolution: null,
      probHistory: [
        { x: now - 3600_000, y: Math.max(0.05, Math.min(0.95, prob - 0.04)) },
        { x: now - 1800_000, y: Math.max(0.05, Math.min(0.95, prob + 0.02)) },
        { x: now, y: prob },
      ],
    }
  })

  return {
    users: [
      { id: 'player-you', username: 'aarav_play', displayName: 'Aarav (You)', balance: 2500, role: 'player', preferredLang: 'en', bio: '', totalWagered: 0, totalWon: 0 },
      { id: 'admin-strategist', username: 'strategist', displayName: 'Lead Strategist', balance: 100000, role: 'admin', preferredLang: 'en', bio: '', totalWagered: 0, totalWon: 0 },
      { id: 'p-rohan', username: 'rohan_mehta', displayName: 'Rohan Mehta', balance: 18450, role: 'player', preferredLang: 'en', bio: '', totalWagered: 0, totalWon: 0 },
      { id: 'p-ananya', username: 'ananya_v', displayName: 'Ananya Verma', balance: 14200, role: 'player', preferredLang: 'en', bio: '', totalWagered: 0, totalWon: 0 },
      { id: 'p-vikram', username: 'vikram_singh', displayName: 'Vikram Singh', balance: 11800, role: 'player', preferredLang: 'en', bio: '', totalWagered: 0, totalWon: 0 },
      { id: 'p-priya', username: 'priya_nair', displayName: 'Priya Nair', balance: 9640, role: 'player', preferredLang: 'en', bio: '', totalWagered: 0, totalWon: 0 },
      { id: 'p-karthik', username: 'karthik_iyer', displayName: 'Karthik Iyer', balance: 8920, role: 'player', preferredLang: 'en', bio: '', totalWagered: 0, totalWon: 0 },
    ],
    matches: [
      {
        id: 'ipl-mi-csk-live',
        title: 'Mumbai Indians vs Chennai Super Kings',
        league: 'IPL T20',
        team_a: 'Mumbai Indians',
        team_b: 'Chennai Super Kings',
        team_a_short: 'MI',
        team_b_short: 'CSK',
        venue: 'Wankhede Stadium, Mumbai',
        status: 'LIVE',
        score_a: 186,
        wickets_a: 6,
        balls_a: 120,
        score_b: 118,
        wickets_b: 3,
        balls_b: 78,
        innings: 2,
        target: 187,
        fair_win_prob_a: 0.46,
        last_ball_event: '13.0 ov: FOUR! Ruturaj drives through covers — CSK need 69 off 42',
      },
      {
        id: 'ipl-rcb-kkr-live',
        title: 'Royal Challengers Bengaluru vs Kolkata Knight Riders',
        league: 'IPL T20',
        team_a: 'Royal Challengers Bengaluru',
        team_b: 'Kolkata Knight Riders',
        team_a_short: 'RCB',
        team_b_short: 'KKR',
        venue: 'M. Chinnaswamy Stadium, Bengaluru',
        status: 'LIVE',
        score_a: 92,
        wickets_a: 2,
        balls_a: 54,
        score_b: 0,
        wickets_b: 0,
        balls_b: 0,
        innings: 1,
        target: null,
        fair_win_prob_a: 0.58,
        last_ball_event: '9.0 ov: SIX! Kohli flicks over deep square leg — RR 10.22',
      },
      {
        id: 'ind-aus-t20-upcoming',
        title: 'India vs Australia — T20I',
        league: 'ICC T20I',
        team_a: 'India',
        team_b: 'Australia',
        team_a_short: 'IND',
        team_b_short: 'AUS',
        venue: 'Narendra Modi Stadium, Ahmedabad',
        status: 'UPCOMING',
        score_a: 0,
        wickets_a: 0,
        balls_a: 0,
        score_b: 0,
        wickets_b: 0,
        balls_b: 0,
        innings: 1,
        target: null,
        fair_win_prob_a: 0.61,
        last_ball_event: 'Toss at 7:00 PM IST',
      },
    ],
    markets: mkts,
    rooms: [
      {
        code: 'SB-IPL1',
        title: 'IPL MI vs CSK Watch Room',
        hostUserId: 'superadmin',
        category: 'cricket',
        gameType: 'cricket',
        entryStake: 50,
        maxPlayers: 30,
        status: 'open',
        members: [
          { id: 'superadmin', username: 'superadmin', displayName: 'Super Admin' },
          { id: 'p-rohan', username: 'rohan_mehta', displayName: 'Rohan Mehta' },
        ],
        plays: [],
        createdAt: now,
      },
      {
        code: 'SB-SPIN',
        title: 'Spin & Win VIP Lounge',
        hostUserId: 'superadmin',
        category: 'spin',
        gameType: 'spin',
        entryStake: 50,
        maxPlayers: 25,
        status: 'open',
        members: [
          { id: 'superadmin', username: 'superadmin', displayName: 'Super Admin' },
          { id: 'p-ananya', username: 'ananya_v', displayName: 'Ananya Verma' },
        ],
        plays: [],
        createdAt: now - 60000,
      },
      {
        code: 'SB-AV88',
        title: 'Aviator Squad Flight',
        hostUserId: 'superadmin',
        category: 'aviator',
        gameType: 'aviator',
        entryStake: 100,
        maxPlayers: 25,
        status: 'open',
        members: [
          { id: 'superadmin', username: 'superadmin', displayName: 'Super Admin' },
          { id: 'p-vikram', username: 'vikram_singh', displayName: 'Vikram Singh' },
        ],
        plays: [],
        createdAt: now - 120000,
      },
    ],
    positions: [],
    recentBets: [
      { id: 'b1', display_name: 'Rohan Mehta', outcome: 'YES', amount: 120, question: 'IPL LIVE: Will Mumbai Indians beat Chennai Super Kings?' },
      { id: 'b2', display_name: 'Ananya Verma', outcome: 'YES', amount: 85, question: 'Share Market: Will NIFTY 50 close above 25,000 this Friday?' },
      { id: 'b3', display_name: 'Karthik Iyer', outcome: 'NO', amount: 60, question: 'RCB vs KKR LIVE: Will RCB score 200+ runs in 1st innings?' },
    ],
    cricketMicroBets: [],
    gameRounds: [],
    config: { spin_house_edge: '0.04', aviator_house_edge: '0.03' },
    calibration: [
      { id: 'cal-1', topic: 'cricket', prompt: 'In IPL at Wankhede Stadium, does the chasing team win more than 50% of matches?', actual_outcome: 1, explanation: 'Dew makes chasing easier (~55% win rate).' },
      { id: 'cal-2', topic: 'sharemarket', prompt: 'Over 10-year rolling windows, has NIFTY 50 TRI beaten 7% FDs >75% of the time?', actual_outcome: 1, explanation: 'Beat FDs in >85% of 10-year windows.' },
      { id: 'cal-3', topic: 'science', prompt: 'After 7 Heads in 10 fair flips, is the 11th flip >50% likely to be Tails?', actual_outcome: 0, explanation: 'Independent coin flips stay 50/50.' },
    ],
  }
}

class LocalBrowserEngine {
  constructor() {
    const saved = (() => {
      try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
      } catch {
        return null
      }
    })()
    this.db = saved && saved.markets ? saved : createInitialState()
    if (!Array.isArray(this.db.cricketMicroBets)) this.db.cricketMicroBets = []
    if (!this.db.users.some((u) => u.id === 'player-you')) {
      this.db.users.unshift({
        id: 'player-you',
        username: 'aarav_play',
        displayName: 'Aarav (You)',
        balance: 2500,
        role: 'player',
        status: 'active',
        preferredLang: 'en',
        bio: '',
        totalWagered: 0,
        totalWon: 0,
      })
    }
    if (!this.db.users.some((u) => u.id === 'superadmin')) {
      this.db.users.push({
        id: 'superadmin',
        username: 'superadmin',
        displayName: 'Super Admin',
        password: 'BettiAdmin@2026',
        balance: 250000,
        role: 'admin',
        status: 'active',
        biometricEnabled: false,
        preferredLang: 'en',
        bio: '',
        totalWagered: 0,
        totalWon: 0,
        lastActiveAt: Date.now(),
        createdAt: Date.now(),
      })
    }
    this.minesGame = null
    this.listeners = new Set()
    this.recentCrashes = [1.84, 3.12, 1.07, 6.45, 2.15, 1.42]
    this.roundNum = 1
    this.aviator = null
    this.startAviatorRound()
    setInterval(() => this.tickAviator(), 80)
    setInterval(() => this.tickLivePlayers(), 5000)
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.db))
    } catch {
      // ignore quota
    }
  }

  subscribe(fn) {
    this.listeners.add(fn)
    fn({ type: 'init', payload: { aviator: this.getPublicAviator() } })
    return () => this.listeners.delete(fn)
  }

  emit(type, payload) {
    for (const fn of this.listeners) fn({ type, payload })
  }

  getUser(uid) {
    return (
      this.db.users.find((u) => u.id === uid) ||
      this.db.users.find((u) => u.id === 'player-you') ||
      this.db.users.find((u) => u.role !== 'admin') ||
      this.db.users[0]
    )
  }

  startAviatorRound() {
    this.roundNum += 1
    const edge = Number(this.db.config.aviator_house_edge || 0.03)
    const u = Math.random()
    const crash = u < edge ? 1.0 : Math.min(50, Math.max(1.0, Math.floor(((1 - edge) / Math.max(1 - u, 1e-6)) * 100) / 100))
    const samplePlayers = [
      { userId: 'p-priya', displayName: 'Priya Nair', stake: 60, autoCashout: 1.65, slot: 'main' },
      { userId: 'p-vikram', displayName: 'Vikram Singh', stake: 220, autoCashout: 3.1, slot: 'main' },
    ].map((p, i) => ({
      betId: `avb-${this.roundNum}-${i}`,
      ...p,
      cashedOutAt: null,
      payout: 0,
      status: 'ACTIVE',
    }))

    this.aviator = {
      roundId: `av-${this.roundNum}`,
      roundNumber: this.roundNum,
      phase: 'BETTING',
      bettingEndsAt: Date.now() + 6500,
      flightStart: null,
      crashedAt: null,
      multiplier: 1.0,
      crashPoint: crash,
      bets: samplePlayers,
    }
    this.emit('aviator:state', this.getPublicAviator())
  }

  getPublicAviator() {
    const s = this.aviator
    return {
      roundId: s.roundId,
      roundNumber: s.roundNumber,
      phase: s.phase,
      multiplier: s.multiplier,
      bettingCountdownMs: s.phase === 'BETTING' ? Math.max(0, s.bettingEndsAt - Date.now()) : 0,
      crashPoint: s.phase === 'CRASHED' ? s.crashPoint : null,
      bets: s.bets,
    }
  }

  tickAviator() {
    const s = this.aviator
    const now = Date.now()
    if (s.phase === 'BETTING') {
      if (now >= s.bettingEndsAt) {
        s.phase = 'FLYING'
        s.flightStart = now
        if (s.crashPoint <= 1.0) this.finishCrash(now)
        else this.emit('aviator:state', this.getPublicAviator())
      }
      return
    }
    if (s.phase === 'FLYING') {
      const elapsed = (now - s.flightStart) / 1000
      const mult = Math.floor(Math.exp(0.09 * elapsed) * 100) / 100
      const cap = Math.min(mult, s.crashPoint)
      for (const b of s.bets) {
        if (b.status === 'ACTIVE' && b.autoCashout && b.autoCashout <= cap && b.autoCashout < s.crashPoint) {
          b.status = 'CASHED'
          b.cashedOutAt = b.autoCashout
          b.payout = Math.round(b.stake * b.autoCashout * 100) / 100
          const u = this.db.users.find((x) => x.id === b.userId)
          if (u) {
            u.balance += b.payout
            u.totalWon = (u.totalWon || 0) + b.payout
            this.db.gameRounds.unshift({
              id: b.betId,
              game_type: 'aviator',
              user_id: u.id,
              stake: b.stake,
              payout: b.payout,
              multiplier: b.autoCashout,
              created_at: now,
            })
          }
        }
      }
      if (mult >= s.crashPoint) {
        this.finishCrash(now)
      } else {
        s.multiplier = mult
        this.emit('aviator:tick', { multiplier: s.multiplier, bets: s.bets })
      }
      return
    }
    if (s.phase === 'CRASHED' && now - s.crashedAt >= 3200) {
      this.startAviatorRound()
    }
  }

  finishCrash(now) {
    const s = this.aviator
    s.phase = 'CRASHED'
    s.multiplier = s.crashPoint
    s.crashedAt = now
    for (const b of s.bets) {
      if (b.status === 'ACTIVE') {
        b.status = 'BUSTED'
        const u = this.db.users.find((x) => x.id === b.userId)
        if (u) {
          u.winStreak = 0
          u.cashbackVault = Math.round(((u.cashbackVault || 0) + b.stake * 0.08) * 100) / 100
          this.db.gameRounds.unshift({
            id: b.betId,
            game_type: 'aviator',
            user_id: u.id,
            stake: b.stake,
            payout: 0,
            multiplier: 0,
            created_at: now,
          })
        }
      }
    }
    this.recentCrashes = [s.crashPoint, ...this.recentCrashes].slice(0, 12)
    this.save()
    this.emit('aviator:state', this.getPublicAviator())
  }

  tickLivePlayers() {
    const liveMatch = this.db.matches.find((m) => m.status === 'LIVE')
    if (liveMatch) {
      this.advanceBall(liveMatch.id, null)
    }
    const openMkt = this.db.markets.find((m) => !m.isResolved)
    if (openMkt) {
      const actors = ['p-rohan', 'p-ananya', 'p-karthik']
      const actor = this.getUser(actors[Math.floor(Math.random() * actors.length)])
      const outcome = Math.random() < 0.5 ? 'YES' : 'NO'
      const amt = 20 + Math.floor(Math.random() * 50)
      try {
        this.betMarket(actor.id, openMkt.id, outcome, amt)
      } catch {
        // ignore
      }
    }
  }

  settleLocalInstantRound(user, gameType, stake, basePayout, multiplier, details, extra = {}) {
    const isWin = multiplier >= 1.0
    user.winStreak = isWin ? (user.winStreak || 0) + 1 : 0
    const streakBonus = isWin && user.winStreak >= 3 ? Math.round(basePayout * 0.05 * 100) / 100 : 0
    const payout = Math.min(25000, Math.round((basePayout + streakBonus) * 100) / 100)
    const cashbackEarned = payout < stake ? Math.round((stake - payout) * 0.08 * 100) / 100 : 0
    user.cashbackVault = Math.round(((user.cashbackVault || 0) + cashbackEarned) * 100) / 100
    user.balance = user.balance - stake + payout
    user.totalWagered = (user.totalWagered || 0) + stake
    user.totalWon = (user.totalWon || 0) + payout
    user.lastActiveAt = Date.now()
    this.db.gameRounds.unshift({
      id: `${gameType}-${Date.now().toString(36)}`,
      user_id: user.id,
      display_name: user.displayName,
      game_type: gameType,
      stake,
      payout,
      multiplier,
      details_json: JSON.stringify(details),
      created_at: Date.now(),
    })
    this.save()
    return {
      ...extra,
      roundId: this.db.gameRounds[0].id,
      stake,
      payout,
      multiplier,
      streakBonus,
      cashbackEarned,
      netProfit: Math.round((payout - stake) * 100) / 100,
      user,
    }
  }

  settleLocalMicroBet(bet, won, actualOutcome, isVoid = false, now = Date.now()) {
    const payout = isVoid ? bet.stake : won ? Math.min(25000, Math.round(bet.stake * bet.multiplier * 100) / 100) : 0
    bet.status = isVoid ? 'VOID' : won ? 'WON' : 'LOST'
    bet.payout = payout
    bet.actual_outcome = actualOutcome
    bet.settled_at = now
    const u = this.getUser(bet.user_id)
    if (u) {
      if (payout > 0) {
        u.balance += payout
        if (!isVoid) u.totalWon = (u.totalWon || 0) + payout
      }
      if (!isVoid && !won) {
        u.winStreak = 0
        u.cashbackVault = Math.round(((u.cashbackVault || 0) + bet.stake * 0.08) * 100) / 100
      } else if (won) {
        u.winStreak = (u.winStreak || 0) + 1
      }
    }
    return bet
  }

  advanceBall(matchId, forced) {
    const m = this.db.matches.find((x) => x.id === matchId)
    if (!m || m.status !== 'LIVE') return null
    const now = Date.now()
    const runs =
      forced === 'SIX'
        ? 6
        : forced === 'FOUR'
        ? 4
        : forced === 'DOT'
        ? 0
        : forced === 'WICKET'
        ? 0
        : [0, 0, 1, 1, 2, 4, 6][Math.floor(Math.random() * 7)]
    const wkt = forced === 'WICKET' ? 1 : forced ? 0 : Math.random() < 0.048 ? 1 : 0
    const tag = wkt ? 'W' : runs === 0 ? '•' : String(runs)
    const actualLabel = wkt ? 'Wicket (W)' : runs === 0 ? 'Dot (0)' : `${runs} run${runs > 1 ? 's' : ''}`

    const innings = m.innings === 2 ? 2 : 1
    const bowledBallIdx = innings === 1 ? m.balls_a : m.balls_b
    const finishedOverNum = Math.floor(bowledBallIdx / 6) + 1

    m.recentBalls = [...(m.recentBalls || ['1', '4', '•', '6', '2', '1']), tag].slice(-6)
    m.overBalls = [...(m.overBalls || []), tag]
    if (!Array.isArray(m.overHistory)) m.overHistory = []

    const settledMicroBets = []
    for (const b of this.db.cricketMicroBets.filter(
      (x) => x.match_id === matchId && x.scope === 'ball' && x.innings === innings && x.target_ball === bowledBallIdx && x.status === 'PENDING'
    )) {
      const won = evaluateBallPick(b.pick, { runs, isWicket: Boolean(wkt) })
      settledMicroBets.push(this.settleLocalMicroBet(b, won, `${Math.floor(bowledBallIdx / 6)}.${(bowledBallIdx % 6) + 1} ov: ${actualLabel}`, false, now))
    }

    if (m.innings === 1) {
      m.balls_a += 1
      m.score_a += runs
      m.wickets_a = Math.min(10, m.wickets_a + wkt)
      m.last_ball_event = `${Math.floor(m.balls_a / 6)}.${m.balls_a % 6} ov (${m.team_a_short}): ${wkt ? 'WICKET!' : runs === 6 ? 'SIX!' : runs === 4 ? 'FOUR!' : `${runs} run(s)`} [${m.score_a}/${m.wickets_a}]`
      const ended = m.balls_a >= 120 || m.wickets_a >= 10
      if (m.balls_a % 6 === 0 || ended) {
        const parsed = m.overBalls.map(parseBallTag)
        const totalRuns = parsed.reduce((s, x) => s + x.runs, 0)
        const wkts = parsed.filter((x) => x.isWicket).length
        const boundaries = parsed.filter((x) => x.isBoundary).length
        m.overHistory = [{ innings: 1, over: finishedOverNum, runs: totalRuns, wickets: wkts, boundaries, balls: m.overBalls }, ...m.overHistory].slice(0, 24)
        m.overBalls = []
        for (const ob of this.db.cricketMicroBets.filter(
          (x) => x.match_id === matchId && x.scope === 'over' && x.innings === 1 && x.target_over === finishedOverNum && x.status === 'PENDING'
        )) {
          const won = evaluateOverPick(ob.pick, { totalRuns, wickets: wkts, boundaries })
          settledMicroBets.push(this.settleLocalMicroBet(ob, won, `Ov ${finishedOverNum}: ${totalRuns} runs, ${wkts} wkt`, false, now))
        }
      }
      if (ended) {
        m.innings = 2
        m.batting_team = m.team_b_short
        m.target = m.score_a + 1
        for (const ub of this.db.cricketMicroBets.filter((x) => x.match_id === matchId && x.innings === 1 && x.status === 'PENDING')) {
          settledMicroBets.push(this.settleLocalMicroBet(ub, false, 'Innings ended early', true, now))
        }
      }
    } else {
      m.balls_b += 1
      m.score_b += runs
      m.wickets_b = Math.min(10, m.wickets_b + wkt)
      const need = Math.max(0, (m.target || m.score_a + 1) - m.score_b)
      m.fair_win_prob_a = Math.max(0.05, Math.min(0.95, 1 - (m.score_b / Math.max(1, m.target || 180)) * 0.85))
      m.last_ball_event = `${Math.floor(m.balls_b / 6)}.${m.balls_b % 6} ov (${m.team_b_short}): ${wkt ? 'WICKET!' : runs === 6 ? 'SIX!' : runs === 4 ? 'FOUR!' : `${runs} run(s)`} [Need ${need}]`
      const finished = need === 0 || m.balls_b >= 120 || m.wickets_b >= 10
      if (m.balls_b % 6 === 0 || finished) {
        const parsed = m.overBalls.map(parseBallTag)
        const totalRuns = parsed.reduce((s, x) => s + x.runs, 0)
        const wkts = parsed.filter((x) => x.isWicket).length
        const boundaries = parsed.filter((x) => x.isBoundary).length
        m.overHistory = [{ innings: 2, over: finishedOverNum, runs: totalRuns, wickets: wkts, boundaries, balls: m.overBalls }, ...m.overHistory].slice(0, 24)
        m.overBalls = []
        for (const ob of this.db.cricketMicroBets.filter(
          (x) => x.match_id === matchId && x.scope === 'over' && x.innings === 2 && x.target_over === finishedOverNum && x.status === 'PENDING'
        )) {
          const won = evaluateOverPick(ob.pick, { totalRuns, wickets: wkts, boundaries })
          settledMicroBets.push(this.settleLocalMicroBet(ob, won, `Ov ${finishedOverNum}: ${totalRuns} runs, ${wkts} wkt`, false, now))
        }
      }
      if (finished) {
        m.status = 'FINISHED'
        for (const ub of this.db.cricketMicroBets.filter((x) => x.match_id === matchId && x.status === 'PENDING')) {
          settledMicroBets.push(this.settleLocalMicroBet(ub, false, 'Match finished early', true, now))
        }
      }
    }
    this.save()
    this.emit('cricket:update', { match: m, settledMicroBets })
    return { match: m, bowledBall: { innings, over: finishedOverNum, ballIndex: bowledBallIdx, tag, runs, isWicket: Boolean(wkt), label: actualLabel }, settledMicroBets }
  }

  advanceOver(matchId) {
    const initial = this.db.matches.find((x) => x.id === matchId)
    if (!initial || initial.status !== 'LIVE') return null
    const startInnings = initial.innings
    const startBalls = startInnings === 1 ? initial.balls_a : initial.balls_b
    const ballsNeeded = 6 - (startBalls % 6)
    const settledMicroBets = []
    let last = null
    for (let i = 0; i < ballsNeeded; i++) {
      const res = this.advanceBall(matchId, null)
      if (!res) break
      last = res
      if (res.settledMicroBets?.length) settledMicroBets.push(...res.settledMicroBets)
      if (res.match.status !== 'LIVE' || res.match.innings !== startInnings) break
    }
    return last ? { match: last.match, settledMicroBets } : null
  }

  betMarket(userId, marketId, outcome, amount) {
    const user = this.getUser(userId)
    const mkt = this.db.markets.find((m) => m.id === marketId)
    if (!mkt || mkt.isResolved) throw new Error('Market unavailable')
    if (user.balance < amount) throw new Error('Insufficient coins')

    const trade = calculateCpmmPurchase({ YES: mkt.poolYes, NO: mkt.poolNo }, mkt.p || 0.5, amount, outcome)
    const shares = trade.shares

    mkt.poolYes = trade.newPool.YES
    mkt.poolNo = trade.newPool.NO
    mkt.prob = Math.max(0.02, Math.min(0.98, getCpmmProbability(trade.newPool, mkt.p || 0.5)))
    mkt.bookie = computeBookieQuote(mkt.prob)
    mkt.volume += amount
    mkt.probHistory = [...mkt.probHistory.slice(-29), { x: Date.now(), y: mkt.prob }]

    user.balance -= amount
    user.totalWagered += amount

    let pos = this.db.positions.find((p) => p.market_id === marketId && p.user_id === userId)
    if (!pos) {
      pos = { market_id: marketId, user_id: userId, yes_shares: 0, no_shares: 0, invested: 0, payout: 0 }
      this.db.positions.push(pos)
    }
    if (outcome === 'YES') pos.yes_shares += shares
    else pos.no_shares += shares
    pos.invested += amount

    this.db.recentBets.unshift({
      id: `b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      display_name: user.displayName,
      outcome,
      amount,
      question: mkt.question,
    })
    this.db.recentBets = this.db.recentBets.slice(0, 20)
    this.save()
    this.emit('market:bet', { market: mkt })
    return { shares, market: mkt, user }
  }

  async handle(path, opts = {}, userId = 'player-you') {
    const method = (opts.method || 'GET').toUpperCase()
    const body = opts.body || {}
    const user = this.getUser(userId)

    if (path === '/api/me') {
      return {
        user,
        positions: this.db.positions.filter((p) => p.user_id === user.id),
        config: this.db.config,
      }
    }
    if (path === '/api/users') {
      return { users: [...this.db.users].sort((a, b) => b.balance - a.balance) }
    }
    if (path === '/api/me/refill' && method === 'POST') {
      if (user.balance >= 500) throw new Error('Available below 500 Ṁ')
      user.balance += 1000
      this.save()
      return { user, added: 1000 }
    }
    if (path === '/api/me/cashback' && method === 'POST') {
      const vault = Math.round((user.cashbackVault || 0) * 100) / 100
      if (vault < 5) throw new Error('Minimum 5 Ṁ Coinback required to claim.')
      user.balance += vault
      user.cashbackVault = 0
      this.save()
      return { user, claimed: vault }
    }
    if (path === '/api/auth/quick-id' && method === 'POST') {
      const cleanId = String(body.playerId || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '')
      if (cleanId.length < 3) throw new Error('Player ID must be at least 3 characters')
      let found = this.db.users.find((u) => u.id === cleanId || u.username === cleanId)
      if (found) {
        if (found.status === 'suspended') throw new Error('Account is suspended by Admin')
        if (found.password) throw new Error('This Player ID has a password. Sign in with Password or Fingerprint.')
        found.lastActiveAt = Date.now()
        this.save()
      } else {
        found = {
          id: cleanId,
          username: cleanId,
          displayName: String(body.displayName || cleanId.toUpperCase()).trim(),
          preferredLang: body.preferredLang || 'en',
          bio: '',
          balance: 2500,
          role: 'player',
          status: 'active',
          biometricEnabled: false,
          totalWagered: 0,
          totalWon: 0,
          lastActiveAt: Date.now(),
          createdAt: Date.now(),
        }
        this.db.users.push(found)
        this.save()
      }
      return { user: found, token: `local_${found.id}` }
    }
    if (path.startsWith('/api/players/')) {
      const pid = path.split('/')[3]?.toLowerCase()
      const found = this.db.users.find((u) => u.id.toLowerCase() === pid || u.username.toLowerCase() === pid)
      if (!found) throw new Error('Player ID not found')
      return { player: found }
    }
    if (path === '/api/rooms' && method === 'GET') {
      return {
        rooms: (this.db.rooms || []).map((r) => ({
          ...r,
          gameType: r.gameType || r.category || 'cricket',
          entryStake: r.entryStake ?? 50,
          maxPlayers: r.maxPlayers ?? 25,
          status: r.status || 'open',
          plays: r.plays || [],
        })),
      }
    }
    if (path === '/api/rooms' && method === 'POST') {
      const rawCode = String(body.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')
      const code = rawCode.length >= 4 ? rawCode.slice(0, 14) : `SB-${Math.floor(1000 + Math.random() * 9000)}`
      const gameType = ['cricket', 'spin', 'aviator', 'mines'].includes(body.gameType) ? body.gameType : 'cricket'
      const room = {
        code,
        title: body.title || `${user.displayName}'s Game Room`,
        hostUserId: user.id,
        category: gameType,
        gameType,
        entryStake: Math.max(5, Math.min(5000, Number(body.entryStake) || 50)),
        maxPlayers: Math.max(2, Math.min(100, Number(body.maxPlayers) || 25)),
        status: ['open', 'locked', 'closed'].includes(body.status) ? body.status : 'open',
        members: [{ id: user.id, username: user.username, displayName: user.displayName }],
        plays: [],
        createdAt: Date.now(),
      }
      this.db.rooms = [room, ...(this.db.rooms || [])]
      this.save()
      return { room }
    }
    if (path.startsWith('/api/admin/rooms/') && method === 'PATCH') {
      if (user.role !== 'admin') throw new Error('Admin privileges required')
      const code = path.split('/')[4]?.toUpperCase()
      const room = (this.db.rooms || []).find((r) => r.code === code)
      if (!room) throw new Error('Room not found')
      if (body.title) room.title = body.title
      if (body.gameType) { room.gameType = body.gameType; room.category = body.gameType }
      if (body.entryStake != null) room.entryStake = Number(body.entryStake)
      if (body.maxPlayers != null) room.maxPlayers = Number(body.maxPlayers)
      if (body.status) room.status = body.status
      this.save()
      return { room }
    }
    if (path.startsWith('/api/rooms/') && path.endsWith('/join') && method === 'POST') {
      const code = path.split('/')[3]?.toUpperCase()
      const room = (this.db.rooms || []).find((r) => r.code === code)
      if (!room) throw new Error('Room code not found')
      if (room.status === 'closed') throw new Error('Room is closed by Admin')
      if (!room.members.some((m) => m.id === user.id)) {
        if (room.status === 'locked') throw new Error('Room is locked')
        room.members.push({ id: user.id, username: user.username, displayName: user.displayName })
        this.save()
      }
      return { room }
    }
    if (path.startsWith('/api/rooms/') && path.endsWith('/play') && method === 'POST') {
      const code = path.split('/')[3]?.toUpperCase()
      const room = (this.db.rooms || []).find((r) => r.code === code)
      if (!room) throw new Error('Room not found')
      if ((room.status || 'open') !== 'open') throw new Error(`Room is ${room.status}`)
      const stake = Math.max(5, Math.min(5000, Number(body.stake || room.entryStake || 50)))
      if (user.balance < stake) throw new Error('Insufficient Curiosity Coins')
      const gType = room.gameType || room.category || 'cricket'
      let mult = 0
      if (gType === 'spin') {
        const cfg = getSpinConfig('balanced', Number(this.db.config.spin_house_edge))
        const r = Math.random() * cfg.segments.reduce((s, x) => s + x.weight, 0)
        let acc = 0
        for (const s of cfg.segments) {
          acc += s.weight
          if (r < acc) { mult = s.multiplier; break }
        }
      } else if (gType === 'aviator') {
        mult = Math.random() < 0.55 ? Math.round((1.2 + Math.random() * 1.9) * 100) / 100 : 0
      } else if (gType === 'mines') {
        mult = Math.random() < 0.6 ? Math.round((1.3 + Math.random() * 1.5) * 100) / 100 : 0
      } else {
        mult = Math.random() < 0.52 ? 1.85 : 0
      }
      const payout = Math.round(stake * mult * 100) / 100
      user.balance = user.balance - stake + payout
      user.totalWagered = (user.totalWagered || 0) + stake
      user.totalWon = (user.totalWon || 0) + payout
      if (payout < stake) {
        user.cashbackVault = Math.round(((user.cashbackVault || 0) + (stake - payout) * 0.08) * 100) / 100
      }
      user.lastActiveAt = Date.now()
      if (!room.members.some((m) => m.id === user.id)) {
        room.members.push({ id: user.id, username: user.username, displayName: user.displayName })
      }
      const playEntry = {
        id: `rp-${Date.now()}`,
        userId: user.id,
        displayName: user.displayName,
        pick: String(body.pick || 'Play').slice(0, 30),
        stake,
        multiplier: mult,
        payout,
        createdAt: Date.now(),
      }
      room.plays = [playEntry, ...(room.plays || [])].slice(0, 25)
      this.save()
      return { play: playEntry, room, user }
    }
    if (path === '/api/auth/register' && method === 'POST') {
      const cleanId = String(body.username || body.playerId || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '')
      if (cleanId.length < 3) throw new Error('Player ID must be at least 3 characters')
      if (!body.password || String(body.password).length < 6) throw new Error('Password must be at least 6 characters')
      if (this.db.users.some((u) => u.id.toLowerCase() === cleanId || u.username.toLowerCase() === cleanId)) {
        throw new Error('Player ID is already registered')
      }
      const newU = {
        id: cleanId,
        username: cleanId,
        displayName: body.displayName || cleanId,
        email: body.email || null,
        phone: body.phone || null,
        password: String(body.password),
        biometricEnabled: Boolean(body.biometricEnabled && body.credentialId),
        credentialId: body.credentialId || null,
        preferredLang: body.preferredLang || 'en',
        bio: '',
        balance: 2500,
        role: 'player',
        status: 'active',
        totalWagered: 0,
        totalWon: 0,
        lastActiveAt: Date.now(),
        createdAt: Date.now(),
      }
      this.db.users.push(newU)
      this.save()
      return { user: newU, token: `local_${cleanId}` }
    }
    if (path === '/api/auth/login' && method === 'POST') {
      const ident = String(body.identifier || '').trim().toLowerCase()
      const found = this.db.users.find(
        (u) =>
          u.id.toLowerCase() === ident ||
          u.username.toLowerCase() === ident ||
          (u.email && u.email.toLowerCase() === ident) ||
          (u.phone && u.phone === String(body.identifier).trim())
      )
      if (!found || (found.password && found.password !== String(body.password))) {
        throw new Error('Invalid Player ID or password')
      }
      if (found.status === 'suspended') throw new Error('Account is suspended by Admin')
      found.lastActiveAt = Date.now()
      this.save()
      return { user: found, token: `local_${found.id}` }
    }
    if (path === '/api/auth/biometric/register' && method === 'POST') {
      if (!body.credentialId) throw new Error('Biometric credential required')
      user.biometricEnabled = true
      user.credentialId = body.credentialId
      user.lastActiveAt = Date.now()
      this.save()
      return { user }
    }
    if (path === '/api/auth/biometric/login' && method === 'POST') {
      const found = this.db.users.find(
        (u) =>
          u.biometricEnabled &&
          u.credentialId === body.credentialId &&
          (!body.identifier ||
            u.id.toLowerCase() === String(body.identifier).trim().toLowerCase() ||
            u.username.toLowerCase() === String(body.identifier).trim().toLowerCase())
      )
      if (!found) throw new Error('Fingerprint / Passkey not recognized')
      if (found.status === 'suspended') throw new Error('Account is suspended by Admin')
      found.lastActiveAt = Date.now()
      this.save()
      return { user: found, token: `local_${found.id}` }
    }
    if (path === '/api/me/profile' && method === 'PATCH') {
      if (body.displayName) user.displayName = body.displayName
      if (body.bio !== undefined) user.bio = body.bio
      if (body.preferredLang) user.preferredLang = body.preferredLang
      this.save()
      return { user }
    }
    if (path === '/api/me/history') {
      return { bets: this.db.recentBets.slice(0, 10), games: this.db.gameRounds.slice(0, 10), txns: [] }
    }
    if (path === '/api/cricket/matches') {
      return {
        matches: this.db.matches.map((m) => {
          const balls = m.innings === 1 ? m.balls_a : m.balls_b
          const runs = m.innings === 1 ? m.score_a : m.score_b
          const crr = balls > 0 ? Number(((runs / balls) * 6).toFixed(2)) : 0
          const ballsLeft = Math.max(1, 120 - m.balls_b)
          const rrr = m.innings === 2 && m.target ? Number((Math.max(0, m.target - m.score_b) / (ballsLeft / 6)).toFixed(2)) : null
          const projectedScore = m.innings === 1 && m.balls_a > 0 ? Math.round((m.score_a / m.balls_a) * 120) : m.target
          const linked = this.db.markets.find((mk) => mk.matchId === m.id && mk.slug?.includes('winner')) ||
            this.db.markets.find((mk) => mk.matchId === m.id) || null
          const exchangeBook = buildCricketExchangeBook(m, linked)
          const clock = getMatchClock(m)
          const currentOverMarkets = buildOverMarketOptions(m, clock.canBetCurrentOver ? clock.currentOver : clock.nextOver)
          const nextOverMarkets = clock.canBetNextOver ? buildOverMarketOptions(m, clock.nextOver) : null
          return {
            ...m,
            recentBalls: m.recentBalls || ['1', '4', '•', '6', '2', '1'],
            crr,
            rrr,
            projectedScore,
            exchangeBook,
            clock,
            ballOptions: CRICKET_BALL_OPTIONS,
            currentOverMarkets,
            nextOverMarkets,
          }
        }),
      }
    }
    if (path.startsWith('/api/cricket/micro-bets')) {
      const u = new URL('http://x' + path)
      const matchId = u.searchParams.get('matchId')
      return {
        bets: this.db.cricketMicroBets.filter((b) => b.user_id === user.id && (!matchId || b.match_id === matchId)).slice(0, 30),
      }
    }
    if (path.startsWith('/api/cricket/matches/') && path.endsWith('/over') && method === 'POST') {
      const matchId = path.split('/')[4]
      return this.advanceOver(matchId)
    }
    if (path.startsWith('/api/cricket/matches/') && path.endsWith('/micro-bet') && method === 'POST') {
      const matchId = path.split('/')[4]
      const m = this.db.matches.find((x) => x.id === matchId)
      if (!m || m.status !== 'LIVE') throw new Error('Match is not LIVE')
      const stake = Math.round(Number(body.stake || 50) * 100) / 100
      if (!Number.isFinite(stake) || stake < 10 || stake > 5000) throw new Error('Stake must be 10..5000 CC')
      if (user.balance < stake) throw new Error('Insufficient Curiosity Coins')
      const clock = getMatchClock(m)
      const scope = body.scope === 'over' ? 'over' : 'ball'
      let targetOver = clock.currentOver
      let targetBall = null
      let mult = 1.92
      if (scope === 'ball') {
        const opt = getBallOption(body.pick)
        if (!opt) throw new Error('Invalid ball prediction')
        targetBall = clock.targetBallIndex
        mult = opt.mult
      } else {
        const board = buildOverMarketOptions(m, body.targetOver != null ? Number(body.targetOver) : null)
        if (board.targetOver === clock.currentOver && !clock.canBetCurrentOver) {
          throw new Error(`Over ${clock.currentOver} already has ${clock.ballsInCurrentOver}/6 balls bowled; pick Over ${clock.nextOver}`)
        }
        const opt = board.options.find((o) => o.pick === body.pick && o.enabled)
        if (!opt) throw new Error('Selected over pick unavailable')
        targetOver = board.targetOver
        mult = opt.mult
      }
      user.balance -= stake
      user.totalWagered = (user.totalWagered || 0) + stake
      const bet = {
        id: `cmb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        match_id: matchId,
        user_id: user.id,
        scope,
        innings: clock.innings,
        target_over: targetOver,
        target_ball: targetBall,
        pick: body.pick,
        stake,
        multiplier: mult,
        status: 'PENDING',
        payout: 0,
        actual_outcome: null,
        created_at: Date.now(),
      }
      this.db.cricketMicroBets.unshift(bet)
      let bowlResult = null
      if (body.autoBowl && scope === 'ball') {
        bowlResult = this.advanceBall(matchId, null)
      } else {
        this.save()
      }
      return { bet, bowlResult, user }
    }
    if (path.startsWith('/api/cricket/matches/') && path.endsWith('/book')) {
      const matchId = path.split('/')[4]
      const m = this.db.matches.find((x) => x.id === matchId)
      if (!m) throw new Error('Cricket match not found')
      const linked = this.db.markets.find((mk) => mk.matchId === m.id && mk.slug?.includes('winner')) || null
      return { book: buildCricketExchangeBook(m, linked) }
    }
    if (path.startsWith('/api/cricket/matches/') && path.endsWith('/fancy') && method === 'POST') {
      const matchId = path.split('/')[4]
      const m = this.db.matches.find((x) => x.id === matchId)
      if (!m) throw new Error('Match not found')
      const stake = Math.round(Number(body.stake || 50) * 100) / 100
      if (!Number.isFinite(stake) || stake < 10) throw new Error('Minimum Fancy stake is 10 CC')
      if (user.balance < stake) throw new Error('Insufficient Curiosity Coins')
      const outcome = resolveCricketFancyRound({ fancyKind: body.fancyKind || 'ballbyball', pick: body.pick, stake })
      return this.settleLocalInstantRound(user, 'cricket_fancy', stake, outcome.payout, outcome.multiplier, { matchId, ...outcome }, outcome)
    }
    if (path === '/api/games/cards/catalog') {
      return { games: CARD_GAMES_CATALOG }
    }
    if (path === '/api/games/cards/history') {
      const u = new URL('http://x' + path)
      const gt = u.searchParams.get('gameType')
      return {
        recentRounds: this.db.gameRounds.filter((g) => (gt ? g.game_type === gt : ['teenpatti', 'andarbahar', 'dragontiger', 'lucky7', 'coinflip'].includes(g.game_type))).slice(0, 24),
      }
    }
    if (path === '/api/games/cards/play' && method === 'POST') {
      const stake = Math.round(Number(body.stake || 50) * 100) / 100
      if (!Number.isFinite(stake) || stake < 1) throw new Error('Minimum stake is 1 CC')
      if (user.balance < stake) throw new Error('Insufficient Curiosity Coins')
      const round = rollCardGameRound({
        gameType: body.gameType || 'teenpatti',
        pick: body.pick,
        stake,
        serverSeed: `local-${Date.now()}`,
        clientSeed: String(body.clientSeed || 'local'),
        nonce: (this.db.gameRounds?.length || 0) + 1,
      })
      return this.settleLocalInstantRound(
        user,
        round.gameType,
        stake,
        round.payout,
        round.multiplier,
        { pick: round.pick, pickLabel: round.pickLabel, ...round.details },
        round
      )
    }
    if (path === '/api/cricket/matches/spawn' && method === 'POST') {
      const mId = `ipl-${Date.now().toString(36)}`
      const m = {
        id: mId,
        title: 'Sunrisers Hyderabad vs Rajasthan Royals',
        league: 'IPL T20',
        team_a: 'Sunrisers Hyderabad',
        team_b: 'Rajasthan Royals',
        team_a_short: 'SRH',
        team_b_short: 'RR',
        venue: 'Hyderabad',
        status: 'LIVE',
        score_a: 52,
        wickets_a: 1,
        balls_a: 30,
        score_b: 0,
        wickets_b: 0,
        balls_b: 0,
        innings: 1,
        recentBalls: ['1', '4', '•', '6', '2', '1'],
        fair_win_prob_a: 0.55,
        last_ball_event: '5.0 ov (SRH): Powerplay 52/1',
      }
      const { poolYes, poolNo } = initPool(0.55, 1600)
      const linkedMkt = {
        id: `mkt-${Date.now().toString(36)}`,
        slug: `srh-vs-rr-winner-${mId.slice(-4)}`,
        category: 'cricket',
        question: 'IPL LIVE: Will Sunrisers Hyderabad beat Rajasthan Royals?',
        description: 'Live T20 match at Hyderabad.',
        matchId: mId,
        poolYes,
        poolNo,
        p: 0.5,
        prob: 0.55,
        bookie: computeBookieQuote(0.55),
        liquidity: 1600,
        volume: 0,
        isResolved: false,
        probHistory: [{ x: Date.now(), y: 0.55 }, { x: Date.now(), y: 0.55 }],
      }
      this.db.matches.unshift(m)
      this.db.markets.unshift(linkedMkt)
      this.save()
      return { match: m, market: linkedMkt }
    }
    if (path.startsWith('/api/cricket/matches/') && path.endsWith('/ball')) {
      const matchId = path.split('/')[4]
      return this.advanceBall(matchId, body.outcome)
    }
    if (path === '/api/markets' && method === 'GET') {
      return { markets: this.db.markets }
    }
    if (path === '/api/markets' && method === 'POST') {
      if (!['cricket', 'sharemarket', 'curiosity'].includes(body.category)) {
        throw new Error('Allowed categories are cricket, sharemarket, and curiosity only (no politics).')
      }
      const { poolYes, poolNo } = initPool(body.initialProb || 0.5, 1000)
      const mkt = {
        id: `mkt-${Date.now().toString(36)}`,
        slug: String(body.question).toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        category: body.category || 'cricket',
        question: body.question,
        description: body.description || '',
        matchId: null,
        poolYes,
        poolNo,
        p: 0.5,
        prob: body.initialProb || 0.5,
        bookie: computeBookieQuote(body.initialProb || 0.5),
        liquidity: 1000,
        volume: 0,
        isResolved: false,
        probHistory: [{ x: Date.now(), y: body.initialProb || 0.5 }, { x: Date.now(), y: body.initialProb || 0.5 }],
      }
      this.db.markets.unshift(mkt)
      this.save()
      return { market: mkt }
    }
    if (path.startsWith('/api/markets/') && path.endsWith('/bet')) {
      const mktId = path.split('/')[3]
      return this.betMarket(user.id, mktId, body.outcome, Number(body.amount))
    }
    if (path.startsWith('/api/markets/') && path.endsWith('/sell')) {
      const mktId = path.split('/')[3]
      const mkt = this.db.markets.find((m) => m.id === mktId)
      if (!mkt || mkt.isResolved) throw new Error('Market unavailable')
      const outcome = body.outcome === 'NO' ? 'NO' : 'YES'
      const pos = this.db.positions.find((p) => p.market_id === mktId && p.user_id === user.id)
      const held = outcome === 'YES' ? pos?.yes_shares ?? 0 : pos?.no_shares ?? 0
      if (held <= 0.01) throw new Error(`No ${outcome} shares to sell`)
      const sale = calculateCpmmSaleProceeds({ YES: mkt.poolYes, NO: mkt.poolNo }, mkt.p || 0.5, held, outcome)
      const cleanProceeds = Math.round(Math.max(0, sale.proceeds) * 100) / 100
      if (outcome === 'YES') {
        mkt.poolYes = sale.newPool.YES
        mkt.poolNo = sale.newPool.NO
        pos.yes_shares = 0
      } else {
        mkt.poolYes = sale.newPool.YES
        mkt.poolNo = sale.newPool.NO
        pos.no_shares = 0
      }
      mkt.prob = Math.max(0.02, Math.min(0.98, getCpmmProbability(sale.newPool, mkt.p || 0.5)))
      mkt.bookie = computeBookieQuote(mkt.prob)
      mkt.volume += cleanProceeds
      user.balance += cleanProceeds
      user.totalWon = (user.totalWon || 0) + cleanProceeds
      user.lastActiveAt = Date.now()
      this.save()
      return { proceeds: cleanProceeds, sharesSold: held, market: mkt, user }
    }
    if (path.startsWith('/api/markets/') && path.endsWith('/resolve')) {
      if (user.role !== 'admin') throw new Error('Admin privileges required')
      const mktId = path.split('/')[3]
      const mkt = this.db.markets.find((m) => m.id === mktId)
      if (mkt && !mkt.isResolved) {
        mkt.isResolved = true
        mkt.resolution = body.resolution
        const pRes = body.resolution === 'YES' ? 1 : body.resolution === 'NO' ? 0 : 0.5
        for (const pos of this.db.positions.filter((p) => p.market_id === mktId)) {
          const pay = body.resolution === 'CANCEL' ? pos.invested : pos.yes_shares * pRes + pos.no_shares * (1 - pRes)
          if (pay > 0) {
            const owner = this.db.users.find((u) => u.id === pos.user_id)
            if (owner) {
              owner.balance += Math.round(pay * 100) / 100
              owner.totalWon = (owner.totalWon || 0) + Math.round(pay * 100) / 100
            }
          }
        }
        this.save()
      }
      return { market: mkt }
    }
    if (path.startsWith('/api/games/spin/config')) {
      const u = new URL('http://x' + path)
      return getSpinConfig(u.searchParams.get('riskMode') || 'balanced', Number(this.db.config.spin_house_edge))
    }
    if (path === '/api/games/spin/history') {
      return {
        recentSpins: this.db.gameRounds.filter((g) => g.game_type === 'spin').slice(0, 16),
      }
    }
    if (path === '/api/games/spin/play' && method === 'POST') {
      const stake = Number(body.stake)
      if (!Number.isFinite(stake) || stake < 1) throw new Error('Invalid stake')
      if (user.balance < stake) throw new Error('Insufficient Curiosity Coins')
      const cfg = getSpinConfig(body.riskMode || 'balanced', Number(this.db.config.spin_house_edge))
      const r = Math.random() * cfg.segments.reduce((s, x) => s + x.weight, 0)
      let acc = 0
      let seg = cfg.segments[0]
      for (const s of cfg.segments) {
        acc += s.weight
        if (r < acc) {
          seg = s
          break
        }
      }
      const basePayout = Math.round(stake * seg.multiplier * 100) / 100
      const isWin = seg.multiplier >= 1.0
      user.winStreak = isWin ? (user.winStreak || 0) + 1 : 0
      const streakBonus = isWin && user.winStreak >= 3 ? Math.round(basePayout * 0.05 * 100) / 100 : 0
      const payout = Math.min(25000, Math.round((basePayout + streakBonus) * 100) / 100)
      const cashbackEarned = payout < stake ? Math.round((stake - payout) * 0.08 * 100) / 100 : 0
      user.cashbackVault = Math.round(((user.cashbackVault || 0) + cashbackEarned) * 100) / 100
      user.balance = user.balance - stake + payout
      user.totalWagered = (user.totalWagered || 0) + stake
      user.totalWon = (user.totalWon || 0) + payout
      user.lastActiveAt = Date.now()
      this.db.gameRounds.unshift({
        id: `sp-${Date.now()}`,
        user_id: user.id,
        display_name: user.displayName,
        game_type: 'spin',
        stake,
        payout,
        multiplier: seg.multiplier,
        created_at: Date.now(),
      })
      this.save()
      return { segment: seg, stake, payout, streakBonus, cashbackEarned, netProfit: payout - stake, user }
    }
    if (path === '/api/strategy/simulate') {
      const sim = (pct) => {
        let ruined = 0
        const ends = []
        for (let t = 0; t < 200; t++) {
          let b = 2000
          for (let i = 0; i < 150; i++) {
            const st = Math.max(1, b * pct)
            b -= st
            const mult = Math.random() < 0.5 ? 1.5 : 0.35
            b += st * mult
          }
          if (b < 200) ruined++
          ends.push(Math.round(b))
        }
        ends.sort((a, b) => a - b)
        return { ruinProbability: ruined / 200, avgMaxDrawdown: pct * 1.8, medianEnding: ends[100] }
      }
      return { smallStake: sim(0.02), bigStake: sim(0.25) }
    }
    if (path === '/api/games/aviator/state') {
      return { state: this.getPublicAviator(), recentCrashes: this.recentCrashes.map((c) => ({ crashPoint: c })) }
    }
    if (path === '/api/games/aviator/bet' && method === 'POST') {
      if (this.aviator.phase !== 'BETTING') throw new Error('Wait for next takeoff countdown')
      const stake = Number(body.stake)
      if (user.balance < stake) throw new Error('Insufficient Curiosity Coins')
      user.balance -= stake
      user.totalWagered = (user.totalWagered || 0) + stake
      user.lastActiveAt = Date.now()
      const bet = {
        betId: `avb-${Date.now()}-${body.slot}`,
        slot: body.slot || 'main',
        userId: user.id,
        displayName: user.displayName,
        stake,
        autoCashout: body.autoCashout || null,
        cashedOutAt: null,
        payout: 0,
        status: 'ACTIVE',
      }
      this.aviator.bets.push(bet)
      this.save()
      this.emit('aviator:state', this.getPublicAviator())
      return { bet, user }
    }
    if (path === '/api/games/aviator/cashout' && method === 'POST') {
      if (this.aviator.phase !== 'FLYING') throw new Error('Plane not flying')
      const targets = this.aviator.bets.filter((b) => b.userId === user.id && b.status === 'ACTIVE' && (!body.betId || b.betId === body.betId))
      if (!targets.length) throw new Error('No active bet')
      for (const b of targets) {
        b.status = 'CASHED'
        b.cashedOutAt = this.aviator.multiplier
        b.payout = Math.round(b.stake * this.aviator.multiplier * 100) / 100
        user.balance += b.payout
        user.totalWon = (user.totalWon || 0) + b.payout
        this.db.gameRounds.unshift({
          id: b.betId,
          user_id: user.id,
          game_type: 'aviator',
          stake: b.stake,
          payout: b.payout,
          multiplier: b.cashedOutAt,
          created_at: Date.now(),
        })
      }
      user.lastActiveAt = Date.now()
      this.save()
      this.emit('aviator:state', this.getPublicAviator())
      return { cashed: targets, user }
    }
    if (path === '/api/games/mines/state') {
      const g = this.minesGame
      if (!g) return { active: null }
      let surv = 1
      for (let i = 0; i < g.revealed.length; i++) surv *= (25 - g.count - i) / (25 - i)
      const mult = g.revealed.length > 0 ? Math.floor((0.97 / surv) * 100) / 100 : 1.0
      return {
        active: {
          stake: g.stake,
          minesCount: g.count,
          revealed: g.revealed,
          currentMultiplier: mult,
          nextTileProb: (25 - g.count - g.revealed.length) / (25 - g.revealed.length),
        },
      }
    }
    if (path === '/api/games/mines/start' && method === 'POST') {
      if (this.minesGame) throw new Error('Finish or cash out your current Mines board first.')
      const stake = Number(body.stake || 50)
      const count = Math.max(1, Math.min(20, Number(body.minesCount || 3)))
      if (!Number.isFinite(stake) || stake < 1) throw new Error('Stake must be at least 1 CC')
      if (user.balance < stake) throw new Error('Insufficient coins')
      user.balance -= stake
      user.totalWagered = (user.totalWagered || 0) + stake
      user.lastActiveAt = Date.now()
      const idxs = Array.from({ length: 25 }, (_, i) => i).sort(() => Math.random() - 0.5)
      this.minesGame = { stake, count, mines: new Set(idxs.slice(0, count)), revealed: [] }
      this.save()
      return { user, nextTileProb: (25 - count) / 25 }
    }
    if (path === '/api/games/mines/reveal' && method === 'POST') {
      const g = this.minesGame
      if (!g) throw new Error('No active board')
      const tile = Number(body.tile)
      if (g.mines.has(tile)) {
        this.minesGame = null
        user.winStreak = 0
        user.cashbackVault = Math.round(((user.cashbackVault || 0) + g.stake * 0.08) * 100) / 100
        this.db.gameRounds.unshift({
          id: `mn-${Date.now()}`,
          user_id: user.id,
          game_type: 'mines',
          stake: g.stake,
          payout: 0,
          multiplier: 0,
          created_at: Date.now(),
        })
        this.save()
        return { status: 'BUSTED', revealed: g.revealed, mines: Array.from(g.mines), user }
      }
      g.revealed.push(tile)
      let surv = 1
      for (let i = 0; i < g.revealed.length; i++) surv *= (25 - g.count - i) / (25 - i)
      const mult = Math.floor((0.97 / surv) * 100) / 100
      if (g.revealed.length >= 25 - g.count) {
        const payout = Math.round(g.stake * mult * 100) / 100
        user.balance += payout
        user.totalWon = (user.totalWon || 0) + payout
        user.lastActiveAt = Date.now()
        const mines = Array.from(g.mines)
        const revealed = [...g.revealed]
        this.minesGame = null
        this.db.gameRounds.unshift({
          id: `mn-${Date.now()}`,
          user_id: user.id,
          game_type: 'mines',
          stake: g.stake,
          payout,
          multiplier: mult,
          created_at: Date.now(),
        })
        this.save()
        return { status: 'CASHED', multiplier: mult, payout, mines, revealed, user }
      }
      return {
        status: 'SAFE',
        revealed: g.revealed,
        currentMultiplier: mult,
        potentialPayout: Math.round(g.stake * mult * 100) / 100,
        nextTileProb: (25 - g.count - g.revealed.length) / (25 - g.revealed.length),
      }
    }
    if (path === '/api/games/mines/cashout' && method === 'POST') {
      const g = this.minesGame
      if (!g || !g.revealed.length) throw new Error('Reveal 1 tile first')
      let surv = 1
      for (let i = 0; i < g.revealed.length; i++) surv *= (25 - g.count - i) / (25 - i)
      const mult = Math.floor((0.97 / surv) * 100) / 100
      const payout = Math.round(g.stake * mult * 100) / 100
      user.balance += payout
      user.totalWon = (user.totalWon || 0) + payout
      user.lastActiveAt = Date.now()
      const mines = Array.from(g.mines)
      const revealed = [...g.revealed]
      this.minesGame = null
      this.db.gameRounds.unshift({
        id: `mn-${Date.now()}`,
        user_id: user.id,
        game_type: 'mines',
        stake: g.stake,
        payout,
        multiplier: mult,
        created_at: Date.now(),
      })
      this.save()
      return { status: 'CASHED', multiplier: mult, payout, mines, revealed, user }
    }
    if (path === '/api/games/calibration/questions') {
      return { questions: this.db.calibration }
    }
    if (path === '/api/games/calibration/answer' && method === 'POST') {
      const q = this.db.calibration.find((x) => x.id === body.questionId)
      const p = Number(body.prob || 0.5)
      const brier = Math.round((p - q.actual_outcome) ** 2 * 10000) / 10000
      const reward = Math.max(10, Math.round((0.35 - brier) * 200))
      user.balance += reward
      user.totalWon = (user.totalWon || 0) + reward
      user.lastActiveAt = Date.now()
      this.db.gameRounds.unshift({
        id: `cal-${Date.now()}`,
        user_id: user.id,
        game_type: 'calibration',
        stake: 0,
        payout: reward,
        multiplier: 1,
        created_at: Date.now(),
      })
      this.save()
      return { actualOutcome: q.actual_outcome, brierScore: brier, rewardCC: reward, user }
    }
    if (path === '/api/strategist/overview') {
      return {
        config: this.db.config,
        statsByGame: [{ game_type: 'spin', rounds: this.db.gameRounds.length, actual_rtp: 0.96 }],
        recentBets: this.db.recentBets,
      }
    }
    if (path === '/api/strategist/config' && method === 'POST') {
      if (user.role !== 'admin') throw new Error('Admin privileges required')
      Object.assign(this.db.config, body)
      this.save()
      return { config: this.db.config }
    }
    if (path === '/api/admin/dashboard') {
      if (user.role !== 'admin') throw new Error('Admin privileges required')
      const users = this.db.users.map((u) => {
        const rounds = this.db.gameRounds.filter((g) => g.user_id === u.id)
        const bets = this.db.recentBets.filter((b) => b.display_name === u.displayName)
        const wins = rounds.filter((r) => r.payout > r.stake).length
        const avgStake = rounds.length ? Math.round(rounds.reduce((s, r) => s + r.stake, 0) / rounds.length) : 0
        return {
          ...u,
          status: u.status || 'active',
          biometricEnabled: Boolean(u.biometricEnabled),
          isBot: Boolean(u.id?.startsWith('p-') && !u.password),
          netPnl: Math.round(((u.totalWon || 0) - (u.totalWagered || 0)) * 100) / 100,
          betsCount: bets.length,
          roundsCount: rounds.length,
          avgStake,
          winRatePct: rounds.length ? Math.round((wins / rounds.length) * 1000) / 10 : 0,
          favoriteGame: rounds[0]?.game_type || (bets.length ? 'markets' : 'none'),
          riskTier: avgStake >= 250 ? 'High-Roller' : avgStake >= 50 ? 'Balanced' : 'Steady',
          lastActiveAt: u.lastActiveAt || Date.now(),
        }
      })
      return {
        summary: {
          totalUsers: users.length,
          humanUsers: users.filter((u) => !u.isBot).length,
          biometricUsers: users.filter((u) => u.biometricEnabled).length,
          active24h: users.length,
          totalMarkets: this.db.markets.length,
          openMarkets: this.db.markets.filter((m) => !m.isResolved).length,
          liveMatches: this.db.matches.filter((m) => m.status === 'LIVE').length,
          totalMatches: this.db.matches.length,
          totalRooms: (this.db.rooms || []).length,
          totalRoundsCount: this.db.gameRounds.length,
          totalBetsCount: this.db.recentBets.length,
          totalHumanSupply: Math.round(users.filter((u) => !u.isBot).reduce((s, u) => s + u.balance, 0)),
          totalVolume: Math.round(users.reduce((s, u) => s + (u.totalWagered || 0), 0)),
        },
        users,
        games: {
          statsByGame: [{ game_type: 'spin', rounds: this.db.gameRounds.length, total_staked: 0, total_payout: 0, actual_rtp: 0.96 }],
          recentRounds: this.db.gameRounds.slice(0, 25),
        },
        markets: this.db.markets,
        matches: this.db.matches,
        rooms: this.db.rooms || [],
        recentBets: this.db.recentBets,
        config: this.db.config,
      }
    }
    if (path.startsWith('/api/admin/users/') && path.endsWith('/action') && method === 'POST') {
      if (user.role !== 'admin') throw new Error('Admin privileges required')
      const targetId = path.split('/')[4]
      const target = this.db.users.find((u) => u.id === targetId || u.username === targetId)
      if (!target) throw new Error('User not found')
      if (body.action === 'adjust_balance') target.balance = Math.max(0, target.balance + Number(body.amount || 0))
      if (body.action === 'set_status') target.status = body.status === 'suspended' ? 'suspended' : 'active'
      if (body.action === 'set_role') target.role = body.role === 'admin' ? 'admin' : 'player'
      this.save()
      return { user: target, bets: [], gameRounds: [], txns: [], passkeys: [] }
    }
    if (path.startsWith('/api/admin/users/')) {
      if (user.role !== 'admin') throw new Error('Admin privileges required')
      const targetId = path.split('/')[4]
      const target = this.db.users.find((u) => u.id === targetId || u.username === targetId)
      if (!target) throw new Error('User not found')
      return {
        user: target,
        bets: this.db.recentBets.filter((b) => b.display_name === target.displayName),
        gameRounds: this.db.gameRounds.filter((g) => g.user_id === target.id),
        txns: [],
        passkeys: target.credentialId ? [{ credential_id: target.credentialId, device_label: 'Device Biometric', created_at: Date.now() }] : [],
      }
    }

    return {}
  }
}

let singleton = null
export function getLocalEngine() {
  if (!singleton) singleton = new LocalBrowserEngine()
  return singleton
}
