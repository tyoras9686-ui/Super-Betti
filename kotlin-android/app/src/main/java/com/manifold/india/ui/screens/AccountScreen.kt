package com.manifold.india.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.manifold.india.data.AdminSummary
import com.manifold.india.data.RoomItem
import com.manifold.india.data.UserProfile
import com.manifold.india.i18n.SUPPORTED_LANGUAGES
import com.manifold.india.i18n.tr
import com.manifold.india.ui.theme.ManifoldCoralNo
import com.manifold.india.ui.theme.ManifoldTealYes
import kotlinx.coroutines.launch

@Composable
fun AccountScreen(
    user: UserProfile?,
    lang: String,
    hasToken: Boolean,
    rooms: List<RoomItem>,
    adminSummary: AdminSummary?,
    onChangeLang: (String) -> Unit,
    onQuickId: suspend (String, String) -> Unit,
    onLogin: suspend (String, String) -> Unit,
    onBiometricLogin: suspend (String) -> Unit,
    onEnableBiometric: suspend () -> Unit,
    onRegister: suspend (String, String, String, String, Boolean) -> Unit,
    onSaveProfile: suspend (String, String) -> Unit,
    onCreateRoom: suspend (String) -> Unit,
    onJoinRoom: suspend (String) -> Unit,
    onRefreshAdmin: suspend () -> Unit,
    onLogout: () -> Unit,
) {
    var mode by remember(hasToken) { mutableStateOf(if (hasToken) "profile" else "login") }
    var quickId by remember { mutableStateOf("") }
    var quickName by remember { mutableStateOf("") }
    var identifier by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var username by remember { mutableStateOf("") }
    var bioLockSignup by remember { mutableStateOf(true) }
    var displayName by remember(user?.displayName) { mutableStateOf(user?.displayName ?: "") }
    var email by remember { mutableStateOf("") }
    var roomTitle by remember { mutableStateOf("") }
    var joinCode by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        user?.let { u ->
            Card(shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column {
                        Text(u.displayName, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                        Text("ID: ${u.id}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Text("Ṁ${u.balance.toInt()}", color = ManifoldTealYes, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                }
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf(
                "id" to "ID Only",
                "rooms" to "Rooms",
                "profile" to "Profile",
                "login" to tr(lang, "signIn"),
            ).forEach { (id, label) ->
                FilterChip(
                    selected = mode == id,
                    onClick = { mode = id },
                    label = { Text(label, fontSize = 11.sp) }
                )
            }
        }

        when (mode) {
            "id" -> {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Play with Player ID", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                    TextButton(onClick = { quickId = "sb_${(1000..9999).random()}" }) {
                        Text("Generate ID")
                    }
                }
                OutlinedTextField(
                    value = quickId,
                    onValueChange = { quickId = it },
                    label = { Text("Player ID (e.g. rohit_07)") },
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = quickName,
                    onValueChange = { quickName = it },
                    label = { Text("Display Name (optional)") },
                    modifier = Modifier.fillMaxWidth()
                )
                Button(
                    onClick = { scope.launch { onQuickId(quickId, quickName) } },
                    colors = ButtonDefaults.buttonColors(containerColor = ManifoldTealYes),
                    modifier = Modifier.fillMaxWidth()
                ) { Text("Play with This ID (+Ṁ2,500)") }
            }

            "rooms" -> {
                Text("Play Together Rooms", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = roomTitle,
                        onValueChange = { roomTitle = it },
                        label = { Text("Room Name") },
                        modifier = Modifier.weight(1f)
                    )
                    Button(onClick = { scope.launch { onCreateRoom(roomTitle); roomTitle = "" } }) {
                        Text("Create")
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = joinCode,
                        onValueChange = { joinCode = it },
                        label = { Text("Code (IPL-7070)") },
                        modifier = Modifier.weight(1f)
                    )
                    Button(
                        onClick = { scope.launch { onJoinRoom(joinCode); joinCode = "" } },
                        colors = ButtonDefaults.buttonColors(containerColor = ManifoldTealYes)
                    ) { Text("Join") }
                }
                rooms.forEach { r ->
                    Card(shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth()) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("${r.title} (${r.code})", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                                Text(r.members.joinToString(", "), fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            TextButton(onClick = { scope.launch { onJoinRoom(r.code) } }) { Text("Join") }
                        }
                    }
                }
            }

            "profile" -> {
                OutlinedTextField(
                    value = displayName,
                    onValueChange = { displayName = it },
                    label = { Text("Display Name") },
                    modifier = Modifier.fillMaxWidth()
                )
                Text("Language", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    SUPPORTED_LANGUAGES.forEach { opt ->
                        FilterChip(
                            selected = lang == opt.code,
                            onClick = { onChangeLang(opt.code) },
                            label = { Text(opt.label, fontSize = 12.sp) }
                        )
                    }
                }
                Button(
                    onClick = { scope.launch { onSaveProfile(displayName, lang) } },
                    modifier = Modifier.fillMaxWidth()
                ) { Text(tr(lang, "saveProfile")) }

                if (user?.biometricEnabled == false) {
                    OutlinedButton(
                        onClick = { scope.launch { onEnableBiometric() } },
                        modifier = Modifier.fillMaxWidth()
                    ) { Text("Enable Fingerprint Unlock") }
                }

                if (user?.role == "admin") {
                    Card(shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("Admin Live Overview", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                TextButton(onClick = { scope.launch { onRefreshAdmin() } }) { Text("Refresh") }
                            }
                            adminSummary?.let { s ->
                                Text("Players: ${s.humanUsers} • Fingerprint: ${s.biometricUsers}", fontSize = 12.sp)
                                Text("Live Cricket: ${s.liveMatches} • Open Markets: ${s.openMarkets}", fontSize = 12.sp)
                                Text("Total Rounds: ${s.totalRounds} • Volume: Ṁ${s.totalVolume.toInt()}", fontSize = 12.sp)
                            }
                        }
                    }
                }

                if (hasToken) {
                    OutlinedButton(
                        onClick = onLogout,
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = ManifoldCoralNo)
                    ) { Text(tr(lang, "signOut")) }
                }
            }

            "login" -> {
                OutlinedTextField(
                    value = identifier,
                    onValueChange = { identifier = it },
                    label = { Text("Player ID, Email, or Admin ID") },
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = { Text("Password") },
                    visualTransformation = PasswordVisualTransformation(),
                    modifier = Modifier.fillMaxWidth()
                )
                Button(
                    onClick = { scope.launch { onLogin(identifier, password) } },
                    modifier = Modifier.fillMaxWidth()
                ) { Text("${tr(lang, "signIn")} (Player / Admin)") }
                OutlinedButton(
                    onClick = { scope.launch { onBiometricLogin(identifier) } },
                    modifier = Modifier.fillMaxWidth()
                ) { Text("Unlock with Fingerprint") }

                HorizontalDivider()
                Text("Create Account (ID + Password + Fingerprint)", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                OutlinedTextField(
                    value = username,
                    onValueChange = { username = it },
                    label = { Text("Player ID (e.g. rohan_07)") },
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = { Text("Email (optional)") },
                    modifier = Modifier.fillMaxWidth()
                )
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = bioLockSignup, onCheckedChange = { bioLockSignup = it })
                    Text("Enable Fingerprint Lock", fontSize = 12.sp)
                }
                Button(
                    onClick = { scope.launch { onRegister(username, displayName.ifBlank { username }, email, password, bioLockSignup) } },
                    colors = ButtonDefaults.buttonColors(containerColor = ManifoldTealYes),
                    modifier = Modifier.fillMaxWidth()
                ) { Text("${tr(lang, "signUp")} (+Ṁ2,500)") }
            }
        }
    }
}
