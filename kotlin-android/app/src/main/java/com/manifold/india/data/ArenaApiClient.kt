package com.manifold.india.data

import android.content.Context
import com.manifold.india.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

class ArenaApiClient(
    context: Context,
    var userId: String = "player-you",
    var authToken: String? = null,
) {
    private val prefs = context.getSharedPreferences("super_betti_net", Context.MODE_PRIVATE)
    private val offline = OfflineArenaStore(context)

    var baseUrl: String
        get() = prefs.getString("api_base", BuildConfig.API_BASE_URL) ?: BuildConfig.API_BASE_URL
        set(value) {
            prefs.edit().putString("api_base", value.trim().trimEnd('/')).apply()
            useOffline = false
        }

    var useOffline: Boolean = false
        private set

    private val client = OkHttpClient.Builder()
        .connectTimeout(1400, TimeUnit.MILLISECONDS)
        .readTimeout(4000, TimeUnit.MILLISECONDS)
        .build()

    private val jsonMedia = "application/json; charset=utf-8".toMediaType()
    private var webSocket: WebSocket? = null

    fun connectWebSocket(
        onAviatorUpdate: (AviatorState) -> Unit,
        onFeedRefresh: () -> Unit,
    ) {
        if (useOffline) return
        val wsUrl = baseUrl.replaceFirst("^http".toRegex(), "ws") + "/ws"
        val req = Request.Builder().url(wsUrl).build()
        webSocket = client.newWebSocket(req, object : WebSocketListener() {
            override fun onMessage(webSocket: WebSocket, text: String) {
                runCatching {
                    val root = JSONObject(text)
                    val type = root.optString("type")
                    val payload = root.optJSONObject("payload") ?: return
                    when (type) {
                        "init" -> payload.optJSONObject("aviator")?.let { onAviatorUpdate(parseAviator(it)) }
                        "aviator:state" -> onAviatorUpdate(parseAviator(payload))
                        "aviator:tick" -> onAviatorUpdate(parseAviatorTick(payload))
                        "cricket:update", "market:bet", "market:resolved", "room:update" -> onFeedRefresh()
                    }
                }
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: okhttp3.Response?) {
                useOffline = true
            }
        })
    }

    fun disconnectWebSocket() {
        webSocket?.close(1000, "closed")
        webSocket = null
    }

    private inline fun <T> withFallback(remoteCall: () -> T, localCall: () -> T): T {
        if (useOffline) return localCall()
        return try {
            remoteCall()
        } catch (_: IOException) {
            useOffline = true
            localCall()
        }
    }

    suspend fun getMe(): UserProfile = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = { parseUser(getJson("/api/me").getJSONObject("user")) },
            localCall = { offline.getMe(userId) }
        )
    }

    suspend fun refillCoins(): UserProfile = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = { parseUser(postJson("/api/me/refill", JSONObject()).getJSONObject("user")) },
            localCall = { offline.refill(userId) }
        )
    }

    suspend fun claimCashback(): Pair<UserProfile, Double> = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val res = postJson("/api/me/cashback", JSONObject())
                parseUser(res.getJSONObject("user")) to res.getDouble("claimed")
            },
            localCall = { offline.claimCashback(userId) }
        )
    }

    suspend fun getMatches(): List<CricketMatch> = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val arr = getJson("/api/cricket/matches").getJSONArray("matches")
                List(arr.length()) { i ->
                    val m = arr.getJSONObject(i)
                    val rbArr = m.optJSONArray("recentBalls")
                    val recent = if (rbArr != null) List(rbArr.length()) { j -> rbArr.getString(j) } else emptyList()
                    val clock = m.optJSONObject("clock")
                    val obArr = clock?.optJSONArray("overBalls")
                    val overBalls = if (obArr != null) List(obArr.length()) { j -> obArr.getString(j) } else emptyList()
                    CricketMatch(
                        id = m.getString("id"),
                        title = m.getString("title"),
                        league = m.getString("league"),
                        teamA = m.getString("team_a"),
                        teamB = m.getString("team_b"),
                        teamAShort = m.getString("team_a_short"),
                        teamBShort = m.getString("team_b_short"),
                        venue = m.getString("venue"),
                        status = m.getString("status"),
                        scoreA = m.getInt("score_a"),
                        wicketsA = m.getInt("wickets_a"),
                        ballsA = m.getInt("balls_a"),
                        scoreB = m.getInt("score_b"),
                        wicketsB = m.getInt("wickets_b"),
                        ballsB = m.getInt("balls_b"),
                        fairWinProbA = m.getDouble("fair_win_prob_a"),
                        lastBallEvent = m.getString("last_ball_event"),
                        crr = m.optDouble("crr", 0.0),
                        rrr = if (m.isNull("rrr")) null else m.optDouble("rrr"),
                        recentBalls = recent,
                        innings = m.optInt("innings", 1),
                        nextBallLabel = clock?.optString("nextBallLabel", "0.1") ?: "0.1",
                        currentOver = clock?.optInt("currentOver", 1) ?: 1,
                        ballsInOver = clock?.optInt("ballsInCurrentOver", 0) ?: 0,
                        overBalls = overBalls,
                        currentOverRuns = clock?.optInt("currentOverRuns", 0) ?: 0,
                    )
                }
            },
            localCall = { offline.getMatches() }
        )
    }

    suspend fun simulateBall(matchId: String, outcome: String? = null): Unit = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val body = JSONObject().apply { if (outcome != null) put("outcome", outcome) }
                postJson("/api/cricket/matches/$matchId/ball", body)
                Unit
            },
            localCall = { offline.simulateBall(matchId, outcome) }
        )
    }

    suspend fun simulateOver(matchId: String): Unit = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                postJson("/api/cricket/matches/$matchId/over", JSONObject())
                Unit
            },
            localCall = { offline.simulateOver(matchId) }
        )
    }

    suspend fun getCricketMicroBets(matchId: String? = null): List<CricketMicroBet> = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val q = if (matchId != null) "?matchId=$matchId" else ""
                val arr = getJson("/api/cricket/micro-bets$q").getJSONArray("bets")
                List(arr.length()) { i -> parseMicroBet(arr.getJSONObject(i)) }
            },
            localCall = { offline.getCricketMicroBets(userId, matchId) }
        )
    }

    suspend fun placeCricketMicroBet(
        matchId: String,
        scope: String,
        targetOver: Int?,
        pick: String,
        stake: Double,
        autoBowl: Boolean = false,
    ): Pair<CricketMicroBet, Double> = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val res = postJson("/api/cricket/matches/$matchId/micro-bet", JSONObject().apply {
                    put("scope", scope)
                    if (targetOver != null) put("targetOver", targetOver)
                    put("pick", pick)
                    put("stake", stake)
                    put("autoBowl", autoBowl)
                })
                parseMicroBet(res.getJSONObject("bet")) to res.getJSONObject("user").getDouble("balance")
            },
            localCall = { offline.placeCricketMicroBet(userId, matchId, scope, targetOver, pick, stake, autoBowl) }
        )
    }

    private fun parseMicroBet(b: JSONObject) = CricketMicroBet(
        id = b.getString("id"),
        matchId = b.optString("match_id", b.optString("matchId", "")),
        scope = b.optString("scope", "ball"),
        targetOver = b.optInt("target_over", 1),
        targetBall = if (b.isNull("target_ball")) null else b.optInt("target_ball"),
        pick = b.getString("pick"),
        stake = b.getDouble("stake"),
        multiplier = b.getDouble("multiplier"),
        status = b.optString("status", "PENDING"),
        payout = b.optDouble("payout", 0.0),
        actualOutcome = if (b.isNull("actual_outcome")) null else b.optString("actual_outcome"),
    )

    suspend fun getMarkets(category: String? = null): List<MarketItem> = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val path = if (category != null) "/api/markets?category=$category" else "/api/markets"
                val arr = getJson(path).getJSONArray("markets")
                List(arr.length()) { i -> parseMarket(arr.getJSONObject(i)) }
            },
            localCall = { offline.getMarkets(category) }
        )
    }

    suspend fun placeMarketBet(marketId: String, outcome: String, amount: Double): Double =
        withContext(Dispatchers.IO) {
            withFallback(
                remoteCall = {
                    val res = postJson(
                        "/api/markets/$marketId/bet",
                        JSONObject().put("outcome", outcome).put("amount", amount)
                    )
                    res.getJSONObject("user").getDouble("balance")
                },
                localCall = { offline.placeMarketBet(userId, marketId, outcome, amount) }
            )
        }

    suspend fun getSpinConfig(riskMode: String): SpinConfig = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val obj = getJson("/api/games/spin/config?riskMode=$riskMode")
                val arr = obj.getJSONArray("segments")
                SpinConfig(
                    riskMode = obj.getString("riskMode"),
                    theoreticalRtp = obj.getDouble("theoreticalRtp"),
                    houseEdge = obj.getDouble("houseEdge"),
                    segments = List(arr.length()) { i ->
                        val s = arr.getJSONObject(i)
                        SpinSegment(
                            index = s.getInt("index"),
                            id = s.getString("id"),
                            weight = s.getInt("weight"),
                            probability = s.getDouble("probability"),
                            multiplier = s.getDouble("multiplier"),
                            label = s.getString("label"),
                            colorHex = s.getString("color"),
                        )
                    }
                )
            },
            localCall = { offline.getSpinConfig(riskMode) }
        )
    }

    suspend fun playSpin(stake: Double, riskMode: String): SpinResult = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val res = postJson(
                    "/api/games/spin/play",
                    JSONObject().put("stake", stake).put("riskMode", riskMode)
                )
                val s = res.getJSONObject("segment")
                SpinResult(
                    segment = SpinSegment(
                        index = s.getInt("index"),
                        id = s.getString("id"),
                        weight = s.getInt("weight"),
                        probability = s.getDouble("probability"),
                        multiplier = s.getDouble("multiplier"),
                        label = s.getString("label"),
                        colorHex = s.getString("color"),
                    ),
                    stake = res.getDouble("stake"),
                    payout = res.getDouble("payout"),
                    netProfit = res.getDouble("netProfit"),
                    newBalance = res.getJSONObject("user").getDouble("balance"),
                )
            },
            localCall = { offline.playSpin(userId, stake, riskMode) }
        )
    }

    suspend fun getAviatorState(): Pair<AviatorState, List<Double>> = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val res = getJson("/api/games/aviator/state")
                val state = parseAviator(res.getJSONObject("state"))
                val histArr = res.optJSONArray("recentCrashes")
                val crashes = if (histArr != null) {
                    List(histArr.length()) { i -> histArr.getJSONObject(i).getDouble("crashPoint") }
                } else emptyList()
                state to crashes
            },
            localCall = { offline.getAviatorState() }
        )
    }

    suspend fun placeAviatorBet(stake: Double, autoCashout: Double?, slot: String): Double =
        withContext(Dispatchers.IO) {
            withFallback(
                remoteCall = {
                    val body = JSONObject().put("stake", stake).put("slot", slot)
                    if (autoCashout != null) body.put("autoCashout", autoCashout)
                    postJson("/api/games/aviator/bet", body).getJSONObject("user").getDouble("balance")
                },
                localCall = { offline.placeAviatorBet(userId, stake, autoCashout, slot) }
            )
        }

    suspend fun cashoutAviator(betId: String? = null): Pair<Double, Double> = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val body = JSONObject().apply { if (betId != null) put("betId", betId) }
                val res = postJson("/api/games/aviator/cashout", body)
                val arr = res.getJSONArray("cashed")
                var total = 0.0
                for (i in 0 until arr.length()) total += arr.getJSONObject(i).getDouble("payout")
                total to res.getJSONObject("user").getDouble("balance")
            },
            localCall = { offline.cashoutAviator(userId, betId) }
        )
    }

    suspend fun startMines(stake: Double, minesCount: Int): JSONObject = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = { postJson("/api/games/mines/start", JSONObject().put("stake", stake).put("minesCount", minesCount)) },
            localCall = { offline.startMines(userId, stake, minesCount) }
        )
    }

    suspend fun revealMine(tile: Int): JSONObject = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = { postJson("/api/games/mines/reveal", JSONObject().put("tile", tile)) },
            localCall = { offline.revealMine(userId, tile) }
        )
    }

    suspend fun cashoutMines(): JSONObject = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = { postJson("/api/games/mines/cashout", JSONObject()) },
            localCall = { offline.cashoutMines(userId) }
        )
    }

    suspend fun quickLoginById(playerId: String, displayName: String, lang: String): UserProfile =
        withContext(Dispatchers.IO) {
            withFallback(
                remoteCall = {
                    val res = postJson(
                        "/api/auth/quick-id",
                        JSONObject().put("playerId", playerId).put("displayName", displayName).put("preferredLang", lang)
                    )
                    authToken = res.getString("token")
                    parseUser(res.getJSONObject("user")).also { userId = it.id }
                },
                localCall = {
                    offline.quickId(playerId, displayName).also {
                        userId = it.id
                        authToken = "local_${it.id}"
                    }
                }
            )
        }

    suspend fun getRooms(): List<RoomItem> = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val arr = getJson("/api/rooms").getJSONArray("rooms")
                List(arr.length()) { i -> parseRoom(arr.getJSONObject(i)) }
            },
            localCall = { offline.getRooms() }
        )
    }

    suspend fun createAdminRoom(title: String, codeOpt: String?, gameType: String, stake: Double, maxPlayers: Int): RoomItem =
        withContext(Dispatchers.IO) {
            withFallback(
                remoteCall = {
                    val body = JSONObject()
                        .put("title", title)
                        .put("gameType", gameType)
                        .put("entryStake", stake)
                        .put("maxPlayers", maxPlayers)
                    if (!codeOpt.isNullOrBlank()) body.put("code", codeOpt.trim().uppercase())
                    parseRoom(postJson("/api/rooms", body).getJSONObject("room"))
                },
                localCall = { offline.createRoom(userId, title, codeOpt, gameType, stake, maxPlayers) }
            )
        }

    suspend fun updateAdminRoom(code: String, status: String): RoomItem = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                parseRoom(patchJson("/api/admin/rooms/${code.trim().uppercase()}", JSONObject().put("status", status)).getJSONObject("room"))
            },
            localCall = { offline.updateAdminRoom(code, status) }
        )
    }

    suspend fun joinRoom(code: String): RoomItem = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                parseRoom(postJson("/api/rooms/${code.trim().uppercase()}/join", JSONObject()).getJSONObject("room"))
            },
            localCall = { offline.joinRoom(userId, code) }
        )
    }

    suspend fun playInRoom(code: String, stake: Double, pick: String): Pair<RoomItem, UserProfile> =
        withContext(Dispatchers.IO) {
            withFallback(
                remoteCall = {
                    val res = postJson(
                        "/api/rooms/${code.trim().uppercase()}/play",
                        JSONObject().put("stake", stake).put("pick", pick)
                    )
                    parseRoom(res.getJSONObject("room")) to parseUser(res.getJSONObject("user"))
                },
                localCall = { offline.playInRoom(userId, code, stake, pick) }
            )
        }

    suspend fun register(
        username: String,
        displayName: String,
        email: String,
        password: String,
        lang: String,
        biometricEnabled: Boolean = false,
        credentialId: String? = null,
    ): UserProfile = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val body = JSONObject()
                    .put("username", username)
                    .put("displayName", displayName)
                    .put("email", email)
                    .put("password", password)
                    .put("preferredLang", lang)
                    .put("biometricEnabled", biometricEnabled)
                if (credentialId != null) body.put("credentialId", credentialId)
                val res = postJson("/api/auth/register", body)
                authToken = res.getString("token")
                parseUser(res.getJSONObject("user")).also { userId = it.id }
            },
            localCall = {
                offline.register(username, displayName, password, biometricEnabled, credentialId).also {
                    userId = it.id
                    authToken = "local_${it.id}"
                }
            }
        )
    }

    suspend fun login(identifier: String, password: String): UserProfile = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val res = postJson("/api/auth/login", JSONObject().put("identifier", identifier).put("password", password))
                authToken = res.getString("token")
                parseUser(res.getJSONObject("user")).also { userId = it.id }
            },
            localCall = {
                offline.login(identifier, password).also {
                    userId = it.id
                    authToken = "local_${it.id}"
                }
            }
        )
    }

    suspend fun registerBiometric(credentialId: String): UserProfile = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val res = postJson("/api/auth/biometric/register", JSONObject().put("credentialId", credentialId).put("deviceLabel", "Android Biometric"))
                parseUser(res.getJSONObject("user"))
            },
            localCall = { offline.registerBiometric(userId, credentialId) }
        )
    }

    suspend fun loginBiometric(identifier: String, credentialId: String): UserProfile = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val res = postJson("/api/auth/biometric/login", JSONObject().put("identifier", identifier).put("credentialId", credentialId))
                authToken = res.getString("token")
                parseUser(res.getJSONObject("user")).also { userId = it.id }
            },
            localCall = {
                offline.loginBiometric(identifier, credentialId).also {
                    userId = it.id
                    authToken = "local_${it.id}"
                }
            }
        )
    }

    suspend fun updateProfile(displayName: String, lang: String): UserProfile = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val res = patchJson("/api/me/profile", JSONObject().put("displayName", displayName).put("preferredLang", lang))
                parseUser(res.getJSONObject("user"))
            },
            localCall = { offline.updateProfile(userId, displayName) }
        )
    }

    suspend fun getAdminDashboard(): AdminDashboardData = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val d = getJson("/api/admin/dashboard")
                val s = d.getJSONObject("summary")
                val sum = AdminSummary(
                    humanUsers = s.optInt("humanUsers", 0),
                    biometricUsers = s.optInt("biometricUsers", 0),
                    liveMatches = s.optInt("liveMatches", 0),
                    openMarkets = s.optInt("openMarkets", 0),
                    totalRounds = s.optInt("totalRoundsCount", 0),
                    totalVolume = s.optDouble("totalVolume", 0.0),
                )
                val uArr = d.getJSONArray("users")
                val users = List(uArr.length()) { i ->
                    val u = uArr.getJSONObject(i)
                    AdminUserRow(
                        id = u.getString("id"),
                        username = u.getString("username"),
                        displayName = u.getString("displayName"),
                        role = u.getString("role"),
                        status = u.optString("status", "active"),
                        balance = u.getDouble("balance"),
                        netPnl = u.optDouble("netPnl", 0.0),
                        winRatePct = u.optDouble("winRatePct", 0.0),
                        riskTier = u.optString("riskTier", "Steady"),
                        favoriteGame = u.optString("favoriteGame", "cricket"),
                        biometricEnabled = u.optBoolean("biometricEnabled", false),
                    )
                }
                val rArr = d.getJSONArray("rooms")
                val rms = List(rArr.length()) { i -> parseRoom(rArr.getJSONObject(i)) }
                val mArr = d.getJSONArray("markets")
                val mkts = List(mArr.length()) { i -> parseMarket(mArr.getJSONObject(i)) }
                AdminDashboardData(sum, users, rms, mkts)
            },
            localCall = { offline.getAdminDashboard(userId) }
        )
    }

    suspend fun adminUserAction(targetId: String, deltaCoins: Double?, nextStatus: String?): Unit =
        withContext(Dispatchers.IO) {
            withFallback(
                remoteCall = {
                    if (deltaCoins != null && deltaCoins != 0.0) {
                        postJson("/api/admin/users/$targetId/action", JSONObject().put("action", "adjust_balance").put("amount", deltaCoins))
                    }
                    if (nextStatus != null) {
                        postJson("/api/admin/users/$targetId/action", JSONObject().put("action", "set_status").put("status", nextStatus))
                    }
                    Unit
                },
                localCall = { offline.adminUserAction(userId, targetId, deltaCoins, nextStatus) }
            )
        }

    private fun Request.Builder.applyAuth(): Request.Builder =
        if (!authToken.isNullOrBlank()) header("Authorization", "Bearer $authToken")
        else header("X-User-Id", userId)

    suspend fun playCricketFancy(
        matchId: String,
        fancyKind: String,
        pick: String,
        stake: Double,
    ): FancyPlayResult = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val res = postJson("/api/cricket/matches/$matchId/fancy", JSONObject().apply {
                    put("fancyKind", fancyKind)
                    put("pick", pick)
                    put("stake", stake)
                })
                FancyPlayResult(
                    fancyKind = res.optString("fancyKind", fancyKind),
                    pick = res.optString("pick", pick),
                    result = res.optString("result", ""),
                    multiplier = res.optDouble("multiplier", 0.0),
                    payout = res.optDouble("payout", 0.0),
                    newBalance = res.getJSONObject("user").getDouble("balance"),
                )
            },
            localCall = { offline.playCricketFancy(userId, matchId, fancyKind, pick, stake) }
        )
    }

    suspend fun playCardGame(
        gameType: String,
        pick: String,
        stake: Double,
    ): CardRoundResult = withContext(Dispatchers.IO) {
        withFallback(
            remoteCall = {
                val res = postJson("/api/games/cards/play", JSONObject().apply {
                    put("gameType", gameType)
                    put("pick", pick)
                    put("stake", stake)
                })
                parseCardResult(res)
            },
            localCall = { offline.playCardGame(userId, gameType, pick, stake) }
        )
    }

    private fun parseCardObj(c: JSONObject?): CardItem? {
        if (c == null) return null
        return CardItem(
            rank = c.optString("rank", "A"),
            suitSymbol = c.optString("symbol", "♠"),
            isRed = c.optString("color", "black") == "red",
        )
    }

    private fun parseCardArr(arr: org.json.JSONArray?): List<CardItem> {
        if (arr == null) return emptyList()
        return List(arr.length()) { i -> parseCardObj(arr.optJSONObject(i))!! }
    }

    private fun parseCardResult(res: JSONObject): CardRoundResult {
        val d = res.optJSONObject("details") ?: JSONObject()
        val pA = d.optJSONObject("playerA")
        val pB = d.optJSONObject("playerB")
        val cardsA = when {
            pA != null -> parseCardArr(pA.optJSONArray("cards"))
            d.has("dragon") -> listOfNotNull(parseCardObj(d.optJSONObject("dragon")))
            d.has("andarCards") -> parseCardArr(d.optJSONArray("andarCards")).takeLast(5)
            d.has("card") -> listOfNotNull(parseCardObj(d.optJSONObject("card")))
            else -> emptyList()
        }
        val cardsB = when {
            pB != null -> parseCardArr(pB.optJSONArray("cards"))
            d.has("tiger") -> listOfNotNull(parseCardObj(d.optJSONObject("tiger")))
            d.has("baharCards") -> parseCardArr(d.optJSONArray("baharCards")).takeLast(5)
            else -> emptyList()
        }
        return CardRoundResult(
            gameType = res.optString("gameType", "teenpatti"),
            pick = res.optString("pick", ""),
            pickLabel = res.optString("pickLabel", res.optString("pick", "")),
            winner = res.optString("winner", ""),
            multiplier = res.optDouble("multiplier", 0.0),
            payout = res.optDouble("payout", 0.0),
            streakBonus = res.optDouble("streakBonus", 0.0),
            cashbackEarned = res.optDouble("cashbackEarned", 0.0),
            cardsA = cardsA,
            cardsB = cardsB,
            joker = parseCardObj(d.optJSONObject("joker")),
            handNameA = pA?.optString("handName"),
            handNameB = pB?.optString("handName"),
            flipResult = if (d.has("flip")) d.optString("flip") else null,
            newBalance = res.getJSONObject("user").getDouble("balance"),
        )
    }

    private fun getJson(path: String): JSONObject {
        val req = Request.Builder().url("$baseUrl$path").applyAuth().build()
        client.newCall(req).execute().use { resp ->
            val raw = resp.body?.string() ?: "{}"
            val obj = JSONObject(raw)
            if (!resp.isSuccessful) throw IllegalStateException(obj.optString("error", "API error ${resp.code}"))
            return obj
        }
    }

    private fun postJson(path: String, body: JSONObject): JSONObject {
        val req = Request.Builder().url("$baseUrl$path").applyAuth().post(body.toString().toRequestBody(jsonMedia)).build()
        client.newCall(req).execute().use { resp ->
            val raw = resp.body?.string() ?: "{}"
            val obj = JSONObject(raw)
            if (!resp.isSuccessful) throw IllegalStateException(obj.optString("error", "API error ${resp.code}"))
            return obj
        }
    }

    private fun patchJson(path: String, body: JSONObject): JSONObject {
        val req = Request.Builder().url("$baseUrl$path").applyAuth().patch(body.toString().toRequestBody(jsonMedia)).build()
        client.newCall(req).execute().use { resp ->
            val raw = resp.body?.string() ?: "{}"
            val obj = JSONObject(raw)
            if (!resp.isSuccessful) throw IllegalStateException(obj.optString("error", "API error ${resp.code}"))
            return obj
        }
    }

    private fun parseUser(u: JSONObject) = UserProfile(
        id = u.getString("id"),
        username = u.getString("username"),
        displayName = u.getString("displayName"),
        balance = u.getDouble("balance"),
        role = u.getString("role"),
        status = u.optString("status", "active"),
        biometricEnabled = u.optBoolean("biometricEnabled", false),
        cashbackVault = u.optDouble("cashbackVault", 0.0),
        winStreak = u.optInt("winStreak", 0),
        totalWagered = u.optDouble("totalWagered", 0.0),
        totalWon = u.optDouble("totalWon", 0.0),
    )

    private fun parseMarket(m: JSONObject): MarketItem {
        val histArr = m.optJSONArray("probHistory")
        val hist = if (histArr != null) {
            List(histArr.length()) { j -> histArr.getJSONObject(j).getDouble("y") }
        } else emptyList()
        val bookie = m.optJSONObject("bookie")
        return MarketItem(
            id = m.getString("id"),
            slug = m.getString("slug"),
            category = m.getString("category"),
            question = m.getString("question"),
            description = m.optString("description", ""),
            matchId = if (m.isNull("matchId")) null else m.optString("matchId"),
            prob = m.getDouble("prob"),
            backYes = bookie?.optDouble("backYes", 2.0) ?: 2.0,
            layYes = bookie?.optDouble("layYes", 2.04) ?: 2.04,
            backNo = bookie?.optDouble("backNo", 2.0) ?: 2.0,
            volume = m.getDouble("volume"),
            isResolved = m.getBoolean("isResolved"),
            resolution = if (m.isNull("resolution")) null else m.optString("resolution"),
            probHistory = hist,
        )
    }

    private fun parseRoom(r: JSONObject): RoomItem {
        val memArr = r.optJSONArray("members")
        val names = if (memArr != null) List(memArr.length()) { i -> memArr.getJSONObject(i).optString("displayName") } else emptyList()
        val pArr = r.optJSONArray("plays")
        val plays = if (pArr != null) {
            List(pArr.length()) { i ->
                val p = pArr.getJSONObject(i)
                RoomPlayRow(
                    id = p.optString("id", "$i"),
                    userId = p.optString("userId", ""),
                    displayName = p.optString("displayName", ""),
                    pick = p.optString("pick", ""),
                    stake = p.optDouble("stake", 0.0),
                    multiplier = p.optDouble("multiplier", 0.0),
                    payout = p.optDouble("payout", 0.0),
                )
            }
        } else emptyList()
        return RoomItem(
            code = r.getString("code"),
            title = r.getString("title"),
            hostUserId = r.getString("hostUserId"),
            gameType = r.optString("gameType", r.optString("category", "cricket")),
            entryStake = r.optDouble("entryStake", 50.0),
            maxPlayers = r.optInt("maxPlayers", 25),
            status = r.optString("status", "open"),
            members = names,
            plays = plays,
        )
    }

    private fun parseAviator(obj: JSONObject): AviatorState {
        val arr = obj.optJSONArray("bets")
        val bets = if (arr != null) List(arr.length()) { i -> parseBet(arr.getJSONObject(i)) } else emptyList()
        return AviatorState(
            roundId = obj.getString("roundId"),
            roundNumber = obj.getInt("roundNumber"),
            phase = obj.getString("phase"),
            multiplier = obj.getDouble("multiplier"),
            bettingCountdownMs = obj.optLong("bettingCountdownMs", 0L),
            crashPoint = if (obj.isNull("crashPoint")) null else obj.optDouble("crashPoint"),
            bets = bets,
        )
    }

    private fun parseAviatorTick(obj: JSONObject): AviatorState {
        val arr = obj.optJSONArray("bets")
        val bets = if (arr != null) List(arr.length()) { i -> parseBet(arr.getJSONObject(i)) } else emptyList()
        return AviatorState(
            roundId = obj.getString("roundId"),
            roundNumber = 0,
            phase = "FLYING",
            multiplier = obj.getDouble("multiplier"),
            bettingCountdownMs = 0L,
            crashPoint = null,
            bets = bets,
        )
    }

    private fun parseBet(b: JSONObject) = AviatorBetRow(
        betId = b.getString("betId"),
        slot = b.optString("slot", "main"),
        userId = b.getString("userId"),
        displayName = b.optString("displayName", b.optString("username")),
        stake = b.getDouble("stake"),
        autoCashout = if (b.isNull("autoCashout")) null else b.optDouble("autoCashout"),
        cashedOutAt = if (b.isNull("cashedOutAt")) null else b.optDouble("cashedOutAt"),
        payout = b.optDouble("payout", 0.0),
        status = b.getString("status"),
    )
}
