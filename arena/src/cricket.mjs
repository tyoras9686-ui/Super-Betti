import crypto from 'node:crypto'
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
  // Par RRR weighted by wickets remaining
  const comfort = (wicketsLeft * 1.15 + 3.5) - rrr
  const probB = 1 / (1 + Math.exp(-comfort * 0.45))
  const probA = Math.max(0.02, Math.min(0.98, 1 - probB))
  return Math.round(probA * 1000) / 1000
}

/**
 * Advances a live T20 match by 1 realistic ball and returns the event + any resolved markets.
 */
export function advanceCricketBall(db, matchId, forcedOutcome = null) {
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

  // Sample realistic T20 ball outcome
  let runs = 0
  let isWicket = false
  let desc = ''

  if (forcedOutcome === 'SIX') {
    runs = 6
    desc = 'MAXIMUM SIX! Launched deep into the stands!'
  } else if (forcedOutcome === 'FOUR') {
    runs = 4
    desc = 'CRACKING FOUR! Raced past point to the boundary!'
  } else if (forcedOutcome === 'WICKET') {
    isWicket = true
    desc = 'WICKET! Clean bowled — huge breakthrough!'
  } else {
    const r = Math.random()
    if (r < 0.048) {
      isWicket = true
      desc = 'OUT! Caught at deep mid-wicket!'
    } else if (r < 0.11) {
      runs = 6
      desc = 'SIX! Massive strike over long-on!'
    } else if (r < 0.24) {
      runs = 4
      desc = 'FOUR! Timed sweetly through the covers!'
    } else if (r < 0.31) {
      runs = 2
      desc = '2 runs — sharp running between the wickets'
    } else if (r < 0.67) {
      runs = 1
      desc = '1 run — rotated strike cleanly'
    } else {
      runs = 0
      desc = 'Dot ball — tight yorker on off stump'
    }
  }

  const resolvedEvents = []
  let recentBalls = []
  try {
    recentBalls = JSON.parse(match.recent_balls_json || '[]')
  } catch {
    recentBalls = []
  }
  const ballTag = isWicket ? 'W' : runs === 0 ? '•' : String(runs)
  recentBalls = [...recentBalls, ballTag].slice(-6)
  const recentBallsJson = JSON.stringify(recentBalls)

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
      innings = 2
      battingTeam = match.team_b_short
      target = scoreA + 1

      // Auto-resolve any 200+ runs innings market linked to this match
      const over200 = db
        .prepare("SELECT * FROM markets WHERE match_id = ? AND is_resolved = 0 AND slug LIKE '%200%'")
        .all(matchId)
      for (const mkt of over200) {
        const res = resolvePredictionMarket(db, {
          marketId: mkt.id,
          resolution: scoreA >= 200 ? 'YES' : 'NO',
        })
        resolvedEvents.push(res)
      }
    }

    db.prepare(`
      UPDATE cricket_matches
      SET score_a = ?, wickets_a = ?, balls_a = ?, innings = ?, batting_team = ?,
          target = ?, fair_win_prob_a = ?, last_ball_event = ?, recent_balls_json = ?, updated_at = ?
      WHERE id = ?
    `).run(scoreA, wicketsA, ballsA, innings, battingTeam, target, fairWinProbA, eventText, recentBallsJson, now, matchId)
  } else {
    ballsB += 1
    scoreB += runs
    if (isWicket) wicketsB += 1
    const overStr = formatOvers(ballsB)
    const runsNeeded = Math.max(0, (target ?? scoreA + 1) - scoreB)
    const ballsLeft = Math.max(0, 120 - ballsB)
    fairWinProbA = logisticWinProbA({
      scoreA,
      scoreB,
      wicketsB,
      ballsB,
      target,
      innings: 2,
    })

    let eventText = `${overStr} ov (${match.team_b_short}): ${desc} [Need ${runsNeeded} off ${ballsLeft}]`

    // Check match completion
    const bWon = target != null && scoreB >= target
    const aWon = ballsB >= 120 || wicketsB >= 10
    if (bWon || aWon) {
      status = 'FINISHED'
      const winnerShort = bWon ? match.team_b_short : scoreB === scoreA ? 'TIE' : match.team_a_short
      fairWinProbA = bWon ? 0.0 : aWon && scoreB < scoreA ? 1.0 : 0.5
      eventText = bWon
        ? `FINAL: ${match.team_b_short} won by ${10 - wicketsB} wickets!`
        : scoreB === scoreA
        ? 'FINAL: Match Tied!'
        : `FINAL: ${match.team_a_short} won by ${scoreA - scoreB} runs!`

      // Auto-resolve all open markets tied to this match
      const openMkts = db
        .prepare('SELECT * FROM markets WHERE match_id = ? AND is_resolved = 0')
        .all(matchId)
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
        const res = resolvePredictionMarket(db, {
          marketId: mkt.id,
          resolution,
          resolutionProb: resolution === 'MKT' ? 0.5 : undefined,
        })
        resolvedEvents.push(res)
      }
    }

    db.prepare(`
      UPDATE cricket_matches
      SET score_b = ?, wickets_b = ?, balls_b = ?, status = ?, fair_win_prob_a = ?,
          last_ball_event = ?, recent_balls_json = ?, updated_at = ?
      WHERE id = ?
    `).run(scoreB, wicketsB, ballsB, status, fairWinProbA, eventText, recentBallsJson, now, matchId)
  }

  const updatedMatch = db.prepare('SELECT * FROM cricket_matches WHERE id = ?').get(matchId)
  return { match: updatedMatch, resolvedEvents }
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
      innings, batting_team, target, fair_win_prob_a, last_ball_event, updated_at
    ) VALUES (?, ?, 'IPL T20', ?, ?, ?, ?, ?, 'LIVE', 44, 1, 24, 0, 0, 0, 1, ?, NULL, 0.54, ?, ?)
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
    let recentBalls = ['1', '4', '•', '6', '2', '1']
    try {
      if (m.recent_balls_json) recentBalls = JSON.parse(m.recent_balls_json)
    } catch {
      // ignore
    }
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

    return {
      ...m,
      recentBalls,
      crr,
      rrr,
      projectedScore,
      exchangeBook,
    }
  })
}
