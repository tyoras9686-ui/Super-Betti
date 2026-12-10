package com.manifold.india.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.manifold.india.data.AdminDashboardData
import com.manifold.india.ui.theme.ManifoldCoralNo
import com.manifold.india.ui.theme.ManifoldIndigo
import com.manifold.india.ui.theme.ManifoldTealYes
import kotlinx.coroutines.launch

@Composable
fun AdminScreen(
    data: AdminDashboardData?,
    onRefresh: suspend () -> Unit,
    onCreateRoom: suspend (String, String?, String, Double, Int) -> Unit,
    onUpdateRoomStatus: suspend (String, String) -> Unit,
    onAdjustUser: suspend (String, Double?, String?) -> Unit,
) {
    var subTab by remember { mutableStateOf("rooms") }
    var roomTitle by remember { mutableStateOf("") }
    var roomCode by remember { mutableStateOf("") }
    var roomGame by remember { mutableStateOf("cricket") }
    var roomStake by remember { mutableStateOf("50") }
    var roomMax by remember { mutableStateOf("25") }
    var search by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) { onRefresh() }

    Column(modifier = Modifier.fillMaxSize().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("Admin Panel", fontWeight = FontWeight.ExtraBold, fontSize = 18.sp)
            TextButton(onClick = { scope.launch { onRefresh() } }) { Text("Refresh") }
        }

        data?.summary?.let { s ->
            Card(shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Players: ${s.humanUsers} • Fingerprint: ${s.biometricUsers}", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    Text("Live Cricket: ${s.liveMatches} • Open Markets: ${s.openMarkets} • Coins: Ṁ${s.totalVolume.toInt()}", fontSize = 12.sp)
                }
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("rooms" to "Rooms", "users" to "Users (${data?.users?.size ?: 0})").forEach { (id, label) ->
                FilterChip(
                    selected = subTab == id,
                    onClick = { subTab = id },
                    label = { Text(label, fontSize = 12.sp) }
                )
            }
        }

        if (subTab == "rooms") {
            Card(shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Create Official Game Room", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    OutlinedTextField(
                        value = roomTitle,
                        onValueChange = { roomTitle = it },
                        label = { Text("Room Title (e.g. IPL Finals Table)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = roomCode,
                            onValueChange = { roomCode = it },
                            label = { Text("Code (optional)") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = roomStake,
                            onValueChange = { roomStake = it },
                            label = { Text("Stake Ṁ") },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("cricket", "spin", "aviator", "mines").forEach { g ->
                            FilterChip(
                                selected = roomGame == g,
                                onClick = { roomGame = g },
                                label = { Text(g.uppercase(), fontSize = 10.sp) }
                            )
                        }
                    }
                    Button(
                        onClick = {
                            scope.launch {
                                onCreateRoom(
                                    roomTitle.ifBlank { "VIP ${roomGame.uppercase()} Room" },
                                    roomCode.ifBlank { null },
                                    roomGame,
                                    roomStake.toDoubleOrNull() ?: 50.0,
                                    roomMax.toIntOrNull() ?: 25
                                )
                                roomTitle = ""
                                roomCode = ""
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = ManifoldIndigo),
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("Create & Open Room") }
                }
            }

            LazyColumn(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(data?.rooms ?: emptyList(), key = { it.code }) { r ->
                    Card(shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("${r.title} (${r.code})", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                            Text("${r.gameType.uppercase()} • Stake Ṁ${r.entryStake.toInt()} • ${r.members.size} joined • ${r.status.uppercase()}", fontSize = 12.sp)
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                listOf("open", "locked", "closed").forEach { st ->
                                    OutlinedButton(
                                        onClick = { scope.launch { onUpdateRoomStatus(r.code, st) } },
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp)
                                    ) { Text(st.uppercase(), fontSize = 11.sp) }
                                }
                            }
                        }
                    }
                }
            }
        } else {
            OutlinedTextField(
                value = search,
                onValueChange = { search = it },
                label = { Text("Search Player ID or Name") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            val filtered = (data?.users ?: emptyList()).filter {
                val q = search.trim().lowercase()
                q.isEmpty() || it.id.lowercase().contains(q) || it.displayName.lowercase().contains(q)
            }
            LazyColumn(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(filtered, key = { it.id }) { u ->
                    Card(shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("${u.displayName} (@${u.id})", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                Text("Ṁ${u.balance.toInt()}", color = ManifoldTealYes, fontWeight = FontWeight.Bold)
                            }
                            Text(
                                "${u.riskTier} • Top: ${u.favoriteGame} • Win: ${u.winRatePct}% • Status: ${u.status}",
                                fontSize = 11.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(
                                    onClick = { scope.launch { onAdjustUser(u.id, 500.0, null) } },
                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp)
                                ) { Text("+Ṁ500", fontSize = 11.sp, color = ManifoldTealYes) }
                                if (u.id != "superadmin") {
                                    OutlinedButton(
                                        onClick = {
                                            val next = if (u.status == "suspended") "active" else "suspended"
                                            scope.launch { onAdjustUser(u.id, null, next) }
                                        },
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp)
                                    ) {
                                        Text(
                                            if (u.status == "suspended") "Activate" else "Suspend",
                                            fontSize = 11.sp,
                                            color = ManifoldCoralNo
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
