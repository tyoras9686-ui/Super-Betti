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
import com.manifold.india.data.MarketItem
import com.manifold.india.ui.theme.ManifoldCoralNo
import com.manifold.india.ui.theme.ManifoldTealYes
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

@Composable
fun MarketsScreen(
    matches: List<CricketMatch>,
    markets: List<MarketItem>,
    cricketOnly: Boolean,
    onSimBall: (String, String?) -> Unit,
    onBet: (MarketItem, String, Double) -> Unit,
    onFancyBet: suspend (String, String, String, Double) -> String = { _, _, _, _ -> "" },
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
                onSimBall = onSimBall,
                onInlineExchangeBet = { outcome, amt ->
                    if (linked != null && !linked.isResolved) {
                        onBet(linked, outcome, amt)
                    }
                },
                onFancyPlay = { fKind, pick, amt -> onFancyBet(match.id, fKind, pick, amt) },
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
    onSimBall: (String, String?) -> Unit,
    onInlineExchangeBet: (String, Double) -> Unit,
    onFancyPlay: suspend (String, String, Double) -> String,
    onClickTeam: (String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var bookTab by remember { mutableStateOf("matchodds") } // matchodds | bookmaker | fancy
    var slipLabel by remember { mutableStateOf<String?>(null) }
    var slipKind by remember { mutableStateOf("exchange") } // exchange | fancy
    var slipOutcome by remember { mutableStateOf("YES") }
    var slipFancyKind by remember { mutableStateOf("ballbyball") }
    var slipPick by remember { mutableStateOf("DOT") }
    var slipStake by remember { mutableStateOf(100) }
    var fancyStatusMsg by remember { mutableStateOf<String?>(null) }

    val pctA = (probA * 100).roundToInt()
    val pctB = 100 - pctA
    val decA = (1.0 / probA.coerceIn(0.05, 0.95))
    val decB = (1.0 / (1.0 - probA).coerceIn(0.05, 0.95))
    val bhavBackA = ((decA - 1.0) * 100).roundToInt().coerceAtLeast(3)
    val bhavLayA = (bhavBackA + 3)
    val bhavBackB = ((decB - 1.0) * 100).roundToInt().coerceAtLeast(3)
    val bhavLayB = (bhavBackB + 3)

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
                if (match.status == "LIVE") {
                    Text(" ● LIVE", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFFEF4444))
                }
            }

            // Kingbr7-Style Sub-Tabs: Match Odds | Bookmaker | Fancy & Ball
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("matchodds" to "Match Odds", "bookmaker" to "Bookmaker", "fancy" to "Fancy & Ball").forEach { (id, lbl) ->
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
                "bookmaker" -> {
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
                else -> {
                    Text("Next Ball Live Prediction", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(
                            Triple("DOT", "Dot 0", "2.35x"),
                            Triple("1_TO_3", "1–3", "2.05x"),
                            Triple("BOUNDARY", "4/6", "3.75x"),
                            Triple("WICKET", "Wkt", "12x"),
                        ).forEach { (pk, lbl, odds) ->
                            FilledTonalButton(
                                onClick = {
                                    slipKind = "fancy"; slipFancyKind = "ballbyball"; slipPick = pk; slipLabel = "Next Ball: $lbl ($odds)"
                                },
                                modifier = Modifier.weight(1f),
                                contentPadding = PaddingValues(2.dp)
                            ) { Text("$lbl\n$odds", fontSize = 10.sp, fontWeight = FontWeight.Bold) }
                        }
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        FilledTonalButton(
                            onClick = { slipKind = "fancy"; slipFancyKind = "session"; slipPick = "NO"; slipLabel = "Session Line: NO (95)" },
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.filledTonalButtonColors(containerColor = ManifoldCoralNo.copy(alpha = 0.16f))
                        ) { Text("Session NO (95)", fontSize = 11.sp, color = ManifoldCoralNo, fontWeight = FontWeight.Bold) }
                        FilledTonalButton(
                            onClick = { slipKind = "fancy"; slipFancyKind = "session"; slipPick = "YES"; slipLabel = "Session Line: YES (105)" },
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.filledTonalButtonColors(containerColor = Color(0xFF0EA5E9).copy(alpha = 0.16f))
                        ) { Text("Session YES (105)", fontSize = 11.sp, color = Color(0xFF0284C7), fontWeight = FontWeight.Bold) }
                    }
                    fancyStatusMsg?.let { msg ->
                        Text(msg, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = ManifoldTealYes)
                    }
                }
            }

            // Inline Bet Slip directly beneath runner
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
                        Button(
                            onClick = {
                                val st = slipStake.toDouble()
                                if (slipKind == "fancy") {
                                    scope.launch {
                                        val msg = onFancyPlay(slipFancyKind, slipPick, st)
                                        if (msg.isNotBlank()) fancyStatusMsg = msg
                                        slipLabel = null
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

            if (match.recentBalls.isNotEmpty()) {
                Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                    match.recentBalls.forEach { b ->
                        val bg = when (b) {
                            "6" -> Color(0xFFF59E0B)
                            "4" -> ManifoldTealYes
                            "W" -> ManifoldCoralNo
                            else -> MaterialTheme.colorScheme.onSurface.copy(alpha = 0.1f)
                        }
                        Text(
                            text = b,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (b == "4" || b == "W" || b == "6") Color.White else MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.background(bg, RoundedCornerShape(99.dp)).padding(horizontal = 7.dp, vertical = 2.dp)
                        )
                    }
                }
            }

            Text(match.lastBallEvent, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (match.status == "LIVE") {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { onSimBall(match.id, null) }, contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp)) {
                        Text("Ball", fontSize = 12.sp)
                    }
                    OutlinedButton(onClick = { onSimBall(match.id, "SIX") }, contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp)) {
                        Text("+6", fontSize = 12.sp, color = ManifoldTealYes)
                    }
                    OutlinedButton(onClick = { onSimBall(match.id, "WICKET") }, contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp)) {
                        Text("Wkt", fontSize = 12.sp, color = ManifoldCoralNo)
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
