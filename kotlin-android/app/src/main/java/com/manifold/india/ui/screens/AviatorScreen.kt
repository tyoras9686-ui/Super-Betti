package com.manifold.india.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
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
import com.manifold.india.data.AviatorState
import com.manifold.india.ui.theme.ManifoldAmber
import com.manifold.india.ui.theme.ManifoldCoralNo
import com.manifold.india.ui.theme.ManifoldTealYes
import kotlin.math.ln
import kotlin.math.pow

@Composable
fun AviatorScreen(
    state: AviatorState?,
    recentCrashes: List<Double>,
    currentUserId: String,
    onPlaceBet: (Double, Double?, String) -> Unit,
    onCashOut: (String?) -> Unit,
) {
    var stake1 by remember { mutableStateOf("50") }
    var auto1 by remember { mutableStateOf("1.50") }
    var stake2 by remember { mutableStateOf("250") }
    var auto2 by remember { mutableStateOf("4.00") }

    if (state == null) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
        }
        return
    }

    val mySlot1 = state.bets.find { it.userId == currentUserId && it.slot == "main" }
    val mySlot2 = state.bets.find { it.userId == currentUserId && it.slot == "second" }

    Column(
        modifier = Modifier.fillMaxSize().padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            items(recentCrashes) { c ->
                val bg = when {
                    c < 1.5 -> ManifoldCoralNo.copy(alpha = 0.2f)
                    c >= 5.0 -> ManifoldAmber.copy(alpha = 0.22f)
                    else -> ManifoldTealYes.copy(alpha = 0.2f)
                }
                Text(
                    text = "${"%.2f".format(c)}x",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.background(bg, RoundedCornerShape(6.dp)).padding(horizontal = 8.dp, vertical = 4.dp)
                )
            }
        }

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(190.dp)
                .background(Color(0xFF0B1120), RoundedCornerShape(14.dp)),
            contentAlignment = Alignment.Center
        ) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                if (state.phase != "BETTING") {
                    val m = state.multiplier.coerceAtLeast(1.0)
                    val p = (ln(m) / ln(12.0)).toFloat().coerceIn(0f, 1f)
                    val endX = 40f + p * (size.width - 90f)
                    val endY = size.height - 28f - p.pow(1.3f) * (size.height - 65f)
                    val path = Path().apply {
                        moveTo(20f, size.height - 22f)
                        quadraticTo(endX * 0.55f, size.height - 24f, endX, endY)
                    }
                    drawPath(
                        path = path,
                        color = if (state.phase == "CRASHED") ManifoldCoralNo else ManifoldTealYes,
                        style = Stroke(width = 7f)
                    )
                    drawCircle(
                        color = if (state.phase == "CRASHED") ManifoldCoralNo else Color.White,
                        radius = 10f,
                        center = Offset(endX, endY)
                    )
                }
            }

            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                    text = if (state.phase == "BETTING") "TAKEOFF ${(state.bettingCountdownMs / 1000.0).let { "%.1fs".format(it) }}" else state.phase,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF818CF8)
                )
                Text(
                    text = "${"%.2f".format(state.multiplier)}x",
                    fontSize = 42.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = when (state.phase) {
                        "CRASHED" -> ManifoldCoralNo
                        "FLYING" -> ManifoldTealYes
                        else -> Color.White
                    }
                )
            }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SlotControlCard(
                label = "Slot 1 • Steady",
                stake = stake1,
                onStakeChange = { stake1 = it },
                auto = auto1,
                onAutoChange = { auto1 = it },
                phase = state.phase,
                myBet = mySlot1,
                currentMult = state.multiplier,
                onBet = { onPlaceBet(stake1.toDoubleOrNull() ?: 50.0, auto1.toDoubleOrNull(), "main") },
                onCash = { onCashOut(mySlot1?.betId) },
                modifier = Modifier.weight(1f)
            )
            SlotControlCard(
                label = "Slot 2 • High",
                stake = stake2,
                onStakeChange = { stake2 = it },
                auto = auto2,
                onAutoChange = { auto2 = it },
                phase = state.phase,
                myBet = mySlot2,
                currentMult = state.multiplier,
                onBet = { onPlaceBet(stake2.toDoubleOrNull() ?: 250.0, auto2.toDoubleOrNull(), "second") },
                onCash = { onCashOut(mySlot2?.betId) },
                modifier = Modifier.weight(1f)
            )
        }

        Text("Live Players (${state.bets.size})", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
        LazyColumn(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            items(state.bets, key = { it.betId }) { b ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(MaterialTheme.colorScheme.surface, RoundedCornerShape(10.dp))
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("${b.displayName} • Ṁ${b.stake.toInt()}", fontSize = 13.sp, fontWeight = FontWeight.Medium)
                    Text(
                        text = when (b.status) {
                            "CASHED" -> "+Ṁ${b.payout.toInt()} (${b.cashedOutAt}x)"
                            "BUSTED" -> "Missed"
                            else -> "In Flight"
                        },
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        color = when (b.status) {
                            "CASHED" -> ManifoldTealYes
                            "BUSTED" -> ManifoldCoralNo
                            else -> MaterialTheme.colorScheme.onSurfaceVariant
                        }
                    )
                }
            }
        }
    }
}

@Composable
private fun SlotControlCard(
    label: String,
    stake: String,
    onStakeChange: (String) -> Unit,
    auto: String,
    onAutoChange: (String) -> Unit,
    phase: String,
    myBet: com.manifold.india.data.AviatorBetRow?,
    currentMult: Double,
    onBet: () -> Unit,
    onCash: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Card(modifier = modifier, shape = RoundedCornerShape(12.dp)) {
        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(label, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedTextField(value = stake, onValueChange = onStakeChange, singleLine = true, modifier = Modifier.weight(1f))
                OutlinedTextField(value = auto, onValueChange = onAutoChange, singleLine = true, modifier = Modifier.weight(1f))
            }
            if (phase == "FLYING" && myBet?.status == "ACTIVE") {
                Button(
                    onClick = onCash,
                    colors = ButtonDefaults.buttonColors(containerColor = ManifoldAmber),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Cash ${(myBet.stake * currentMult).toInt()}", color = Color.Black, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }
            } else {
                Button(
                    onClick = onBet,
                    enabled = phase == "BETTING" && myBet == null,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(if (myBet != null) "Placed" else "Bet Ṁ$stake", fontSize = 12.sp)
                }
            }
        }
    }
}
