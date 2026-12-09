import crypto from 'node:crypto'
import { withTransaction } from './db.mjs'
import {
  calculateCpmmSaleProceeds,
  executeCpmmTrade,
  getCpmmProbability,
} from './cpmm.mjs'

const ALLOWED_CATEGORIES = new Set(['cricket', 'sharemarket', 'curiosity'])

export function computeBookieQuote(prob) {
  const p = Math.max(0.02, Math.min(0.98, prob))
  const spread = 0.015
  const backYes = Math.max(1.02, Math.round((1 / Math.min(0.98, p + spread)) * 100) / 100)
  const layYes = Math.max(1.03, Math.round((1 / Math.max(0.02, p - spread)) * 100) / 100)
  const backNo = Math.max(1.02, Math.round((1 / Math.min(0.98, 1 - p + spread)) * 100) / 100)
  const layNo = Math.max(1.03, Math.round((1 / Math.max(0.02, 1 - p - spread)) * 100) / 100)
  const overroundPct = Math.round(((1 / backYes + 1 / backNo) * 100) * 10) / 10
  return { backYes, layYes, backNo, layNo, overroundPct }
}

export function formatMarketRow(row) {
  const pool = { YES: row.pool_yes, NO: row.pool_no }
  const prob = row.is_resolved && row.resolution_prob != null
    ? row.resolution_prob
    : getCpmmProbability(pool, row.p)
  const bookie = computeBookieQuote(prob)
  return {
    id: row.id,
    slug: row.slug,
    category: row.category,
    question: row.question,
    description: row.description,
    matchId: row.match_id,
    poolYes: row.pool_yes,
    poolNo: row.pool_no,
    p: row.p,
    prob,
    bookie,
    liquidity: row.liquidity,
    volume: row.volume,
    isResolved: Boolean(row.is_resolved),
    resolution: row.resolution,
    resolutionProb: row.resolution_prob,
    closeTime: row.close_time,
    createdAt: row.created_at,
  }
}

export function listMarkets(db, category = null) {
  const rows = category && ALLOWED_CATEGORIES.has(category)
    ? db
        .prepare('SELECT * FROM markets WHERE category = ? ORDER BY is_resolved ASC, created_at DESC')
        .all(category)
    : db
        .prepare('SELECT * FROM markets ORDER BY is_resolved ASC, created_at DESC')
        .all()

  const betStmt = db.prepare(
    'SELECT prob_after, created_at FROM bets WHERE market_id = ? ORDER BY created_at ASC LIMIT 40'
  )
  return rows.map((row) => {
    const formatted = formatMarketRow(row)
    const points = betStmt.all(row.id).map((b) => ({ x: b.created_at, y: b.prob_after }))
    if (points.length === 0) {
      points.push({ x: row.created_at, y: formatted.prob }, { x: Date.now(), y: formatted.prob })
    }
    return { ...formatted, probHistory: points }
  })
}

export function getMarketDetail(db, marketIdOrSlug) {
  const row = db
    .prepare('SELECT * FROM markets WHERE id = ? OR slug = ? LIMIT 1')
    .get(marketIdOrSlug, marketIdOrSlug)
  if (!row) return null

  const bets = db
    .prepare(
      `SELECT b.*, u.username, u.display_name, u.is_bot
       FROM bets b
       JOIN users u ON u.id = b.user_id
       WHERE b.market_id = ?
       ORDER BY b.created_at DESC
       LIMIT 40`
    )
    .all(row.id)

  const openOrders = db
    .prepare(
      `SELECT b.*, u.username, u.is_bot
       FROM bets b
       JOIN users u ON u.id = b.user_id
       WHERE b.market_id = ? AND b.limit_prob IS NOT NULL AND b.is_filled = 0 AND b.is_cancelled = 0
       ORDER BY b.limit_prob ASC`
    )
    .all(row.id)

  return {
    market: formatMarketRow(row),
    recentBets: bets,
    openOrders,
  }
}

export function placeMarketBet(db, { userId, marketId, outcome, amount, limitProb }) {
  if (outcome !== 'YES' && outcome !== 'NO') {
    throw new Error('Outcome must be YES or NO')
  }
  const cleanAmount = Math.round(Number(amount) * 100) / 100
  if (!Number.isFinite(cleanAmount) || cleanAmount < 1) {
    throw new Error('Minimum stake is 1 CC')
  }

  return withTransaction(db, () => {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId)
    if (!user) throw new Error('User not found')
    if (user.balance < cleanAmount) {
      throw new Error(`Insufficient Curiosity Coins (balance: ${Math.floor(user.balance)} CC)`)
    }

    const market = db.prepare('SELECT * FROM markets WHERE id = ?').get(marketId)
    if (!market) throw new Error('Market not found')
    if (market.is_resolved) throw new Error('Market is already resolved')

    const unfilledOrders = db
      .prepare(
        `SELECT * FROM bets
         WHERE market_id = ? AND limit_prob IS NOT NULL AND is_filled = 0 AND is_cancelled = 0 AND user_id != ?`
      )
      .all(marketId, userId)

    const trade = executeCpmmTrade({
      pool: { YES: market.pool_yes, NO: market.pool_no },
      p: market.p,
      outcome,
      amount: cleanAmount,
      limitProb: limitProb !== undefined && limitProb !== null ? Number(limitProb) : undefined,
      unfilledOrders,
    })

    // Deduct full order amount (escrowed for unfilled limit portion)
    db.prepare('UPDATE users SET balance = balance - ?, total_wagered = total_wagered + ?, last_active_at = ? WHERE id = ?').run(
      cleanAmount,
      trade.filledAmount,
      Date.now(),
      userId
    )

    // Update market pool & volume
    db.prepare('UPDATE markets SET pool_yes = ?, pool_no = ?, volume = volume + ? WHERE id = ?').run(
      trade.newPool.YES,
      trade.newPool.NO,
      trade.filledAmount,
      marketId
    )

    const now = Date.now()
    const betId = `bet-${crypto.randomUUID().slice(0, 8)}`
    db.prepare(`
      INSERT INTO bets (
        id, market_id, user_id, outcome, amount, remaining_amount, shares,
        prob_before, prob_after, limit_prob, is_filled, is_cancelled, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(
      betId,
      marketId,
      userId,
      outcome,
      cleanAmount,
      trade.unfilledRemaining,
      trade.shares,
      trade.probBefore,
      trade.probAfter,
      limitProb ?? null,
      trade.isFilled ? 1 : 0,
      now
    )

    // Update taker position
    if (trade.shares > 0) {
      upsertPosition(db, marketId, userId, outcome === 'YES' ? trade.shares : 0, outcome === 'NO' ? trade.shares : 0, trade.filledAmount)
    }

    // Apply maker fills
    for (const fill of trade.makerFills) {
      const makerOrder = db.prepare('SELECT * FROM bets WHERE id = ?').get(fill.orderId)
      if (!makerOrder) continue
      const newRemaining = Math.max(0, makerOrder.remaining_amount - fill.makerSpent)
      const isFilled = newRemaining <= 1e-4 ? 1 : 0
      db.prepare('UPDATE bets SET remaining_amount = ?, is_filled = ?, shares = shares + ? WHERE id = ?').run(
        isFilled ? 0 : newRemaining,
        isFilled,
        fill.matchedShares,
        makerOrder.id
      )
      upsertPosition(
        db,
        marketId,
        makerOrder.user_id,
        makerOrder.outcome === 'YES' ? fill.matchedShares : 0,
        makerOrder.outcome === 'NO' ? fill.matchedShares : 0,
        fill.makerSpent
      )
      db.prepare('UPDATE users SET total_wagered = total_wagered + ? WHERE id = ?').run(
        fill.makerSpent,
        makerOrder.user_id
      )
    }

    db.prepare(`
      INSERT INTO txns (id, from_id, to_id, amount, category, meta_json, created_at)
      VALUES (?, ?, ?, ?, 'MARKET_BET', ?, ?)
    `).run(
      `txn-${crypto.randomUUID().slice(0, 8)}`,
      userId,
      marketId,
      cleanAmount,
      JSON.stringify({ betId, outcome, shares: trade.shares }),
      now
    )

    const updatedMarket = formatMarketRow(db.prepare('SELECT * FROM markets WHERE id = ?').get(marketId))
    const rawU = db.prepare('SELECT * FROM users WHERE id = ?').get(userId)
    const updatedUser = rawU
      ? {
          id: rawU.id,
          username: rawU.username,
          displayName: rawU.display_name,
          balance: Math.round(rawU.balance * 100) / 100,
          isBot: Boolean(rawU.is_bot),
          role: rawU.role,
          totalWagered: Math.round((rawU.total_wagered ?? 0) * 100) / 100,
          totalWon: Math.round((rawU.total_won ?? 0) * 100) / 100,
        }
      : null

    return {
      betId,
      market: updatedMarket,
      user: updatedUser,
      probBefore: trade.probBefore,
      probAfter: trade.probAfter,
      filledAmount: trade.filledAmount,
      unfilledRemaining: trade.unfilledRemaining,
      shares: trade.shares,
    }
  })
}

export function sellMarketShares(db, { userId, marketId, outcome, shares }) {
  if (outcome !== 'YES' && outcome !== 'NO') {
    throw new Error('Outcome must be YES or NO')
  }
  return withTransaction(db, () => {
    const market = db.prepare('SELECT * FROM markets WHERE id = ?').get(marketId)
    if (!market) throw new Error('Market not found')
    if (market.is_resolved) throw new Error('Market is already resolved')

    const pos = db.prepare('SELECT * FROM positions WHERE market_id = ? AND user_id = ?').get(marketId, userId)
    const held = outcome === 'YES' ? pos?.yes_shares ?? 0 : pos?.no_shares ?? 0
    const sharesToSell = shares ? Math.min(held, Number(shares)) : held
    if (sharesToSell <= 1e-4) {
      throw new Error(`No ${outcome} shares to sell`)
    }

    const probBefore = getCpmmProbability({ YES: market.pool_yes, NO: market.pool_no }, market.p)
    const { proceeds, newPool, newProb } = calculateCpmmSaleProceeds(
      { YES: market.pool_yes, NO: market.pool_no },
      market.p,
      sharesToSell,
      outcome
    )

    const cleanProceeds = Math.round(proceeds * 100) / 100
    db.prepare('UPDATE markets SET pool_yes = ?, pool_no = ?, volume = volume + ? WHERE id = ?').run(
      newPool.YES,
      newPool.NO,
      cleanProceeds,
      marketId
    )
    db.prepare('UPDATE users SET balance = balance + ?, total_won = total_won + ?, last_active_at = ? WHERE id = ?').run(
      cleanProceeds,
      cleanProceeds,
      Date.now(),
      userId
    )
    if (outcome === 'YES') {
      db.prepare('UPDATE positions SET yes_shares = yes_shares - ? WHERE market_id = ? AND user_id = ?').run(
        sharesToSell,
        marketId,
        userId
      )
    } else {
      db.prepare('UPDATE positions SET no_shares = no_shares - ? WHERE market_id = ? AND user_id = ?').run(
        sharesToSell,
        marketId,
        userId
      )
    }

    const now = Date.now()
    db.prepare(`
      INSERT INTO bets (
        id, market_id, user_id, outcome, amount, remaining_amount, shares,
        prob_before, prob_after, limit_prob, is_filled, is_cancelled, is_redemption, created_at
      ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, NULL, 1, 0, 1, ?)
    `).run(
      `bet-${crypto.randomUUID().slice(0, 8)}`,
      marketId,
      userId,
      outcome,
      -cleanProceeds,
      -sharesToSell,
      probBefore,
      newProb,
      now
    )

    const rawU = db.prepare('SELECT * FROM users WHERE id = ?').get(userId)
    return {
      proceeds: cleanProceeds,
      sharesSold: sharesToSell,
      market: formatMarketRow(db.prepare('SELECT * FROM markets WHERE id = ?').get(marketId)),
      user: rawU
        ? {
            id: rawU.id,
            username: rawU.username,
            displayName: rawU.display_name,
            balance: Math.round(rawU.balance * 100) / 100,
            isBot: Boolean(rawU.is_bot),
            role: rawU.role,
            totalWagered: Math.round((rawU.total_wagered ?? 0) * 100) / 100,
            totalWon: Math.round((rawU.total_won ?? 0) * 100) / 100,
          }
        : null,
    }
  })
}

export function createPredictionMarket(
  db,
  { category, question, description, initialProb = 0.5, liquidity = 1000, matchId = null, slugOverride = null }
) {
  if (!ALLOWED_CATEGORIES.has(category)) {
    throw new Error('Allowed categories are cricket, sharemarket, and curiosity only (no politics).')
  }
  const cleanProb = Math.max(0.05, Math.min(0.95, Number(initialProb) || 0.5))
  const cleanLiq = Math.max(200, Math.min(50000, Number(liquidity) || 1000))
  const poolYes = cleanLiq * Math.sqrt((1 - cleanProb) / cleanProb)
  const poolNo = cleanLiq * Math.sqrt(cleanProb / (1 - cleanProb))
  const now = Date.now()
  const id = `mkt-${crypto.randomUUID().slice(0, 8)}`
  const slug =
    slugOverride ||
    question
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) +
      '-' +
      id.slice(-4)

  db.prepare(`
    INSERT INTO markets (
      id, slug, category, question, description, match_id,
      pool_yes, pool_no, p, liquidity, volume, is_resolved, close_time, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0.5, ?, 0, 0, ?, ?)
  `).run(id, slug, category, question, description || '', matchId, poolYes, poolNo, cleanLiq, now + 7 * 86400_000, now)

  return formatMarketRow(db.prepare('SELECT * FROM markets WHERE id = ?').get(id))
}

export function resolvePredictionMarket(db, { marketId, resolution, resolutionProb }) {
  if (!['YES', 'NO', 'MKT', 'CANCEL'].includes(resolution)) {
    throw new Error('Invalid resolution type')
  }

  return withTransaction(db, () => {
    const market = db.prepare('SELECT * FROM markets WHERE id = ?').get(marketId)
    if (!market) throw new Error('Market not found')
    if (market.is_resolved) throw new Error('Market already resolved')

    const prob =
      resolution === 'YES'
        ? 1
        : resolution === 'NO'
        ? 0
        : resolution === 'MKT'
        ? Math.max(0, Math.min(1, Number(resolutionProb ?? 0.5)))
        : null

    // Refund unfilled limit orders
    const openOrders = db
      .prepare('SELECT * FROM bets WHERE market_id = ? AND is_filled = 0 AND is_cancelled = 0')
      .all(marketId)
    for (const o of openOrders) {
      if (o.remaining_amount > 0) {
        db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(o.remaining_amount, o.user_id)
      }
      db.prepare('UPDATE bets SET is_cancelled = 1, remaining_amount = 0 WHERE id = ?').run(o.id)
    }

    const positions = db.prepare('SELECT * FROM positions WHERE market_id = ?').all(marketId)
    const now = Date.now()
    const payouts = []

    for (const pos of positions) {
      let payout = 0
      if (resolution === 'CANCEL') {
        payout = pos.invested
      } else {
        payout = pos.yes_shares * prob + pos.no_shares * (1 - prob)
      }
      payout = Math.round(payout * 100) / 100
      if (payout > 0) {
        db.prepare('UPDATE users SET balance = balance + ?, total_won = total_won + ? WHERE id = ?').run(
          payout,
          payout,
          pos.user_id
        )
        db.prepare('UPDATE positions SET payout = ? WHERE market_id = ? AND user_id = ?').run(
          payout,
          marketId,
          pos.user_id
        )
        db.prepare(`
          INSERT INTO txns (id, from_id, to_id, amount, category, meta_json, created_at)
          VALUES (?, ?, ?, ?, 'MARKET_RESOLUTION', ?, ?)
        `).run(
          `txn-${crypto.randomUUID().slice(0, 8)}`,
          marketId,
          pos.user_id,
          payout,
          JSON.stringify({ resolution }),
          now
        )
        payouts.push({ userId: pos.user_id, payout })
      }
    }

    db.prepare(
      'UPDATE markets SET is_resolved = 1, resolution = ?, resolution_prob = ? WHERE id = ?'
    ).run(resolution, prob, marketId)

    return {
      market: formatMarketRow(db.prepare('SELECT * FROM markets WHERE id = ?').get(marketId)),
      payouts,
    }
  })
}

function upsertPosition(db, marketId, userId, addYes, addNo, addInvested) {
  db.prepare(`
    INSERT INTO positions (market_id, user_id, yes_shares, no_shares, invested, payout)
    VALUES (?, ?, ?, ?, ?, 0)
    ON CONFLICT(market_id, user_id) DO UPDATE SET
      yes_shares = yes_shares + excluded.yes_shares,
      no_shares = no_shares + excluded.no_shares,
      invested = invested + excluded.invested
  `).run(marketId, userId, addYes, addNo, addInvested)
}
