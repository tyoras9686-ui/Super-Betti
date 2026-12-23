import assert from 'node:assert/strict'
import test from 'node:test'
import {
  calculateCpmmPurchase,
  calculateCpmmSaleProceeds,
  executeCpmmTrade,
  getCpmmProbability,
} from '../src/cpmm.mjs'
import {
  computeAviatorCrashPoint,
  generateServerSeed,
  getMinesMultiplier,
  getSpinWheelConfig,
  rollSpinWheel,
  simulateBankrollStrategy,
} from '../src/games.mjs'
import {
  compareTeenpattiHands,
  evaluateTeenpattiHand,
  rollCardGameRound,
} from '../src/cards.mjs'
import { evaluateBallPick, evaluateOverPick } from '../src/cricket-micro.mjs'
import { createArenaApp } from '../src/server.mjs'

async function startTestServer() {
  const ctx = createArenaApp({ dbPath: ':memory:', enableBackgroundWorkers: false })
  await new Promise((resolve) => ctx.server.listen(0, '127.0.0.1', resolve))
  const port = ctx.server.address().port
  const baseUrl = `http://127.0.0.1:${port}`
  return {
    ...ctx,
    baseUrl,
    async close() {
      ctx.aviator.stop()
      ctx.bots.stop()
      ctx.wss.close()
      await new Promise((resolve) => ctx.server.close(resolve))
    },
  }
}

test('CPMM invariant, limit-order crossing, and sale symmetry', () => {
  const pool = { YES: 1000, NO: 1000 }
  const p = 0.5
  const kBefore = pool.YES ** p * pool.NO ** (1 - p)

  const buy = calculateCpmmPurchase(pool, p, 250, 'YES')
  const kAfter = buy.newPool.YES ** p * buy.newPool.NO ** (1 - p)
  assert.ok(Math.abs(kBefore - kAfter) < 1e-6, 'CPMM constant product k must be conserved')
  assert.ok(buy.newProb > 0.5, 'Buying YES must raise probability')

  // Selling all purchased shares back should recover ~250 CC (zero fee)
  const sell = calculateCpmmSaleProceeds(buy.newPool, p, buy.shares, 'YES')
  assert.ok(Math.abs(sell.proceeds - 250) < 1e-3, `Expected ~250 proceeds, got ${sell.proceeds}`)

  // Limit order crossing test
  const order = {
    id: 'ord-1',
    user_id: 'maker-1',
    outcome: 'NO',
    limit_prob: 0.55,
    remaining_amount: 45, // 100 shares * (1 - 0.55)
    is_filled: 0,
    is_cancelled: 0,
  }
  const trade = executeCpmmTrade({
    pool: { YES: 1000, NO: 1000 },
    p: 0.5,
    outcome: 'YES',
    amount: 200,
    unfilledOrders: [order],
  })
  assert.equal(trade.makerFills.length, 1)
  assert.ok(trade.makerFills[0].fullyFilled)
})

test('Spin & Win theoretical RTP and 10,000-spin statistical convergence', () => {
  for (const mode of ['safe', 'balanced', 'high_roller']) {
    const cfg = getSpinWheelConfig(mode, 0.04)
    assert.ok(
      Math.abs(cfg.theoreticalRtp - 0.96) < 0.015,
      `Mode ${mode} RTP should be ~0.96, got ${cfg.theoreticalRtp}`
    )
  }

  let totalStaked = 0
  let totalPayout = 0
  const seed = generateServerSeed()
  for (let i = 0; i < 10000; i++) {
    const res = rollSpinWheel({
      riskMode: 'balanced',
      houseEdge: 0.04,
      serverSeed: seed,
      clientSeed: 'test-client',
      nonce: i + 1,
    })
    totalStaked += 100
    totalPayout += 100 * res.segment.multiplier
  }
  const empiricalRtp = totalPayout / totalStaked
  assert.ok(
    empiricalRtp > 0.90 && empiricalRtp < 1.02,
    `Empirical 10k RTP out of expected range: ${empiricalRtp}`
  )
})

test('Aviator crash distribution follows P(crash >= 2.0) ≈ (1 - edge) / 2', () => {
  const seed = generateServerSeed()
  let ge2 = 0
  const N = 10000
  for (let i = 0; i < N; i++) {
    const c = computeAviatorCrashPoint({
      serverSeed: seed,
      clientSeed: 'av-test',
      nonce: i + 1,
      houseEdge: 0.03,
    })
    assert.ok(c >= 1.0)
    if (c >= 2.0) ge2++
  }
  const freq = ge2 / N
  // Expected: 0.97 / 2 = 0.485
  assert.ok(freq > 0.46 && freq < 0.51, `Expected ~0.485 >= 2x frequency, got ${freq}`)
})

test('Small stake vs Big stake Monte Carlo simulator shows lower ruin for small stakes', () => {
  const sim = simulateBankrollStrategy({
    game: 'spin',
    riskMode: 'high_roller',
    houseEdge: 0.04,
    startingBankroll: 2000,
    rounds: 150,
    trials: 300,
    smallStakePct: 0.02,
    bigStakePct: 0.30,
  })
  assert.ok(
    sim.smallStake.ruinProbability < sim.bigStake.ruinProbability,
    'Small 2% stake must have strictly lower ruin risk than 30% oversized stake'
  )
})

test('End-to-end HTTP API: Cricket, No-Politics guard, Spin, Aviator, Mines, Bots, No-KYC', async () => {
  const srv = await startTestServer()
  try {
    const req = async (p, opts = {}) => {
      const r = await fetch(`${srv.baseUrl}${p}`, {
        method: opts.method || 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(opts.headers || { 'X-User-Id': opts.uid || 'player-you' }),
        },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
      })
      return { status: r.status, data: await r.json().catch(() => ({})) }
    }

    // 1. Politics market creation must be rejected
    const pol = await req('/api/markets', {
      method: 'POST',
      body: { category: 'politics', question: 'Who wins election?' },
    })
    assert.equal(pol.status, 400)

    // 2. Cricket & Sharemarket markets seeded & tradable
    const mkts = await req('/api/markets?category=cricket')
    assert.equal(mkts.status, 200)
    assert.ok(mkts.data.markets.length >= 4)
    const targetMkt = mkts.data.markets[0]

    const betRes = await req(`/api/markets/${targetMkt.id}/bet`, {
      method: 'POST',
      body: { outcome: 'YES', amount: 100 },
    })
    assert.equal(betRes.status, 200)
    assert.ok(betRes.data.shares > 0)

    // 3. Spin & Win play + Provably Fair verify endpoint match
    const spinRes = await req('/api/games/spin/play', {
      method: 'POST',
      body: { stake: 50, riskMode: 'balanced', clientSeed: 'qa-seed' },
    })
    assert.equal(spinRes.status, 200)
    const verifyRes = await req('/api/games/verify', {
      method: 'POST',
      body: {
        game: 'spin',
        riskMode: 'balanced',
        serverSeed: spinRes.data.fairness.serverSeed,
        clientSeed: 'qa-seed',
        nonce: spinRes.data.fairness.nonce,
      },
    })
    assert.equal(verifyRes.status, 200)
    assert.equal(verifyRes.data.segment.index, spinRes.data.segment.index)

    // 4. Reject excessive / invalid stake
    const badSpin = await req('/api/games/spin/play', {
      method: 'POST',
      body: { stake: 999999 },
    })
    assert.equal(badSpin.status, 400)

    // 5. Aviator bet in BETTING phase + cashout blocked before FLYING, allowed during FLYING
    const avBet = await req('/api/games/aviator/bet', {
      method: 'POST',
      body: { stake: 40, autoCashout: 2.0, slot: 'main' },
    })
    assert.equal(avBet.status, 200)
    const earlyCash = await req('/api/games/aviator/cashout', { method: 'POST', body: {} })
    assert.equal(earlyCash.status, 400)

    // Manually transition aviator state for deterministic flight test
    srv.aviator.state.phase = 'FLYING'
    srv.aviator.state.multiplier = 1.65
    srv.aviator.state.crashPoint = 3.2
    const goodCash = await req('/api/games/aviator/cashout', { method: 'POST', body: {} })
    assert.equal(goodCash.status, 200)
    assert.equal(goodCash.data.cashed[0].payout, 66)
    // Double cashout must fail
    const doubleCash = await req('/api/games/aviator/cashout', { method: 'POST', body: {} })
    assert.equal(doubleCash.status, 400)

    // 6. Bot API Key auth test & non-admin resolution block
    const humanResolve = await req(`/api/markets/${targetMkt.id}/resolve`, {
      method: 'POST',
      uid: 'player-you',
      body: { resolution: 'YES' },
    })
    assert.equal(humanResolve.status, 403)

    const botBet = await req(`/api/markets/${targetMkt.id}/bet`, {
      method: 'POST',
      headers: { Authorization: `Key ${srv.botKeysHint?.['bot-odds-maker'] || 'bot-key-bot-odds-maker'}` },
      body: { outcome: 'NO', amount: 50 },
    })
    assert.equal(botBet.status, 200)

    // 7. Mines survival probability math sanity
    const minesStats = getMinesMultiplier(5, 3, 0.03)
    assert.ok(minesStats.multiplier > 1.5 && minesStats.nextTileProb < 1)

    // 8. Admin resolves market cleanly
    const adminResolve = await req(`/api/markets/${targetMkt.id}/resolve`, {
      method: 'POST',
      uid: 'admin-strategist',
      body: { resolution: 'YES' },
    })
    assert.equal(adminResolve.status, 200)
    assert.equal(adminResolve.data.market.isResolved, true)

    // 9. User Account Registration, Login, Profile Update (Language), & History
    const reg = await req('/api/auth/register', {
      method: 'POST',
      body: {
        username: 'kavya_99',
        displayName: 'Kavya Sharma',
        email: 'kavya@example.com',
        password: 'password123',
        preferredLang: 'hi',
      },
    })
    assert.equal(reg.status, 201)
    assert.ok(reg.data.token.startsWith('sb_'))
    assert.equal(reg.data.user.balance, 2500)
    assert.equal(reg.data.user.preferredLang, 'hi')

    const login = await req('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'kavya@example.com', password: 'password123' },
    })
    assert.equal(login.status, 200)

    const prof = await req('/api/me/profile', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${login.data.token}` },
      body: { displayName: 'Kavya S.', preferredLang: 'kn' },
    })
    assert.equal(prof.status, 200)
    assert.equal(prof.data.user.preferredLang, 'kn')

    const hist = await req('/api/me/history', {
      headers: { Authorization: `Bearer ${login.data.token}` },
    })
    assert.equal(hist.status, 200)
    assert.ok(Array.isArray(hist.data.txns) && hist.data.txns.length >= 1)

    // 10. Quick ID-only account creation, Player lookup, Play Together Rooms, & Bookie odds
    const quick = await req('/api/auth/quick-id', {
      method: 'POST',
      body: { playerId: 'rohit_45', displayName: 'Rohit 45' },
    })
    assert.equal(quick.status, 201)
    assert.equal(quick.data.user.id, 'rohit_45')
    assert.equal(quick.data.user.balance, 2500)

    const lookup = await req('/api/players/rohit_45')
    assert.equal(lookup.status, 200)
    assert.equal(lookup.data.player.displayName, 'Rohit 45')

    const roomCreate = await req('/api/rooms', {
      method: 'POST',
      headers: { Authorization: `Bearer ${quick.data.token}` },
      body: { title: 'IPL Watch Room' },
    })
    assert.equal(roomCreate.status, 201)
    assert.ok(roomCreate.data.room.code.startsWith('SB-'))

    const roomJoin = await req(`/api/rooms/${roomCreate.data.room.code}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${login.data.token}` },
    })
    assert.equal(roomJoin.status, 200)
    assert.equal(roomJoin.data.room.members.length, 2)

    const mktList = await req('/api/markets?category=cricket')
    assert.ok(mktList.data.markets[0].bookie.backYes >= 1.02)
    assert.ok(mktList.data.markets[0].bookie.overroundPct >= 100)

    // 11. Biometric Passkey + Password-protected ID + Admin Dashboard & Behavior Telemetry
    const bioReg = await req('/api/auth/register', {
      method: 'POST',
      body: {
        playerId: 'arjun_bio',
        displayName: 'Arjun Bio',
        password: 'mypassword9',
        biometricEnabled: true,
        credentialId: 'cred_arjun_01',
      },
    })
    assert.equal(bioReg.status, 201)
    assert.equal(bioReg.data.user.id, 'arjun_bio')
    assert.equal(bioReg.data.user.biometricEnabled, true)

    // Password-protected ID must reject passwordless quick-id takeover
    const hijack = await req('/api/auth/quick-id', {
      method: 'POST',
      body: { playerId: 'arjun_bio' },
    })
    assert.equal(hijack.status, 400)

    // Biometric passkey login succeeds
    const bioLogin = await req('/api/auth/biometric/login', {
      method: 'POST',
      body: { identifier: 'arjun_bio', credentialId: 'cred_arjun_01' },
    })
    assert.equal(bioLogin.status, 200)
    assert.ok(bioLogin.data.token.startsWith('sb_'))

    // Non-admin blocked from admin dashboard
    const playerDash = await req('/api/admin/dashboard', {
      headers: { Authorization: `Bearer ${bioLogin.data.token}` },
    })
    assert.equal(playerDash.status, 403)

    // Admin signs in via the same login endpoint and inspects users & games
    const adminLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { identifier: 'superadmin', password: process.env.ADMIN_PASSWORD || 'BettiAdmin@2026' },
    })
    assert.equal(adminLogin.status, 200)
    assert.equal(adminLogin.data.user.role, 'admin')

    const adminDash = await req('/api/admin/dashboard', {
      headers: { Authorization: `Bearer ${adminLogin.data.token}` },
    })
    assert.equal(adminDash.status, 200)
    assert.ok(adminDash.data.users.some((u) => u.id === 'arjun_bio' && u.biometricEnabled))
    assert.ok(adminDash.data.summary.totalMarkets >= 10)

    const userInspect = await req('/api/admin/users/arjun_bio', {
      headers: { Authorization: `Bearer ${adminLogin.data.token}` },
    })
    assert.equal(userInspect.status, 200)
    assert.equal(userInspect.data.passkeys.length, 1)

    const grant = await req('/api/admin/users/arjun_bio/action', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminLogin.data.token}` },
      body: { action: 'adjust_balance', amount: 500 },
    })
    assert.equal(grant.status, 200)
    assert.equal(grant.data.user.balance, 3000)

    // 12. Security & parity regression checks: no botKeys leak, strategist config requires admin, spawned match links winner market + layNo odds
    const stratOv = await req('/api/strategist/overview')
    assert.equal(stratOv.status, 200)
    assert.equal(stratOv.data.botKeysHint, undefined)

    const playerCfg = await req('/api/strategist/config', {
      method: 'POST',
      headers: { Authorization: `Bearer ${bioLogin.data.token}` },
      body: { spin_house_edge: 0.01 },
    })
    assert.equal(playerCfg.status, 403)

    const spawn = await req('/api/cricket/matches/spawn', { method: 'POST' })
    assert.equal(spawn.status, 201)
    assert.ok(spawn.data.market.slug.includes('winner'))
    assert.ok(spawn.data.market.bookie.layNo >= 1.03)

    // 13. Spin 10-wedge wheel, 8% Coinback Vault accumulation & claim
    const spinCfg = await req('/api/games/spin/config?riskMode=balanced')
    assert.equal(spinCfg.status, 200)
    assert.equal(spinCfg.data.segments.length, 10)

    const spinHist = await req('/api/games/spin/history')
    assert.equal(spinHist.status, 200)
    assert.ok(Array.isArray(spinHist.data.recentSpins))

    for (let s = 0; s < 5; s++) {
      await req('/api/games/spin/play', {
        method: 'POST',
        headers: { Authorization: `Bearer ${bioLogin.data.token}` },
        body: { stake: 150, riskMode: 'high_roller' },
      })
    }
    const meAfterSpins = await req('/api/me', {
      headers: { Authorization: `Bearer ${bioLogin.data.token}` },
    })
    assert.ok(typeof meAfterSpins.data.user.cashbackVault === 'number')
    if (meAfterSpins.data.user.cashbackVault >= 5) {
      const claim = await req('/api/me/cashback', {
        method: 'POST',
        headers: { Authorization: `Bearer ${bioLogin.data.token}` },
      })
      assert.equal(claim.status, 200)
      assert.equal(claim.data.user.cashbackVault, 0)
    }

    // 14. Admin creates configured Game Room, toggles lock/open, player joins & plays inside room
    const adminRoom = await req('/api/rooms', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminLogin.data.token}` },
      body: { title: 'VIP Spin Lounge', code: 'VIPSPIN', gameType: 'spin', entryStake: 75, maxPlayers: 10 },
    })
    assert.equal(adminRoom.status, 201)
    assert.equal(adminRoom.data.room.code, 'VIPSPIN')

    const lockRes = await req('/api/admin/rooms/VIPSPIN', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminLogin.data.token}` },
      body: { status: 'open' },
    })
    assert.equal(lockRes.status, 200)

    const playInRoom = await req('/api/rooms/VIPSPIN/play', {
      method: 'POST',
      headers: { Authorization: `Bearer ${bioLogin.data.token}` },
      body: { stake: 75, pick: 'Balanced Spin' },
    })
    assert.equal(playInRoom.status, 200)
    assert.equal(playInRoom.data.room.plays.length, 1)

    // 15. Cricket Exchange Book + Bookmaker Bhav + Fancy Ball-by-Ball API
    const mList = await req('/api/cricket/matches')
    assert.equal(mList.status, 200)
    assert.ok(mList.data.matches.length >= 1)
    assert.ok(mList.data.matches[0].exchangeBook?.matchOdds?.runners?.length === 2)

    const bookRes = await req(`/api/cricket/matches/${mList.data.matches[0].id}/book`)
    assert.equal(bookRes.status, 200)
    assert.equal(bookRes.data.book.matchOdds.runners.length, 2)
    assert.equal(bookRes.data.book.matchOdds.runners[0].back.length, 3)
    assert.equal(bookRes.data.book.bookmaker.runners.length, 2)
    assert.ok(bookRes.data.book.fancyMarkets.length >= 3)

    const fancyPlay = await req(`/api/cricket/matches/${mList.data.matches[0].id}/fancy`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${bioLogin.data.token}` },
      body: { fancyKind: 'ballbyball', pick: 'DOT', stake: 50 },
    })
    assert.equal(fancyPlay.status, 200)
    assert.ok(['DOT', '1_TO_3', 'BOUNDARY', 'WICKET'].includes(fancyPlay.data.result))

    // 16. Indian Table & Card Games API (Teenpatti, Andar Bahar, Dragon Tiger, Lucky 7, Coin Flip)
    const catalog = await req('/api/games/cards/catalog')
    assert.equal(catalog.status, 200)
    assert.ok(catalog.data.games.teenpatti && catalog.data.games.andarbahar && catalog.data.games.dragontiger)

    for (const [gt, pk] of [
      ['teenpatti', 'PLAYER_A'],
      ['andarbahar', 'ANDAR'],
      ['dragontiger', 'DRAGON'],
      ['lucky7', 'HIGH_7'],
      ['coinflip', 'HEADS'],
    ]) {
      const cardRes = await req('/api/games/cards/play', {
        method: 'POST',
        headers: { Authorization: `Bearer ${bioLogin.data.token}` },
        body: { gameType: gt, pick: pk, stake: 25 },
      })
      assert.equal(cardRes.status, 200)
      assert.ok(cardRes.data.fairness.serverSeedHash.length === 64)
    }

    const cardsHist = await req('/api/games/cards/history?gameType=teenpatti')
    assert.equal(cardsHist.status, 200)
    assert.ok(cardsHist.data.recentRounds.length >= 1)

    // 17. Stateful Cricket Per-Ball & Per-Over Predictions (Lock -> Bowl -> Auto-Settle)
    const liveMatch = mList.data.matches.find((m) => m.status === 'LIVE')
    assert.ok(liveMatch && liveMatch.clock && Array.isArray(liveMatch.ballOptions))

    const ballBet = await req(`/api/cricket/matches/${liveMatch.id}/micro-bet`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${bioLogin.data.token}` },
      body: { scope: 'ball', pick: 'FOUR', stake: 50, autoBowl: false },
    })
    assert.equal(ballBet.status, 201)
    assert.equal(ballBet.data.bet.status, 'PENDING')

    const bowledFour = await req(`/api/cricket/matches/${liveMatch.id}/ball`, {
      method: 'POST',
      body: { outcome: 'FOUR' },
    })
    assert.equal(bowledFour.status, 200)
    const settledFour = bowledFour.data.settledMicroBets.find((b) => b.id === ballBet.data.bet.id)
    assert.ok(settledFour)
    assert.equal(settledFour.status, 'WON')
    assert.equal(settledFour.payout, 340) // 50 * 6.8x

    // Lock Per-Over bet -> Complete Over via /over -> Auto-settles cleanly
    const mAfter = await req('/api/cricket/matches')
    const curM = mAfter.data.matches.find((m) => m.id === liveMatch.id)
    const targetOv = curM.currentOverMarkets.targetOver

    const overBet = await req(`/api/cricket/matches/${liveMatch.id}/micro-bet`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${bioLogin.data.token}` },
      body: { scope: 'over', targetOver: targetOv, pick: 'OVER_EVEN', stake: 40 },
    })
    assert.equal(overBet.status, 201)
    assert.equal(overBet.data.bet.status, 'PENDING')

    const overDone = await req(`/api/cricket/matches/${liveMatch.id}/over`, { method: 'POST' })
    assert.equal(overDone.status, 200)
    const settledOv = overDone.data.settledMicroBets.find((b) => b.id === overBet.data.bet.id)
    assert.ok(settledOv && ['WON', 'LOST', 'VOID'].includes(settledOv.status))

    // 1-tap Bet & Bowl
    const instantBall = await req(`/api/cricket/matches/${liveMatch.id}/micro-bet`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${bioLogin.data.token}` },
      body: { scope: 'ball', pick: 'DOT', stake: 25, autoBowl: true },
    })
    assert.equal(instantBall.status, 201)
    assert.ok(['WON', 'LOST'].includes(instantBall.data.bet.status))
  } finally {
    await srv.close()
  }
})

test('Cricket Per-Ball & Per-Over evaluators score exact deliveries & over brackets', () => {
  assert.equal(evaluateBallPick('DOT', { runs: 0, isWicket: false }), true)
  assert.equal(evaluateBallPick('DOT', { runs: 0, isWicket: true }), false)
  assert.equal(evaluateBallPick('BOUNDARY', { runs: 6, isWicket: false }), true)
  assert.equal(evaluateBallPick('WICKET', { runs: 0, isWicket: true }), true)
  assert.equal(evaluateBallPick('ODD', { runs: 1, isWicket: false }), true)
  assert.equal(evaluateBallPick('EVEN', { runs: 4, isWicket: false }), true)

  assert.equal(evaluateOverPick('OVER_LOW_6', { totalRuns: 6, wickets: 0, boundaries: 0 }), true)
  assert.equal(evaluateOverPick('OVER_MID_7_10', { totalRuns: 9, wickets: 1, boundaries: 1 }), true)
  assert.equal(evaluateOverPick('OVER_HIGH_11', { totalRuns: 14, wickets: 0, boundaries: 2 }), true)
  assert.equal(evaluateOverPick('OVER_LINE_YES_8', { totalRuns: 8, wickets: 0, boundaries: 1 }), true)
  assert.equal(evaluateOverPick('OVER_LINE_NO_8', { totalRuns: 7, wickets: 0, boundaries: 1 }), true)
  assert.equal(evaluateOverPick('OVER_WICKET_YES', { totalRuns: 5, wickets: 1, boundaries: 0 }), true)
})

test('Teenpatti 3-card evaluator ranks Trail > Pure Sequence > Sequence > Color > Pair > High Card', () => {
  const c = (rank, rankVal, suit) => ({ rank, rankVal, suit, dtVal: rankVal === 14 ? 1 : rankVal, symbol: suit, color: suit === 'H' ? 'red' : 'black' })
  const trail = evaluateTeenpattiHand([c('7', 7, 'S'), c('7', 7, 'H'), c('7', 7, 'D')])
  const pureSeq = evaluateTeenpattiHand([c('A', 14, 'S'), c('2', 2, 'S'), c('3', 3, 'S')])
  const seq = evaluateTeenpattiHand([c('Q', 12, 'S'), c('K', 13, 'H'), c('A', 14, 'D')])
  const color = evaluateTeenpattiHand([c('K', 13, 'H'), c('9', 9, 'H'), c('4', 4, 'H')])
  const pair = evaluateTeenpattiHand([c('J', 11, 'S'), c('J', 11, 'D'), c('5', 5, 'C')])
  const high = evaluateTeenpattiHand([c('A', 14, 'S'), c('9', 9, 'D'), c('2', 2, 'C')])

  assert.equal(trail.level, 6)
  assert.equal(pureSeq.level, 5)
  assert.equal(seq.level, 4)
  assert.equal(color.level, 3)
  assert.equal(pair.level, 2)
  assert.equal(high.level, 1)
  assert.equal(compareTeenpattiHands(trail, pureSeq), 1)
  assert.equal(compareTeenpattiHands(pureSeq, seq), 1)
  assert.equal(compareTeenpattiHands(color, pair), 1)

  const deterministicAndar = rollCardGameRound({
    gameType: 'andarbahar',
    pick: 'ANDAR',
    stake: 100,
    serverSeed: 'test-seed-123',
    clientSeed: 'cli',
    nonce: 1,
  })
  assert.ok(['ANDAR', 'BAHAR'].includes(deterministicAndar.winner))
  assert.ok(deterministicAndar.details.joker.rank.length >= 1)
})
