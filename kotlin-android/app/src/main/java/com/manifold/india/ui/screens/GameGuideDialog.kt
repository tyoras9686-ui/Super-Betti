package com.manifold.india.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Lightbulb
import androidx.compose.material.icons.filled.PlayCircleOutline
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.manifold.india.ui.theme.ManifoldTealYes

data class GuideEntry(
    val id: String,
    val shortTitle: String,
    val title: String,
    val tagline: String,
    val steps: List<String>,
    val payouts: List<Pair<String, String>>,
    val tip: String,
)

data class TutorialStep(
    val badge: String,
    val title: String,
    val subtitle: String,
    val bullets: List<String>,
    val tip: String,
)

val FIRST_USER_TUTORIAL_STEPS = listOf(
    TutorialStep(
        badge = "Step 1 of 4",
        title = "Welcome to Super Betti",
        subtitle = "Free-to-play sports & strategy arena",
        bullets = listOf(
            "Start with Ṁ2,500 Curiosity Coins (virtual play coins — no real money or KYC).",
            "Drop below Ṁ500? Tap +Refill in the top bar for a free +Ṁ1,000 boost.",
            "Missed rounds credit 8% back into your Coinback Vault — claim anytime in Account.",
        ),
        tip = "Consistent small stakes (2%–5% of your balance) help you learn odds safely.",
    ),
    TutorialStep(
        badge = "Step 2 of 4",
        title = "Cricket Per-Ball & Per-Over",
        subtitle = "Predict live deliveries & overs",
        bullets = listOf(
            "Per-Ball: Pick Dot, 1 Run, 2–3, Four, Six, Wicket, or Odd/Even. Tap Lock Ball or 1-tap Bet & Bowl.",
            "Per-Over: Predict run brackets, NO/YES line, Boundary, Wicket, or Odd/Even for This Over or Next Over.",
            "If a chase ends early before your locked ball/over is bowled, your stake is marked VOID and refunded 100%.",
        ),
        tip = "Pair rare high multipliers (Wicket 16x, Six 13.5x) with smaller stakes.",
    ),
    TutorialStep(
        badge = "Step 3 of 4",
        title = "Spin, Aviator, Mines & Cards",
        subtitle = "Instant probability games",
        bullets = listOf(
            "Spin & Win: 3 volatility modes (Low/Classic/High) with − / + stake controls and profit/loss hub.",
            "Aviator: Bet before takeoff and Cash Out before the plane flies away.",
            "Mines & Cards: Cash out safe gems early, or play 20-20 Teenpatti, Andar Bahar, Dragon Tiger, Lucky 7 & Toss.",
        ),
        tip = "Tap the ? button in the top bar anytime to open the guide for the active game.",
    ),
    TutorialStep(
        badge = "Step 4 of 4",
        title = "Rooms, Languages & Security",
        subtitle = "Play together with friends",
        bullets = listOf(
            "Join Admin-hosted rooms (SB-IPL1, SB-SPIN, SB-AV88) from the Rooms tab.",
            "Switch English, हिन्दी, தமிழ், తెలుగు, or ಕನ್ನಡ in Account.",
            "Enable Password or Fingerprint lock under Account to protect your ID.",
        ),
        tip = "You are all set — enjoy practicing strategy and probability!",
    ),
)

val ALL_GAME_GUIDES = listOf(
    GuideEntry(
        id = "cricket_ball",
        shortTitle = "Cricket Ball/Over",
        title = "Cricket Per-Ball & Per-Over",
        tagline = "Lock live deliveries & over totals",
        steps = listOf(
            "Check the Live Over Clock strip on any LIVE match card.",
            "In Per-Ball, pick Dot, 1 Run, 2–3, Four, Six, 4/6, Wicket, Odd, or Even.",
            "Tap Lock Ball to wait for the next delivery, or Bet & Bowl for instant settlement.",
            "In Per-Over, pick This Over (≤ 3 balls bowled) or Next Over, then choose a run bracket, line, or event.",
        ),
        payouts = listOf(
            "Dot (0)" to "2.40x",
            "1 Run" to "2.55x",
            "2–3 Runs" to "8.50x",
            "Four (4)" to "6.80x",
            "Six (6)" to "13.50x",
            "Wicket (W)" to "16.00x",
            "Odd / Even" to "1.92x",
        ),
        tip = "Match chases that finish early automatically VOID and refund pending locked slips 100%.",
    ),
    GuideEntry(
        id = "cricket_odds",
        shortTitle = "Match Odds",
        title = "Match Odds & Bookmaker",
        tagline = "Exchange BACK/LAY & Indian bhav",
        steps = listOf(
            "Match Odds shows decimal odds with BACK (support team) and LAY (against team).",
            "Bookmaker uses Indian bhav rates per Ṁ100 stake: LAGAI = Back, KHAI = Lay.",
            "Tap any market button to place your stake right away.",
        ),
        payouts = listOf(
            "Decimal 2.00x" to "50% implied",
            "Bhav 80 LAGAI" to "+Ṁ80 on Ṁ100",
            "Bhav 125" to "2.25x equiv",
        ),
        tip = "Compare CRR vs RRR in the 2nd innings before backing or laying a chasing side.",
    ),
    GuideEntry(
        id = "spin",
        shortTitle = "Spin & Win",
        title = "Spin & Win",
        tagline = "10-wedge wheel with 3 volatility modes",
        steps = listOf(
            "Select volatility mode: Low (steady hits), Classic (up to 8x), or High (up to 15x).",
            "Adjust your stake using − (−10), + (+10), or quick chips.",
            "Read the net profit/loss badge: teal (+Ṁ) is profit, rose (−Ṁ) is loss.",
        ),
        payouts = listOf(
            "Low Mode RTP" to "~96%",
            "Classic Peak" to "8.00x",
            "High Peak" to "15.00x",
            "Streak 3+ Wins" to "+5% bonus",
            "Loss Coinback" to "8% vaulted",
        ),
        tip = "A 0.4x wedge on a Ṁ50 stake returns Ṁ20, which is a net −Ṁ30 loss.",
    ),
    GuideEntry(
        id = "aviator",
        shortTitle = "Aviator",
        title = "Aviator (Crash)",
        tagline = "Cash out before the plane flies away",
        steps = listOf(
            "Place a bet (optional Auto Cashout target) during countdown.",
            "Once flying, the multiplier climbs from 1.00x upward.",
            "Tap Cash Out before the crash to win Stake × Multiplier.",
        ),
        payouts = listOf(
            "P(≥ 2.0x)" to "~48.5%",
            "Instant 1.00x" to "~3% edge",
            "Missed Round" to "+8% Coinback",
        ),
        tip = "Every round uses an independent crash point — avoid chasing past red streaks.",
    ),
    GuideEntry(
        id = "mines",
        shortTitle = "Mines",
        title = "Mines (5×5 Grid)",
        tagline = "Uncover safe gems & cash out anytime",
        steps = listOf(
            "Choose your stake and number of hidden mines (more mines = higher jumps).",
            "Tap tiles to reveal safe gems and raise your multiplier.",
            "Tap Cash Out anytime before hitting a mine.",
        ),
        payouts = listOf(
            "Safe Chance" to "(25−Mines−Found)/(25−Found)",
            "Mine Hit" to "Round lost + 8% Coinback",
        ),
        tip = "With 3 mines, cashing out after 3–5 safe gems balances hit rate and multiplier growth.",
    ),
    GuideEntry(
        id = "teenpatti",
        shortTitle = "Teenpatti",
        title = "20-20 Teenpatti",
        tagline = "3-card Player A vs Player B",
        steps = listOf(
            "Fresh 52-card shuffle deals 3 cards each to Player A and Player B.",
            "Rank order: Trail (Trio) > Pure Seq > Seq > Color > Pair > High Card.",
            "Side-bet Pair+ wins on Pair or better regardless of the winner.",
        ),
        payouts = listOf(
            "Player A / B" to "1.94x",
            "Tie" to "24.00x",
            "Pair+ Pair / Color" to "2.0x / 3.5x",
            "Pair+ Seq / Pure" to "5.5x / 14.0x",
            "Pair+ Trail" to "30.00x",
        ),
        tip = "Player A and B have identical odds — keep Tie bets small since ties are rare.",
    ),
    GuideEntry(
        id = "andarbahar",
        shortTitle = "Andar Bahar",
        title = "Andar Bahar",
        tagline = "Match the center Joker card rank",
        steps = listOf(
            "A center Joker card is dealt face up.",
            "Cards deal alternately: Andar (first), then Bahar, until matching the Joker's rank.",
            "Optional Joker side bets: A–6, Exact 7, or 8–K.",
        ),
        payouts = listOf(
            "Andar (1st)" to "1.88x",
            "Bahar (2nd)" to "1.98x",
            "Joker A–6 / 8–K" to "2.05x",
            "Joker Exact 7" to "11.00x",
        ),
        tip = "Andar pays slightly less because it always receives the first card draw.",
    ),
    GuideEntry(
        id = "dragontiger",
        shortTitle = "Dragon/7/Toss",
        title = "Dragon Tiger, Lucky 7 & Toss",
        tagline = "Fast 1-card & coin-flip tables",
        steps = listOf(
            "Dragon Tiger: 1 card each (A=1 low, K=13 high). On Tie, Dragon/Tiger refund 50%.",
            "Lucky 7: Predict 7 Down (A–6), Exact 7, 7 Up (8–K), Red/Black, or Odd/Even.",
            "Heads & Tails: Simple 50/50 coin flip.",
        ),
        payouts = listOf(
            "Dragon / Tiger" to "1.94x (0.5x Tie)",
            "Dragon Tiger Tie" to "11.00x",
            "7 Down / 7 Up" to "1.94x",
            "Exact 7" to "11.00x",
            "Heads / Tails" to "1.94x",
        ),
        tip = "Dragon Tiger's 50% tie push makes it slightly friendlier than flat coin flips.",
    ),
    GuideEntry(
        id = "rooms",
        shortTitle = "Rooms",
        title = "Play-Together Rooms",
        tagline = "Play live with friends using room codes",
        steps = listOf(
            "Enter an Admin-hosted room code (e.g. SB-IPL1, SB-SPIN, SB-AV88) and tap Join.",
            "Pick your move and stake inside the room lobby.",
            "Watch everyone's plays appear in the live Room Feed.",
        ),
        payouts = listOf(
            "Cricket Challenge" to "1.85x",
            "Spin / Aviator / Mines" to "Live multiplier",
            "Miss Protection" to "8% Coinback",
        ),
        tip = "Check that a room badge says OPEN — LOCKED rooms pause new entries.",
    ),
    GuideEntry(
        id = "sharemarket",
        shortTitle = "Share Market",
        title = "Share Market & Mind",
        tagline = "CPMM probability trading (YES / NO)",
        steps = listOf(
            "Every question trades between 1% and 99% probability.",
            "Buying YES at 60% pays Ṁ1 per share if YES wins.",
            "Only stake when your estimate beats the current market chance.",
        ),
        payouts = listOf(
            "YES at 50%" to "≈ 2.00x",
            "YES at 25%" to "≈ 4.00x",
            "NO at 70% YES" to "≈ 3.33x",
        ),
        tip = "Think in probabilities — if a team has a 65% chance, 2.00x odds offer positive value.",
    ),
)

@Composable
fun GameGuideDialog(
    initialGuideId: String = "cricket_ball",
    onDismiss: () -> Unit,
    onReplayTutorial: () -> Unit,
) {
    var selectedId by remember(initialGuideId) { mutableStateOf(initialGuideId) }
    val guide = ALL_GAME_GUIDES.find { it.id == selectedId } ?: ALL_GAME_GUIDES.first()

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth(0.94f)
                .fillMaxHeight(0.84f),
            shape = RoundedCornerShape(20.dp),
            color = MaterialTheme.colorScheme.surface,
            tonalElevation = 6.dp,
        ) {
            Column(modifier = Modifier.fillMaxSize()) {
                // Header
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Game Guides & Rules", fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                        Text(
                            "Quick rules, odds & tips for every game",
                            fontSize = 11.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        TextButton(onClick = {
                            onDismiss()
                            onReplayTutorial()
                        }) {
                            Icon(Icons.Default.PlayCircleOutline, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Tutorial", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                        IconButton(onClick = onDismiss) {
                            Icon(Icons.Default.Close, contentDescription = "Close")
                        }
                    }
                }

                HorizontalDivider()

                // Horizontal Picker
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState())
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    ALL_GAME_GUIDES.forEach { g ->
                        FilterChip(
                            selected = g.id == guide.id,
                            onClick = { selectedId = g.id },
                            label = { Text(g.shortTitle, fontSize = 11.sp, maxLines = 1) },
                        )
                    }
                }

                // Body
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 16.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Column {
                        Text(guide.title, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
                        Text(
                            guide.tagline,
                            fontSize = 12.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }

                    Text("HOW TO PLAY", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    guide.steps.forEachIndexed { idx, step ->
                        Surface(
                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                modifier = Modifier.padding(10.dp),
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalAlignment = Alignment.Top,
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(20.dp)
                                        .clip(CircleShape)
                                        .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.16f)),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Text(
                                        "${idx + 1}",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.primary,
                                    )
                                }
                                Text(step, fontSize = 13.sp, modifier = Modifier.weight(1f))
                            }
                        }
                    }

                    Text("KEY ODDS & MULTIPLIERS", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    guide.payouts.forEach { (label, valText) ->
                        Surface(
                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.35f),
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text(label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                Text(
                                    valText,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    fontFamily = FontFamily.Monospace,
                                    color = ManifoldTealYes,
                                )
                            }
                        }
                    }

                    Surface(
                        color = Color(0xFFF59E0B).copy(alpha = 0.14f),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.Top,
                        ) {
                            Icon(
                                Icons.Default.Lightbulb,
                                contentDescription = null,
                                tint = Color(0xFFD97706),
                                modifier = Modifier.size(18.dp),
                            )
                            Text("Pro Tip: ${guide.tip}", fontSize = 12.sp)
                        }
                    }

                    Text(
                        "Super Betti uses free-to-play Curiosity Coins (Ṁ) only — zero real money.",
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(8.dp))
                }
            }
        }
    }
}

@Composable
fun FirstUserTutorialDialog(
    onFinish: () -> Unit,
    onBrowseGuides: () -> Unit,
) {
    var stepIdx by remember { mutableStateOf(0) }
    val step = FIRST_USER_TUTORIAL_STEPS[stepIdx]
    val isFirst = stepIdx == 0
    val isLast = stepIdx == FIRST_USER_TUTORIAL_STEPS.lastIndex

    Dialog(
        onDismissRequest = onFinish,
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        Surface(
            modifier = Modifier.fillMaxWidth(0.92f),
            shape = RoundedCornerShape(20.dp),
            color = MaterialTheme.colorScheme.surface,
            tonalElevation = 8.dp,
        ) {
            Column(
                modifier = Modifier.padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Surface(
                        color = MaterialTheme.colorScheme.primary.copy(alpha = 0.14f),
                        shape = RoundedCornerShape(999.dp),
                    ) {
                        Text(
                            step.badge,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                        )
                    }
                    TextButton(onClick = onFinish) {
                        Text("Skip", fontSize = 12.sp)
                    }
                }

                // Step progress bars
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    FIRST_USER_TUTORIAL_STEPS.indices.forEach { i ->
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .height(5.dp)
                                .clip(RoundedCornerShape(999.dp))
                                .background(
                                    if (i <= stepIdx) MaterialTheme.colorScheme.primary
                                    else MaterialTheme.colorScheme.surfaceVariant
                                )
                        )
                    }
                }

                Column {
                    Text(step.title, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
                    Text(
                        step.subtitle,
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }

                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    step.bullets.forEach { b ->
                        Surface(
                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(
                                "• $b",
                                fontSize = 13.sp,
                                modifier = Modifier.padding(10.dp),
                            )
                        }
                    }
                }

                Surface(
                    color = Color(0xFFF59E0B).copy(alpha = 0.14f),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(10.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.Top,
                    ) {
                        Icon(
                            Icons.Default.Lightbulb,
                            contentDescription = null,
                            tint = Color(0xFFD97706),
                            modifier = Modifier.size(16.dp),
                        )
                        Text(step.tip, fontSize = 12.sp)
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (isFirst) {
                        TextButton(onClick = {
                            onFinish()
                            onBrowseGuides()
                        }) {
                            Text("All Guides", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    } else {
                        OutlinedButton(onClick = { stepIdx = (stepIdx - 1).coerceAtLeast(0) }) {
                            Text("Back", fontSize = 12.sp)
                        }
                    }

                    if (isLast) {
                        Button(
                            onClick = onFinish,
                            colors = ButtonDefaults.buttonColors(containerColor = ManifoldTealYes),
                        ) {
                            Text("Start Playing", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                    } else {
                        Button(onClick = { stepIdx = (stepIdx + 1).coerceAtMost(FIRST_USER_TUTORIAL_STEPS.lastIndex) }) {
                            Text("Next", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                    }
                }
            }
        }
    }
}
