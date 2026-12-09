package com.manifold.india.data

import com.manifold.india.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class ArenaApiClient(
    private val baseUrl: String = BuildConfig.API_BASE_URL,
    private val wsUrl: String = BuildConfig.WS_URL,
    var userId: String = "player-you",
    var authToken: String? = null,
) {
    private val client = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .build()

    private val jsonMedia = "application/json; charset=utf-8".toMediaType()
    private var webSocket: WebSocket? = null

    fun connectWebSocket(
        onAviatorUpdate: (AviatorState) -> Unit,
        onFeedRefresh: () -> Unit,
    ) {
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
                        "aviator:tick" -> {
                            // Caller merges multiplier + bets on main state
                            onAviatorUpdate(parseAviatorTick(payload))
                        }
                        "cricket:update", "market:bet", "market:resolved" -> onFeedRefresh()
                    }
                }
            }
        })
    }

    fun disconnectWebSocket() {
        webSocket?.close(1000, "closed")
        webSocket = null
    }

    suspend fun getMe(): UserProfile = withContext(Dispatchers.IO) {
        val obj = getJson("/api/me").getJSONObject("user")
        parseUser(obj)
    }

    suspend fun refillCoins(): UserProfile = withContext(Dispatchers.IO) {
        val obj = postJson("/api/me/refill", JSONObject()).getJSONObject("user")
        parseUser(obj)
    }

    suspend fun getMatches(): List<CricketMatch> = withContext(Dispatchers.IO) {
        val arr = getJson("/api/cricket/matches").getJSONArray("matches")
        List(arr.length()) { i ->
            val m = arr.getJSONObject(i)
            val rbArr = m.optJSONArray("recentBalls")
            val recent = if (rbArr != null) List(rbArr.length()) { j -> rbArr.getString(j) } else emptyList()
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
            )
        }
    }

    suspend fun simulateBall(matchId: String, outcome: String? = null) = withContext(Dispatchers.IO) {
        val body = JSONObject().apply { if (outcome != null) put("outcome", outcome) }
        postJson("/api/cricket/matches/$matchId/ball", body)
    }

    suspend fun getMarkets(category: String? = null): List<MarketItem> = withContext(Dispatchers.IO) {
        val path = if (category != null) "/api/markets?category=$category" else "/api/markets"
        val arr = getJson(path).getJSONArray("markets")
        List(arr.length()) { i ->
            val m = arr.getJSONObject(i)
            val histArr = m.optJSONArray("probHistory")
            val hist = if (histArr != null) {
                List(histArr.length()) { j -> histArr.getJSONObject(j).getDouble("y") }
            } else emptyList()
            val bookie = m.optJSONObject("bookie")
            MarketItem(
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
    }

    suspend fun placeMarketBet(marketId: String, outcome: String, amount: Double): Double =
        withContext(Dispatchers.IO) {
            val res = postJson(
                "/api/markets/$marketId/bet",
                JSONObject().put("outcome", outcome).put("amount", amount)
            )
            res.getJSONObject("user").getDouble("balance")
        }

    suspend fun getSpinConfig(riskMode: String): SpinConfig = withContext(Dispatchers.IO) {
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
    }

    suspend fun playSpin(stake: Double, riskMode: String): SpinResult = withContext(Dispatchers.IO) {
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
    }

    suspend fun getAviatorState(): Pair<AviatorState, List<Double>> = withContext(Dispatchers.IO) {
        val res = getJson("/api/games/aviator/state")
        val state = parseAviator(res.getJSONObject("state"))
        val histArr = res.optJSONArray("recentCrashes")
        val crashes = if (histArr != null) {
            List(histArr.length()) { i -> histArr.getJSONObject(i).getDouble("crashPoint") }
        } else emptyList()
        state to crashes
    }

    suspend fun placeAviatorBet(stake: Double, autoCashout: Double?, slot: String): Double =
        withContext(Dispatchers.IO) {
            val body = JSONObject().put("stake", stake).put("slot", slot)
            if (autoCashout != null) body.put("autoCashout", autoCashout)
            postJson("/api/games/aviator/bet", body).getJSONObject("user").getDouble("balance")
        }

    suspend fun cashoutAviator(betId: String? = null): Pair<Double, Double> = withContext(Dispatchers.IO) {
        val body = JSONObject().apply { if (betId != null) put("betId", betId) }
        val res = postJson("/api/games/aviator/cashout", body)
        val arr = res.getJSONArray("cashed")
        var total = 0.0
        for (i in 0 until arr.length()) total += arr.getJSONObject(i).getDouble("payout")
        total to res.getJSONObject("user").getDouble("balance")
    }

    suspend fun startMines(stake: Double, minesCount: Int): JSONObject = withContext(Dispatchers.IO) {
        postJson("/api/games/mines/start", JSONObject().put("stake", stake).put("minesCount", minesCount))
    }

    suspend fun revealMine(tile: Int): JSONObject = withContext(Dispatchers.IO) {
        postJson("/api/games/mines/reveal", JSONObject().put("tile", tile))
    }

    suspend fun cashoutMines(): JSONObject = withContext(Dispatchers.IO) {
        postJson("/api/games/mines/cashout", JSONObject())
    }

    suspend fun quickLoginById(playerId: String, displayName: String, lang: String): UserProfile =
        withContext(Dispatchers.IO) {
            val res = postJson(
                "/api/auth/quick-id",
                JSONObject()
                    .put("playerId", playerId)
                    .put("displayName", displayName)
                    .put("preferredLang", lang)
            )
            authToken = res.getString("token")
            val u = parseUser(res.getJSONObject("user"))
            userId = u.id
            u
        }

    suspend fun getRooms(): List<RoomItem> = withContext(Dispatchers.IO) {
        val arr = getJson("/api/rooms").getJSONArray("rooms")
        List(arr.length()) { i -> parseRoom(arr.getJSONObject(i)) }
    }

    suspend fun createRoom(title: String): RoomItem = withContext(Dispatchers.IO) {
        parseRoom(postJson("/api/rooms", JSONObject().put("title", title)).getJSONObject("room"))
    }

    suspend fun joinRoom(code: String): RoomItem = withContext(Dispatchers.IO) {
        parseRoom(postJson("/api/rooms/${code.trim().uppercase()}/join", JSONObject()).getJSONObject("room"))
    }

    private fun parseRoom(r: JSONObject): RoomItem {
        val memArr = r.optJSONArray("members")
        val names = if (memArr != null) {
            List(memArr.length()) { i -> memArr.getJSONObject(i).optString("displayName") }
        } else emptyList()
        return RoomItem(
            code = r.getString("code"),
            title = r.getString("title"),
            hostUserId = r.getString("hostUserId"),
            members = names,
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
    ): UserProfile =
        withContext(Dispatchers.IO) {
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
            val u = parseUser(res.getJSONObject("user"))
            userId = u.id
            u
        }

    suspend fun registerBiometric(credentialId: String): UserProfile =
        withContext(Dispatchers.IO) {
            val res = postJson(
                "/api/auth/biometric/register",
                JSONObject().put("credentialId", credentialId).put("deviceLabel", "Android Biometric")
            )
            parseUser(res.getJSONObject("user"))
        }

    suspend fun loginBiometric(identifier: String, credentialId: String): UserProfile =
        withContext(Dispatchers.IO) {
            val res = postJson(
                "/api/auth/biometric/login",
                JSONObject().put("identifier", identifier).put("credentialId", credentialId)
            )
            authToken = res.getString("token")
            val u = parseUser(res.getJSONObject("user"))
            userId = u.id
            u
        }

    suspend fun getAdminOverview(): AdminSummary = withContext(Dispatchers.IO) {
        val s = getJson("/api/admin/dashboard").getJSONObject("summary")
        AdminSummary(
            humanUsers = s.optInt("humanUsers", 0),
            biometricUsers = s.optInt("biometricUsers", 0),
            liveMatches = s.optInt("liveMatches", 0),
            openMarkets = s.optInt("openMarkets", 0),
            totalRounds = s.optInt("totalRoundsCount", 0),
            totalVolume = s.optDouble("totalVolume", 0.0),
        )
    }

    suspend fun login(identifier: String, password: String): UserProfile =
        withContext(Dispatchers.IO) {
            val res = postJson(
                "/api/auth/login",
                JSONObject().put("identifier", identifier).put("password", password)
            )
            authToken = res.getString("token")
            val u = parseUser(res.getJSONObject("user"))
            userId = u.id
            u
        }

    suspend fun updateProfile(displayName: String, lang: String): UserProfile =
        withContext(Dispatchers.IO) {
            val req = Request.Builder()
                .url("$baseUrl/api/me/profile")
                .applyAuth()
                .patch(
                    JSONObject()
                        .put("displayName", displayName)
                        .put("preferredLang", lang)
                        .toString()
                        .toRequestBody(jsonMedia)
                )
                .build()
            client.newCall(req).execute().use { resp ->
                val raw = resp.body?.string() ?: "{}"
                val obj = JSONObject(raw)
                if (!resp.isSuccessful) throw IllegalStateException(obj.optString("error", "API error ${resp.code}"))
                parseUser(obj.getJSONObject("user"))
            }
        }

    private fun Request.Builder.applyAuth(): Request.Builder =
        if (!authToken.isNullOrBlank()) header("Authorization", "Bearer $authToken")
        else header("X-User-Id", userId)

    private fun getJson(path: String): JSONObject {
        val req = Request.Builder()
            .url("$baseUrl$path")
            .applyAuth()
            .build()
        client.newCall(req).execute().use { resp ->
            val raw = resp.body?.string() ?: "{}"
            val obj = JSONObject(raw)
            if (!resp.isSuccessful) throw IllegalStateException(obj.optString("error", "API error ${resp.code}"))
            return obj
        }
    }

    private fun postJson(path: String, body: JSONObject): JSONObject {
        val req = Request.Builder()
            .url("$baseUrl$path")
            .applyAuth()
            .post(body.toString().toRequestBody(jsonMedia))
            .build()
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
        biometricEnabled = u.optBoolean("biometricEnabled", false),
    )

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
