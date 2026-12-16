package com.manifold.india.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.manifold.india.data.CardItem
import com.manifold.india.data.CardRoundResult
import com.manifold.india.ui.theme.ManifoldCoralNo
import com.manifold.india.ui.theme.ManifoldTealYes
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

private data class CardPickOption(val id: String, val label: String, val odds: Double)

private val CARD_GAME_DEFS = listOf(
    "teenpatti" to "20-20 Teenpatti",
    "andarbahar" to "Andar Bahar",
    "dragontiger" to "Dragon Tiger",
    "lucky7" to "Lucky 7",
    "coinflip" to "Heads & Tails",
)

private val CARD_PICKS = mapOf(
    "teenpatti" to listOf(
        CardPickOption("PLAYER_A", "Player A", 1.94),
        CardPickOption("PLAYER_B", "Player B", 1.94),
        CardPickOption("TIE", "Tie", 24.0),
        CardPickOption("PAIR_PLUS_A", "Pair+ A", 2.0),
        CardPickOption("PAIR_PLUS_B", "Pair+ B", 2.0),
    ),
    "andarbahar" to listOf(
        CardPickOption("ANDAR", "Andar", 1.88),
        CardPickOption("BAHAR", "Bahar", 1.98),
        CardPickOption("JOKER_LOW", "Joker A–6", 2.05),
        CardPickOption("JOKER_7", "Joker 7", 11.0),
        CardPickOption("JOKER_HIGH", "Joker 8–K", 2.05),
    ),
    "dragontiger" to listOf(
        CardPickOption("DRAGON", "Dragon", 1.94),
        CardPickOption("TIGER", "Tiger", 1.94),
        CardPickOption("TIE", "Tie", 11.0),
        CardPickOption("DRAGON_RED", "Dragon Red", 1.92),
        CardPickOption("DRAGON_BLACK", "Dragon Black", 1.92),
    ),
    "lucky7" to listOf(
        CardPickOption("LOW_7", "7 Down (A–6)", 1.94),
        CardPickOption("HIGH_7", "7 Up (8–K)", 1.94),
        CardPickOption("EXACT_7", "Exact 7", 11.0),
        CardPickOption("RED", "Red", 1.94),
        CardPickOption("BLACK", "Black", 1.94),
        CardPickOption("ODD", "Odd", 1.94),
    ),
    "coinflip" to listOf(
        CardPickOption("HEADS", "Heads", 1.94),
        CardPickOption("TAILS", "Tails", 1.94),
    ),
)

@Composable
fun CardTablesScreen(
    onPlayCard: suspend (gameType: String, pick: String, stake: Double) -> CardRoundResult,
    onError: suspend (String) -> Unit,
) {
    val scope = rememberCoroutineScope()
    var gameType by remember { mutableStateOf("teenpatti") }
    var stakeInput by remember { mutableStateOf("50") }
    var lastResult by remember { mutableStateOf<CardRoundResult?>(null) }
    var loading by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Indian Card & Table Studio", fontWeight = FontWeight.Bold, fontSize = 18.sp)
        Text(
            "Curiosity Coins • Provably-fair 52-card shuffle • 8% Coinback protection",
            fontSize = 12.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )

        Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            CARD_GAME_DEFS.forEach { (id, title) ->
                FilterChip(
                    selected = gameType == id,
                    onClick = {
                        gameType = id
                        lastResult = null
                    },
                    label = { Text(title, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
                )
            }
        }

        // Emerald Felt Card Table
        Card(
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = Color(0xFF0A2E25)),
            border = BorderStroke(1.dp, Color(0xFF10B981).copy(alpha = 0.4f)),
        ) {
            Column(
                modifier = Modifier.fillMaxWidth().padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                val res = lastResult
                when (gameType) {
                    "teenpatti" -> {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            HandBox("PLAYER A", res?.handNameA ?: "3 Cards", res?.cardsA ?: emptyList(), res?.winner == "PLAYER_A", Modifier.weight(1f))
                            HandBox("PLAYER B", res?.handNameB ?: "3 Cards", res?.cardsB ?: emptyList(), res?.winner == "PLAYER_B", Modifier.weight(1f))
                        }
                    }
                    "andarbahar" -> {
                        Text("JOKER", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFFFBBF24))
                        PlayingCardTile(res?.joker)
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            HandBox("ANDAR", "Inside", res?.cardsA ?: emptyList(), res?.winner == "ANDAR", Modifier.weight(1f), small = true)
                            HandBox("BAHAR", "Outside", res?.cardsB ?: emptyList(), res?.winner == "BAHAR", Modifier.weight(1f), small = true)
                        }
                    }
                    "dragontiger" -> {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            HandBox("DRAGON", "High Card", res?.cardsA ?: emptyList(), res?.winner == "DRAGON", Modifier.weight(1f))
                            HandBox("TIGER", "High Card", res?.cardsB ?: emptyList(), res?.winner == "TIGER", Modifier.weight(1f))
                        }
                    }
                    "lucky7" -> {
                        Text(res?.winner?.replace('_', ' ') ?: "LUCKY CARD DRAW", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Color(0xFFFBBF24))
                        PlayingCardTile(res?.cardsA?.firstOrNull())
                    }
                    else -> {
                        Surface(
                            shape = RoundedCornerShape(99.dp),
                            color = Color(0xFFF59E0B).copy(alpha = 0.25f),
                            border = BorderStroke(2.dp, Color(0xFFFBBF24))
                        ) {
                            Text(
                                text = res?.flipResult ?: "COIN TOSS",
                                color = Color(0xFFFDE68A),
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 16.sp,
                                modifier = Modifier.padding(horizontal = 24.dp, vertical = 18.dp)
                            )
                        }
                    }
                }

                if (res != null) {
                    val isWin = res.payout > 0
                    Text(
                        text = if (isWin) "WON +Ṁ${res.payout.roundToInt()} (${res.multiplier}x)" else "Winner: ${res.winner} • 8% Coinback saved",
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.sp,
                        color = if (isWin) ManifoldTealYes else ManifoldCoralNo
                    )
                }
            }
        }

        // Stake Chips + Custom Input
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            listOf(25, 50, 100, 250, 500).forEach { amt ->
                val active = stakeInput == amt.toString()
                FilledTonalButton(
                    onClick = { stakeInput = amt.toString() },
                    modifier = Modifier.weight(1f),
                    contentPadding = PaddingValues(0.dp),
                    colors = if (active) ButtonDefaults.filledTonalButtonColors(containerColor = MaterialTheme.colorScheme.primary, contentColor = Color.White) else ButtonDefaults.filledTonalButtonColors()
                ) { Text("Ṁ$amt", fontSize = 11.sp, fontWeight = FontWeight.Bold) }
            }
        }
        OutlinedTextField(
            value = stakeInput,
            onValueChange = { stakeInput = it },
            label = { Text("Stake (Curiosity Coins)") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )

        // Pick & Play Buttons
        val picks = CARD_PICKS[gameType] ?: emptyList()
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            picks.chunked(2).forEach { rowPicks ->
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    rowPicks.forEach { opt ->
                        Button(
                            enabled = !loading,
                            onClick = {
                                val st = stakeInput.toDoubleOrNull() ?: 50.0
                                loading = true
                                scope.launch {
                                    runCatching { onPlayCard(gameType, opt.id, st) }
                                        .onSuccess { lastResult = it }
                                        .onFailure { onError(it.message ?: "Card play failed") }
                                    loading = false
                                }
                            },
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primaryContainer, contentColor = MaterialTheme.colorScheme.onPrimaryContainer)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(opt.label, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                Text("${opt.odds}x", fontSize = 12.sp, fontWeight = FontWeight.ExtraBold, color = ManifoldTealYes)
                            }
                        }
                    }
                    if (rowPicks.size == 1) Spacer(Modifier.weight(1f))
                }
            }
        }
    }
}

@Composable
private fun HandBox(
    title: String,
    subtitle: String,
    cards: List<CardItem>,
    highlight: Boolean,
    modifier: Modifier = Modifier,
    small: Boolean = false,
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        color = if (highlight) Color(0xFF065F46) else Color.Black.copy(alpha = 0.28f),
        border = BorderStroke(1.dp, if (highlight) Color(0xFFFBBF24) else Color.White.copy(alpha = 0.14f))
    ) {
        Column(modifier = Modifier.padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(title, fontSize = 11.sp, fontWeight = FontWeight.ExtraBold, color = Color(0xFF93C5FD))
            Text(subtitle, fontSize = 10.sp, color = Color.White.copy(alpha = 0.8f))
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                if (cards.isEmpty()) {
                    PlayingCardTile(null, small)
                } else {
                    cards.forEach { PlayingCardTile(it, small) }
                }
            }
        }
    }
}

@Composable
private fun PlayingCardTile(card: CardItem?, small: Boolean = false) {
    val w = if (small) 34.dp else 46.dp
    val h = if (small) 48.dp else 64.dp
    Surface(
        modifier = Modifier.size(w, h),
        shape = RoundedCornerShape(8.dp),
        color = if (card == null) Color.White.copy(alpha = 0.08f) else Color.White,
        border = BorderStroke(1.dp, if (card == null) Color.White.copy(alpha = 0.3f) else Color(0xFFCBD5E1))
    ) {
        if (card == null) {
            Box(contentAlignment = Alignment.Center) {
                Text("?", color = Color.White.copy(alpha = 0.5f), fontWeight = FontWeight.Bold)
            }
        } else {
            val txtColor = if (card.isRed) Color(0xFFE11D48) else Color(0xFF0F172A)
            Column(
                modifier = Modifier.fillMaxSize().padding(4.dp),
                verticalArrangement = Arrangement.SpaceBetween,
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text(card.rank, fontSize = if (small) 10.sp else 12.sp, fontWeight = FontWeight.ExtraBold, color = txtColor)
                Text(card.suitSymbol, fontSize = if (small) 14.sp else 18.sp, color = txtColor)
            }
        }
    }
}
