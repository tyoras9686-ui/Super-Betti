package com.manifold.india.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.manifold.india.data.RoomItem
import com.manifold.india.ui.theme.ManifoldCoralNo
import com.manifold.india.ui.theme.ManifoldIndigo
import com.manifold.india.ui.theme.ManifoldTealYes
import kotlinx.coroutines.launch

@Composable
fun RoomsScreen(
    rooms: List<RoomItem>,
    balance: Double,
    onRefresh: () -> Unit,
    onJoinRoom: suspend (String) -> RoomItem,
    onPlayInRoom: suspend (String, Double, String) -> Unit,
) {
    var activeCode by remember { mutableStateOf<String?>(null) }
    var codeInput by remember { mutableStateOf("") }
    var stakeInput by remember { mutableStateOf("50") }
    var pickChoice by remember { mutableStateOf("Team A Win") }
    val scope = rememberCoroutineScope()

    val activeRoom = rooms.find { it.code == activeCode }

    if (activeRoom != null) {
        val picks = when (activeRoom.gameType) {
            "spin" -> listOf("Balanced Spin", "Lucky Surge")
            "aviator" -> listOf("Safe 1.8x", "High Flight")
            "mines" -> listOf("Safe Gem Run", "Deep Vault")
            else -> listOf("Team A Win", "Team B Defend")
        }
        LaunchedEffect(activeRoom.code) {
            pickChoice = picks.first()
            stakeInput = activeRoom.entryStake.toInt().toString()
        }

        Column(
            modifier = Modifier.fillMaxSize().padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                IconButton(onClick = { activeCode = null }) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text("${activeRoom.title} (${activeRoom.code})", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    Text("${activeRoom.gameType.uppercase()} • ${activeRoom.members.size}/${activeRoom.maxPlayers} Players", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = onRefresh) { Icon(Icons.Default.Refresh, contentDescription = "Refresh") }
            }

            Card(shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Players in Room", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(activeRoom.members.joinToString(" • "), fontSize = 13.sp, fontWeight = FontWeight.Medium)
                }
            }

            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = Color(0xFF0B1120)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("Play Together (${activeRoom.gameType.uppercase()})", color = ManifoldTealYes, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        Text("Bal: Ṁ${balance.toInt()}", color = Color.LightGray, fontSize = 12.sp)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        picks.forEach { opt ->
                            FilterChip(
                                selected = pickChoice == opt,
                                onClick = { pickChoice = opt },
                                label = { Text(opt, fontSize = 12.sp) },
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(25, 50, 100, 250).forEach { amt ->
                            FilledTonalButton(
                                onClick = { stakeInput = amt.toString() },
                                modifier = Modifier.weight(1f),
                                contentPadding = PaddingValues(0.dp)
                            ) { Text("Ṁ$amt", fontSize = 12.sp) }
                        }
                    }
                    Button(
                        onClick = {
                            val amt = stakeInput.toDoubleOrNull() ?: activeRoom.entryStake
                            scope.launch { onPlayInRoom(activeRoom.code, amt, pickChoice) }
                        },
                        enabled = activeRoom.status == "open",
                        colors = ButtonDefaults.buttonColors(containerColor = ManifoldTealYes),
                        modifier = Modifier.fillMaxWidth().height(48.dp)
                    ) {
                        Icon(Icons.Default.PlayArrow, contentDescription = null)
                        Spacer(Modifier.width(6.dp))
                        Text("PLAY ROUND • Ṁ$stakeInput", fontWeight = FontWeight.ExtraBold)
                    }
                }
            }

            Text("Room Live Plays (${activeRoom.plays.size})", fontWeight = FontWeight.Bold, fontSize = 14.sp)
            LazyColumn(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                items(activeRoom.plays, key = { it.id }) { p ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(MaterialTheme.colorScheme.surface, RoundedCornerShape(10.dp))
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column {
                            Text(p.displayName, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                            Text(p.pick, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Text(
                            text = if (p.payout > 0) "+Ṁ${p.payout.toInt()} (${p.multiplier}x)" else "0x (-Ṁ${p.stake.toInt()})",
                            fontWeight = FontWeight.Bold,
                            fontSize = 13.sp,
                            color = if (p.payout > 0) ManifoldTealYes else ManifoldCoralNo
                        )
                    }
                }
            }
        }
        return
    }

    Column(modifier = Modifier.fillMaxSize().padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = codeInput,
                onValueChange = { codeInput = it },
                label = { Text("Enter Room Code (SB-IPL1)") },
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
            Button(
                onClick = {
                    scope.launch {
                        runCatching {
                            val r = onJoinRoom(codeInput)
                            activeCode = r.code
                            codeInput = ""
                        }
                    }
                },
                modifier = Modifier.height(52.dp)
            ) { Text("Enter") }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Icon(Icons.Default.Groups, contentDescription = null, tint = ManifoldIndigo)
                Text("Game Rooms (Play Together)", fontWeight = FontWeight.Bold, fontSize = 16.sp)
            }
            IconButton(onClick = onRefresh) { Icon(Icons.Default.Refresh, contentDescription = "Refresh") }
        }

        LazyColumn(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(rooms, key = { it.code }) { room ->
                Card(shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Text(room.title, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                            Text(
                                "${room.code} • ${room.gameType.uppercase()} • Entry Ṁ${room.entryStake.toInt()}",
                                fontSize = 12.sp,
                                color = ManifoldIndigo,
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(
                                "${room.members.size}/${room.maxPlayers} joined • ${room.status.uppercase()}",
                                fontSize = 11.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Button(
                            onClick = {
                                scope.launch {
                                    runCatching {
                                        val joined = onJoinRoom(room.code)
                                        activeCode = joined.code
                                    }
                                }
                            },
                            enabled = room.status == "open",
                            colors = ButtonDefaults.buttonColors(containerColor = ManifoldTealYes)
                        ) {
                            Text(if (room.status == "open") "Enter" else room.status.uppercase())
                        }
                    }
                }
            }
        }
    }
}
