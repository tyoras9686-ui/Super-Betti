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
import kotlin.math.roundToInt

@Composable
fun MarketsScreen(
    matches: List<CricketMatch>,
    markets: List<MarketItem>,
    cricketOnly: Boolean,
    onSimBall: (String, String?) -> Unit,
    onBet: (MarketItem, String, Double) -> Unit,
) {
    var betDialogTarget by remember { mutableStateOf<Pair<MarketItem, String>?>(null) }
    var stakeInput by remember { mutableStateOf("50") }

    val filteredMarkets = if (cricketOnly) markets.filter { it.category == "cricket" } else markets
    val matchMarkets = markets.filter { it.matchId != null && it.slug.contains("winner") }.associateBy { it.matchId }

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
                onSimBall = onSimBall,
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
    onSimBall: (String, String?) -> Unit,
    onClickTeam: (String) -> Unit,
) {
    val pctA = (probA * 100).roundToInt()
    val pctB = 100 - pctA
    Card(
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.2f)),
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("${match.league} • ${match.venue}", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                if (match.status == "LIVE") {
                    Text("● LIVE", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFFEF4444))
                }
            }

            TeamOddsRow(
                name = "${match.teamAShort} ${match.scoreA}/${match.wicketsA}",
                pct = pctA,
                barColor = Color(0xFF1A7A9A),
                onClick = { onClickTeam("YES") }
            )
            TeamOddsRow(
                name = "${match.teamBShort} ${match.scoreB}/${match.wicketsB}",
                pct = pctB,
                barColor = Color(0xFF8B3A52),
                onClick = { onClickTeam("NO") }
            )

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
private fun TeamOddsRow(name: String, pct: Int, barColor: Color, onClick: () -> Unit) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .background(barColor.copy(alpha = 0.12f), RoundedCornerShape(8.dp))
            .padding(horizontal = 12.dp, vertical = 10.dp)
    ) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(name, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            Text("$pct%", fontWeight = FontWeight.Bold, fontSize = 15.sp)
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
                    ) { Text("Bet Yes", fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }

                    OutlinedButton(
                        onClick = { onBetClick("NO") },
                        border = BorderStroke(1.dp, ManifoldCoralNo),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = ManifoldCoralNo)
                    ) { Text("Bet No", fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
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
