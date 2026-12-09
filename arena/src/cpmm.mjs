/**
 * Manifold-style Constant Product Market Maker (CPMM) + Limit Order matching engine.
 * Based on manifold/common/src/calculate-cpmm.ts (y^p * n^(1-p) = k).
 * Pure closed-loop virtual coins (Curiosity Coins - CC).
 */

export const MIN_CPMM_PROB = 0.01
export const MAX_CPMM_PROB = 0.99
const EPSILON = 1e-9

export function clampProb(prob) {
  return Math.max(MIN_CPMM_PROB, Math.min(MAX_CPMM_PROB, prob))
}

export function getCpmmProbability(pool, p) {
  const { YES, NO } = pool
  if (YES <= 0 || NO <= 0) return 0.5
  return (p * NO) / ((1 - p) * YES + p * NO)
}

export function calculateCpmmShares(pool, p, betAmount, outcome) {
  if (betAmount <= 0) return 0
  const { YES: y, NO: n } = pool
  const k = y ** p * n ** (1 - p)
  if (outcome === 'YES') {
    return y + betAmount - (k * (betAmount + n) ** (p - 1)) ** (1 / p)
  }
  return n + betAmount - (k * (betAmount + y) ** -p) ** (1 / (1 - p))
}

/**
 * Computes exact CPMM state after buying `outcome` with `betAmount` (no fees).
 */
export function calculateCpmmPurchase(pool, p, betAmount, outcome) {
  const shares = calculateCpmmShares(pool, p, betAmount, outcome)
  const { YES: y, NO: n } = pool
  const newPool =
    outcome === 'YES'
      ? { YES: y - shares + betAmount, NO: n + betAmount }
      : { YES: y + betAmount, NO: n - shares + betAmount }
  return {
    shares,
    newPool,
    newProb: getCpmmProbability(newPool, p),
  }
}

/**
 * Binary search the bet amount that moves the pool probability to targetProb.
 */
function calculateAmountToReachProb(pool, p, targetProb, outcome) {
  const currentProb = getCpmmProbability(pool, p)
  if (outcome === 'YES' && currentProb >= targetProb - EPSILON) return 0
  if (outcome === 'NO' && currentProb <= targetProb + EPSILON) return 0

  let low = 0
  let high = (pool.YES + pool.NO) * 20
  for (let i = 0; i < 64; i++) {
    const mid = (low + high) / 2
    const { newProb } = calculateCpmmPurchase(pool, p, mid, outcome)
    if (outcome === 'YES') {
      if (newProb < targetProb) low = mid
      else high = mid
    } else {
      if (newProb > targetProb) low = mid
      else high = mid
    }
  }
  return (low + high) / 2
}

/**
 * Execute a bet against resting limit orders + CPMM pool.
 * Resting limit orders are matched when taker outcome is opposite and
 * maker's limitProb crosses taker's willingness to pay:
 *  - Taker YES at maxProb >= (1 - maker.limitProb) for maker NO?
 *  Wait: in Manifold, a limit order on YES at limitProb P means maker buys YES up to P
 *  (equivalently selling NO at 1-P). A taker buying NO at maxNoPrice=(1-takerLimitProb)
 *  matches a YES maker when maker.limitProb >= 1 - maxNoPrice (i.e. maker.limitProb >= takerNoThreshold).
 *  More cleanly:
 *   - Maker YES at limitProb = P_yes offers to pay P_yes per YES share and puts up P_yes,
 *     paired with Taker NO paying (1 - P_yes) per share!
 *   - Maker NO at limitProb = P_yes (stored as probability of YES!) offers to pay (1 - P_yes)
 *     per NO share, paired with Taker YES paying P_yes per share!
 */
export function executeCpmmTrade({
  pool,
  p,
  outcome,
  amount,
  limitProb,
  unfilledOrders = [],
}) {
  if (amount <= 0 || !Number.isFinite(amount)) {
    throw new Error('Bet amount must be positive')
  }
  if (limitProb !== undefined && (limitProb < MIN_CPMM_PROB || limitProb > MAX_CPMM_PROB)) {
    throw new Error(`limitProb must be between ${MIN_CPMM_PROB} and ${MAX_CPMM_PROB}`)
  }

  let currentPool = { YES: pool.YES, NO: pool.NO }
  let remainingAmount = amount
  let totalShares = 0
  const probBefore = getCpmmProbability(currentPool, p)
  const makerFills = []

  // Sort opposing unfilled limit orders by best price for the taker
  const opposingOutcome = outcome === 'YES' ? 'NO' : 'YES'
  const sortedOrders = unfilledOrders
    .filter((o) => o.outcome === opposingOutcome && !o.is_filled && !o.is_cancelled && o.remaining_amount > EPSILON)
    .sort((a, b) =>
      outcome === 'YES' ? a.limit_prob - b.limit_prob : b.limit_prob - a.limit_prob
    )

  for (const order of sortedOrders) {
    if (remainingAmount <= EPSILON) break

    // Trade price in YES-prob space:
    const orderYesProb = order.limit_prob
    const takerPricePerShare = outcome === 'YES' ? orderYesProb : 1 - orderYesProb
    const makerPricePerShare = 1 - takerPricePerShare

    // Check if taker limit price allows matching this order
    if (limitProb !== undefined) {
      if (outcome === 'YES' && orderYesProb > limitProb + EPSILON) break
      if (outcome === 'NO' && orderYesProb < limitProb - EPSILON) break
    }

    // First, move CPMM pool up to orderYesProb if pool currently offers a better price
    const poolProb = getCpmmProbability(currentPool, p)
    const poolIsBetter =
      outcome === 'YES'
        ? poolProb < orderYesProb - EPSILON
        : poolProb > orderYesProb + EPSILON

    if (poolIsBetter) {
      const amountToReachOrder = calculateAmountToReachProb(
        currentPool,
        p,
        orderYesProb,
        outcome
      )
      const ammSpend = Math.min(remainingAmount, amountToReachOrder)
      if (ammSpend > EPSILON) {
        const res = calculateCpmmPurchase(currentPool, p, ammSpend, outcome)
        currentPool = res.newPool
        totalShares += res.shares
        remainingAmount -= ammSpend
      }
      if (remainingAmount <= EPSILON) break
    }

    // Now match directly against the resting order
    const maxSharesMakerCanBuy = order.remaining_amount / makerPricePerShare
    const maxSharesTakerCanBuy = remainingAmount / takerPricePerShare
    const matchedShares = Math.min(maxSharesMakerCanBuy, maxSharesTakerCanBuy)

    if (matchedShares > EPSILON) {
      const takerSpent = matchedShares * takerPricePerShare
      const makerSpent = matchedShares * makerPricePerShare
      remainingAmount -= takerSpent
      totalShares += matchedShares
      makerFills.push({
        orderId: order.id,
        makerUserId: order.user_id,
        matchedShares,
        makerSpent,
        takerSpent,
        fullyFilled: makerSpent >= order.remaining_amount - 1e-6,
      })
    }
  }

  // Remaining amount goes into CPMM up to limitProb (or fully if market order)
  if (remainingAmount > EPSILON) {
    const poolProb = getCpmmProbability(currentPool, p)
    const canTradePool =
      limitProb === undefined ||
      (outcome === 'YES' ? poolProb < limitProb - EPSILON : poolProb > limitProb + EPSILON)

    if (canTradePool) {
      let spend = remainingAmount
      if (limitProb !== undefined) {
        const maxToLimit = calculateAmountToReachProb(currentPool, p, limitProb, outcome)
        spend = Math.min(remainingAmount, maxToLimit)
      }
      if (spend > EPSILON) {
        const res = calculateCpmmPurchase(currentPool, p, spend, outcome)
        currentPool = res.newPool
        totalShares += res.shares
        remainingAmount -= spend
      }
    }
  }

  const filledAmount = amount - remainingAmount
  const probAfter = getCpmmProbability(currentPool, p)
  const isFilled = remainingAmount <= 1e-4

  return {
    filledAmount,
    unfilledRemaining: isFilled ? 0 : remainingAmount,
    shares: totalShares,
    probBefore,
    probAfter,
    newPool: currentPool,
    makerFills,
    isFilled,
  }
}

/**
 * Calculate proceeds from selling `shares` of `outcome` back into the CPMM pool.
 * In CPMM, selling S shares of YES is equivalent to finding cash C such that
 * buying S' shares of NO + netting YES/NO shares into cash C leaves invariant k unchanged:
 * Specifically: if you sell S YES shares for C coins, pool becomes:
 * YES' = y + S - C, NO' = n - C, and (y + S - C)^p * (n - C)^(1-p) = k.
 */
export function calculateCpmmSaleProceeds(pool, p, shares, outcome) {
  if (shares <= 0) return { proceeds: 0, newPool: pool, newProb: getCpmmProbability(pool, p) }
  const { YES: y, NO: n } = pool
  const k = y ** p * n ** (1 - p)

  // C must be strictly less than min(y, n) for opposing side
  const maxProceeds = (outcome === 'YES' ? n : y) - 1e-7
  let low = 0
  let high = Math.min(shares, maxProceeds)

  for (let i = 0; i < 64; i++) {
    const c = (low + high) / 2
    const nextY = outcome === 'YES' ? y + shares - c : y - c
    const nextN = outcome === 'YES' ? n - c : n + shares - c
    if (nextY <= 0 || nextN <= 0) {
      high = c
      continue
    }
    const nextK = nextY ** p * nextN ** (1 - p)
    if (nextK > k) {
      low = c
    } else {
      high = c
    }
  }

  const proceeds = (low + high) / 2
  const newPool =
    outcome === 'YES'
      ? { YES: y + shares - proceeds, NO: n - proceeds }
      : { YES: y - proceeds, NO: n + shares - proceeds }

  return {
    proceeds,
    newPool,
    newProb: getCpmmProbability(newPool, p),
  }
}
