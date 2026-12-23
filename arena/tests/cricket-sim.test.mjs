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
