/**
 * Concise, scannable in-app rules & strategy guides for every game in Super Betti.
 * Strictly free-to-play Curiosity Coins (Ṁ) — zero real money.
 */

export const FIRST_USER_STEPS = [
  {
    id: 'welcome',
    badge: 'Step 1 of 4',
    title: 'Welcome to Super Betti',
    subtitle: 'Free-to-play sports & strategy arena',
    bullets: [
      'Every player starts with Ṁ2,500 Curiosity Coins (virtual play coins — no real money or KYC).',
      'Whenever you drop below Ṁ500, tap +Refill for a free +Ṁ1,000 boost.',
      'Missed rounds credit 8% back into your Coinback Vault — claim it anytime above Ṁ5.',
    ],
    tip: 'Small consistent stakes (2%–5% of your balance) let you play longer and learn odds properly.',
  },
  {
    id: 'cricket',
    badge: 'Step 2 of 4',
    title: 'Cricket Per-Ball, Per-Over & Odds',
    subtitle: 'Predict live deliveries & overs',
    bullets: [
      'Per-Ball: Predict the exact next delivery (Dot, 1 Run, 2–3, Four, Six, Wicket, Odd/Even). Choose Lock Ball or 1-tap Bet & Bowl.',
      'Per-Over: Pick run brackets (e.g. 0–6r), NO/YES line, Boundary, Wicket, or Odd/Even for This Over or Next Over.',
      'Match Odds & Bookmaker: Tap BACK (blue) if you think a team wins, or LAY (pink) against them, right from the inline slip.',
    ],
    tip: 'If a chase ends early before your locked ball/over is bowled, your stake is marked VOID and refunded 100%.',
  },
  {
    id: 'arcade',
    badge: 'Step 3 of 4',
    title: 'Spin, Aviator, Mines & Card Tables',
    subtitle: 'Provably-fair instant games',
    bullets: [
      'Spin & Win: Choose Low / Classic / High volatility, fine-tune stake with − / + / ½ / 2×, and set a Profit Lock on Auto 5x.',
      'Aviator: Place your bet during countdown and tap Cash Out before the plane flies away.',
      'Mines & Cards: Cash out safe gems early in Mines, or play 20-20 Teenpatti, Andar Bahar, Dragon Tiger, Lucky 7 & Heads/Tails.',
    ],
    tip: 'Tap the ? Guide button on any game screen anytime to check exact rules, payouts, and hand rankings.',
  },
  {
    id: 'social',
    badge: 'Step 4 of 4',
    title: 'Rooms, Accounts & Languages',
    subtitle: 'Play together on web & Android',
    bullets: [
      'Share your Player ID or join Admin-hosted rooms (SB-IPL1, SB-SPIN, SB-AV88) under Play Together.',
      'Switch between English, हिन्दी, தமிழ், తెలుగు, and ಕನ್ನಡ from the sidebar or mobile More menu.',
      'Protect your Account with a password or device Fingerprint/Passkey lock.',
    ],
    tip: 'You are all set — have fun practicing probability and game strategy!',
  },
]

export const GAME_GUIDES = [
  {
    id: 'cricket_ball',
    tabMatch: ['cricket', 'home'],
    icon: '🏏',
    name: 'Cricket Per-Ball & Per-Over',
    tagline: 'Lock live deliveries & over totals',
    howToPlay: [
      'Check the Live Over Clock strip (e.g. Next: 13.1 ov • 6 ball slots) on any LIVE match card.',
      'In Per-Ball, pick the next delivery outcome: Dot (0), 1 Run, 2–3 Runs, Four (4), Six (6), 4/6, Wicket, Odd, or Even.',
      'Tap Lock Ball to wait for the live ticker / +Ball button, or tap Bet & Bowl for instant delivery & settlement.',
      'In Per-Over, choose This Over (open while ≤ 3 balls bowled) or Next Over, then pick a Run Bracket, NO/YES line, Boundary, Wicket, or Odd/Even.',
    ],
    payouts: [
      ['Dot (0)', '2.40x'],
      ['1 Run', '2.55x'],
      ['2–3 Runs', '8.50x'],
      ['Four (4)', '6.80x'],
      ['Six (6)', '13.50x'],
      ['Boundary (4/6)', '4.30x'],
      ['Wicket (W)', '16.00x'],
      ['Odd / Even', '1.92x'],
    ],
    tip: 'High multipliers like Wicket (16x) or Six (13.5x) hit rarely — pair them with smaller stakes (Ṁ10–Ṁ25) and use Odd/Even or Line markets for steadier rounds.',
  },
  {
    id: 'cricket_odds',
    tabMatch: ['cricket', 'home'],
    icon: '📊',
    name: 'Match Odds & Bookmaker',
    tagline: 'Exchange BACK/LAY & Indian bhav rates',
    howToPlay: [
      'Open Match Odds to see decimal exchange odds (e.g. 1.85x) with BACK (blue) and LAY (pink) buttons.',
      'BACK supports a team to win. LAY predicts that team will NOT win.',
      'Open Bookmaker for Indian bhav/paisa integer rates (per Ṁ100 stake): LAGAI = Back, KHAI = Lay.',
      'Tap any cell to open the inline bet slip directly inside the card, pick a quick chip, and confirm.',
    ],
    payouts: [
      ['Decimal 2.00x', '50% implied chance'],
      ['Bhav 80 LAGAI', 'Win Ṁ80 on Ṁ100 stake'],
      ['Bhav 125', '2.25x decimal equivalent'],
      ['SUSPENDED', 'Odds paused during big event'],
    ],
    tip: 'In chases, compare CRR (Current Run Rate) vs RRR (Required Run Rate) before backing or laying.',
  },
  {
    id: 'sharemarket',
    tabMatch: ['sharemarket'],
    icon: '📈',
    name: 'Share Market & Mind',
    tagline: 'CPMM probability trading (YES / NO)',
    howToPlay: [
      'Every market asks a clear YES/NO question (e.g. NIFTY 50 above 25,000, MCX Gold, ISRO launch).',
      'Probability equals fair price — 60% YES costs more per share and pays Ṁ1 per share if YES resolves.',
      'Place a market order (or set a limit probability) inside the Bet Modal.',
      'You can sell shares early before resolution to lock in gains or limit losses.',
    ],
    payouts: [
      ['Buy YES at 50%', '≈ 2.00x if YES'],
      ['Buy YES at 25%', '≈ 4.00x if YES'],
      ['Buy NO at 70% YES', '≈ 3.33x if NO'],
      ['Sell Early', 'Exit at current CPMM price'],
    ],
    tip: 'Only bet when your own probability estimate disagrees with the current market chance.',
  },
  {
    id: 'spin',
    tabMatch: ['spin'],
    icon: '🎡',
    name: 'Spin & Win',
    tagline: '10-wedge studio wheel with 3 volatility modes',
    howToPlay: [
      'Pick Volatility Mode: Low (frequent small hits), Classic (balanced 8x peak), or High (rare 15x surge).',
      'Adjust your stake using − (−10), + (+10), ½ (half), 2× (double), or quick preset chips.',
      'Optional: Enter a Profit Lock target and tap Auto 5x to stop automatically once reached.',
      'Check the center wheel hub after each spin: teal (+Ṁ) is net profit, rose (−Ṁ) is net loss.',
    ],
    payouts: [
      ['Low Mode RTP', '~96% (frequent 1.1x–2.0x)'],
      ['Classic Mode', 'Up to 8x crown wedge'],
      ['High Mode', 'Up to 15x peak wedge'],
      ['Streak 3+ Wins', '+5% bonus on payout'],
      ['On Losses', '8% added to Coinback Vault'],
    ],
    tip: 'Remember: a 0.4x hit on a Ṁ50 stake returns Ṁ20, which is a net −Ṁ30 loss. Track your Session badge carefully!',
  },
  {
    id: 'aviator',
    tabMatch: ['aviator'],
    icon: '✈️',
    name: 'Aviator (Crash)',
    tagline: 'Cash out before the multiplier crashes',
    howToPlay: [
      'Place a bet (optional Auto Cashout target, e.g. 1.60x) during the takeoff countdown.',
      'Once the plane launches, the multiplier climbs exponentially from 1.00x upward.',
      'Tap Cash Out BEFORE it randomly flies away to lock in Stake × Multiplier.',
      'Use two bet slots to split strategy: Slot 1 safe (auto 1.50x) + Slot 2 runner (manual).',
    ],
    payouts: [
      ['P(crash ≥ 2.0x)', '≈ (1 − edge) / 2 (~48.5%)'],
      ['Instant 1.00x', '≈ 3% house edge rounds'],
      ['Missed Cashout', 'Stake lost (+8% Coinback)'],
    ],
    tip: 'Never chase a red streak of 1.0x–1.3x crashes — every flight uses an independent provably-fair crash point.',
  },
  {
    id: 'mines',
    tabMatch: ['mines'],
    icon: '💎',
    name: 'Mines & Mind Quiz',
    tagline: '25-tile risk grid & Brier calibration trainer',
    howToPlay: [
      'Set your stake and Mine count (more mines = steeper multiplier jump per gem).',
      'Tap tiles on the 5×5 grid to uncover safe gems (💎). Each gem increases your Cash Out multiplier.',
      'Tap Cash Out anytime to bank your payout — hitting a hidden mine busts the round (+8% Coinback).',
      'In Mind Quiz, assign honest % probabilities to trivia questions to earn up to +Ṁ60 for sharp Brier scores.',
    ],
    payouts: [
      ['Safe Probability', '(25 − Mines − Found) / (25 − Found)'],
      ['Cash Out', 'Bank current multiplier anytime'],
      ['Mind Quiz Reward', 'Higher for lower Brier error'],
    ],
    tip: 'With 3 mines, cashing out after 3–5 safe gems keeps hit rate high while building steady streaks.',
  },
  {
    id: 'teenpatti',
    tabMatch: ['cards'],
    icon: '🃏',
    name: '20-20 Teenpatti',
    tagline: 'Classic 3-card Player A vs Player B showdown',
    howToPlay: [
      'Each round shuffles a fresh 52-card deck and deals 3 cards to Player A and 3 cards to Player B.',
      'Pick Player A, Player B, Tie, or side-bet Pair+ A / Pair+ B (wins on Pair or higher regardless of opponent).',
      'Hand ranks from highest to lowest: Trail (Trio) > Pure Sequence > Sequence (Q-K-A highest, A-2-3 second) > Color > Pair > High Card.',
    ],
    payouts: [
      ['Player A / B', '1.94x'],
      ['Tie', '24.00x'],
      ['Pair+ Pair / Color', '2.00x / 3.50x'],
      ['Pair+ Seq / Pure Seq', '5.50x / 14.00x'],
      ['Pair+ Trail (Trio)', '30.00x'],
    ],
    tip: 'Player A and Player B have identical odds — avoid putting large stakes on Tie (24x) since ties are rare.',
  },
  {
    id: 'andarbahar',
    tabMatch: ['cards'],
    icon: '🎴',
    name: 'Andar Bahar',
    tagline: 'Match the center Joker card rank',
    howToPlay: [
      'A face-up Joker card is placed in the center.',
      'Cards are dealt alternately: first to Andar (inside), then Bahar (outside), until a card matches the Joker’s rank.',
      'You can also predict the Joker card’s value before drawing: A–6, Exact 7, or 8–K.',
    ],
    payouts: [
      ['Andar (deals 1st)', '1.88x (~51.5% win)'],
      ['Bahar (deals 2nd)', '1.98x (~48.5% win)'],
      ['Joker A–6 / 8–K', '2.05x'],
      ['Joker Exact 7', '11.00x'],
    ],
    tip: 'Andar pays slightly less than Bahar simply because Andar receives the very first card draw.',
  },
  {
    id: 'dragontiger',
    tabMatch: ['cards'],
    icon: '🐉',
    name: 'Dragon Tiger, Lucky 7 & Toss',
    tagline: 'Fast 1-card & coin-flip rounds',
    howToPlay: [
      'Dragon Tiger: 1 card each (Ace=1 low, King=13 high). Highest wins; on Tie, Dragon/Tiger bets refund 50% (0.5x push).',
      'Lucky 7: Single card draw — predict 7 Down (A–6), Exact 7, 7 Up (8–K), Red/Black, or Odd/Even.',
      'Heads & Tails: Simple 50/50 provably-fair coin flip.',
    ],
    payouts: [
      ['Dragon / Tiger', '1.94x (0.5x on Tie)'],
      ['Dragon Tiger Tie', '11.00x'],
      ['7 Down / 7 Up', '1.94x'],
      ['Exact 7', '11.00x'],
      ['Heads / Tails', '1.94x'],
    ],
    tip: 'Dragon Tiger’s 50% tie refund makes it slightly friendlier than straight coin flips for flat staking.',
  },
  {
    id: 'rooms',
    tabMatch: ['together'],
    icon: '👥',
    name: 'Play-Together Rooms',
    tagline: 'Share codes and play with friends',
    howToPlay: [
      'Copy your Player ID to share with friends, or enter a room code like SB-IPL1, SB-SPIN, or SB-AV88.',
      'Tap Enter Room to join the lobby and see all players inside.',
      'Choose your pick and stake, then watch everyone’s wins and plays appear live in the Room Activity Feed.',
      'Admins can create new rooms, change game types/entry stakes, and lock or close rooms.',
    ],
    payouts: [
      ['Cricket Room Challenge', '1.85x quick round'],
      ['Spin / Aviator / Mines', 'Live room multiplier'],
      ['Miss Protection', '8% Coinback added'],
    ],
    tip: 'Check if a room badge says OPEN before joining — LOCKED rooms pause new entries.',
  },
]

export function getGuideIdForTab(activeTab) {
  const found = GAME_GUIDES.find((g) => g.tabMatch.includes(activeTab))
  return found ? found.id : 'cricket_ball'
}
