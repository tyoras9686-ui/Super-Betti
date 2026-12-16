/**
 * Cricket Exchange 3-Deep Ladder + Bookmaker Bhav + Fancy / Ball-by-Ball Engine
 * Strictly Free-to-Play Curiosity Coins (CC). Zero real money.
 * Isomorphic: works in both Node (with provably-fair `uniformFn`) and Browser fallback.
 */

function clampProb(p) {
  return Math.max(0.03, Math.min(0.97, Number(p) || 0.5))
}

function roundOdds(val) {
  return Math.max(1.01, Math.min(40, Math.round(val * 100) / 100))
}

function buildDepthLadder(prob, spread = 0.015, seedOffset = 1) {
  const bestBack = roundOdds(1 / Math.min(0.98, prob + spread))
  const bestLay = roundOdds(Math.max(bestBack + 0.02, 1 / Math.max(0.02, prob - spread)))
  const step = bestBack < 2 ? 0.02 : bestBack < 4 ? 0.05 : 0.15

  const back = [
    { odds: roundOdds(bestBack - step * 2), size: `${(1.8 * seedOffset).toFixed(1)}K` },
    { odds: roundOdds(bestBack - step), size: `${(3.1 * seedOffset).toFixed(1)}K` },
    { odds: bestBack, size: `${(5.4 * seedOffset).toFixed(1)}K`, best: true },
  ]
  const lay = [
    { odds: bestLay, size: `${(4.9 * seedOffset).toFixed(1)}K`, best: true },
    { odds: roundOdds(bestLay + step), size: `${(2.7 * seedOffset).toFixed(1)}K` },
    { odds: roundOdds(bestLay + step * 2), size: `${(1.4 * seedOffset).toFixed(1)}K` },
  ]
  return { back, lay, bestBack, bestLay }
}

/**
 * Converts win probability into Indian Bookmaker bhav integer rate (profit per 100 stake).
 * e.g. prob = 0.58 => fair dec = 1.72 => bhav = 72 BACK / 75 LAY
 */
function buildBookmakerBhav(prob) {
  const p = clampProb(prob)
  const backDec = roundOdds(1 / Math.min(0.97, p + 0.012))
  const layDec = roundOdds(Math.max(backDec + 0.03, 1 / Math.max(0.03, p - 0.014)))
  const backBhav = Math.max(2, Math.round((backDec - 1) * 100))
  const layBhav = Math.max(backBhav + 2, Math.round((layDec - 1) * 100))
  return {
    backBhav,
    layBhav,
    backDec,
    layDec,
    status: p >= 0.94 || p <= 0.06 ? 'SUSPENDED' : 'OPEN',
  }
}

export function buildCricketExchangeBook(match, linkedMarket = null) {
  const probA = clampProb(linkedMarket?.prob ?? match.fair_win_prob_a ?? 0.52)
  const probB = 1 - probA
  const ladderA = buildDepthLadder(probA, 0.015, 1.2)
  const ladderB = buildDepthLadder(probB, 0.015, 1.0)

  const bhavA = buildBookmakerBhav(probA)
  const bhavB = buildBookmakerBhav(probB)

  const isChasing = match.innings === 2
  const currentScore = isChasing ? match.score_b : match.score_a
  const currentBalls = isChasing ? match.balls_b : match.balls_a
  const battingTeam = match.batting_team || (isChasing ? match.team_b_short : match.team_a_short)
  const crr = currentBalls > 0 ? (currentScore / currentBalls) * 6 : 8.2
  const sixOverLine = Math.max(36, Math.round((currentBalls < 36 ? crr * 6 : currentScore + crr * 1.5)))
  const inningsProjLine = Math.max(
    currentScore + 14,
    isChasing && match.target ? match.target - 2 : Math.round(crr * 20)
  )

  const fancyMarkets = [
    {
      id: `${match.id}-fancy-6ov`,
      kind: 'session',
      category: 'Fancy',
      title: `${battingTeam} ${currentBalls < 36 ? '6 Over' : 'Next Over Block'} Runs`,
      noLine: sixOverLine - 1,
      noRate: 95,
      yesLine: sixOverLine,
      yesRate: 105,
      minStake: 25,
      maxStake: 5000,
    },
    {
      id: `${match.id}-fancy-20ov`,
      kind: 'session',
      category: 'Line Markets',
      title: `${battingTeam} ${isChasing ? 'Chase Total' : '20 Over Runs'}`,
      noLine: inningsProjLine - 1,
      noRate: 92,
      yesLine: inningsProjLine,
      yesRate: 104,
      minStake: 50,
      maxStake: 5000,
    },
    {
      id: `${match.id}-fancy-ball`,
      kind: 'ballbyball',
      category: 'Ball by Ball',
      title: `Next Ball (${battingTeam}) — Live Outcome`,
      options: [
        { pick: 'DOT', label: 'Dot (0)', mult: 2.35 },
        { pick: '1_TO_3', label: '1–3 Runs', mult: 2.05 },
        { pick: 'BOUNDARY', label: '4 or 6', mult: 3.75 },
        { pick: 'WICKET', label: 'Wicket', mult: 12.0 },
      ],
      minStake: 10,
      maxStake: 2500,
    },
    {
      id: `${match.id}-fancy-oddeven`,
      kind: 'oddeven',
      category: 'Odd/Even',
      title: `${battingTeam} Next Ball Odd / Even Digit`,
      options: [
        { pick: 'ODD', label: 'Odd (1/3/W)', mult: 1.92 },
        { pick: 'EVEN', label: 'Even (0/2/4/6)', mult: 1.92 },
      ],
      minStake: 10,
      maxStake: 2500,
    },
  ]

  const matchedVol = Math.round(((linkedMarket?.volume ?? 1450) * 18) + (match.balls_a + match.balls_b) * 120)

  return {
    matchId: match.id,
    marketId: linkedMarket?.id || null,
    status: match.status,
    probA,
    probB,
    matchedVolume: matchedVol,
    matchOdds: {
      minStake: 25,
      maxStake: 5000,
      runners: [
        { team: match.team_a, short: match.team_a_short, outcome: 'YES', prob: probA, ...ladderA },
        { team: match.team_b, short: match.team_b_short, outcome: 'NO', prob: probB, ...ladderB },
      ],
    },
    bookmaker: {
      minStake: 10,
      maxStake: 5000,
      runners: [
        { team: match.team_a, short: match.team_a_short, outcome: 'YES', ...bhavA },
        { team: match.team_b, short: match.team_b_short, outcome: 'NO', ...bhavB },
      ],
    },
    fancyMarkets,
  }
}

/**
 * Resolves a Fancy / Ball-by-Ball / Odd-Even cricket micro-round using provably fair randomness
 * synchronized with match probabilities.
 */
export function resolveCricketFancyRound({
  fancyKind,
  pick,
  stake,
  serverSeed = 'local-seed',
  serverSeedHash = 'local-hash',
  clientSeed = 'cricket-fancy',
  nonce = 1,
  uniformFn = null,
}) {
  const u = uniformFn ? uniformFn(serverSeed, clientSeed, nonce) : Math.random()

  if (fancyKind === 'ballbyball') {
    const ballResult =
      u < 0.06 ? 'WICKET' : u < 0.25 ? 'BOUNDARY' : u < 0.65 ? '1_TO_3' : 'DOT'
    const multMap = { DOT: 2.35, '1_TO_3': 2.05, BOUNDARY: 3.75, WICKET: 12.0 }
    const mult = pick === ballResult ? multMap[ballResult] : 0
    return {
      fancyKind,
      pick,
      result: ballResult,
      multiplier: mult,
      payout: Math.round(stake * mult * 100) / 100,
      serverSeedHash,
      serverSeed,
    }
  }

  if (fancyKind === 'oddeven') {
    const result = u < 0.485 ? 'ODD' : 'EVEN'
    const mult = pick === result ? 1.92 : 0
    return {
      fancyKind,
      pick,
      result,
      multiplier: mult,
      payout: Math.round(stake * mult * 100) / 100,
      serverSeedHash,
      serverSeed,
    }
  }

  // Session run line (YES >= line wins at yesRate/100; NO < line wins at noRate/100)
  const hitYes = u < 0.49
  const won = (pick === 'YES' && hitYes) || (pick === 'NO' && !hitYes)
  const mult = won ? (pick === 'YES' ? 2.05 : 1.95) : 0
  return {
    fancyKind: 'session',
    pick,
    result: hitYes ? 'LINE_YES' : 'LINE_NO',
    multiplier: mult,
    payout: Math.round(stake * mult * 100) / 100,
    serverSeedHash,
    serverSeed,
  }
}
