/**
 * Isomorphic Cricket Per-Ball & Per-Over Micro-Prediction Engine (Curiosity Coins)
 * Shared by Node Backend (`cricket.mjs`, `server.mjs`) and Browser (`localEngine.js`).
 */

export const CRICKET_BALL_OPTIONS = [
  { pick: 'DOT', label: 'Dot (0)', short: '0', mult: 2.40, group: 'outcome' },
  { pick: 'RUN_1', label: '1 Run', short: '1', mult: 2.55, group: 'outcome' },
  { pick: 'RUN_2_3', label: '2–3 Runs', short: '2-3', mult: 8.50, group: 'outcome' },
  { pick: 'FOUR', label: 'Four (4)', short: '4', mult: 6.80, group: 'outcome' },
  { pick: 'SIX', label: 'Six (6)', short: '6', mult: 13.50, group: 'outcome' },
  { pick: 'BOUNDARY', label: 'Boundary (4/6)', short: '4/6', mult: 4.30, group: 'combo' },
  { pick: 'WICKET', label: 'Wicket (W)', short: 'W', mult: 16.00, group: 'outcome' },
  { pick: 'ODD', label: 'Odd (1/3/W)', short: 'ODD', mult: 1.92, group: 'parity' },
  { pick: 'EVEN', label: 'Even (0/2/4/6)', short: 'EVEN', mult: 1.92, group: 'parity' },
]

export function parseBallTag(tag) {
  if (tag === 'W') return { runs: 0, isWicket: true, isBoundary: false, tag: 'W' }
  if (tag === '•' || tag === '0') return { runs: 0, isWicket: false, isBoundary: false, tag: '•' }
  const runs = Math.max(0, Math.min(6, parseInt(tag, 10) || 0))
  return {
    runs,
    isWicket: false,
    isBoundary: runs === 4 || runs === 6,
    tag: runs === 0 ? '•' : String(runs),
  }
}

export function safeJsonArray(raw, fallback = []) {
  if (Array.isArray(raw)) return raw
  try {
    const parsed = JSON.parse(raw || '[]')
    return Array.isArray(parsed) ? parsed : fallback
  } catch {
    return fallback
  }
}

export function getMatchClock(match) {
  const innings = match.innings === 2 ? 2 : 1
  const ballsBowled = innings === 1 ? (match.balls_a || 0) : (match.balls_b || 0)
  const score = innings === 1 ? (match.score_a || 0) : (match.score_b || 0)
  const wickets = innings === 1 ? (match.wickets_a || 0) : (match.wickets_b || 0)
  const battingTeam = match.batting_team || (innings === 1 ? match.team_a_short : match.team_b_short)

  const ballsInCurrentOver = ballsBowled % 6
  const ballsLeftInOver = 6 - ballsInCurrentOver
  const currentOver = Math.min(20, Math.floor(ballsBowled / 6) + 1)
  const nextBallLabel = `${Math.floor(ballsBowled / 6)}.${ballsInCurrentOver + 1}`

  const overBalls = safeJsonArray(match.overBalls ?? match.over_balls_json).slice(0, 6)
  const parsedOverBalls = overBalls.map(parseBallTag)
  const currentOverRuns = parsedOverBalls.reduce((s, b) => s + b.runs, 0)
  const currentOverWickets = parsedOverBalls.filter((b) => b.isWicket).length
  const currentOverBoundaries = parsedOverBalls.filter((b) => b.isBoundary).length
  const overHistory = safeJsonArray(match.overHistory ?? match.over_summary_json)

  return {
    innings,
    battingTeam,
    score,
    wickets,
    ballsBowled,
    targetBallIndex: ballsBowled,
    nextBallLabel,
    currentOver,
    nextOver: Math.min(20, currentOver + 1),
    ballsInCurrentOver,
    ballsLeftInOver,
    overBalls,
    currentOverRuns,
    currentOverWickets,
    currentOverBoundaries,
    overHistory,
    canBetCurrentOver: match.status === 'LIVE' && ballsInCurrentOver <= 3 && ballsBowled < 120,
    canBetNextOver: match.status === 'LIVE' && currentOver < 20,
  }
}

export function buildOverMarketOptions(match, targetOverOverride = null) {
  const clock = getMatchClock(match)
  const targetOver =
    targetOverOverride != null
      ? Math.max(clock.currentOver, Math.min(20, Number(targetOverOverride)))
      : clock.canBetCurrentOver
      ? clock.currentOver
      : clock.nextOver

  const isCurrent = targetOver === clock.currentOver
  const ballsRemaining = isCurrent ? clock.ballsLeftInOver : 6
  const runsSoFar = isCurrent ? clock.currentOverRuns : 0
  const hasBoundary = isCurrent && clock.currentOverBoundaries > 0
  const hasWicket = isCurrent && clock.currentOverWickets > 0

  const crrPerBall = clock.ballsBowled > 0 ? clock.score / clock.ballsBowled : 1.38
  const expectedFinal = runsSoFar + Math.round(Math.max(1.15, Math.min(1.85, crrPerBall)) * ballsRemaining)
  const parLine = Math.max(runsSoFar + 2, expectedFinal)
  const lowMax = Math.max(runsSoFar + 1, parLine - 2)
  const midMin = lowMax + 1
  const midMax = parLine + 2
  const highMin = midMax + 1

  const pNoBoundary = Math.pow(0.81, ballsRemaining)
  const boundaryYesMult = Math.max(1.12, Math.min(4.5, Math.round((0.94 / Math.max(0.12, 1 - pNoBoundary)) * 100) / 100))
  const boundaryNoMult = Math.max(1.22, Math.min(5.2, Math.round((0.94 / Math.max(0.15, pNoBoundary)) * 100) / 100))

  const pNoWicket = Math.pow(0.952, ballsRemaining)
  const wicketYesMult = Math.max(1.4, Math.min(12.0, Math.round((0.94 / Math.max(0.06, 1 - pNoWicket)) * 100) / 100))

  const options = [
    {
      pick: `OVER_LOW_${lowMax}`,
      label: `0–${lowMax} Runs`,
      short: `≤${lowMax}r`,
      mult: 2.35,
      group: 'bracket',
      enabled: true,
    },
    {
      pick: `OVER_MID_${midMin}_${midMax}`,
      label: `${midMin}–${midMax} Runs`,
      short: `${midMin}–${midMax}r`,
      mult: 2.65,
      group: 'bracket',
      enabled: true,
    },
    {
      pick: `OVER_HIGH_${highMin}`,
      label: `${highMin}+ Runs`,
      short: `${highMin}+r`,
      mult: 2.75,
      group: 'bracket',
      enabled: true,
    },
    {
      pick: `OVER_LINE_NO_${parLine}`,
      label: `NO < ${parLine} Runs`,
      short: `<${parLine}`,
      mult: 1.92,
      group: 'line',
      enabled: true,
    },
    {
      pick: `OVER_LINE_YES_${parLine}`,
      label: `YES ≥ ${parLine} Runs`,
      short: `≥${parLine}`,
      mult: 1.94,
      group: 'line',
      enabled: true,
    },
    {
      pick: 'OVER_BOUNDARY_YES',
      label: 'Boundary (4/6) in Over',
      short: '4/6 YES',
      mult: boundaryYesMult,
      group: 'prop',
      enabled: !hasBoundary,
    },
    {
      pick: 'OVER_BOUNDARY_NO',
      label: 'No Boundary in Over',
      short: 'No 4/6',
      mult: boundaryNoMult,
      group: 'prop',
      enabled: !hasBoundary,
    },
    {
      pick: 'OVER_WICKET_YES',
      label: 'Wicket in Over',
      short: 'Wkt YES',
      mult: wicketYesMult,
      group: 'prop',
      enabled: !hasWicket,
    },
    {
      pick: 'OVER_ODD',
      label: 'Over Total Odd',
      short: 'Odd',
      mult: 1.92,
      group: 'parity',
      enabled: true,
    },
    {
      pick: 'OVER_EVEN',
      label: 'Over Total Even',
      short: 'Even',
      mult: 1.92,
      group: 'parity',
      enabled: true,
    },
  ]

  return {
    innings: clock.innings,
    targetOver,
    isCurrent,
    runsSoFar,
    ballsRemaining,
    parLine,
    options,
  }
}

export function getBallOption(pick) {
  return CRICKET_BALL_OPTIONS.find((o) => o.pick === pick) || null
}

export function evaluateBallPick(pick, { runs, isWicket }) {
  switch (pick) {
    case 'DOT':
      return !isWicket && runs === 0
    case 'RUN_1':
      return !isWicket && runs === 1
    case 'RUN_2_3':
      return !isWicket && (runs === 2 || runs === 3)
    case 'FOUR':
      return !isWicket && runs === 4
    case 'SIX':
      return !isWicket && runs === 6
    case 'BOUNDARY':
      return !isWicket && (runs === 4 || runs === 6)
    case 'WICKET':
      return Boolean(isWicket)
    case 'ODD':
      return Boolean(isWicket) || runs % 2 === 1
    case 'EVEN':
      return !isWicket && runs % 2 === 0
    default:
      return false
  }
}

export function evaluateOverPick(pick, { totalRuns, wickets, boundaries }) {
  if (pick === 'OVER_BOUNDARY_YES') return boundaries > 0
  if (pick === 'OVER_BOUNDARY_NO') return boundaries === 0
  if (pick === 'OVER_WICKET_YES') return wickets > 0
  if (pick === 'OVER_ODD') return totalRuns % 2 === 1
  if (pick === 'OVER_EVEN') return totalRuns % 2 === 0

  if (pick.startsWith('OVER_LOW_')) {
    const cap = Number(pick.split('_')[2])
    return totalRuns <= cap
  }
  if (pick.startsWith('OVER_MID_')) {
    const parts = pick.split('_')
    const min = Number(parts[2])
    const max = Number(parts[3])
    return totalRuns >= min && totalRuns <= max
  }
  if (pick.startsWith('OVER_HIGH_')) {
    const min = Number(pick.split('_')[2])
    return totalRuns >= min
  }
  if (pick.startsWith('OVER_LINE_NO_')) {
    const line = Number(pick.split('_')[3])
    return totalRuns < line
  }
  if (pick.startsWith('OVER_LINE_YES_')) {
    const line = Number(pick.split('_')[3])
    return totalRuns >= line
  }
  return false
}
