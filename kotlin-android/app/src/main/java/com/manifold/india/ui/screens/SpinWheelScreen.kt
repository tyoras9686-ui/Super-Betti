package com.manifold.india.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.manifold.india.data.SpinConfig
import com.manifold.india.data.SpinResult
import com.manifold.india.ui.theme.ManifoldAmber
import com.manifold.india.ui.theme.ManifoldCoralNo
import com.manifold.india.ui.theme.ManifoldTealYes
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

@Composable
fun SpinWheelScreen(
    config: SpinConfig?,
    selectedMode: String,
    onChangeMode: (String) -> Unit,
    onPlaySpin: suspend (Double, String) -> SpinResult,
    onError: suspend (String) -> Unit = {},
) {
    var stakeText by remember { mutableStateOf("50") }
    var spinning by remember { mutableStateOf(false) }
    var lastResult by remember { mutableStateOf<SpinResult?>(null) }
    val rotation = remember { Animatable(0f) }
    val scope = rememberCoroutineScope()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("▼", fontSize = 22.sp, color = ManifoldAmber)

        Box(modifier = Modifier.size(260.dp), contentAlignment = Alignment.Center) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val segs = config?.segments ?: return@Canvas
                val totalWeight = segs.sumOf { it.weight }.toFloat().coerceAtLeast(1f)
                rotate(rotation.value) {
                    var startAngle = -90f
                    segs.forEach { seg ->
                        val sweep = (seg.weight / totalWeight) * 360f
                        val segColor = Color(android.graphics.Color.parseColor(seg.colorHex))
                        drawArc(
                            color = segColor,
                            startAngle = startAngle,
                            sweepAngle = sweep,
                            useCenter = true
                        )
                        val midRad = Math.toRadians((startAngle + sweep / 2f).toDouble())
                        val r = size.minDimension * 0.34f
                        val tx = center.x + (r * cos(midRad)).toFloat()
                        val ty = center.y + (r * sin(midRad)).toFloat()
                        drawContext.canvas.nativeCanvas.drawText(
                            seg.label,
                            tx - 16f,
                            ty + 6f,
                            android.graphics.Paint().apply {
                                color = android.graphics.Color.WHITE
                                textSize = 34f
                                isFakeBoldText = true
                            }
                        )
                        startAngle += sweep
                    }
                }
                drawCircle(color = Color(0xFF0F1729), radius = 32f)
            }
        }

        lastResult?.let { res ->
            val net = res.netProfit
            Card(
                colors = CardDefaults.cardColors(
                    containerColor = if (net >= 0) ManifoldTealYes.copy(alpha = 0.15f)
                    else ManifoldCoralNo.copy(alpha = 0.15f)
                ),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = if (net >= 0) "Landed ${res.segment.label} • +Ṁ${"%.1f".format(net)}"
                           else "Landed ${res.segment.label} • -Ṁ${"%.1f".format(abs(net))}",
                    modifier = Modifier.padding(12.dp),
                    fontWeight = FontWeight.Bold,
                    color = if (net >= 0) ManifoldTealYes else ManifoldCoralNo
                )
            }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("safe" to "Steady", "balanced" to "Classic", "high_roller" to "High Surge").forEach { (id, label) ->
                FilterChip(
                    selected = selectedMode == id,
                    onClick = { onChangeMode(id) },
                    label = { Text(label, fontSize = 12.sp) },
                    modifier = Modifier.weight(1f)
                )
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            FilledTonalButton(
                onClick = {
                    val cur = stakeText.toIntOrNull() ?: 50
                    stakeText = (cur - 10).coerceAtLeast(1).toString()
                },
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp)
            ) { Text("−", fontSize = 18.sp, fontWeight = FontWeight.ExtraBold, color = ManifoldCoralNo) }
            OutlinedTextField(
                value = stakeText,
                onValueChange = { stakeText = it },
                label = { Text("Stake (Ṁ)") },
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
            FilledTonalButton(
                onClick = {
                    val cur = stakeText.toIntOrNull() ?: 50
                    stakeText = (cur + 10).coerceAtMost(5000).toString()
                },
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp)
            ) { Text("+", fontSize = 18.sp, fontWeight = FontWeight.ExtraBold, color = ManifoldTealYes) }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(10, 50, 250, 1000).forEach { amt ->
                FilledTonalButton(
                    onClick = { stakeText = amt.toString() },
                    modifier = Modifier.weight(1f),
                    contentPadding = PaddingValues(0.dp)
                ) { Text("Ṁ$amt", fontSize = 12.sp) }
            }
        }

        Button(
            onClick = {
                if (spinning || config == null) return@Button
                val stake = stakeText.toDoubleOrNull() ?: 50.0
                scope.launch {
                    spinning = true
                    try {
                        val res = onPlaySpin(stake, selectedMode)
                        val total = config.segments.sumOf { it.weight }.toFloat()
                        var acc = 0f
                        for (s in config.segments) {
                            val span = (s.weight / total) * 360f
                            if (s.index == res.segment.index) {
                                val mid = acc + span / 2f
                                val targetMod = (360f - (mid % 360f)) % 360f
                                val normBase = ((rotation.value % 360f) + 360f) % 360f
                                val targetVal = rotation.value - normBase + 1800f + targetMod
                                rotation.animateTo(
                                    targetValue = targetVal,
                                    animationSpec = tween(durationMillis = 1900, easing = FastOutSlowInEasing)
                                )
                                break
                            }
                            acc += span
                        }
                        lastResult = res
                    } catch (e: Exception) {
                        onError(e.message ?: "Spin failed")
                    } finally {
                        spinning = false
                    }
                }
            },
            enabled = !spinning,
            modifier = Modifier.fillMaxWidth().height(48.dp)
        ) {
            Text(if (spinning) "Spinning..." else "Spin Wheel", fontWeight = FontWeight.Bold)
        }
    }
}
