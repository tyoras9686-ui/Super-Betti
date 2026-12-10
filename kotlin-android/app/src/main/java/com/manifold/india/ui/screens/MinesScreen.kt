package com.manifold.india.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.manifold.india.ui.theme.ManifoldAmber
import com.manifold.india.ui.theme.ManifoldCoralNo
import com.manifold.india.ui.theme.ManifoldTealYes
import kotlinx.coroutines.launch
import org.json.JSONObject

@Composable
fun MinesScreen(
    onStart: suspend (Double, Int) -> JSONObject,
    onReveal: suspend (Int) -> JSONObject,
    onCashout: suspend () -> JSONObject,
    onError: suspend (String) -> Unit = {},
) {
    var stakeText by remember { mutableStateOf("50") }
    var minesText by remember { mutableStateOf("3") }
    var active by remember { mutableStateOf(false) }
    var revealed by remember { mutableStateOf(emptySet<Int>()) }
    var mines by remember { mutableStateOf(emptySet<Int>()) }
    var mult by remember { mutableStateOf(1.0) }
    var nextProb by remember { mutableStateOf(0.88) }
    val scope = rememberCoroutineScope()

    Column(modifier = Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("Mines", fontSize = 20.sp, fontWeight = FontWeight.Bold)
            if (active) {
                Text("${mult}x • Safe ${(nextProb * 100).toInt()}%", color = ManifoldTealYes, fontWeight = FontWeight.Bold)
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(value = stakeText, onValueChange = { stakeText = it }, label = { Text("Stake Ṁ") }, modifier = Modifier.weight(1f))
            OutlinedTextField(value = minesText, onValueChange = { minesText = it }, label = { Text("Mines") }, modifier = Modifier.weight(1f))
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                onClick = {
                    scope.launch {
                        runCatching {
                            val res = onStart(stakeText.toDoubleOrNull() ?: 50.0, minesText.toIntOrNull() ?: 3)
                            active = true
                            revealed = emptySet()
                            mines = emptySet()
                            mult = 1.0
                            nextProb = res.optDouble("nextTileProb", 0.88)
                        }.onFailure { onError(it.message ?: "Unable to start board") }
                    }
                },
                modifier = Modifier.weight(1f)
            ) { Text("New Board") }

            Button(
                onClick = {
                    scope.launch {
                        runCatching {
                            val res = onCashout()
                            active = false
                            mult = res.optDouble("multiplier", mult)
                            val mArr = res.optJSONArray("mines")
                            if (mArr != null) mines = List(mArr.length()) { mArr.getInt(it) }.toSet()
                        }.onFailure { onError(it.message ?: "Cashout failed") }
                    }
                },
                enabled = active && revealed.isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = ManifoldAmber),
                modifier = Modifier.weight(1f)
            ) { Text("Cash Out", color = Color.Black, fontWeight = FontWeight.Bold) }
        }

        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            for (r in 0 until 5) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    for (c in 0 until 5) {
                        val idx = r * 5 + c
                        val isRev = idx in revealed
                        val isMine = idx in mines
                        OutlinedButton(
                            onClick = {
                                scope.launch {
                                    runCatching {
                                        val res = onReveal(idx)
                                        val status = res.optString("status")
                                        if (status == "BUSTED" || status == "CASHED") {
                                            active = false
                                            val mArr = res.optJSONArray("mines")
                                            if (mArr != null) mines = List(mArr.length()) { mArr.getInt(it) }.toSet()
                                            val rArr = res.optJSONArray("revealed")
                                            if (rArr != null) revealed = List(rArr.length()) { rArr.getInt(it) }.toSet()
                                        } else {
                                            val rArr = res.optJSONArray("revealed")
                                            if (rArr != null) revealed = List(rArr.length()) { rArr.getInt(it) }.toSet()
                                            mult = res.optDouble("currentMultiplier", 1.0)
                                            nextProb = res.optDouble("nextTileProb", 0.5)
                                        }
                                    }.onFailure { onError(it.message ?: "Reveal failed") }
                                }
                            },
                            enabled = active && !isRev,
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(
                                1.dp,
                                when {
                                    isMine -> ManifoldCoralNo
                                    isRev -> ManifoldTealYes
                                    else -> MaterialTheme.colorScheme.outline.copy(alpha = 0.3f)
                                }
                            ),
                            modifier = Modifier.weight(1f).aspectRatio(1f),
                            contentPadding = PaddingValues(0.dp)
                        ) {
                            Text(if (isMine) "💣" else if (isRev) "💎" else "", fontSize = 18.sp)
                        }
                    }
                }
            }
        }
    }
}
