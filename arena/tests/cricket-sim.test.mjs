import assert from 'node:assert/strict'
import test from 'node:test'
import { createDatabase, seedDatabase } from '../src/db.mjs'
import {
  advanceCricketBall,
  advanceCricketOver,
  listCricketMatches,
  placeCricketMicroBet,
} from '../src/cricket.mjs'

test('Full 20-over + 2nd innings chase stress simulation settles every Per-Ball & Per-Over bet cleanly', () => {
  const db = createDatabase(':memory:')
  seedDatabase(db)

  const matches = listCricketMatches(db)
  const live = matches.find((m) => m.id === 'ipl-rcb-kkr-live')
  assert.ok(live && live.innings === 1)

  const user = db.prepare("SELECT * FROM users WHERE id = 'player-you'").get()
  db.prepare('UPDATE users SET balance = 50000 WHERE id = ?').run(user.id)

  // Place a Per-Over bet on Over 10 (current over after 9.0 overs = Over 10)
  const ovBet = placeCricketMicroBet(db, {
    userId: 'player-you',
    matchId: live.id,
    scope: 'over',
    targetOver: 10,
    pick: 'OVER_ODD',
    stake: 100,
  })
  assert.equal(ovBet.bet.status, 'PENDING')

  // Simulate completing Over 10
  const overRes = advanceCricketOver(db, live.id)
  assert.ok(overRes && overRes.match.balls_a === 60)
  assert.equal(overRes.settledMicroBets.length, 1)
  assert.ok(['WON', 'LOST'].includes(overRes.settledMicroBets[0].status))

  // Place both a Ball bet and Next Over bet, then drive match all the way to FINISHED
  let totalPlaced = 1
  for (let step = 0; step < 300; step++) {
    const m = db.prepare('SELECT * FROM cricket_matches WHERE id = ?').get(live.id)
    if (m.status !== 'LIVE') break

    if (step % 5 === 0) {
      const picks = ['DOT', 'RUN_1', 'BOUNDARY', 'WICKET', 'ODD', 'EVEN']
      placeCricketMicroBet(db, {
        userId: 'player-you',
        matchId: live.id,
        scope: 'ball',
        pick: picks[step % picks.length],
        stake: 20,
      })
      totalPlaced += 1
    }
    if (step % 18 === 0) {
      const balls = m.innings === 1 ? m.balls_a : m.balls_b
      const curOv = Math.floor(balls / 6) + 1
      if ((balls % 6) <= 2 && curOv <= 20) {
        placeCricketMicroBet(db, {
          userId: 'player-you',
          matchId: live.id,
          scope: 'over',
          targetOver: curOv,
          pick: 'OVER_BOUNDARY_YES',
          stake: 30,
        })
        totalPlaced += 1
      }
    }
    advanceCricketBall(db, live.id)
  }

  const finalMatch = db.prepare('SELECT * FROM cricket_matches WHERE id = ?').get(live.id)
  assert.equal(finalMatch.status, 'FINISHED')

  const pendingLeft = db
    .prepare("SELECT COUNT(*) as cnt FROM cricket_micro_bets WHERE match_id = ? AND status = 'PENDING'")
    .get(live.id).cnt
  assert.equal(pendingLeft, 0, 'Zero PENDING micro-bets should remain after match completion')

  const settledRows = db
    .prepare('SELECT status, COUNT(*) as cnt FROM cricket_micro_bets WHERE match_id = ? GROUP BY status')
    .all(live.id)
  const totalRows = settledRows.reduce((s, r) => s + r.cnt, 0)
  assert.equal(totalRows, totalPlaced)
})

test('Static LocalBrowserEngine settles Per-Ball, Per-Over, and preserves CPMM probability curve', async () => {
  const mem = new Map()
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  }
  const origSetInterval = globalThis.setInterval
  globalThis.setInterval = () => 0
  try {
    const { getLocalEngine } = await import('../client/localEngine.js')
    const eng = getLocalEngine()

    // 1. CPMM sanity: buying YES moves NIFTY prob slightly up (NOT 0%)
    const mktRes = await eng.handle('/api/markets', { method: 'GET' }, 'player-you')
    const nifty = mktRes.markets.find((m) => m.id === 'mkt-nifty-25k')
    const beforeP = nifty.prob
    const betRes = await eng.handle(`/api/markets/${nifty.id}/bet`, { method: 'POST', body: { outcome: 'YES', amount: 50 } }, 'player-you')
    assert.ok(betRes.market.prob > beforeP && betRes.market.prob < 0.7, `Unexpected post-bet prob ${betRes.market.prob}`)

    // 2. Per-Ball lock -> forced SIX -> exact WON settlement
    const mRes = await eng.handle('/api/cricket/matches', { method: 'GET' }, 'player-you')
    const live = mRes.matches.find((m) => m.status === 'LIVE')
    const lockBall = await eng.handle(
      `/api/cricket/matches/${live.id}/micro-bet`,
      { method: 'POST', body: { scope: 'ball', pick: 'SIX', stake: 50, autoBowl: false } },
      'player-you'
    )
    assert.equal(lockBall.bet.status, 'PENDING')

    const bowled = await eng.handle(`/api/cricket/matches/${live.id}/ball`, { method: 'POST', body: { outcome: 'SIX' } }, 'player-you')
    assert.equal(bowled.settledMicroBets.length, 1)
    assert.equal(bowled.settledMicroBets[0].status, 'WON')
    assert.equal(bowled.settledMicroBets[0].payout, 675)

    // 3. Per-Over lock -> /over -> settles cleanly
    const targetOv = live.currentOverMarkets.targetOver
    const lockOv = await eng.handle(
      `/api/cricket/matches/${live.id}/micro-bet`,
      { method: 'POST', body: { scope: 'over', targetOver: targetOv, pick: 'OVER_ODD', stake: 40 } },
      'player-you'
    )
    assert.equal(lockOv.bet.status, 'PENDING')
    const ovDone = await eng.handle(`/api/cricket/matches/${live.id}/over`, { method: 'POST' }, 'player-you')
    assert.ok(ovDone.settledMicroBets.some((b) => b.id === lockOv.bet.id && ['WON', 'LOST', 'VOID'].includes(b.status)))
  } finally {
    globalThis.setInterval = origSetInterval
  }
})
