import crypto from 'node:crypto'
import {
  buildOverMarketOptions,
  CRICKET_BALL_OPTIONS,
  evaluateBallPick,
  evaluateOverPick,
  getBallOption,
  getMatchClock,
  parseBallTag,
  safeJsonArray,
} from './cricket-micro.mjs'
import { withTransaction } from './db.mjs'
import { buildCricketExchangeBook } from './exchange.mjs'
import { createPredictionMarket, resolvePredictionMarket } from './market-service.mjs'

export function formatOvers(balls) {
  const o = Math.floor(balls / 6)
  const b = balls % 6
  return `${o}.${b}`
}

function logisticWinProbA({ scoreA, scoreB, wicketsB, ballsB, target, innings }) {
  if (innings === 1) {
    return 0.55
  }
  if (target == null) return 0.5
  const runsNeeded = target - scoreB
  const ballsLeft = Math.max(0, 120 - ballsB)
  const wicketsLeft = Math.max(0, 10 - wicketsB)

  if (runsNeeded <= 0) return 0.01
  if (ballsLeft === 0 || wicketsLeft === 0) return 0.99

  const rrr = (runsNeeded / ballsLeft) * 6
  const comfort = (wicketsLeft * 1.15 + 3.5) - rrr
  const probB = 1 / (1 + Math.exp(-comfort * 0.45))
  const probA = Math.max(0.02, Math.min(0.98, 1 - probB))
  return Math.round(probA * 1000) / 1000
}

function applyMicroBetSettlement(db, betRow, won, actualOutcome, isVoid = false, now = Date.now()) {
  const payout = isVoid
    ? betRow.stake
    : won
    ? Math.min(25000, Math.round(betRow.stake * betRow.multiplier * 100) / 100)
    : 0
  const status = isVoid ? 'VOID' : won ? 'WON' : 'LOST'
  const cashback = !isVoid && !won ? Math.round(betRow.stake * 0.08 * 100) / 100 : 0

  db.prepare(
    'UPDATE cricket_micro_bets SET status = ?, payout = ?, actual_outcome = ?, settled_at = ? WHERE id = ?'
  ).run(status, payout, actualOutcome, now, betRow.id)

  if (payout > 0 || cashback > 0) {
    const u = db.prepare('SELECT win_streak FROM users WHERE id = ?').get(betRow.user_id)
    const nextStreak = won ? (u?.win_streak || 0) + 1 : isVoid ? (u?.win_streak || 0) : 0
    db.prepare(
      'UPDATE users SET balance = balance + ?, total_won = total_won + ?, cashback_vault = cashback_vault + ?, win_streak = ?, last_active_at = ? WHERE id = ?'
    ).run(payout, isVoid ? 0 : payout, cashback, nextStreak, now, betRow.user_id)

    if (payout > 0) {
      db.prepare(
        `INSERT INTO txns (id, from_id, to_id, amount, category, meta_json, created_at)
         VALUES (?, 'cricket-micro', ?, ?, ?, ?, ?)`
      ).run(
        `txn-${crypto.randomUUID().slice(0, 8)}`,
        betRow.user_id,
        payout,
        isVoid ? 'CRICKET_MICRO_VOID' : 'CRICKET_MICRO_PAYOUT',
        JSON.stringify({ betId: betRow.id, scope: betRow.scope, pick: betRow.pick }),
        now
      )
    }
  } else {
    db.prepare('UPDATE users SET win_streak = 0 WHERE id = ?').run(betRow.user_id)
  }

  return {
    ...betRow,
    status,
    payout,
    cashback,
    actualOutcome,
    settledAt: now,
  }
}

export function placeCricketMicroBet(db, { userId, matchId, scope = 'ball', targetOver = null, pick, stake }) {
  const cleanStake = Math.round(Number(stake) * 100) / 100
  if (!Number.isFinite(cleanStake) || cleanStake < 10 || cleanStake > 5000) {
    throw new Error('Micro prediction stake must be between 10 and 5000 CC')
  }

  return withTransaction(db, () => {
    const match = db.prepare('SELECT * FROM cricket_matches WHERE id = ?').get(matchId)
    if (!match || match.status !== 'LIVE') {
      throw new Error('Match is not currently LIVE for ball/over predictions')
    }

    const freshUser = db.prepare('SELECT * FROM users WHERE id = ?').get(userId)
    if (!freshUser || freshUser.balance < cleanStake) {
      throw new Error(`Insufficient Curiosity Coins (balance: ${Math.floor(freshUser?.balance ?? 0)} CC)`)
    }

    const clock = getMatchClock(match)
    let resolvedTargetOver = clock.currentOver
    let resolvedTargetBall = null
    let mult = 1.92

    if (scope === 'ball') {
      const opt = getBallOption(String(pick))
      if (!opt) throw new Error(`Invalid ball prediction pick: ${pick}`)
      resolvedTargetBall = clock.targetBallIndex
      mult = opt.mult
    } else if (scope === 'over') {
      const requestedOver = targetOver != null ? Number(targetOver) : null
      const overBoard = buildOverMarketOptions(match, requestedOver)
      if (overBoard.targetOver === clock.currentOver && !clock.canBetCurrentOver) {
        throw new Error(`Over ${clock.currentOver} already has ${clock.ballsInCurrentOver}/6 balls bowled; pick Over ${clock.nextOver}`)
      }
      const opt = overBoard.options.find((o) => o.pick === String(pick) && o.enabled)
      if (!opt) throw new Error(`Over prediction '${pick}' is unavailable for Over ${overBoard.targetOver}`)
      resolvedTargetOver = overBoard.targetOver
      mult = opt.mult
    } else {
      throw new Error("Scope must be 'ball' or 'over'")
    }

    const now = Date.now()
    const betId = `cmb-${crypto.randomUUID().slice(0, 8)}`
    db.prepare(
      'UPDATE users SET balance = balance - ?, total_wagered = total_wagered + ?, last_active_at = ? WHERE id = ?'
    ).run(cleanStake, cleanStake, now, userId)

    db.prepare(`
      INSERT INTO cricket_micro_bets (
        id, match_id, user_id, scope, innings, target_over, target_ball,
        pick, stake, multiplier, status, payout, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 0, ?)
    `).run(
      betId,
      matchId,
      userId,
      scope,
      clock.innings,
      resolvedTargetOver,
      resolvedTargetBall,
      String(pick),
      cleanStake,
      mult,
      now
    )

    db.prepare(
      `INSERT INTO txns (id, from_id, to_id, amount, category, meta_json, created_at)
       VALUES (?, ?, 'cricket-micro', ?, 'CRICKET_MICRO_STAKE', ?, ?)`
    ).run(`txn-${crypto.randomUUID().slice(0, 8)}`, userId, cleanStake, JSON.stringify({ betId, matchId, scope, pick }), now)

    const bet = db.prepare('SELECT * FROM cricket_micro_bets WHERE id = ?').get(betId)
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId)
    return { bet, userRow }
  })
}

export function listCricketMicroBets(db, userId, matchId = null) {
  if (matchId) {
    return db
      .prepare('SELECT * FROM cricket_micro_bets WHERE user_id = ? AND match_id = ? ORDER BY created_at DESC LIMIT 30')
      .all(userId, matchId)
  }
  return db
    .prepare('SELECT * FROM cricket_micro_bets WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(userId)
}

function sampleBallOutcome(forcedOutcome) {
  if (forcedOutcome === 'SIX') return { runs: 6, isWicket: false, desc: 'MAXIMUM SIX! Launched deep into the stands!' }
  if (forcedOutcome === 'FOUR') return { runs: 4, isWicket: false, desc: 'CRACKING FOUR! Raced past point to the boundary!' }
  if (forcedOutcome === 'DOT') return { runs: 0, isWicket: false, desc: 'Dot ball — tight yorker on off stump' }
  if (forcedOutcome === 'WICKET') return { runs: 0, isWicket: true, desc: 'WICKET! Clean bowled — huge breakthrough!' }

  const r = Math.random()
  if (r < 0.048) return { runs: 0, isWicket: true, desc: 'OUT! Caught at deep mid-wicket!' }
  if (r < 0.11) return { runs: 6, isWicket: false, desc: 'SIX! Massive strike over long-on!' }
  if (r < 0.24) return { runs: 4, isWicket: false, desc: 'FOUR! Timed sweetly through the covers!' }
  if (r < 0.31) return { runs: 2, isWicket: false, desc: '2 runs — sharp running between the wickets' }
  if (r < 0.67) return { runs: 1, isWicket: false, desc: '1 run — rotated strike cleanly' }
  return { runs: 0, isWicket: false, desc: 'Dot ball — tight yorker on off stump' }
}

/**
 * Advances a live T20 match by 1 realistic ball, tracks current-over/over-history logs,
 * and settles ALL matching Per-Ball and Per-Over micro predictions automatically.
 */
export function advanceCricketBall(db, matchId, forcedOutcome = null) {
  return withTransaction(db, () => {
    const match = db.prepare('SELECT * FROM cricket_matches WHERE id = ?').get(matchId)
    if (!match || match.status !== 'LIVE') return null

    const now = Date.now()
    const isFirstInnings = match.innings === 1

    let scoreA = match.score_a
    let wicketsA = match.wickets_a
    let ballsA = match.balls_a
    let scoreB = match.score_b
    let wicketsB = match.wickets_b
    let ballsB = match.balls_b
    let innings = match.innings
    let battingTeam = match.batting_team
    let target = match.target
    let status = match.status
    let fairWinProbA = match.fair_win_prob_a

    const { runs, isWicket, desc } = sampleBallOutcome(forcedOutcome)
    const ballTag = isWicket ? 'W' : runs === 0 ? '•' : String(runs)
    const actualBallLabel = isWicket ? 'Wicket (W)' : runs === 0 ? 'Dot (0)' : `${runs} run${runs > 1 ? 's' : ''}`

    const recentBalls = [...safeJsonArray(match.recent_balls_json), ballTag].slice(-6)
    const recentBallsJson = JSON.stringify(recentBalls)

    let overBalls = [...safeJsonArray(match.over_balls_json), ballTag]
    let overSummary = safeJsonArray(match.over_summary_json)

    const bowledInnings = isFirstInnings ? 1 : 2
    const bowledBallIdx = isFirstInnings ? ballsA : ballsB
    const finishedOverNum = Math.floor(bowledBallIdx / 6) + 1

    const resolvedEvents = []
    const settledMicroBets = []

    // 1. Settle all pending PER-BALL bets targeting this exact bowled ball
    const pendingBallBets = db
      .prepare(
        "SELECT * FROM cricket_micro_bets WHERE match_id = ? AND scope = 'ball' AND innings = ? AND target_ball = ? AND status = 'PENDING'"
      )
      .all(matchId, bowledInnings, bowledBallIdx)
    for (const b of pendingBallBets) {
      const won = evaluateBallPick(b.pick, { runs, isWicket })
      settledMicroBets.push(applyMicroBetSettlement(db, b, won, `${formatOvers(bowledBallIdx + 1)} ov: ${actualBallLabel}`, false, now))
    }

    let inningsEnded = false
    let newBowledBalls = bowledBallIdx + 1

    if (isFirstInnings) {
      ballsA += 1
      scoreA += runs
      if (isWicket) wicketsA += 1
      const overStr = formatOvers(ballsA)
      const rr = ((scoreA / Math.max(1, ballsA)) * 6).toFixed(2)
      const parProj = (scoreA / Math.max(1, ballsA)) * 120
      fairWinProbA = Math.max(0.15, Math.min(0.88, Math.round((0.5 + (parProj - 175) / 140) * 1000) / 1000))
      const eventText = `${overStr} ov (${match.team_a_short}): ${desc} [${scoreA}/${wicketsA}, RR ${rr}]`

      if (ballsA >= 120 || wicketsA >= 10) {
        inningsEnded = true
        innings = 2
        battingTeam = match.team_b_short
        target = scoreA + 1

        const over200 = db
          .prepare("SELECT * FROM markets WHERE match_id = ? AND is_resolved = 0 AND slug LIKE '%200%'")
          .all(matchId)
        for (const mkt of over200) {
          resolvedEvents.push(resolvePredictionMarket(db, { marketId: mkt.id, resolution: scoreA >= 200 ? 'YES' : 'NO' }))
        }
      }

      // Check over completion (or innings end)
      if (ballsA % 6 === 0 || inningsEnded) {
        const parsed = overBalls.map(parseBallTag)
        const totalRuns = parsed.reduce((s, x) => s + x.runs, 0)
        const wkts = parsed.filter((x) => x.isWicket).length
        const boundaries = parsed.filter((x) => x.isBoundary).length
        overSummary = [
          { innings: 1, over: finishedOverNum, runs: totalRuns, wickets: wkts, boundaries, balls: overBalls },
          ...overSummary,
        ].slice(0, 24)
        overBalls = []

        const pendingOverBets = db
          .prepare(
            "SELECT * FROM cricket_micro_bets WHERE match_id = ? AND scope = 'over' AND innings = 1 AND target_over = ? AND status = 'PENDING'"
          )
          .all(matchId, finishedOverNum)
        for (const ob of pendingOverBets) {
          const won = evaluateOverPick(ob.pick, { totalRuns, wickets: wkts, boundaries })
          settledMicroBets.push(applyMicroBetSettlement(db, ob, won, `Ov ${finishedOverNum}: ${totalRuns} runs, ${wkts} wkt`, false, now))
        }
      }

      // Void any future-innings unbowled bets if innings 1 ended early
      if (inningsEnded) {
        const unbowled = db
          .prepare("SELECT * FROM cricket_micro_bets WHERE match_id = ? AND innings = 1 AND status = 'PENDING'")
          .all(matchId)
        for (const ub of unbowled) {
          settledMicroBets.push(applyMicroBetSettlement(db, ub, false, 'Innings ended before ball/over', true, now))
        }
      }

      db.prepare(`
        UPDATE cricket_matches
        SET score_a = ?, wickets_a = ?, balls_a = ?, innings = ?, batting_team = ?,
            target = ?, fair_win_prob_a = ?, last_ball_event = ?, recent_balls_json = ?,
            over_balls_json = ?, over_summary_json = ?, updated_at = ?
        WHERE id = ?
      `).run(
        scoreA,
        wicketsA,
        ballsA,
        innings,
        battingTeam,
        target,
        fairWinProbA,
        eventText,
        recentBallsJson,
        JSON.stringify(overBalls),
        JSON.stringify(overSummary),
        now,
        matchId
      )
    } else {
      ballsB += 1
      scoreB += runs
      if (isWicket) wicketsB += 1
      const overStr = formatOvers(ballsB)
      const runsNeeded = Math.max(0, (target ?? scoreA + 1) - scoreB)
      const ballsLeft = Math.max(0, 120 - ballsB)
      fairWinProbA = logisticWinProbA({ scoreA, scoreB, wicketsB, ballsB, target, innings: 2 })

      let eventText = `${overStr} ov (${match.team_b_short}): ${desc} [Need ${runsNeeded} off ${ballsLeft}]`

      const bWon = target != null && scoreB >= target
      const aWon = ballsB >= 120 || wicketsB >= 10
      const matchFinished = bWon || aWon

      if (ballsB % 6 === 0 || matchFinished) {
        const parsed = overBalls.map(parseBallTag)
        const totalRuns = parsed.reduce((s, x) => s + x.runs, 0)
        const wkts = parsed.filter((x) => x.isWicket).length
        const boundaries = parsed.filter((x) => x.isBoundary).length
        overSummary = [
          { innings: 2, over: finishedOverNum, runs: totalRuns, wickets: wkts, boundaries, balls: overBalls },
          ...overSummary,
        ].slice(0, 24)
        overBalls = []

        const pendingOverBets = db
          .prepare(
            "SELECT * FROM cricket_micro_bets WHERE match_id = ? AND scope = 'over' AND innings = 2 AND target_over = ? AND status = 'PENDING'"
          )
          .all(matchId, finishedOverNum)
        for (const ob of pendingOverBets) {
          const won = evaluateOverPick(ob.pick, { totalRuns, wickets: wkts, boundaries })
          settledMicroBets.push(applyMicroBetSettlement(db, ob, won, `Ov ${finishedOverNum}: ${totalRuns} runs, ${wkts} wkt`, false, now))
        }
      }

      if (matchFinished) {
        status = 'FINISHED'
        const winnerShort = bWon ? match.team_b_short : scoreB === scoreA ? 'TIE' : match.team_a_short
        fairWinProbA = bWon ? 0.0 : aWon && scoreB < scoreA ? 1.0 : 0.5
        eventText = bWon
          ? `FINAL: ${match.team_b_short} won by ${10 - wicketsB} wickets!`
          : scoreB === scoreA
          ? 'FINAL: Match Tied!'
          : `FINAL: ${match.team_a_short} won by ${scoreA - scoreB} runs!`

        const openMkts = db.prepare('SELECT * FROM markets WHERE match_id = ? AND is_resolved = 0').all(matchId)
        for (const mkt of openMkts) {
          let resolution = 'CANCEL'
          if (mkt.slug.includes('last-over')) {
            resolution = ballsB > 114 ? 'YES' : 'NO'
          } else if (mkt.slug.includes('winner')) {
            if (winnerShort === match.team_a_short) resolution = 'YES'
            else if (winnerShort === match.team_b_short) resolution = 'NO'
            else resolution = 'MKT'
          } else {
            resolution = winnerShort === match.team_a_short ? 'YES' : 'NO'
          }
          resolvedEvents.push(
            resolvePredictionMarket(db, {
              marketId: mkt.id,
              resolution,
              resolutionProb: resolution === 'MKT' ? 0.5 : undefined,
            })
          )
        }

        // Refund any remaining future pending micro bets
        const unbowled = db
          .prepare("SELECT * FROM cricket_micro_bets WHERE match_id = ? AND status = 'PENDING'")
          .all(matchId)
        for (const ub of unbowled) {
          settledMicroBets.push(applyMicroBetSettlement(db, ub, false, 'Match finished early', true, now))
        }
      }

      db.prepare(`
        UPDATE cricket_matches
        SET score_b = ?, wickets_b = ?, balls_b = ?, status = ?, fair_win_prob_a = ?,
            last_ball_event = ?, recent_balls_json = ?, over_balls_json = ?, over_summary_json = ?, updated_at = ?
        WHERE id = ?
      `).run(
        scoreB,
        wicketsB,
        ballsB,
        status,
        fairWinProbA,
        eventText,
        recentBallsJson,
        JSON.stringify(overBalls),
        JSON.stringify(overSummary),
        now,
        matchId
      )
    }

    const updatedMatch = db.prepare('SELECT * FROM cricket_matches WHERE id = ?').get(matchId)
    return {
      match: updatedMatch,
      bowledBall: { innings: bowledInnings, over: finishedOverNum, ballIndex: bowledBallIdx, tag: ballTag, runs, isWicket, label: actualBallLabel },
      resolvedEvents,
      settledMicroBets,
    }
  })
}

export function advanceCricketOver(db, matchId) {
  const initial = db.prepare('SELECT * FROM cricket_matches WHERE id = ?').get(matchId)
  if (!initial || initial.status !== 'LIVE') return null
  const startInnings = initial.innings
  const startBalls = startInnings === 1 ? initial.balls_a : initial.balls_b
  const ballsNeeded = 6 - (startBalls % 6)

  const settledAll = []
  const resolvedAll = []
  let lastResult = null

  for (let i = 0; i < ballsNeeded; i++) {
    const res = advanceCricketBall(db, matchId, null)
    if (!res) break
    lastResult = res
    if (res.settledMicroBets?.length) settledAll.push(...res.settledMicroBets)
    if (res.resolvedEvents?.length) resolvedAll.push(...res.resolvedEvents)
    if (res.match.status !== 'LIVE' || res.match.innings !== startInnings) break
  }

  return lastResult
    ? { match: lastResult.match, settledMicroBets: settledAll, resolvedEvents: resolvedAll }
    : null
}

const MATCHUPS = [
  ['Sunrisers Hyderabad', 'SRH', 'Rajasthan Royals', 'RR', 'Rajiv Gandhi Intl. Stadium, Hyderabad'],
  ['Gujarat Titans', 'GT', 'Delhi Capitals', 'DC', 'Narendra Modi Stadium, Ahmedabad'],
  ['Lucknow Super Giants', 'LSG', 'Punjab Kings', 'PBKS', 'Ekana Cricket Stadium, Lucknow'],
  ['Mumbai Indians', 'MI', 'Royal Challengers Bengaluru', 'RCB', 'Wankhede Stadium, Mumbai'],
]

export function spawnFreshLiveCricketMatch(db) {
  const [teamA, shortA, teamB, shortB, venue] = MATCHUPS[Math.floor(Math.random() * MATCHUPS.length)]
  const now = Date.now()
  const id = `ipl-${shortA.toLowerCase()}-${shortB.toLowerCase()}-${crypto.randomUUID().slice(0, 4)}`
  const title = `${teamA} vs ${teamB}`

  db.prepare(`
    INSERT INTO cricket_matches (
      id, title, league, team_a, team_b, team_a_short, team_b_short, venue,
      status, score_a, wickets_a, balls_a, score_b, wickets_b, balls_b,
      innings, batting_team, target, fair_win_prob_a, last_ball_event,
      over_balls_json, over_summary_json, updated_at
    ) VALUES (?, ?, 'IPL T20', ?, ?, ?, ?, ?, 'LIVE', 44, 1, 24, 0, 0, 0, 1, ?, NULL, 0.54, ?, '[]', '[]', ?)
  `).run(
    id,
    title,
    teamA,
    teamB,
    shortA,
    shortB,
    venue,
    shortA,
    `4.0 ov (${shortA}): Brisk powerplay start — 44/1`,
    now
  )

  const market = createPredictionMarket(db, {
    category: 'cricket',
    question: `IPL LIVE: Will ${teamA} beat ${teamB}?`,
    description: `Live T20 match at ${venue}. Auto-resolves on final result.`,
    initialProb: 0.54,
    liquidity: 1800,
    matchId: id,
    slugOverride: `${shortA.toLowerCase()}-vs-${shortB.toLowerCase()}-winner-${id.slice(-4)}`,
  })

  return {
    match: db.prepare('SELECT * FROM cricket_matches WHERE id = ?').get(id),
    market,
  }
}

export function listCricketMatches(db) {
  const rows = db
    .prepare(
      `SELECT * FROM cricket_matches
       ORDER BY CASE status WHEN 'LIVE' THEN 0 WHEN 'UPCOMING' THEN 1 ELSE 2 END, updated_at DESC`
    )
    .all()
  const mktRows = db
    .prepare("SELECT id, match_id, slug, pool_yes, pool_no, p, volume, is_resolved FROM markets WHERE match_id IS NOT NULL")
    .all()
  const mktByMatch = new Map()
  for (const r of mktRows) {
    if (!mktByMatch.has(r.match_id) || String(r.slug).includes('winner')) {
      const prob = r.pool_no / Math.max(1e-6, r.pool_yes + r.pool_no)
      mktByMatch.set(r.match_id, { id: r.id, prob, volume: r.volume, isResolved: Boolean(r.is_resolved) })
    }
  }

  return rows.map((m) => {
    const recentBalls = safeJsonArray(m.recent_balls_json, ['1', '4', '•', '6', '2', '1'])
    const balls = m.innings === 1 ? m.balls_a : m.balls_b
    const runs = m.innings === 1 ? m.score_a : m.score_b
    const crr = balls > 0 ? Number(((runs / balls) * 6).toFixed(2)) : 0
    const ballsLeft = Math.max(1, 120 - m.balls_b)
    const rrr =
      m.innings === 2 && m.target
        ? Number((Math.max(0, m.target - m.score_b) / (ballsLeft / 6)).toFixed(2))
        : null
    const projectedScore =
      m.innings === 1 && m.balls_a > 0 ? Math.round((m.score_a / m.balls_a) * 120) : m.target

    const linkedMarket = mktByMatch.get(m.id) || null
    const exchangeBook = buildCricketExchangeBook(m, linkedMarket)
    const clock = getMatchClock(m)
    const currentOverMarkets = buildOverMarketOptions(m, clock.canBetCurrentOver ? clock.currentOver : clock.nextOver)
    const nextOverMarkets = clock.canBetNextOver ? buildOverMarketOptions(m, clock.nextOver) : null

    return {
      ...m,
      recentBalls,
      crr,
      rrr,
      projectedScore,
      exchangeBook,
      clock,
      ballOptions: CRICKET_BALL_OPTIONS,
      currentOverMarkets,
      nextOverMarkets,
    }
  })
}
