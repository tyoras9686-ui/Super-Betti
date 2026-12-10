package com.manifold.india

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.manifold.india.data.*
import com.manifold.india.i18n.SUPPORTED_LANGUAGES
import com.manifold.india.i18n.tr
import com.manifold.india.ui.screens.*
import com.manifold.india.ui.theme.ManifoldTealYes
import com.manifold.india.ui.theme.ManifoldTheme
import kotlinx.coroutines.launch
import kotlin.math.floor

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            ManifoldTheme {
                ManifoldIndiaApp()
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ManifoldIndiaApp() {
    val api = remember { ArenaApiClient() }
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }

    var tab by remember { mutableStateOf(0) }
    var lang by remember { mutableStateOf("en") }
    var user by remember { mutableStateOf<UserProfile?>(null) }
    var adminSummary by remember { mutableStateOf<AdminSummary?>(null) }
    var matches by remember { mutableStateOf<List<CricketMatch>>(emptyList()) }
    var markets by remember { mutableStateOf<List<MarketItem>>(emptyList()) }
    var rooms by remember { mutableStateOf<List<RoomItem>>(emptyList()) }
    var spinMode by remember { mutableStateOf("balanced") }
    var spinConfig by remember { mutableStateOf<SpinConfig?>(null) }
    var aviatorState by remember { mutableStateOf<AviatorState?>(null) }
    var recentCrashes by remember { mutableStateOf<List<Double>>(emptyList()) }

    fun refreshAll() {
        scope.launch {
            runCatching {
                user = api.getMe()
                matches = api.getMatches()
                markets = api.getMarkets()
                rooms = api.getRooms()
                spinConfig = api.getSpinConfig(spinMode)
                val (av, hist) = api.getAviatorState()
                aviatorState = av
                recentCrashes = hist
            }.onFailure {
                snackbarHostState.showSnackbar(it.message ?: "Connection failed")
            }
        }
    }

    DisposableEffect(Unit) {
        refreshAll()
        api.connectWebSocket(
            onAviatorUpdate = { incoming ->
                aviatorState = if (incoming.roundNumber == 0 && aviatorState != null) {
                    aviatorState!!.copy(multiplier = incoming.multiplier, bets = incoming.bets, phase = "FLYING")
                } else {
                    incoming
                }
            },
            onFeedRefresh = { refreshAll() }
        )
        onDispose { api.disconnectWebSocket() }
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            TopAppBar(
                title = { Text("SUPER BETTI", fontWeight = FontWeight.Bold, letterSpacing = 1.5.sp) },
                actions = {
                    IconButton(onClick = { tab = 4 }) {
                        Icon(Icons.Default.GridOn, contentDescription = tr(lang, "mines"))
                    }
                    user?.let { u ->
                        if (u.balance < 500) {
                            TextButton(onClick = {
                                scope.launch {
                                    runCatching { user = api.refillCoins() }
                                }
                            }) { Text("+Refill") }
                        }
                        Surface(
                            color = ManifoldTealYes.copy(alpha = 0.16f),
                            shape = MaterialTheme.shapes.large,
                            modifier = Modifier.padding(end = 12.dp)
                        ) {
                            Text(
                                text = "Ṁ ${floor(u.balance).toInt()}",
                                color = ManifoldTealYes,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                            )
                        }
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar {
                val items = listOf(
                    Triple(tr(lang, "home"), Icons.Default.Home, 0),
                    Triple(tr(lang, "cricket"), Icons.Default.SportsCricket, 1),
                    Triple(tr(lang, "spin"), Icons.Default.Casino, 2),
                    Triple(tr(lang, "aviator"), Icons.Default.FlightTakeoff, 3),
                    Triple(tr(lang, "account"), Icons.Default.Person, 5),
                )
                items.forEach { (label, icon, idx) ->
                    NavigationBarItem(
                        selected = tab == idx,
                        onClick = { tab = idx },
                        icon = { Icon(icon, contentDescription = label) },
                        label = { Text(label, fontSize = 11.sp) }
                    )
                }
            }
        }
    ) { padding ->
        Box(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentAlignment = androidx.compose.ui.Alignment.TopCenter
        ) {
            Box(modifier = Modifier.widthIn(max = 720.dp).fillMaxSize()) {
            when (tab) {
                0, 1 -> MarketsScreen(
                    matches = matches,
                    markets = markets,
                    cricketOnly = tab == 1,
                    onSimBall = { matchId, outcome ->
                        scope.launch {
                            runCatching { api.simulateBall(matchId, outcome); refreshAll() }
                        }
                    },
                    onBet = { mkt, outcome, amt ->
                        scope.launch {
                            runCatching {
                                val bal = api.placeMarketBet(mkt.id, outcome, amt)
                                user = user?.copy(balance = bal)
                                refreshAll()
                            }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Error") }
                        }
                    }
                )
                2 -> SpinWheelScreen(
                    config = spinConfig,
                    selectedMode = spinMode,
                    onChangeMode = { mode ->
                        spinMode = mode
                        scope.launch {
                            runCatching { spinConfig = api.getSpinConfig(mode) }
                                .onFailure { snackbarHostState.showSnackbar(it.message ?: "Failed to load wheel") }
                        }
                    },
                    onPlaySpin = { stake, mode ->
                        val res = api.playSpin(stake, mode)
                        user = user?.copy(balance = res.newBalance)
                        res
                    },
                    onError = { msg -> snackbarHostState.showSnackbar(msg) }
                )
                3 -> AviatorScreen(
                    state = aviatorState,
                    recentCrashes = recentCrashes,
                    currentUserId = api.userId,
                    onPlaceBet = { stake, auto, slot ->
                        scope.launch {
                            runCatching {
                                val bal = api.placeAviatorBet(stake, auto, slot)
                                user = user?.copy(balance = bal)
                            }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Error") }
                        }
                    },
                    onCashOut = { betId ->
                        scope.launch {
                            runCatching {
                                val (won, bal) = api.cashoutAviator(betId)
                                user = user?.copy(balance = bal)
                                snackbarHostState.showSnackbar("Cashed out +Ṁ${won.toInt()}")
                            }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Error") }
                        }
                    }
                )
                4 -> MinesScreen(
                    onStart = { s, m -> api.startMines(s, m) },
                    onReveal = { t ->
                        val res = api.revealMine(t)
                        refreshAll()
                        res
                    },
                    onCashout = {
                        val res = api.cashoutMines()
                        refreshAll()
                        res
                    },
                    onError = { msg -> snackbarHostState.showSnackbar(msg) }
                )
                5 -> AccountScreen(
                    user = user,
                    lang = lang,
                    hasToken = !api.authToken.isNullOrBlank(),
                    rooms = rooms,
                    adminSummary = adminSummary,
                    onChangeLang = { next -> lang = next },
                    onQuickId = { pid, dname ->
                        runCatching {
                            user = api.quickLoginById(pid, dname, lang)
                            refreshAll()
                        }.onFailure { snackbarHostState.showSnackbar(it.message ?: "ID login failed") }
                    },
                    onLogin = { id, pw ->
                        runCatching {
                            val u = api.login(id, pw)
                            user = u
                            if (u.role == "admin") {
                                adminSummary = runCatching { api.getAdminOverview() }.getOrNull()
                            }
                            refreshAll()
                        }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Login failed") }
                    },
                    onBiometricLogin = { ident ->
                        val saved = BiometricHelper.getSavedCredential(context, ident)
                        if (saved == null) {
                            snackbarHostState.showSnackbar("No fingerprint credential saved on this device for that ID")
                        } else {
                            BiometricHelper.promptFingerprint(
                                context = context,
                                onSuccess = {
                                    scope.launch {
                                        runCatching {
                                            val u = api.loginBiometric(saved.first, saved.second)
                                            user = u
                                            if (u.role == "admin") {
                                                adminSummary = runCatching { api.getAdminOverview() }.getOrNull()
                                            }
                                            refreshAll()
                                        }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Biometric login failed") }
                                    }
                                },
                                onError = { msg -> scope.launch { snackbarHostState.showSnackbar(msg) } }
                            )
                        }
                    },
                    onEnableBiometric = {
                        val u = user
                        if (u != null) {
                            val cred = BiometricHelper.getOrCreateCredentialId(context, u.id)
                            BiometricHelper.promptFingerprint(
                                context = context,
                                onSuccess = {
                                    scope.launch {
                                        runCatching {
                                            user = api.registerBiometric(cred)
                                            snackbarHostState.showSnackbar("Fingerprint unlocked enabled")
                                        }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Failed") }
                                    }
                                },
                                onError = { msg -> scope.launch { snackbarHostState.showSnackbar(msg) } }
                            )
                        }
                    },
                    onRegister = { uname, dname, em, pw, bioLock ->
                        runCatching {
                            val cred = if (bioLock) BiometricHelper.getOrCreateCredentialId(context, uname) else null
                            user = api.register(uname, dname, em, pw, lang, bioLock, cred)
                            refreshAll()
                            snackbarHostState.showSnackbar("Account created! +Ṁ2,500")
                        }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Signup failed") }
                    },
                    onSaveProfile = { dname, nextLang ->
                        runCatching {
                            user = api.updateProfile(dname, nextLang)
                            lang = nextLang
                            snackbarHostState.showSnackbar("Saved")
                        }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Save failed") }
                    },
                    onCreateRoom = { title ->
                        runCatching {
                            val r = api.createRoom(title)
                            refreshAll()
                            snackbarHostState.showSnackbar("Room ${r.code} created")
                        }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Room failed") }
                    },
                    onJoinRoom = { code ->
                        runCatching {
                            val r = api.joinRoom(code)
                            refreshAll()
                            snackbarHostState.showSnackbar("Joined ${r.code}")
                        }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Join failed") }
                    },
                    onRefreshAdmin = {
                        runCatching { adminSummary = api.getAdminOverview() }
                    },
                    onLogout = {
                        api.authToken = null
                        api.userId = "player-you"
                        adminSummary = null
                        refreshAll()
                    }
                )
            }
            }
        }
    }
}
