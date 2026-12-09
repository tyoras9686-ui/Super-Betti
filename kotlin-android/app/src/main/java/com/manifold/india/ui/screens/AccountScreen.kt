package com.manifold.india.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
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
    onChangeLang: (String) -> Unit,
    onLogin: suspend (String, String) -> Unit,
    onRegister: suspend (String, String, String, String) -> Unit,
    onSaveProfile: suspend (String, String) -> Unit,
    onLogout: () -> Unit,
) {
    var mode by remember(hasToken) { mutableStateOf(if (hasToken) "profile" else "login") }
    var identifier by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var username by remember { mutableStateOf("") }
    var displayName by remember(user?.displayName) { mutableStateOf(user?.displayName ?: "") }
    var email by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(tr(lang, "account"), fontSize = 20.sp, fontWeight = FontWeight.Bold)

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("profile" to "Profile", "login" to tr(lang, "signIn"), "register" to tr(lang, "signUp")).forEach { (id, label) ->
                FilterChip(
                    selected = mode == id,
                    onClick = { mode = id },
                    label = { Text(label, fontSize = 12.sp) }
                )
            }
        }

        when (mode) {
            "profile" -> {
                user?.let { u ->
                    Card(shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("@${u.username}", fontWeight = FontWeight.Bold)
                            Text("Balance: Ṁ${u.balance.toInt()}", color = ManifoldTealYes, fontWeight = FontWeight.Bold)
                        }
                    }
                }
                OutlinedTextField(
                    value = displayName,
                    onValueChange = { displayName = it },
                    label = { Text("Display Name") },
                    modifier = Modifier.fillMaxWidth()
                )
                Text("Language", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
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
                    label = { Text("Username or Email") },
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
                ) { Text(tr(lang, "signIn")) }
            }

            "register" -> {
                OutlinedTextField(
                    value = username,
                    onValueChange = { username = it },
                    label = { Text("Username") },
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = displayName,
                    onValueChange = { displayName = it },
                    label = { Text("Full Name") },
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = { Text("Email (optional)") },
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = { Text("Password (min 6 chars)") },
                    visualTransformation = PasswordVisualTransformation(),
                    modifier = Modifier.fillMaxWidth()
                )
                Button(
                    onClick = { scope.launch { onRegister(username, displayName, email, password) } },
                    colors = ButtonDefaults.buttonColors(containerColor = ManifoldTealYes),
                    modifier = Modifier.fillMaxWidth()
                ) { Text("${tr(lang, "signUp")} (+Ṁ2,500)") }
            }
        }
    }
}
