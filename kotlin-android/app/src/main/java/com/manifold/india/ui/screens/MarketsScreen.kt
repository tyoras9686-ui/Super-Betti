package com.manifold.india.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.manifold.india.data.CricketMatch
import com.manifold.india.data.CricketMicroBet
import com.manifold.india.data.MarketItem
import com.manifold.india.ui.theme.ManifoldCoralNo
import com.manifold.india.ui.theme.ManifoldTealYes
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

@Composable
fun MarketsScreen(
    matches: List<CricketMatch>,
    markets: List<MarketItem>,
    microBets: List<CricketMicroBet> = emptyList(),
    cricketOnly: Boolean,
    onSimBall: (String, String?) -> Unit,
    onSimOver: (String) -> Unit = {},
    onBet: (MarketItem, String, Double) -> Unit,
    onPlaceMicroBet: suspend (matchId: String, scope: String, targetOver: Int?, pick: String, stake: Double, autoBowl: Boolean) -> Unit = { _, _, _, _, _, _ -> },
) {
    var betDialogTarget by remember { mutableStateOf<Pair<MarketItem, String>?>(null) }
    var stakeInput by remember { mutableStateOf("50") }

    val filteredMarkets = if (cricketOnly) markets.filter { it.category == "cricket" } else markets
    val matchMarkets = markets
        .filter { it.matchId != null }
        .sortedBy { if (it.slug.contains("winner")) 1 else 0 }
        .associateBy { it.matchId }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        items(matches, key = { it.id }) { match ->
            val linked = matchMarkets[match.id]
            MatchCard(
                match = match,
                probA = linked?.prob ?: match.fairWinProbA,
                linked = linked,
                microBets = microBets.filter { it.matchId == match.id },
                onSimBall = onSimBall,
                onSimOver = onSimOver,
                onInlineExchangeBet = { outcome, amt ->
                    if (linked != null && !linked.isResolved) {
                        onBet(linked, outcome, amt)
                    }
                },
                onMicroPlay = { scopeType, tOver, pick, amt, autoBowl ->
                    onPlaceMicroBet(match.id, scopeType, tOver, pick, amt, autoBowl)
                },
                onClickTeam = { outcome ->
                    if (linked != null && !linked.isResolved) {
                        betDialogTarget = linked to outcome
                    }
                }
            )
        }

        items(filteredMarkets, key = { it.id }) { mkt ->
            FeedMarketCard(
                market = mkt,
                onBetClick = { outcome -> betDialogTarget = mkt to outcome }
            )
        }
    }

    betDialogTarget?.let { (market, initialOutcome) ->
        var selectedOutcome by remember(market.id, initialOutcome) { mutableStateOf(initialOutcome) }
        AlertDialog(
            onDismissRequest = { betDialogTarget = null },
            title = { Text(market.question, fontSize = 16.sp, fontWeight = FontWeight.SemiBold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = { selectedOutcome = "YES" },
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (selectedOutcome == "YES") ManifoldTealYes else Color.Gray.copy(alpha = 0.25f)
                            )
                        ) {
                            Text("YES ${(market.prob * 100).roundToInt()}%")
                        }
                        Button(
                            onClick = { selectedOutcome = "NO" },
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (selectedOutcome == "NO") ManifoldCoralNo else Color.Gray.copy(alpha = 0.25f)
                            )
                        ) {
                            Text("NO ${100 - (market.prob * 100).roundToInt()}%")
                        }
                    }
                    OutlinedTextField(
                        value = stakeInput,
                        onValueChange = { stakeInput = it },
                        label = { Text("Stake (Ṁ)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(25, 50, 100, 500).forEach { amt ->
                            FilledTonalButton(
                                onClick = { stakeInput = amt.toString() },
                                modifier = Modifier.weight(1f),
                                contentPadding = PaddingValues(0.dp)
                            ) { Text("Ṁ$amt", fontSize = 11.sp) }
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val amt = stakeInput.toDoubleOrNull() ?: 50.0
                        onBet(market, selectedOutcome, amt)
                        betDialogTarget = null
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (selectedOutcome == "YES") ManifoldTealYes else ManifoldCoralNo
                    )
                ) {
                    Text("Bet $selectedOutcome")
                }
            },
            dismissButton = {
                TextButton(onClick = { betDialogTarget = null }) { Text("Cancel") }
            }
        )
    }
}

@Composable
private fun MatchCard(
    match: CricketMatch,
    probA: Double,
    linked: MarketItem?,
    microBets: List<CricketMicroBet>,
    onSimBall: (String, String?) -> Unit,
    onSimOver: (String) -> Unit,
    onInlineExchangeBet: (String, Double) -> Unit,
    onMicroPlay: suspend (String, Int?, String, Double, Boolean) -> Unit,
    onClickTeam: (String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var bookTab by remember { mutableStateOf("perball") } // perball | perover | matchodds | bookmaker
    var overTargetNext by remember { mutableStateOf(false) }
    var slipLabel by remember { mutableStateOf<String?>(null) }
    var slipKind by remember { mutableStateOf("exchange") } // exchange | ball | over
    var slipOutcome by remember { mutableStateOf("YES") }
    var slipTargetOver by remember { mutableStateOf<Int?>(null) }
    var slipPick by remember { mutableStateOf("DOT") }
    var slipStake by remember { mutableStateOf(50) }
    var busy by remember { mutableStateOf(false) }

    val isLive = match.status == "LIVE"
    val pctA = (probA * 100).roundToInt()
    val pctB = 100 - pctA
    val decA = (1.0 / probA.coerceIn(0.05, 0.95))
    val decB = (1.0 / (1.0 - probA).coerceIn(0.05, 0.95))
    val bhavBackA = ((decA - 1.0) * 100).roundToInt().coerceAtLeast(3)
    val bhavLayA = (bhavBackA + 3)
    val bhavBackB = ((decB - 1.0) * 100).roundToInt().coerceAtLeast(3)
    val bhavLayB = (bhavBackB + 3)

    val canCurOver = isLive && match.ballsInOver <= 3
    val targetOverNum = if (!canCurOver || overTargetNext) (match.currentOver + 1).coerceAtMost(20) else match.currentOver
    val ballsRem = if (targetOverNum == match.currentOver) 6 - match.ballsInOver else 6
    val runsSoFar = if (targetOverNum == match.currentOver) match.currentOverRuns else 0
    val parLine = (runsSoFar + (ballsRem * 1.4).roundToInt()).coerceAtLeast(runsSoFar + 2)
    val lowMax = (parLine - 2).coerceAtLeast(runsSoFar + 1)

    Card(
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.2f)),
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("${match.league} • ${match.venue}", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f))
                if (match.crr > 0.0) {
                    Text("CRR ${match.crr}${match.rrr?.let { " • RRR $it" } ?: ""}", fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                }
                if (isLive) {
                    Text(" ● LIVE", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFFEF4444))
                }
            }

            // Scoreboard Summary
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f), RoundedCornerShape(8.dp))
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text(match.teamAShort, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    Text("${match.scoreA}/${match.wicketsA} (${match.ballsA / 6}.${match.ballsA % 6})", fontSize = 11.sp)
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text(match.teamBShort, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    Text("${match.scoreB}/${match.wicketsB} (${match.ballsB / 6}.${match.ballsB % 6})", fontSize = 11.sp)
                }
            }

            // Live Over Clock & 6 Ball Slots
            if (isLive) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        "Next: ${match.nextBallLabel} ov • Ov ${match.currentOver} (${match.currentOverRuns}r)",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                        for (idx in 0 until 6) {
                            val tag = match.overBalls.getOrNull(idx)
                            val bg = when (tag) {
                                null -> MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f)
                                "6" -> Color(0xFFF59E0B)
                                "4" -> ManifoldTealYes
                                "W" -> ManifoldCoralNo
                                else -> MaterialTheme.colorScheme.primary.copy(alpha = 0.25f)
                            }
                            Text(
                                text = tag ?: "${idx + 1}",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (tag == "4" || tag == "W" || tag == "6") Color.White else MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.background(bg, RoundedCornerShape(99.dp)).padding(horizontal = 6.dp, vertical = 2.dp)
                            )
                        }
                    }
                }
            }

            // 4 Sub-Tabs: Per-Ball | Per-Over | Match Odds | Bookmaker
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                listOf(
                    "perball" to "Per-Ball",
                    "perover" to "Per-Over",
                    "matchodds" to "Odds",
                    "bookmaker" to "Bhav"
                ).forEach { (id, lbl) ->
                    val active = bookTab == id
                    Surface(
                        modifier = Modifier.weight(1f).clickable {
                            bookTab = id
                            slipLabel = null
                        },
                        shape = RoundedCornerShape(8.dp),
                        color = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f)
                    ) {
                        Box(modifier = Modifier.padding(vertical = 6.dp), contentAlignment = Alignment.Center) {
                            Text(
                                text = lbl,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (active) Color.White else MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                }
            }

            when (bookTab) {
                "perball" -> {
                    val ballChoices = listOf(
                        Triple("DOT", "Dot 0", "2.4x"),
                        Triple("RUN_1", "1 Run", "2.55x"),
                        Triple("RUN_2_3", "2-3", "8.5x"),
                        Triple("FOUR", "Four 4", "6.8x"),
                        Triple("SIX", "Six 6", "13.5x"),
                        Triple("BOUNDARY", "4/6", "4.3x"),
                        Triple("WICKET", "Wkt", "16x"),
                        Triple("ODD", "Odd", "1.92x"),
                        Triple("EVEN", "Even", "1.92x"),
                    )
                    ballChoices.chunked(3).forEach { rowItems ->
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            rowItems.forEach { (pk, lbl, odds) ->
                                FilledTonalButton(
                                    enabled = isLive,
                                    onClick = {
                                        slipKind = "ball"
                                        slipPick = pk
                                        slipTargetOver = null
                                        slipLabel = "Ball ${match.nextBallLabel}: $lbl ($odds)"
                                    },
                                    modifier = Modifier.weight(1f),
                                    contentPadding = PaddingValues(vertical = 4.dp, horizontal = 2.dp)
                                ) {
                                    Text("$lbl\n$odds", fontSize = 10.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
                "perover" -> {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            if (canCurOver) {
                                FilterChip(selected = !overTargetNext, onClick = { overTargetNext = false }, label = { Text("Ov #${match.currentOver}", fontSize = 11.sp) })
                            }
                            FilterChip(selected = overTargetNext || !canCurOver, onClick = { overTargetNext = true }, label = { Text("Next Ov #${(match.currentOver + 1).coerceAtMost(20)}", fontSize = 11.sp) })
                        }
                        Text("$ballsRem balls left", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    val overChoices = listOf(
                        Triple("OVER_LOW_$lowMax", "0–${lowMax}r", "2.35x"),
                        Triple("OVER_MID_${lowMax + 1}_${parLine + 2}", "${lowMax + 1}–${parLine + 2}r", "2.65x"),
                        Triple("OVER_HIGH_${parLine + 3}", "${parLine + 3}+r", "2.75x"),
                        Triple("OVER_LINE_NO_$parLine", "NO <$parLine", "1.92x"),
                        Triple("OVER_LINE_YES_$parLine", "YES ≥$parLine", "1.94x"),
                        Triple("OVER_BOUNDARY_YES", "4/6 YES", "1.45x"),
                        Triple("OVER_WICKET_YES", "Wkt YES", "3.4x"),
                        Triple("OVER_ODD", "Odd Tot", "1.92x"),
                        Triple("OVER_EVEN", "Even Tot", "1.92x"),
                    )
                    overChoices.chunked(3).forEach { rowItems ->
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            rowItems.forEach { (pk, lbl, odds) ->
                                FilledTonalButton(
                                    enabled = isLive,
                                    onClick = {
                                        slipKind = "over"
                                        slipPick = pk
                                        slipTargetOver = targetOverNum
                                        slipLabel = "Ov #$targetOverNum: $lbl ($odds)"
                                    },
                                    modifier = Modifier.weight(1f),
                                    contentPadding = PaddingValues(vertical = 4.dp, horizontal = 2.dp)
                                ) {
                                    Text("$lbl\n$odds", fontSize = 10.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
                "matchodds" -> {
                    ExchangeRunnerRow(
                        name = "${match.teamAShort} ${match.scoreA}/${match.wicketsA}",
                        pct = pctA,
                        backOdds = linked?.backYes ?: decA,
                        layOdds = linked?.layYes ?: (decA + 0.04),
                        barColor = Color(0xFF1A7A9A),
                        onBack = {
                            slipKind = "exchange"; slipOutcome = "YES"; slipLabel = "BACK ${match.teamAShort} @ ${"%.2f".format(linked?.backYes ?: decA)}x"
                        },
                        onLay = {
                            slipKind = "exchange"; slipOutcome = "NO"; slipLabel = "LAY ${match.teamAShort} @ ${"%.2f".format(linked?.layYes ?: (decA + 0.04))}x"
                        }
                    )
                    ExchangeRunnerRow(
                        name = "${match.teamBShort} ${match.scoreB}/${match.wicketsB}",
                        pct = pctB,
                        backOdds = linked?.backNo ?: decB,
                        layOdds = decB + 0.04,
                        barColor = Color(0xFF8B3A52),
                        onBack = {
                            slipKind = "exchange"; slipOutcome = "NO"; slipLabel = "BACK ${match.teamBShort} @ ${"%.2f".format(linked?.backNo ?: decB)}x"
                        },
                        onLay = {
                            slipKind = "exchange"; slipOutcome = "YES"; slipLabel = "LAY ${match.teamBShort} @ ${"%.2f".format(decB + 0.04)}x"
                        }
                    )
                }
                else -> {
                    BhavRunnerRow(
                        name = match.teamA,
                        backBhav = bhavBackA,
                        layBhav = bhavLayA,
                        onBack = { slipKind = "exchange"; slipOutcome = "YES"; slipLabel = "BM LAGAI ${match.teamAShort} @ $bhavBackA" },
                        onLay = { slipKind = "exchange"; slipOutcome = "NO"; slipLabel = "BM KHAI ${match.teamAShort} @ $bhavLayA" },
                    )
                    BhavRunnerRow(
                        name = match.teamB,
                        backBhav = bhavBackB,
                        layBhav = bhavLayB,
                        onBack = { slipKind = "exchange"; slipOutcome = "NO"; slipLabel = "BM LAGAI ${match.teamBShort} @ $bhavBackB" },
                        onLay = { slipKind = "exchange"; slipOutcome = "YES"; slipLabel = "BM KHAI ${match.teamBShort} @ $bhavLayB" },
                    )
                }
            }

            // Inline Bet Slip directly beneath tabs
            slipLabel?.let { title ->
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = Color(0xFF0EA5E9).copy(alpha = 0.1f),
                    border = BorderStroke(1.dp, Color(0xFF0EA5E9).copy(alpha = 0.35f))
                ) {
                    Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(title, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            Text("Cancel", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.clickable { slipLabel = null })
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf(25, 50, 100, 250, 500).forEach { c ->
                                FilledTonalButton(
                                    onClick = { slipStake = c },
                                    modifier = Modifier.weight(1f),
                                    contentPadding = PaddingValues(0.dp)
                                ) { Text("+$c", fontSize = 10.sp, fontWeight = FontWeight.Bold) }
                            }
                        }
                        if (slipKind == "ball") {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(
                                    enabled = !busy,
                                    onClick = {
                                        val st = slipStake.toDouble()
                                        busy = true
                                        scope.launch {
                                            onMicroPlay("ball", null, slipPick, st, false)
                                            busy = false; slipLabel = null
                                        }
                                    },
                                    modifier = Modifier.weight(1f)
                                ) { Text("Lock Ṁ$slipStake", fontSize = 11.sp, fontWeight = FontWeight.Bold) }
                                Button(
                                    enabled = !busy,
                                    onClick = {
                                        val st = slipStake.toDouble()
                                        busy = true
                                        scope.launch {
                                            onMicroPlay("ball", null, slipPick, st, true)
                                            busy = false; slipLabel = null
                                        }
                                    },
                                    modifier = Modifier.weight(1f)
                                ) { Text("Bet & Bowl", fontSize = 11.sp, fontWeight = FontWeight.Bold) }
                            }
                        } else {
                            Button(
                                enabled = !busy,
                                onClick = {
                                    val st = slipStake.toDouble()
                                    if (slipKind == "over") {
                                        busy = true
                                        scope.launch {
                                            onMicroPlay("over", slipTargetOver, slipPick, st, false)
                                            busy = false; slipLabel = null
                                        }
                                    } else {
                                        onInlineExchangeBet(slipOutcome, st)
                                        slipLabel = null
                                    }
                                },
                                modifier = Modifier.fillMaxWidth(),
                                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary)
                            ) {
                                Text("Confirm Ṁ$slipStake", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }

            // Open & Settled Ball/Over Micro-Slips on Match
            if (microBets.isNotEmpty()) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.35f), RoundedCornerShape(8.dp))
                        .padding(8.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text("Your Ball & Over Slips", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    microBets.take(4).forEach { b ->
                        val statusColor = when (b.status) {
                            "WON" -> ManifoldTealYes
                            "PENDING" -> Color(0xFFD97706)
                            else -> ManifoldCoralNo
                        }
                        val statusText = when (b.status) {
                            "WON" -> "WON +Ṁ${b.payout.roundToInt()}"
                            "PENDING" -> "PENDING Ṁ${b.stake.roundToInt()}"
                            "VOID" -> "REFUND Ṁ${b.stake.roundToInt()}"
                            else -> "LOST (${b.actualOutcome ?: "Miss"})"
                        }
                        val label = if (b.scope == "ball") "Ball ${(b.targetBall ?: 0) / 6}.${((b.targetBall ?: 0) % 6) + 1}" else "Ov #${b.targetOver}"
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("$label • ${b.pick}", fontSize = 11.sp)
                            Text(statusText, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = statusColor)
                        }
                    }
                }
            }

            Text(match.lastBallEvent, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (isLive) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedButton(onClick = { onSimBall(match.id, null) }, contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)) {
                        Text("+Ball", fontSize = 11.sp)
                    }
                    OutlinedButton(onClick = { onSimOver(match.id) }, contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)) {
                        Text("+Over", fontSize = 11.sp)
                    }
                    OutlinedButton(onClick = { onSimBall(match.id, "SIX") }, contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)) {
                        Text("+6", fontSize = 11.sp, color = ManifoldTealYes)
                    }
                    OutlinedButton(onClick = { onSimBall(match.id, "WICKET") }, contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)) {
                        Text("Wkt", fontSize = 11.sp, color = ManifoldCoralNo)
                    }
                }
            }
        }
    }
}

@Composable
private fun ExchangeRunnerRow(
    name: String,
    pct: Int,
    backOdds: Double,
    layOdds: Double,
    barColor: Color,
    onBack: () -> Unit,
    onLay: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(barColor.copy(alpha = 0.10f), RoundedCornerShape(8.dp))
            .padding(horizontal = 10.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(name, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
            Text("$pct%", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Surface(
                modifier = Modifier.clickable(onClick = onBack),
                shape = RoundedCornerShape(6.dp),
                color = Color(0xFF0EA5E9).copy(alpha = 0.18f)
            ) {
                Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("${"%.2f".format(backOdds)}", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = Color(0xFF0284C7))
                    Text("BACK", fontSize = 8.sp, color = Color(0xFF0284C7))
                }
            }
            Surface(
                modifier = Modifier.clickable(onClick = onLay),
                shape = RoundedCornerShape(6.dp),
                color = Color(0xFFF43F5E).copy(alpha = 0.18f)
            ) {
                Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("${"%.2f".format(layOdds)}", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = Color(0xFFE11D48))
                    Text("LAY", fontSize = 8.sp, color = Color(0xFFE11D48))
                }
            }
        }
    }
}

@Composable
private fun BhavRunnerRow(
    name: String,
    backBhav: Int,
    layBhav: Int,
    onBack: () -> Unit,
    onLay: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.35f), RoundedCornerShape(8.dp))
            .padding(horizontal = 10.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(name, fontWeight = FontWeight.SemiBold, fontSize = 12.sp, modifier = Modifier.weight(1f))
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Surface(modifier = Modifier.clickable(onClick = onBack), shape = RoundedCornerShape(6.dp), color = Color(0xFF0EA5E9).copy(alpha = 0.2f)) {
                Text("$backBhav LAGAI", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF0284C7), modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp))
            }
            Surface(modifier = Modifier.clickable(onClick = onLay), shape = RoundedCornerShape(6.dp), color = Color(0xFFF43F5E).copy(alpha = 0.2f)) {
                Text("$layBhav KHAI", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFFE11D48), modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp))
            }
        }
    }
}

@Composable
private fun FeedMarketCard(market: MarketItem, onBetClick: (String) -> Unit) {
    val pct = (market.prob * 100).roundToInt()
    Card(
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.2f)),
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(
                    text = when (market.category) {
                        "cricket" -> "🏏 Cricket"
                        "sharemarket" -> "📈 Share Market"
                        else -> "🧠 Mind"
                    },
                    fontSize = 12.sp,
                    color = MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.Medium
                )
                Text("Ṁ${market.volume.roundToInt()} vol", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = market.question,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 15.sp,
                    modifier = Modifier.weight(1f).padding(end = 10.dp)
                )
                Column(horizontalAlignment = Alignment.End) {
                    Sparkline(points = market.probHistory, modifier = Modifier.width(84.dp).height(28.dp))
                    Text("$pct%", fontWeight = FontWeight.Bold, fontSize = 20.sp)
                }
            }

            if (!market.isResolved) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = { onBetClick("YES") },
                        border = BorderStroke(1.dp, ManifoldTealYes),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = ManifoldTealYes)
                    ) { Text("Bet Yes (${"%.2f".format(market.backYes)}x)", fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }

                    OutlinedButton(
                        onClick = { onBetClick("NO") },
                        border = BorderStroke(1.dp, ManifoldCoralNo),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = ManifoldCoralNo)
                    ) { Text("Bet No (${"%.2f".format(market.backNo)}x)", fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
                }
            }
        }
    }
}

@Composable
private fun Sparkline(points: List<Double>, modifier: Modifier = Modifier) {
    val pts = if (points.size >= 2) points else listOf(0.5, 0.5)
    Canvas(modifier = modifier) {
        val path = Path()
        pts.forEachIndexed { idx, p ->
            val x = (idx.toFloat() / (pts.size - 1).coerceAtLeast(1)) * size.width
            val y = size.height - (p.toFloat().coerceIn(0.02f, 0.98f) * size.height)
            if (idx == 0) path.moveTo(x, y) else path.lineTo(x, y)
        }
        drawPath(path = path, color = ManifoldTealYes, style = Stroke(width = 4f))
    }
}
