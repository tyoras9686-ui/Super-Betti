import crypto from 'node:crypto'

/**
 * Provably-Fair CSPRNG + Gaming Math Engine
 * Used for Spin & Win, Aviator (Crash), Mines, and Strategy Simulations.
 * Strictly closed-loop virtual coins (Curiosity Coins - CC). No real money.
 */

export function generateServerSeed() {
  return crypto.randomBytes(32).toString('hex')
}

export function hashSeed(serverSeed) {
  return crypto.createHash('sha256').update(serverSeed).digest('hex')
}

/**
 * Produces deterministic uniform float u in [0, 1) from (serverSeed, clientSeed, nonce).
 */
export function fairUniform(serverSeed, clientSeed, nonce) {
  const hmac = crypto
    .createHmac('sha256', serverSeed)
    .update(`${clientSeed}:${nonce}`)
    .digest('hex')
  // Take top 52 bits for full IEEE-754 double precision in [0, 1)
  const slice = hmac.slice(0, 13)
  const intVal = parseInt(slice, 16)
  return intVal / 0x10000000000000 // 2^52
}

/**
 * Spin & Win segment configurations (weights sum to 100 for clean mental math).
 * Base theoretical RTP before house-edge scaling is ~1.00, then scaled by (1 - houseEdge)
 * so the displayed EV and RTP are exact.
 */
export const SPIN_BASE_MODES = {
  safe: {
    label: 'Steady Mind (Low Volatility)',
    description: 'High hit-rate (70% win/refund). Ideal for small steady bankroll compounding.',
    segments: [
      { id: 's1', label: '0x', weight: 15, baseMult: 0, color: '#334155' },
      { id: 's2', label: '0.5x', weight: 15, baseMult: 0.5, color: '#475569' },
      { id: 's3', label: '1.1x', weight: 25, baseMult: 1.1, color: '#0ea5e9' },
      { id: 's4', label: '1.3x', weight: 25, baseMult: 1.3, color: '#10b981' },
      { id: 's5', label: '1.6x', weight: 15, baseMult: 1.6, color: '#6366f1' },
      { id: 's6', label: '2.4x', weight: 5, baseMult: 2.4, color: '#f59e0b' },
    ],
  },
  balanced: {
    label: 'IPL Classic (Balanced)',
    description: 'Balanced 5x peak multiplier with moderate risk-reward swings.',
    segments: [
      { id: 'b1', label: '0x', weight: 30, baseMult: 0, color: '#334155' },
      { id: 'b2', label: '0.5x', weight: 20, baseMult: 0.5, color: '#475569' },
      { id: 'b3', label: '1.2x', weight: 22, baseMult: 1.2, color: '#0ea5e9' },
      { id: 'b4', label: '1.8x', weight: 15, baseMult: 1.8, color: '#10b981' },
      { id: 'b5', label: '2.6x', weight: 8, baseMult: 2.6, color: '#8b5cf6' },
      { id: 'b6', label: '5.0x', weight: 5, baseMult: 5.0, color: '#f59e0b' },
    ],
  },
  high_roller: {
    label: 'Big Coin Surge (High Volatility)',
    description: '60% miss rate, huge 10x–25x spikes. Dangerous for oversized stakes!',
    segments: [
      { id: 'h1', label: '0x', weight: 52, baseMult: 0, color: '#1e293b' },
      { id: 'h2', label: '0.2x', weight: 15, baseMult: 0.2, color: '#475569' },
      { id: 'h3', label: '1.5x', weight: 16, baseMult: 1.5, color: '#0ea5e9' },
      { id: 'h4', label: '3.0x', weight: 10, baseMult: 3.0, color: '#10b981' },
      { id: 'h5', label: '8.0x', weight: 5, baseMult: 8.0, color: '#a855f7' },
      { id: 'h6', label: '20.0x', weight: 2, baseMult: 20.0, color: '#ef4444' },
    ],
  },
}

export function getSpinWheelConfig(riskMode = 'balanced', houseEdge = 0.04) {
  const mode = SPIN_BASE_MODES[riskMode] ?? SPIN_BASE_MODES.balanced
  const clampedEdge = Math.max(0.01, Math.min(0.15, Number(houseEdge) || 0.04))
  const totalWeight = mode.segments.reduce((s, seg) => s + seg.weight, 0)
  const rawRtp = mode.segments.reduce(
    (s, seg) => s + (seg.weight / totalWeight) * seg.baseMult,
    0
  )
  const targetRtp = 1 - clampedEdge
  const scale = rawRtp > 0 ? targetRtp / rawRtp : 1

  const segments = mode.segments.map((seg, index) => {
    const multiplier = seg.baseMult === 0 ? 0 : Math.round(seg.baseMult * scale * 100) / 100
    const probability = seg.weight / totalWeight
    return {
      index,
      id: seg.id,
      weight: seg.weight,
      probability,
      multiplier,
      label: `${multiplier}x`,
      color: seg.color,
    }
  })

  const actualRtp = segments.reduce((s, seg) => s + seg.probability * seg.multiplier, 0)
  const variance = segments.reduce(
    (s, seg) => s + seg.probability * (seg.multiplier - actualRtp) ** 2,
    0
  )

  return {
    riskMode: riskMode in SPIN_BASE_MODES ? riskMode : 'balanced',
    label: mode.label,
    description: mode.description,
    houseEdge: 1 - actualRtp,
    theoreticalRtp: actualRtp,
    stdDev: Math.sqrt(variance),
    segments,
  }
}

export function rollSpinWheel({
  riskMode = 'balanced',
  houseEdge = 0.04,
  serverSeed,
  clientSeed,
  nonce,
}) {
  const config = getSpinWheelConfig(riskMode, houseEdge)
  const u = fairUniform(serverSeed, clientSeed, nonce)
  const totalWeight = config.segments.reduce((s, seg) => s + seg.weight, 0)
  const target = u * totalWeight

  let acc = 0
  let chosen = config.segments[config.segments.length - 1]
  for (const seg of config.segments) {
    acc += seg.weight
    if (target < acc) {
      chosen = seg
      break
    }
  }

  return {
    u,
    segment: chosen,
    config,
  }
}

/**
 * Aviator (Crash) provably-fair crash multiplier formula.
 * Standard gaming formula: P(crash >= M) = (1 - houseEdge) / M.
 * Instant crash at 1.00x occurs with probability ~houseEdge.
 */
export function computeAviatorCrashPoint({
  serverSeed,
  clientSeed,
  nonce,
  houseEdge = 0.03,
  maxMultiplier = 100,
}) {
  const clampedEdge = Math.max(0.01, Math.min(0.12, Number(houseEdge) || 0.03))
  const u = fairUniform(serverSeed, clientSeed, nonce)

  // With probability `houseEdge`, instant crash at 1.00x
  if (u < clampedEdge) {
    return 1.0
  }
  // Map remaining uniform cleanly so P(crash >= M) = (1 - edge) / M
  // Because u in [edge, 1), (1 - edge) / (1 - u) is Pareto >= 1!
  // Wait: let's check P((1 - edge)/(1 - u) >= M) = P(1 - u <= (1-edge)/M)
  // = P(u >= 1 - (1-edge)/M) = (1 - edge)/M for M >= 1! Exact!
  const raw = (1 - clampedEdge) / Math.max(1 - u, 1e-9)
  const floored = Math.floor(raw * 100) / 100
  return Math.max(1.0, Math.min(maxMultiplier, floored))
}

/**
 * Mines multiplier math:
 * Survival probability for picking k safe tiles out of 25 with M mines:
 * prod_{i=0..k-1} ((25 - M - i) / (25 - i)).
 */
export function getMinesMultiplier(minesCount, revealedSafeCount, houseEdge = 0.03) {
  if (revealedSafeCount <= 0) return 1
  const total = 25
  const clampedEdge = Math.max(0.01, Math.min(0.12, Number(houseEdge) || 0.03))
  let survivalProb = 1
  for (let i = 0; i < revealedSafeCount; i++) {
    survivalProb *= (total - minesCount - i) / (total - i)
  }
  const nextTileProb = (total - minesCount - revealedSafeCount) / (total - revealedSafeCount)
  const fairMult = 1 / Math.max(survivalProb, 1e-9)
  const multiplier = Math.floor(fairMult * (1 - clampedEdge) * 100) / 100
  return {
    multiplier: Math.max(1.01, multiplier),
    survivalProb,
    nextTileProb: Math.max(0, nextTileProb),
  }
}

export function generateMinesBoard(minesCount, serverSeed, clientSeed, nonce) {
  const count = Math.max(1, Math.min(24, Math.floor(minesCount)))
  const indices = Array.from({ length: 25 }, (_, i) => i)
  for (let i = indices.length - 1; i > 0; i--) {
    const u = fairUniform(serverSeed, `${clientSeed}:mine:${i}`, nonce)
    const j = Math.floor(u * (i + 1))
    ;[indices[i], indices[j]] = [indices[j], indices[i]]
  }
  return new Set(indices.slice(0, count))
}

/**
 * Small-Stake vs Big-Stake Monte Carlo Bankroll Simulator
 * Demonstrates why bankroll sizing (1-2% vs 25%+) matters more than luck!
 */
export function simulateBankrollStrategy({
  game = 'spin',
  riskMode = 'balanced',
  houseEdge = 0.04,
  startingBankroll = 2000,
  rounds = 200,
  trials = 400,
  smallStakePct = 0.02,
  bigStakePct = 0.25,
  aviatorTarget = 2.0,
}) {
  const runCohort = (stakePct) => {
    let ruined = 0
    let profitable = 0
    const endings = []
    let sumDrawdown = 0

    for (let t = 0; t < trials; t++) {
      let bankroll = startingBankroll
      let peak = startingBankroll
      let maxDd = 0

      for (let r = 0; r < rounds; r++) {
        if (bankroll < 1) break
        const stake = Math.max(1, Math.min(bankroll, Math.round(bankroll * stakePct)))
        bankroll -= stake

        if (game === 'spin') {
          const cfg = getSpinWheelConfig(riskMode, houseEdge)
          const u = Math.random()
          let acc = 0
          let mult = 0
          for (const seg of cfg.segments) {
            acc += seg.probability
            if (u < acc) {
              mult = seg.multiplier
              break
            }
          }
          bankroll += stake * mult
        } else {
          // Aviator crash simulation
          const u = Math.random()
          const crash = u < houseEdge ? 1.0 : (1 - houseEdge) / Math.max(1 - u, 1e-9)
          if (crash >= aviatorTarget) {
            bankroll += stake * aviatorTarget
          }
        }

        if (bankroll > peak) peak = bankroll
        const dd = peak > 0 ? (peak - bankroll) / peak : 0
        if (dd > maxDd) maxDd = dd
      }

      if (bankroll < startingBankroll * 0.1) ruined++
      if (bankroll > startingBankroll) profitable++
      sumDrawdown += maxDd
      endings.push(Math.round(bankroll))
    }

    endings.sort((a, b) => a - b)
    const median = endings[Math.floor(endings.length / 2)] ?? 0
    const p90 = endings[Math.floor(endings.length * 0.9)] ?? 0
    const p10 = endings[Math.floor(endings.length * 0.1)] ?? 0

    return {
      stakePct,
      ruinProbability: ruined / trials,
      profitProbability: profitable / trials,
      avgMaxDrawdown: sumDrawdown / trials,
      medianEnding: median,
      p10Ending: p10,
      p90Ending: p90,
    }
  }

  return {
    game,
    riskMode,
    houseEdge,
    startingBankroll,
    rounds,
    trials,
    smallStake: runCohort(smallStakePct),
    bigStake: runCohort(bigStakePct),
  }
}
