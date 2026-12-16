/**
 * Provably-Fair Card & Indian Table Games Engine (Free-to-Play Curiosity Coins)
 * Supports: 20-20 Teenpatti, Andar Bahar, Dragon Tiger, Lucky 7, Heads & Tails.
 * Isomorphic: works in Node (with HMAC-SHA256 `uniformFn`) and Browser fallback.
 */

const SUITS = [
  { code: 'S', symbol: '♠', color: 'black' },
  { code: 'H', symbol: '♥', color: 'red' },
  { code: 'D', symbol: '♦', color: 'red' },
  { code: 'C', symbol: '♣', color: 'black' },
]

const RANKS = [
  { label: 'A', val: 14, dtVal: 1 },
  { label: '2', val: 2, dtVal: 2 },
  { label: '3', val: 3, dtVal: 3 },
  { label: '4', val: 4, dtVal: 4 },
  { label: '5', val: 5, dtVal: 5 },
  { label: '6', val: 6, dtVal: 6 },
  { label: '7', val: 7, dtVal: 7 },
  { label: '8', val: 8, dtVal: 8 },
  { label: '9', val: 9, dtVal: 9 },
  { label: '10', val: 10, dtVal: 10 },
  { label: 'J', val: 11, dtVal: 11 },
  { label: 'Q', val: 12, dtVal: 12 },
  { label: 'K', val: 13, dtVal: 13 },
]

export const CARD_GAMES_CATALOG = {
  teenpatti: {
    id: 'teenpatti',
    name: '20-20 Teenpatti',
    picks: [
      { id: 'PLAYER_A', label: 'Player A', payout: 1.94 },
      { id: 'PLAYER_B', label: 'Player B', payout: 1.94 },
      { id: 'TIE', label: 'Tie', payout: 24 },
      { id: 'PAIR_PLUS_A', label: 'Pair+ A', payout: 2 },
      { id: 'PAIR_PLUS_B', label: 'Pair+ B', payout: 2 },
    ],
  },
  andarbahar: {
    id: 'andarbahar',
    name: 'Andar Bahar',
    picks: [
      { id: 'ANDAR', label: 'Andar', payout: 1.88 },
      { id: 'BAHAR', label: 'Bahar', payout: 1.98 },
      { id: 'JOKER_LOW', label: 'Joker A–6', payout: 2.05 },
      { id: 'JOKER_7', label: 'Joker 7', payout: 11 },
      { id: 'JOKER_HIGH', label: 'Joker 8–K', payout: 2.05 },
    ],
  },
  dragontiger: {
    id: 'dragontiger',
    name: 'Dragon Tiger',
    picks: [
      { id: 'DRAGON', label: 'Dragon', payout: 1.94 },
      { id: 'TIGER', label: 'Tiger', payout: 1.94 },
      { id: 'TIE', label: 'Tie', payout: 11 },
      { id: 'DRAGON_RED', label: 'Dragon Red', payout: 1.92 },
      { id: 'DRAGON_BLACK', label: 'Dragon Black', payout: 1.92 },
    ],
  },
  lucky7: {
    id: 'lucky7',
    name: 'Lucky 7',
    picks: [
      { id: 'LOW_7', label: '7 Down (A–6)', payout: 1.94 },
      { id: 'HIGH_7', label: '7 Up (8–K)', payout: 1.94 },
      { id: 'EXACT_7', label: 'Exact 7', payout: 11 },
      { id: 'RED', label: 'Red', payout: 1.94 },
      { id: 'BLACK', label: 'Black', payout: 1.94 },
      { id: 'ODD', label: 'Odd', payout: 1.94 },
      { id: 'EVEN', label: 'Even', payout: 1.94 },
    ],
  },
  coinflip: {
    id: 'coinflip',
    name: 'Heads & Tails',
    picks: [
      { id: 'HEADS', label: 'Heads', payout: 1.94 },
      { id: 'TAILS', label: 'Tails', payout: 1.94 },
    ],
  },
}

export function buildShuffledDeck(serverSeed, clientSeed, nonce, uniformFn = null) {
  const rng = uniformFn || (() => Math.random())
  const deck = []
  for (const s of SUITS) {
    for (const r of RANKS) {
      deck.push({
        rank: r.label,
        rankVal: r.val,
        dtVal: r.dtVal,
        suit: s.code,
        symbol: s.symbol,
        color: s.color,
        code: `${r.label}${s.symbol}`,
      })
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const u = rng(serverSeed, `${clientSeed}:card:${i}`, nonce)
    const j = Math.floor(u * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}

function getSequenceHigh(sortedVals) {
  const [a, b, c] = sortedVals // descending
  if (a === 14 && b === 3 && c === 2) return 13.5 // A-2-3 is 2nd highest Teenpatti sequence
  if (a - 1 === b && b - 1 === c) return a
  return 0
}

/**
 * Evaluates a 3-card Teenpatti hand (Trail > Pure Seq > Seq > Color > Pair > High Card).
 */
export function evaluateTeenpattiHand(cards3) {
  const vals = cards3.map((c) => c.rankVal).sort((a, b) => b - a)
  const isFlush = cards3[0].suit === cards3[1].suit && cards3[1].suit === cards3[2].suit
  const seqHigh = getSequenceHigh(vals)

  if (vals[0] === vals[1] && vals[1] === vals[2]) {
    return { level: 6, name: 'Trail (Trio)', kickers: [vals[0]] }
  }
  if (isFlush && seqHigh > 0) {
    return { level: 5, name: 'Pure Sequence', kickers: [seqHigh] }
  }
  if (seqHigh > 0) {
    return { level: 4, name: 'Sequence', kickers: [seqHigh] }
  }
  if (isFlush) {
    return { level: 3, name: 'Color', kickers: vals }
  }
  if (vals[0] === vals[1] || vals[1] === vals[2]) {
    const pairRank = vals[1]
    const odd = vals[0] === vals[1] ? vals[2] : vals[0]
    return { level: 2, name: 'Pair', kickers: [pairRank, odd] }
  }
  return { level: 1, name: 'High Card', kickers: vals }
}

export function compareTeenpattiHands(a, b) {
  if (a.level !== b.level) return a.level > b.level ? 1 : -1
  const len = Math.max(a.kickers.length, b.kickers.length)
  for (let i = 0; i < len; i++) {
    const va = a.kickers[i] ?? 0
    const vb = b.kickers[i] ?? 0
    if (va !== vb) return va > vb ? 1 : -1
  }
  return 0
}

const PAIR_PLUS_MULTS = { 6: 30, 5: 14, 4: 5.5, 3: 3.5, 2: 2, 1: 0 }

function playTeenpatti({ deck, pick, stake }) {
  const cardsA = deck.slice(0, 3)
  const cardsB = deck.slice(3, 6)
  const evalA = evaluateTeenpattiHand(cardsA)
  const evalB = evaluateTeenpattiHand(cardsB)
  const cmp = compareTeenpattiHands(evalA, evalB)
  const winner = cmp > 0 ? 'PLAYER_A' : cmp < 0 ? 'PLAYER_B' : 'TIE'

  let mult = 0
  if (pick === 'PAIR_PLUS_A') mult = PAIR_PLUS_MULTS[evalA.level]
  else if (pick === 'PAIR_PLUS_B') mult = PAIR_PLUS_MULTS[evalB.level]
  else if (pick === 'TIE') mult = winner === 'TIE' ? 24 : 0
  else if (pick === winner) mult = 1.94

  return {
    winner,
    multiplier: mult,
    payout: Math.round(stake * mult * 100) / 100,
    details: {
      playerA: { cards: cardsA, handName: evalA.name, level: evalA.level },
      playerB: { cards: cardsB, handName: evalB.name, level: evalB.level },
      winner,
    },
  }
}

function playAndarBahar({ deck, pick, stake }) {
  const joker = deck[0]
  const andarCards = []
  const baharCards = []
  let winner = 'ANDAR'

  for (let i = 1; i < deck.length; i++) {
    const card = deck[i]
    const side = i % 2 === 1 ? 'ANDAR' : 'BAHAR'
    if (side === 'ANDAR') andarCards.push(card)
    else baharCards.push(card)
    if (card.rank === joker.rank) {
      winner = side
      break
    }
  }

  let mult = 0
  if (pick === 'ANDAR' && winner === 'ANDAR') mult = 1.88
  else if (pick === 'BAHAR' && winner === 'BAHAR') mult = 1.98
  else if (pick === 'JOKER_LOW' && joker.dtVal <= 6) mult = 2.05
  else if (pick === 'JOKER_7' && joker.dtVal === 7) mult = 11
  else if (pick === 'JOKER_HIGH' && joker.dtVal >= 8) mult = 2.05

  return {
    winner,
    multiplier: mult,
    payout: Math.round(stake * mult * 100) / 100,
    details: {
      joker,
      andarCards,
      baharCards,
      totalDrawn: andarCards.length + baharCards.length,
      winner,
    },
  }
}

function playDragonTiger({ deck, pick, stake }) {
  const dragon = deck[0]
  const tiger = deck[1]
  const winner = dragon.dtVal > tiger.dtVal ? 'DRAGON' : tiger.dtVal > dragon.dtVal ? 'TIGER' : 'TIE'

  let mult = 0
  if (pick === 'TIE') mult = winner === 'TIE' ? 11 : 0
  else if (pick === 'DRAGON') mult = winner === 'DRAGON' ? 1.94 : winner === 'TIE' ? 0.5 : 0
  else if (pick === 'TIGER') mult = winner === 'TIGER' ? 1.94 : winner === 'TIE' ? 0.5 : 0
  else if (pick === 'DRAGON_RED') mult = dragon.color === 'red' ? 1.92 : 0
  else if (pick === 'DRAGON_BLACK') mult = dragon.color === 'black' ? 1.92 : 0

  return {
    winner,
    multiplier: mult,
    payout: Math.round(stake * mult * 100) / 100,
    details: { dragon, tiger, winner },
  }
}

function playLucky7({ deck, pick, stake }) {
  const card = deck[0]
  const zone = card.dtVal < 7 ? 'LOW_7' : card.dtVal > 7 ? 'HIGH_7' : 'EXACT_7'

  let mult = 0
  if (pick === zone) mult = zone === 'EXACT_7' ? 11 : 1.94
  else if (pick === 'RED' && card.color === 'red') mult = 1.94
  else if (pick === 'BLACK' && card.color === 'black') mult = 1.94
  else if (pick === 'ODD' && card.dtVal % 2 === 1) mult = 1.94
  else if (pick === 'EVEN' && card.dtVal % 2 === 0) mult = 1.94

  return {
    winner: zone,
    multiplier: mult,
    payout: Math.round(stake * mult * 100) / 100,
    details: { card, zone },
  }
}

function playCoinFlip({ serverSeed, clientSeed, nonce, pick, stake, uniformFn = null }) {
  const rng = uniformFn || (() => Math.random())
  const u = rng(serverSeed, `${clientSeed}:coin`, nonce)
  const winner = u < 0.5 ? 'HEADS' : 'TAILS'
  const mult = pick === winner ? 1.94 : 0
  return {
    winner,
    multiplier: mult,
    payout: Math.round(stake * mult * 100) / 100,
    details: { flip: winner, u: Math.round(u * 10000) / 10000 },
  }
}

const CARD_ENGINES = {
  teenpatti: playTeenpatti,
  andarbahar: playAndarBahar,
  dragontiger: playDragonTiger,
  lucky7: playLucky7,
  coinflip: playCoinFlip,
}

export function rollCardGameRound({
  gameType,
  pick,
  stake,
  serverSeed,
  clientSeed = 'card-seed',
  nonce = 1,
  uniformFn = null,
}) {
  const catalog = CARD_GAMES_CATALOG[gameType]
  if (!catalog) {
    throw new Error(`Unknown card game type: ${gameType}`)
  }
  const validPick = catalog.picks.find((p) => p.id === pick)
  if (!validPick) {
    throw new Error(`Invalid pick '${pick}' for ${catalog.name}`)
  }

  const deck = gameType === 'coinflip' ? [] : buildShuffledDeck(serverSeed, clientSeed, nonce, uniformFn)
  const engine = CARD_ENGINES[gameType]
  const outcome = engine({ deck, serverSeed, clientSeed, nonce, pick, stake, uniformFn })

  return {
    gameType,
    pick,
    pickLabel: validPick.label,
    stake,
    ...outcome,
  }
}
