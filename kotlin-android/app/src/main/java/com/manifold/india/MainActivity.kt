package com.manifold.india

import android.content.Context
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.manifold.india.data.*
import com.manifold.india.i18n.tr
import com.manifold.india.ui.screens.*
import com.manifold.india.ui.theme.ManifoldTealYes
import com.manifold.india.ui.theme.ManifoldTheme
import kotlinx.coroutines.delay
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
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences("super_betti_prefs", Context.MODE_PRIVATE) }
    val api = remember { ArenaApiClient(context) }
    val scope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }

    // Tabs: 0=Home, 1=Cricket, 2=Rooms, 3=GamesHub (Spin/Aviator/Mines), 4=Account, 5=Admin
    var tab by remember { mutableStateOf(0) }
    var gameSubTab by remember { mutableStateOf(0) } // 0=Spin, 1=Aviator, 2=Mines, 3=Cards
    var showGuides by remember { mutableStateOf(false) }
    var showTutorial by remember { mutableStateOf(!prefs.getBoolean("onboarding_done_v1", false)) }
    var lang by remember { mutableStateOf("en") }
    var user by remember { mutableStateOf<UserProfile?>(null) }
    var matches by remember { mutableStateOf<List<CricketMatch>>(emptyList()) }
    var microBets by remember { mutableStateOf<List<CricketMicroBet>>(emptyList()) }
    var markets by remember { mutableStateOf<List<MarketItem>>(emptyList()) }
    var rooms by remember { mutableStateOf<List<RoomItem>>(emptyList()) }
    var adminData by remember { mutableStateOf<AdminDashboardData?>(null) }
    var spinMode by remember { mutableStateOf("balanced") }
    var spinConfig by remember { mutableStateOf<SpinConfig?>(null) }
    var aviatorState by remember { mutableStateOf<AviatorState?>(null) }
    var recentCrashes by remember { mutableStateOf<List<Double>>(emptyList()) }

    fun refreshAll() {
        scope.launch {
            runCatching {
                user = api.getMe()
                matches = api.getMatches()
                microBets = api.getCricketMicroBets()
                markets = api.getMarkets()
                rooms = api.getRooms()
                spinConfig = api.getSpinConfig(spinMode)
                val (av, hist) = api.getAviatorState()
                aviatorState = av
                recentCrashes = hist
                if (user?.role == "admin") {
                    adminData = runCatching { api.getAdminDashboard() }.getOrNull()
                }
            }.onFailure {
                snackbarHostState.showSnackbar(it.message ?: "Unable to load data")
            }
        }
    }

    LaunchedEffect(tab, gameSubTab) {
        while (tab == 3 && gameSubTab == 1) {
            runCatching {
                val (av, hist) = api.getAviatorState()
                aviatorState = av
                recentCrashes = hist
                user = api.getMe()
            }
            delay(160L)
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
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Image(
                            painter = painterResource(id = R.drawable.ic_super_betti_logo),
                            contentDescription = "Super Betti",
                            modifier = Modifier.size(26.dp)
                        )
                        Text("SUPER BETTI", fontWeight = FontWeight.ExtraBold, letterSpacing = 1.sp, fontSize = 18.sp)
                    }
                },
                actions = {
                    IconButton(onClick = { showGuides = true }) {
                        Icon(Icons.Default.HelpOutline, contentDescription = tr(lang, "guides"))
                    }
                    if (user?.role == "admin") {
                        IconButton(onClick = { tab = 5 }) {
                            Icon(Icons.Default.AdminPanelSettings, contentDescription = tr(lang, "admin"))
                        }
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
                            modifier = Modifier.padding(end = 10.dp)
                        ) {
                            Text(
                                text = "Ṁ ${floor(u.balance).toInt()}",
                                color = ManifoldTealYes,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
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
                    Triple(tr(lang, "rooms"), Icons.Default.Groups, 2),
                    Triple(tr(lang, "games"), Icons.Default.Casino, 3),
                    Triple(tr(lang, "account"), Icons.Default.Person, 4),
                )
                items.forEach { (label, icon, idx) ->
                    NavigationBarItem(
                        selected = tab == idx,
                        onClick = { tab = idx },
                        icon = { Icon(icon, contentDescription = label) },
                        label = { Text(label, fontSize = 11.sp, maxLines = 1) }
                    )
                }
            }
        }
    ) { padding ->
        Box(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentAlignment = Alignment.TopCenter
        ) {
            Box(modifier = Modifier.widthIn(max = 720.dp).fillMaxSize()) {
                when (tab) {
                    0, 1 -> MarketsScreen(
                        matches = matches,
                        markets = markets,
                        microBets = microBets,
                        cricketOnly = tab == 1,
                        onSimBall = { matchId, outcome ->
                            scope.launch {
                                runCatching { api.simulateBall(matchId, outcome); refreshAll() }
                            }
                        },
                        onSimOver = { matchId ->
                            scope.launch {
                                runCatching {
                                    api.simulateOver(matchId)
                                    refreshAll()
                                    snackbarHostState.showSnackbar("Over completed & settled!")
                                }
                            }
                        },
                        onPlaceMicroBet = { matchId, sc, tOver, pick, amt, autoBowl ->
                            runCatching {
                                val (bet, bal) = api.placeCricketMicroBet(matchId, sc, tOver, pick, amt, autoBowl)
                                user = user?.copy(balance = bal)
                                refreshAll()
                                val msg = when (bet.status) {
                                    "WON" -> "WON +Ṁ${bet.payout.toInt()} (${bet.actualOutcome ?: bet.pick})!"
                                    "LOST" -> "Missed (${bet.actualOutcome ?: bet.pick}) • 8% Coinback added"
                                    else -> "Locked ${if (sc == "ball") "Next Ball" else "Over #$tOver"}: $pick"
                                }
                                snackbarHostState.showSnackbar(msg)
                            }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Prediction failed") }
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
                    2 -> RoomsScreen(
                        rooms = rooms,
                        balance = user?.balance ?: 0.0,
                        onRefresh = { refreshAll() },
                        onJoinRoom = { code ->
                            val r = api.joinRoom(code)
                            refreshAll()
                            r
                        },
                        onPlayInRoom = { code, stake, pick ->
                            runCatching {
                                val (r, u) = api.playInRoom(code, stake, pick)
                                user = u
                                rooms = rooms.map { if (it.code == r.code) r else it }
                                val latest = r.plays.firstOrNull()
                                if (latest != null) {
                                    val msg = if (latest.payout > 0) "Won +Ṁ${latest.payout.toInt()} (${latest.multiplier}x)" else "0x — 8% Coinback added"
                                    snackbarHostState.showSnackbar(msg)
                                }
                            }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Play failed") }
                        }
                    )
                    3 -> Column(modifier = Modifier.fillMaxSize()) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            listOf(
                                0 to tr(lang, "spin"),
                                1 to tr(lang, "aviator"),
                                2 to tr(lang, "mines"),
                                3 to tr(lang, "cards"),
                            ).forEach { (idx, label) ->
                                FilterChip(
                                    selected = gameSubTab == idx,
                                    onClick = { gameSubTab = idx },
                                    label = { Text(label, fontSize = 11.sp, maxLines = 1) },
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                        when (gameSubTab) {
                            0 -> SpinWheelScreen(
                                config = spinConfig,
                                selectedMode = spinMode,
                                onChangeMode = { mode ->
                                    spinMode = mode
                                    scope.launch {
                                        runCatching { spinConfig = api.getSpinConfig(mode) }
                                            .onFailure { snackbarHostState.showSnackbar(it.message ?: "Failed") }
                                    }
                                },
                                onPlaySpin = { stake, mode ->
                                    val res = api.playSpin(stake, mode)
                                    user = api.getMe()
                                    res
                                },
                                onError = { msg -> snackbarHostState.showSnackbar(msg) }
                            )
                            1 -> AviatorScreen(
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
                            2 -> MinesScreen(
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
                            else -> CardTablesScreen(
                                onPlayCard = { gType, pick, stake ->
                                    val res = api.playCardGame(gType, pick, stake)
                                    user = user?.copy(balance = res.newBalance)
                                    res
                                },
                                onError = { msg -> snackbarHostState.showSnackbar(msg) }
                            )
                        }
                    }
                    4 -> AccountScreen(
                        user = user,
                        lang = lang,
                        hasToken = !api.authToken.isNullOrBlank(),
                        serverUrl = api.baseUrl,
                        isOffline = api.useOffline,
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
                                    adminData = runCatching { api.getAdminDashboard() }.getOrNull()
                                    tab = 5
                                }
                                refreshAll()
                            }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Login failed") }
                        },
                        onBiometricLogin = { ident ->
                            val saved = BiometricHelper.getSavedCredential(context, ident)
                            if (saved == null) {
                                snackbarHostState.showSnackbar("No saved fingerprint for that ID")
                            } else {
                                BiometricHelper.promptFingerprint(
                                    context = context,
                                    onSuccess = {
                                        scope.launch {
                                            runCatching {
                                                val u = api.loginBiometric(saved.first, saved.second)
                                                user = u
                                                if (u.role == "admin") {
                                                    adminData = runCatching { api.getAdminDashboard() }.getOrNull()
                                                    tab = 5
                                                }
                                                refreshAll()
                                            }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Biometric failed") }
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
                                                snackbarHostState.showSnackbar("Fingerprint lock enabled")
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
                        onClaimCashback = {
                            runCatching {
                                val (u, amt) = api.claimCashback()
                                user = u
                                snackbarHostState.showSnackbar("Claimed +Ṁ${amt.toInt()} Coinback!")
                            }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Claim failed") }
                        },
                        onOpenAdmin = { tab = 5 },
                        onSaveServerUrl = { nextUrl ->
                            api.baseUrl = nextUrl
                            refreshAll()
                            scope.launch { snackbarHostState.showSnackbar("Server updated") }
                        },
                        onLogout = {
                            api.authToken = null
                            api.userId = "player-you"
                            adminData = null
                            refreshAll()
                        }
                    )
                    5 -> AdminScreen(
                        data = adminData,
                        onRefresh = {
                            runCatching { adminData = api.getAdminDashboard() }
                                .onFailure { snackbarHostState.showSnackbar(it.message ?: "Admin access required") }
                        },
                        onCreateRoom = { title, code, gType, stake, maxP ->
                            runCatching {
                                val r = api.createAdminRoom(title, code, gType, stake, maxP)
                                refreshAll()
                                snackbarHostState.showSnackbar("Created room ${r.code}")
                            }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Create failed") }
                        },
                        onUpdateRoomStatus = { code, st ->
                            runCatching {
                                api.updateAdminRoom(code, st)
                                refreshAll()
                                snackbarHostState.showSnackbar("Room $code -> $st")
                            }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Update failed") }
                        },
                        onAdjustUser = { tid, delta, st ->
                            runCatching {
                                api.adminUserAction(tid, delta, st)
                                refreshAll()
                                snackbarHostState.showSnackbar("User updated")
                            }.onFailure { snackbarHostState.showSnackbar(it.message ?: "Failed") }
                        }
                    )
                }
            }
        }
    }

    if (showGuides) {
        val initialGuide = when (tab) {
            0, 1 -> "cricket_ball"
            2 -> "rooms"
            3 -> when (gameSubTab) {
                0 -> "spin"
                1 -> "aviator"
                2 -> "mines"
                else -> "teenpatti"
            }
            else -> "cricket_ball"
        }
        GameGuideDialog(
            initialGuideId = initialGuide,
            onDismiss = { showGuides = false },
            onReplayTutorial = { showTutorial = true },
        )
    }

    if (showTutorial) {
        FirstUserTutorialDialog(
            onFinish = {
                prefs.edit().putBoolean("onboarding_done_v1", true).apply()
                showTutorial = false
            },
            onBrowseGuides = { showGuides = true },
        )
    }
}
