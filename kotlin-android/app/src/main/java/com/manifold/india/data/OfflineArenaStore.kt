package com.manifold.india.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.*
import kotlin.random.Random

/**
 * Self-contained standalone engine inside the Android APK so every mobile device
 * has rich live Cricket, Markets, Spin, Aviator, Mines, Game Rooms, Accounts & Admin
 * even when no remote Node server is reachable.
 */
class OfflineArenaStore(context: Context) {
    private val prefs = context.getSharedPreferences("super_betti_store_v2", Context.MODE_PRIVATE)
    private var root: JSONObject = loadOrSeed()

    private var avRoundNum = 1
    private var avPhase = "BETTING"
    private var avStartMs = System.currentTimeMillis()
    private var avMult = 1.0
    private var avCrashPoint = 2.45
    private val avBets = mutableListOf<AviatorBetRow>()
    private val recentCrashes = mutableListOf(2.14, 1.38, 4.92, 1.08, 7.65, 1.85)

    private var activeMinesStake = 0.0
    private var activeMinesCount = 3
    private var activeMinesSet = emptySet<Int>()
    private var activeMinesRevealed = mutableListOf<Int>()
    private var activeMinesOn = false

    private fun save() {
        prefs.edit().putString("db_json", root.toString()).apply()
    }

    private fun loadOrSeed(): JSONObject {
        val raw = prefs.getString("db_json", null)
        if (raw != null) {
            runCatching {
                val parsed = JSONObject(raw)
                if (parsed.has("markets") && parsed.has("rooms") && parsed.has("users")) {
                    ensureAdminAndRooms(parsed)
                    return parsed
                }
            }
        }
        return createSeedDb().also { prefs.edit().putString("db_json", it.toString()).apply() }
    }

    private fun ensureAdminAndRooms(db: JSONObject) {
        val users = db.getJSONArray("users")
        var hasAdmin = false
        for (i in 0 until users.length()) {
            if (users.getJSONObject(i).optString("id") == "superadmin") {
                hasAdmin = true
                break
            }
        }
        if (!hasAdmin) {
            users.put(0, makeUserObj("superadmin", "superadmin", "Super Admin", "BettiAdmin@2026", 250000.0, "admin"))
        }
    }

    private fun makeUserObj(
        id: String,
        username: String,
        displayName: String,
        password: String?,
        balance: Double,
        role: String,
    ) = JSONObject().apply {
        put("id", id)
        put("username", username)
        put("displayName", displayName)
        if (password != null) put("password", password)
        put("balance", balance)
        put("role", role)
        put("status", "active")
        put("biometricEnabled", false)
        put("credentialId", "")
        put("cashbackVault", 0.0)
        put("winStreak", 0)
        put("totalWagered", 0.0)
        put("totalWon", 0.0)
        put("roundsCount", 0)
        put("winsCount", 0)
        put("favoriteGame", "cricket")
    }

    private fun makeMarketObj(
        id: String,
        slug: String,
        category: String,
        question: String,
        description: String,
        matchId: String?,
        prob: Double,
        liq: Double,
    ) = JSONObject().apply {
        val pYes = liq * sqrt((1.0 - prob) / prob)
        val pNo = liq * sqrt(prob / (1.0 - prob))
        put("id", id)
        put("slug", slug)
        put("category", category)
        put("question", question)
        put("description", description)
        if (matchId != null) put("matchId", matchId)
        put("poolYes", pYes)
        put("poolNo", pNo)
        put("prob", prob)
        put("volume", (liq * 0.45).roundToInt().toDouble())
        put("isResolved", false)
        put("resolution", JSONObject.NULL)
        put("history", JSONArray(listOf((prob - 0.04).coerceIn(0.05, 0.95), (prob + 0.02).coerceIn(0.05, 0.95), prob)))
    }

    private fun createSeedDb(): JSONObject {
        val users = JSONArray().apply {
            put(makeUserObj("superadmin", "superadmin", "Super Admin", "BettiAdmin@2026", 250000.0, "admin"))
            put(makeUserObj("player-you", "aarav_play", "Aarav (You)", null, 2500.0, "player"))
            put(makeUserObj("p-rohan", "rohan_mehta", "Rohan Mehta", null, 18450.0, "player"))
            put(makeUserObj("p-ananya", "ananya_v", "Ananya Verma", null, 14200.0, "player"))
            put(makeUserObj("p-vikram", "vikram_singh", "Vikram Singh", null, 11800.0, "player"))
            put(makeUserObj("p-priya", "priya_nair", "Priya Nair", null, 9640.0, "player"))
        }

        val matches = JSONArray().apply {
            put(JSONObject().apply {
                put("id", "ipl-mi-csk-live")
                put("title", "Mumbai Indians vs Chennai Super Kings")
                put("league", "IPL T20")
                put("team_a", "Mumbai Indians")
                put("team_b", "Chennai Super Kings")
                put("team_a_short", "MI")
                put("team_b_short", "CSK")
                put("venue", "Wankhede Stadium, Mumbai")
                put("status", "LIVE")
                put("score_a", 186); put("wickets_a", 6); put("balls_a", 120)
                put("score_b", 124); put("wickets_b", 3); put("balls_b", 80)
                put("innings", 2); put("target", 187)
                put("fair_win_prob_a", 0.44)
                put("last_ball_event", "13.2 ov (CSK): SIX! Dhoni launches over long-on — Need 63 off 40")
                put("recentBalls", JSONArray(listOf("1", "4", "•", "2", "1", "6")))
            })
            put(JSONObject().apply {
                put("id", "ipl-rcb-kkr-live")
                put("title", "Royal Challengers Bengaluru vs Kolkata Knight Riders")
                put("league", "IPL T20")
                put("team_a", "Royal Challengers Bengaluru")
                put("team_b", "Kolkata Knight Riders")
                put("team_a_short", "RCB")
                put("team_b_short", "KKR")
                put("venue", "M. Chinnaswamy Stadium, Bengaluru")
                put("status", "LIVE")
                put("score_a", 96); put("wickets_a", 2); put("balls_a", 55)
                put("score_b", 0); put("wickets_b", 0); put("balls_b", 0)
                put("innings", 1); put("target", JSONObject.NULL)
                put("fair_win_prob_a", 0.59)
                put("last_ball_event", "9.1 ov (RCB): FOUR! Kohli drives through covers — RR 10.47")
                put("recentBalls", JSONArray(listOf("•", "1", "6", "1", "4", "4")))
            })
            put(JSONObject().apply {
                put("id", "ind-aus-t20-upcoming")
                put("title", "India vs Australia — T20I")
                put("league", "ICC T20I")
                put("team_a", "India"); put("team_b", "Australia")
                put("team_a_short", "IND"); put("team_b_short", "AUS")
                put("venue", "Narendra Modi Stadium, Ahmedabad")
                put("status", "UPCOMING")
                put("score_a", 0); put("wickets_a", 0); put("balls_a", 0)
                put("score_b", 0); put("wickets_b", 0); put("balls_b", 0)
                put("innings", 1); put("target", JSONObject.NULL)
                put("fair_win_prob_a", 0.62)
                put("last_ball_event", "Toss at 7:00 PM IST — Dew factor expected")
                put("recentBalls", JSONArray(listOf("•", "•", "•", "•", "•", "•")))
            })
        }

        val markets = JSONArray().apply {
            put(makeMarketObj("mkt-mi-csk-win", "mi-vs-csk-winner-live", "cricket", "IPL LIVE: Will Mumbai Indians beat Chennai Super Kings?", "MI defends 186/6 at Wankhede.", "ipl-mi-csk-live", 0.44, 2000.0))
            put(makeMarketObj("mkt-rcb-kkr-win", "rcb-vs-kkr-winner-live", "cricket", "IPL LIVE: Will Royal Challengers Bengaluru beat KKR?", "Live Chinnaswamy match winner.", "ipl-rcb-kkr-live", 0.59, 1800.0))
            put(makeMarketObj("mkt-rcb-200", "rcb-score-200-plus", "cricket", "RCB vs KKR: Will RCB score 200+ in 1st innings?", "Chinnaswamy batting pitch.", "ipl-rcb-kkr-live", 0.64, 1500.0))
            put(makeMarketObj("mkt-ind-aus-win", "india-beat-australia-winner", "cricket", "ICC T20I: Will India beat Australia in Ahmedabad?", "Pre-match winner odds.", "ind-aus-t20-upcoming", 0.62, 1600.0))
            put(makeMarketObj("mkt-nifty-25k", "nifty-50-above-25000", "sharemarket", "Share Market: Will NIFTY 50 close above 25,000 this Friday?", "NSE closing forecast.", null, 0.54, 2000.0))
            put(makeMarketObj("mkt-gold-mcx", "mcx-gold-new-high", "sharemarket", "Commodities: Will Gold break a fresh all-time high this month?", "MCX Gold macro hedge.", null, 0.57, 1200.0))
            put(makeMarketObj("mkt-isro-launch", "isro-orbital-success", "curiosity", "Space & Mind: Will ISRO's next orbital mission succeed on 1st attempt?", "PSLV/LVM3 reliability forecast.", null, 0.88, 1200.0))
        }

        val rooms = JSONArray().apply {
            put(makeRoomObj("SB-IPL1", "IPL MI vs CSK Watch Room", "superadmin", "cricket", 50.0, 30))
            put(makeRoomObj("SB-SPIN", "Spin & Win VIP Lounge", "superadmin", "spin", 50.0, 25))
            put(makeRoomObj("SB-AV88", "Aviator Squad Flight", "superadmin", "aviator", 100.0, 25))
        }

        return JSONObject().apply {
            put("users", users)
            put("matches", matches)
            put("markets", markets)
            put("rooms", rooms)
            put("cricketMicroBets", JSONArray())
            put("positions", JSONObject())
        }
    }

    private fun makeRoomObj(
        code: String,
        title: String,
        hostUserId: String,
        gameType: String,
        entryStake: Double,
        maxPlayers: Int,
    ) = JSONObject().apply {
        put("code", code)
        put("title", title)
        put("hostUserId", hostUserId)
        put("gameType", gameType)
        put("entryStake", entryStake)
        put("maxPlayers", maxPlayers)
        put("status", "open")
        put("members", JSONArray().apply {
            put(JSONObject().put("id", "superadmin").put("displayName", "Super Admin"))
            put(JSONObject().put("id", "p-rohan").put("displayName", "Rohan Mehta"))
        })
        put("plays", JSONArray())
    }

    private fun findUserObj(uid: String): JSONObject {
        val users = root.getJSONArray("users")
        for (i in 0 until users.length()) {
            val u = users.getJSONObject(i)
            if (u.getString("id") == uid) return u
        }
        return users.getJSONObject(1) // player-you
    }

    private fun toUserProfile(u: JSONObject) = UserProfile(
        id = u.getString("id"),
        username = u.getString("username"),
        displayName = u.getString("displayName"),
        balance = (u.getDouble("balance") * 100).roundToInt() / 100.0,
        role = u.getString("role"),
        status = u.optString("status", "active"),
        biometricEnabled = u.optBoolean("biometricEnabled", false),
        cashbackVault = (u.optDouble("cashbackVault", 0.0) * 100).roundToInt() / 100.0,
        winStreak = u.optInt("winStreak", 0),
        totalWagered = u.optDouble("totalWagered", 0.0),
        totalWon = u.optDouble("totalWon", 0.0),
    )

    fun getMe(userId: String): UserProfile = toUserProfile(findUserObj(userId))

    fun refill(userId: String): UserProfile {
        val u = findUserObj(userId)
        if (u.getDouble("balance") >= 500.0) throw IllegalStateException("Available below 500 Ṁ")
        u.put("balance", u.getDouble("balance") + 1000.0)
        save()
        return toUserProfile(u)
    }

    fun claimCashback(userId: String): Pair<UserProfile, Double> {
        val u = findUserObj(userId)
        val vault = u.optDouble("cashbackVault", 0.0)
        if (vault < 5.0) throw IllegalStateException("Minimum 5 Ṁ Coinback required")
        u.put("balance", u.getDouble("balance") + vault)
        u.put("cashbackVault", 0.0)
        save()
        return toUserProfile(u) to vault
    }

    fun getMatches(): List<CricketMatch> {
        val arr = root.getJSONArray("matches")
        return List(arr.length()) { i ->
            val m = arr.getJSONObject(i)
            val ballsA = m.getInt("balls_a")
            val ballsB = m.getInt("balls_b")
            val inn = m.optInt("innings", 1)
            val balls = if (inn == 1) ballsA else ballsB
            val runs = if (inn == 1) m.getInt("score_a") else m.getInt("score_b")
            val crr = if (balls > 0) ((runs.toDouble() / balls) * 6.0 * 100).roundToInt() / 100.0 else 0.0
            val target = if (m.isNull("target")) null else m.optInt("target")
            val rrr = if (inn == 2 && target != null) {
                val left = max(1, 120 - ballsB)
                ((max(0, target - m.getInt("score_b")) / (left / 6.0)) * 100).roundToInt() / 100.0
            } else null
            val rbArr = m.optJSONArray("recentBalls")
            val rb = if (rbArr != null) List(rbArr.length()) { j -> rbArr.getString(j) } else listOf("1", "4", "•")
            val obArr = m.optJSONArray("overBalls")
            val ob = if (obArr != null) List(obArr.length()) { j -> obArr.getString(j) } else emptyList()
            val curOverRuns = ob.sumOf { t -> when (t) { "W", "•", "0" -> 0; else -> t.toIntOrNull() ?: 0 } }
            val nextLabel = "${balls / 6}.${(balls % 6) + 1}"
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
                ballsA = ballsA,
                scoreB = m.getInt("score_b"),
                wicketsB = m.getInt("wickets_b"),
                ballsB = ballsB,
                fairWinProbA = m.getDouble("fair_win_prob_a"),
                lastBallEvent = m.getString("last_ball_event"),
                crr = crr,
                rrr = rrr,
                recentBalls = rb,
                innings = inn,
                nextBallLabel = nextLabel,
                currentOver = min(20, (balls / 6) + 1),
                ballsInOver = balls % 6,
                overBalls = ob,
                currentOverRuns = curOverRuns,
            )
        }
    }

    private fun microArray(): JSONArray {
        if (!root.has("cricketMicroBets")) root.put("cricketMicroBets", JSONArray())
        return root.getJSONArray("cricketMicroBets")
    }

    private fun evalBallPick(pick: String, runs: Int, isWkt: Boolean): Boolean = when (pick) {
        "DOT" -> !isWkt && runs == 0
        "RUN_1" -> !isWkt && runs == 1
        "RUN_2_3" -> !isWkt && (runs == 2 || runs == 3)
        "FOUR" -> !isWkt && runs == 4
        "SIX" -> !isWkt && runs == 6
        "BOUNDARY" -> !isWkt && (runs == 4 || runs == 6)
        "WICKET" -> isWkt
        "ODD" -> isWkt || runs % 2 == 1
        "EVEN" -> !isWkt && runs % 2 == 0
        else -> false
    }

    private fun evalOverPick(pick: String, totalRuns: Int, wkts: Int, boundaries: Int): Boolean {
        return when {
            pick == "OVER_BOUNDARY_YES" -> boundaries > 0
            pick == "OVER_BOUNDARY_NO" -> boundaries == 0
            pick == "OVER_WICKET_YES" -> wkts > 0
            pick == "OVER_ODD" -> totalRuns % 2 == 1
            pick == "OVER_EVEN" -> totalRuns % 2 == 0
            pick.startsWith("OVER_LOW_") -> totalRuns <= (pick.split("_").getOrNull(2)?.toIntOrNull() ?: 6)
            pick.startsWith("OVER_MID_") -> {
                val p = pick.split("_")
                totalRuns in (p.getOrNull(2)?.toIntOrNull() ?: 7)..(p.getOrNull(3)?.toIntOrNull() ?: 10)
            }
            pick.startsWith("OVER_HIGH_") -> totalRuns >= (pick.split("_").getOrNull(2)?.toIntOrNull() ?: 11)
            pick.startsWith("OVER_LINE_NO_") -> totalRuns < (pick.split("_").getOrNull(3)?.toIntOrNull() ?: 8)
            pick.startsWith("OVER_LINE_YES_") -> totalRuns >= (pick.split("_").getOrNull(3)?.toIntOrNull() ?: 8)
            else -> false
        }
    }

    private fun settleMicro(b: JSONObject, won: Boolean, actual: String, isVoid: Boolean = false) {
        val stake = b.getDouble("stake")
        val mult = b.getDouble("multiplier")
        val pay = if (isVoid) stake else if (won) min(25000.0, ((stake * mult) * 100).roundToInt() / 100.0) else 0.0
        b.put("status", if (isVoid) "VOID" else if (won) "WON" else "LOST")
        b.put("payout", pay)
        b.put("actualOutcome", actual)
        val u = findUserObj(b.optString("userId", "player-you"))
        if (pay > 0) {
            u.put("balance", u.getDouble("balance") + pay)
            if (!isVoid) u.put("totalWon", u.optDouble("totalWon", 0.0) + pay)
        }
        if (!isVoid && !won) {
            u.put("winStreak", 0)
            u.put("cashbackVault", u.optDouble("cashbackVault", 0.0) + (((stake * 0.08) * 100).roundToInt() / 100.0))
        } else if (won) {
            u.put("winStreak", u.optInt("winStreak", 0) + 1)
        }
    }

    fun getCricketMicroBets(userId: String, matchId: String?): List<CricketMicroBet> {
        val arr = microArray()
        val out = mutableListOf<CricketMicroBet>()
        for (i in 0 until arr.length()) {
            val b = arr.getJSONObject(i)
            if (b.optString("userId") == userId && (matchId == null || b.optString("matchId") == matchId)) {
                out.add(
                    CricketMicroBet(
                        id = b.getString("id"),
                        matchId = b.getString("matchId"),
                        scope = b.getString("scope"),
                        targetOver = b.getInt("targetOver"),
                        targetBall = if (b.isNull("targetBall")) null else b.optInt("targetBall"),
                        pick = b.getString("pick"),
                        stake = b.getDouble("stake"),
                        multiplier = b.getDouble("multiplier"),
                        status = b.optString("status", "PENDING"),
                        payout = b.optDouble("payout", 0.0),
                        actualOutcome = if (b.isNull("actualOutcome")) null else b.optString("actualOutcome"),
                    )
                )
            }
        }
        return out.take(30)
    }

    fun placeCricketMicroBet(
        userId: String,
        matchId: String,
        scope: String,
        targetOver: Int?,
        pick: String,
        stake: Double,
        autoBowl: Boolean,
    ): Pair<CricketMicroBet, Double> {
        val u = findUserObj(userId)
        if (stake < 10.0 || stake > 5000.0) throw IllegalStateException("Stake must be 10..5000 CC")
        if (u.getDouble("balance") < stake) throw IllegalStateException("Insufficient Curiosity Coins")
        val arr = root.getJSONArray("matches")
        var matchObj: JSONObject? = null
        for (i in 0 until arr.length()) {
            val m = arr.getJSONObject(i)
            if (m.getString("id") == matchId) { matchObj = m; break }
        }
        if (matchObj == null || matchObj.getString("status") != "LIVE") throw IllegalStateException("Match is not LIVE")

        val inn = matchObj.optInt("innings", 1)
        val balls = if (inn == 1) matchObj.getInt("balls_a") else matchObj.getInt("balls_b")
        val curOver = min(20, (balls / 6) + 1)
        val resOver = targetOver ?: if ((balls % 6) <= 3) curOver else min(20, curOver + 1)
        val ballMults = mapOf(
            "DOT" to 2.40, "RUN_1" to 2.55, "RUN_2_3" to 8.50,
            "FOUR" to 6.80, "SIX" to 13.50, "BOUNDARY" to 4.30,
            "WICKET" to 16.0, "ODD" to 1.92, "EVEN" to 1.92,
        )
        val mult = if (scope == "ball") ballMults[pick] ?: 2.0 else when {
            pick.startsWith("OVER_LINE_") -> 1.94
            pick.startsWith("OVER_LOW_") -> 2.35
            pick.startsWith("OVER_MID_") -> 2.65
            pick.startsWith("OVER_HIGH_") -> 2.75
            pick == "OVER_WICKET_YES" -> 3.40
            else -> 1.92
        }

        u.put("balance", u.getDouble("balance") - stake)
        u.put("totalWagered", u.optDouble("totalWagered", 0.0) + stake)
        val id = "cmb-${System.currentTimeMillis()}-${Random.nextInt(100, 999)}"
        val obj = JSONObject().apply {
            put("id", id); put("matchId", matchId); put("userId", userId)
            put("scope", scope); put("innings", inn); put("targetOver", resOver)
            if (scope == "ball") put("targetBall", balls) else put("targetBall", JSONObject.NULL)
            put("pick", pick); put("stake", stake); put("multiplier", mult)
            put("status", "PENDING"); put("payout", 0.0); put("actualOutcome", JSONObject.NULL)
        }
        val existing = microArray()
        val updated = JSONArray().apply { put(obj); for (i in 0 until existing.length()) put(existing.get(i)) }
        root.put("cricketMicroBets", updated)
        save()

        if (autoBowl && scope == "ball") simulateBall(matchId, null)

        val item = CricketMicroBet(
            id = id, matchId = matchId, scope = scope, targetOver = resOver,
            targetBall = if (scope == "ball") balls else null, pick = pick, stake = stake,
            multiplier = mult, status = obj.optString("status", "PENDING"),
            payout = obj.optDouble("payout", 0.0),
            actualOutcome = if (obj.isNull("actualOutcome")) null else obj.optString("actualOutcome"),
        )
        return item to u.getDouble("balance")
    }

    fun simulateOver(matchId: String) {
        val arr = root.getJSONArray("matches")
        var m: JSONObject? = null
        for (i in 0 until arr.length()) {
            if (arr.getJSONObject(i).getString("id") == matchId) { m = arr.getJSONObject(i); break }
        }
        if (m == null || m.getString("status") != "LIVE") return
        val startInn = m.optInt("innings", 1)
        val balls = if (startInn == 1) m.getInt("balls_a") else m.getInt("balls_b")
        val needed = 6 - (balls % 6)
        repeat(needed) {
            if (m.getString("status") == "LIVE" && m.optInt("innings", 1) == startInn) {
                simulateBall(matchId, null)
            }
        }
    }

    fun simulateBall(matchId: String, outcome: String?) {
        val arr = root.getJSONArray("matches")
        for (i in 0 until arr.length()) {
            val m = arr.getJSONObject(i)
            if (m.getString("id") == matchId && m.getString("status") == "LIVE") {
                val runs = when (outcome) {
                    "SIX" -> 6
                    "FOUR" -> 4
                    "DOT" -> 0
                    "WICKET" -> 0
                    else -> listOf(0, 0, 1, 1, 2, 4, 6).random()
                }
                val wkt = if (outcome == "WICKET") 1 else if (outcome == null && Random.nextDouble() < 0.048) 1 else 0
                val tag = if (wkt == 1) "W" else if (runs == 0) "•" else runs.toString()
                val actualLbl = if (wkt == 1) "Wicket" else if (runs == 0) "Dot (0)" else "$runs run(s)"
                val inn = m.optInt("innings", 1)
                val bowledIdx = if (inn == 1) m.getInt("balls_a") else m.getInt("balls_b")
                val finishedOverNum = (bowledIdx / 6) + 1

                val rb = m.optJSONArray("recentBalls") ?: JSONArray()
                val list = MutableList(rb.length()) { j -> rb.getString(j) } + tag
                m.put("recentBalls", JSONArray(list.takeLast(6)))

                val ob = m.optJSONArray("overBalls") ?: JSONArray()
                val overList = (MutableList(ob.length()) { j -> ob.getString(j) } + tag).toMutableList()

                val mbArr = microArray()
                for (j in 0 until mbArr.length()) {
                    val b = mbArr.getJSONObject(j)
                    if (b.optString("matchId") == matchId && b.optString("scope") == "ball" &&
                        b.optInt("innings") == inn && b.optInt("targetBall") == bowledIdx && b.optString("status") == "PENDING"
                    ) {
                        settleMicro(b, evalBallPick(b.getString("pick"), runs, wkt == 1), "${bowledIdx / 6}.${(bowledIdx % 6) + 1}: $actualLbl")
                    }
                }

                if (inn == 1) {
                    val b = m.getInt("balls_a") + 1
                    val s = m.getInt("score_a") + runs
                    val w = min(10, m.getInt("wickets_a") + wkt)
                    m.put("balls_a", b); m.put("score_a", s); m.put("wickets_a", w)
                    m.put("last_ball_event", "${b / 6}.${b % 6} ov (${m.getString("team_a_short")}): $s/$w")
                    val ended = b >= 120 || w >= 10
                    if (b % 6 == 0 || ended) {
                        val totR = overList.sumOf { t -> when (t) { "W", "•", "0" -> 0; else -> t.toIntOrNull() ?: 0 } }
                        val totW = overList.count { it == "W" }
                        val totB = overList.count { it == "4" || it == "6" }
                        for (j in 0 until mbArr.length()) {
                            val obet = mbArr.getJSONObject(j)
                            if (obet.optString("matchId") == matchId && obet.optString("scope") == "over" &&
                                obet.optInt("innings") == 1 && obet.optInt("targetOver") == finishedOverNum && obet.optString("status") == "PENDING"
                            ) {
                                settleMicro(obet, evalOverPick(obet.getString("pick"), totR, totW, totB), "Ov $finishedOverNum: ${totR}r/${totW}w")
                            }
                        }
                        overList.clear()
                    }
                    if (ended) { m.put("innings", 2); m.put("target", s + 1) }
                } else {
                    val b = m.getInt("balls_b") + 1
                    val s = m.getInt("score_b") + runs
                    val w = min(10, m.getInt("wickets_b") + wkt)
                    val target = m.optInt("target", m.getInt("score_a") + 1)
                    val need = max(0, target - s)
                    val probA = (1.0 - (s.toDouble() / max(1, target)) * 0.85).coerceIn(0.05, 0.95)
                    m.put("balls_b", b); m.put("score_b", s); m.put("wickets_b", w)
                    m.put("fair_win_prob_a", (probA * 1000).roundToInt() / 1000.0)
                    m.put("last_ball_event", "${b / 6}.${b % 6} ov (${m.getString("team_b_short")}): $s/$w (Need $need)")
                    val finished = need == 0 || b >= 120 || w >= 10
                    if (b % 6 == 0 || finished) {
                        val totR = overList.sumOf { t -> when (t) { "W", "•", "0" -> 0; else -> t.toIntOrNull() ?: 0 } }
                        val totW = overList.count { it == "W" }
                        val totB = overList.count { it == "4" || it == "6" }
                        for (j in 0 until mbArr.length()) {
                            val obet = mbArr.getJSONObject(j)
                            if (obet.optString("matchId") == matchId && obet.optString("scope") == "over" &&
                                obet.optInt("innings") == 2 && obet.optInt("targetOver") == finishedOverNum && obet.optString("status") == "PENDING"
                            ) {
                                settleMicro(obet, evalOverPick(obet.getString("pick"), totR, totW, totB), "Ov $finishedOverNum: ${totR}r/${totW}w")
                            }
                        }
                        overList.clear()
                    }
                    if (finished) m.put("status", "FINISHED")
                }
                m.put("overBalls", JSONArray(overList))
                save()
                return
            }
        }
    }

    fun getMarkets(category: String?): List<MarketItem> {
        val arr = root.getJSONArray("markets")
        val out = mutableListOf<MarketItem>()
        for (i in 0 until arr.length()) {
            val m = arr.getJSONObject(i)
            if (category != null && m.getString("category") != category) continue
            val prob = m.getDouble("prob").coerceIn(0.02, 0.98)
            val spread = 0.015
            val backYes = max(1.02, ((1.0 / min(0.98, prob + spread)) * 100).roundToInt() / 100.0)
            val layYes = max(1.03, ((1.0 / max(0.02, prob - spread)) * 100).roundToInt() / 100.0)
            val backNo = max(1.02, ((1.0 / min(0.98, 1.0 - prob + spread)) * 100).roundToInt() / 100.0)
            val histArr = m.optJSONArray("history")
            val hist = if (histArr != null) List(histArr.length()) { j -> histArr.getDouble(j) } else listOf(prob)
            out.add(
                MarketItem(
                    id = m.getString("id"),
                    slug = m.getString("slug"),
                    category = m.getString("category"),
                    question = m.getString("question"),
                    description = m.getString("description"),
                    matchId = if (m.has("matchId") && !m.isNull("matchId")) m.getString("matchId") else null,
                    prob = prob,
                    backYes = backYes,
                    layYes = layYes,
                    backNo = backNo,
                    volume = m.getDouble("volume"),
                    isResolved = m.optBoolean("isResolved", false),
                    resolution = if (m.isNull("resolution")) null else m.optString("resolution"),
                    probHistory = hist,
                )
            )
        }
        return out
    }

    fun placeMarketBet(userId: String, marketId: String, outcome: String, amount: Double): Double {
        if (amount < 1.0) throw IllegalStateException("Minimum stake is 1 Ṁ")
        val u = findUserObj(userId)
        val bal = u.getDouble("balance")
        if (bal < amount) throw IllegalStateException("Insufficient Curiosity Coins")

        val arr = root.getJSONArray("markets")
        for (i in 0 until arr.length()) {
            val m = arr.getJSONObject(i)
            if (m.getString("id") == marketId) {
                if (m.optBoolean("isResolved", false)) throw IllegalStateException("Market already resolved")
                val y = m.getDouble("poolYes")
                val n = m.getDouble("poolNo")
                val k = y * n
                val nextY: Double
                val nextN: Double
                if (outcome == "YES") {
                    val tempN = n + amount
                    nextY = k / tempN
                    nextN = tempN
                } else {
                    val tempY = y + amount
                    nextN = k / tempY
                    nextY = tempY
                }
                val newProb = (nextN / (nextY + nextN)).coerceIn(0.03, 0.97)
                m.put("poolYes", nextY); m.put("poolNo", nextN); m.put("prob", newProb)
                m.put("volume", m.getDouble("volume") + amount)
                val hist = m.optJSONArray("history") ?: JSONArray()
                hist.put(newProb)
                m.put("history", hist)

                u.put("balance", bal - amount)
                u.put("totalWagered", u.optDouble("totalWagered", 0.0) + amount)
                save()
                return u.getDouble("balance")
            }
        }
        throw IllegalStateException("Market not found")
    }

    fun getSpinConfig(riskMode: String): SpinConfig {
        val raw = when (riskMode) {
            "safe" -> listOf(
                Triple("s1", 14, 0.0 to "#1e293b"), Triple("s2", 18, 1.1 to "#0ea5e9"),
                Triple("s3", 10, 0.6 to "#475569"), Triple("s4", 18, 1.2 to "#10b981"),
                Triple("s5", 8, 0.0 to "#1e293b"), Triple("s6", 14, 1.5 to "#6366f1"),
                Triple("s7", 8, 1.1 to "#0284c7"), Triple("s8", 6, 2.0 to "#14b8a6"),
                Triple("s9", 2, 0.0 to "#334155"), Triple("s10", 2, 5.4 to "#f59e0b"),
            )
            "high_roller" -> listOf(
                Triple("h1", 14, 0.0 to "#1e293b"), Triple("h2", 14, 1.5 to "#0ea5e9"),
                Triple("h3", 18, 0.0 to "#0f172a"), Triple("h4", 10, 2.5 to "#10b981"),
                Triple("h5", 10, 0.3 to "#475569"), Triple("h6", 12, 0.0 to "#1e293b"),
                Triple("h7", 12, 0.0 to "#0f172a"), Triple("h8", 5, 4.0 to "#8b5cf6"),
                Triple("h9", 3, 0.0 to "#334155"), Triple("h10", 2, 15.5 to "#ef4444"),
            )
            else -> listOf(
                Triple("b1", 20, 0.0 to "#1e293b"), Triple("b2", 18, 1.2 to "#0ea5e9"),
                Triple("b3", 12, 0.4 to "#475569"), Triple("b4", 14, 1.6 to "#10b981"),
                Triple("b5", 14, 0.0 to "#1e293b"), Triple("b6", 8, 2.2 to "#6366f1"),
                Triple("b7", 6, 0.5 to "#475569"), Triple("b8", 4, 3.5 to "#a855f7"),
                Triple("b9", 2, 0.0 to "#334155"), Triple("b10", 2, 8.3 to "#f59e0b"),
            )
        }
        val segs = raw.mapIndexed { idx, (id, w, pair) ->
            val mult = if (pair.first == 0.0) 0.0 else ((pair.first * 0.96) * 100).roundToInt() / 100.0
            SpinSegment(idx, id, w, w / 100.0, mult, "${mult}x", pair.second)
        }
        return SpinConfig(riskMode, 0.96, 0.04, segs)
    }

    fun playSpin(userId: String, stake: Double, riskMode: String): SpinResult {
        if (stake < 1.0 || stake > 5000.0) throw IllegalStateException("Stake must be 1–5000 Ṁ")
        val u = findUserObj(userId)
        val bal = u.getDouble("balance")
        if (bal < stake) throw IllegalStateException("Insufficient Curiosity Coins")
        val cfg = getSpinConfig(riskMode)
        var r = Random.nextDouble(100.0)
        var chosen = cfg.segments.last()
        for (s in cfg.segments) {
            r -= s.weight
            if (r <= 0) { chosen = s; break }
        }
        val basePayout = ((stake * chosen.multiplier) * 100).roundToInt() / 100.0
        val isWin = chosen.multiplier >= 1.0
        val streak = if (isWin) u.optInt("winStreak", 0) + 1 else 0
        val bonus = if (isWin && streak >= 3) (basePayout * 0.05 * 100).roundToInt() / 100.0 else 0.0
        val payout = min(25000.0, ((basePayout + bonus) * 100).roundToInt() / 100.0)
        val newBal = bal - stake + payout
        if (payout < stake) {
            val cb = ((stake - payout) * 0.08 * 100).roundToInt() / 100.0
            u.put("cashbackVault", u.optDouble("cashbackVault", 0.0) + cb)
        }
        u.put("balance", newBal)
        u.put("winStreak", streak)
        u.put("totalWagered", u.optDouble("totalWagered", 0.0) + stake)
        u.put("totalWon", u.optDouble("totalWon", 0.0) + payout)
        u.put("roundsCount", u.optInt("roundsCount", 0) + 1)
        if (payout > stake) u.put("winsCount", u.optInt("winsCount", 0) + 1)
        u.put("favoriteGame", "spin")
        save()
        return SpinResult(chosen, stake, payout, payout - stake, newBal)
    }

    private fun advanceAviatorClock() {
        val now = System.currentTimeMillis()
        when (avPhase) {
            "BETTING" -> {
                if (now - avStartMs >= 6500L) {
                    avPhase = "FLYING"
                    avStartMs = now
                    avMult = 1.0
                    val u = Random.nextDouble()
                    avCrashPoint = if (u < 0.03) 1.0 else min(50.0, floor((0.97 / max(1.0 - u, 1e-6)) * 100) / 100.0)
                }
            }
            "FLYING" -> {
                val elapsed = (now - avStartMs) / 1000.0
                val nextMult = floor(exp(0.09 * elapsed) * 100) / 100.0
                for (i in avBets.indices) {
                    val b = avBets[i]
                    if (b.status == "ACTIVE" && b.autoCashout != null && b.autoCashout <= min(nextMult, avCrashPoint) && b.autoCashout < avCrashPoint) {
                        val pay = (b.stake * b.autoCashout * 100).roundToInt() / 100.0
                        avBets[i] = b.copy(status = "CASHED", cashedOutAt = b.autoCashout, payout = pay)
                        val usr = findUserObj(b.userId)
                        usr.put("balance", usr.getDouble("balance") + pay)
                        usr.put("totalWon", usr.optDouble("totalWon", 0.0) + pay)
                        save()
                    }
                }
                if (nextMult >= avCrashPoint) {
                    avPhase = "CRASHED"
                    avMult = avCrashPoint
                    avStartMs = now
                    recentCrashes.add(0, avCrashPoint)
                    while (recentCrashes.size > 14) recentCrashes.removeAt(recentCrashes.lastIndex)
                    for (i in avBets.indices) {
                        if (avBets[i].status == "ACTIVE") avBets[i] = avBets[i].copy(status = "BUSTED")
                    }
                } else {
                    avMult = nextMult
                }
            }
            "CRASHED" -> {
                if (now - avStartMs >= 3200L) {
                    avRoundNum += 1
                    avPhase = "BETTING"
                    avStartMs = now
                    avMult = 1.0
                    avBets.clear()
                    avBets.add(AviatorBetRow("av-p1-$avRoundNum", "main", "p-priya", "Priya Nair", 60.0, 1.65, null, 0.0, "ACTIVE"))
                    avBets.add(AviatorBetRow("av-p2-$avRoundNum", "main", "p-vikram", "Vikram Singh", 200.0, 2.90, null, 0.0, "ACTIVE"))
                }
            }
        }
    }

    fun getAviatorState(): Pair<AviatorState, List<Double>> {
        advanceAviatorClock()
        val left = if (avPhase == "BETTING") max(0L, 6500L - (System.currentTimeMillis() - avStartMs)) else 0L
        return AviatorState(
            roundId = "av-$avRoundNum",
            roundNumber = avRoundNum,
            phase = avPhase,
            multiplier = avMult,
            bettingCountdownMs = left,
            crashPoint = if (avPhase == "CRASHED") avCrashPoint else null,
            bets = avBets.toList(),
        ) to recentCrashes.toList()
    }

    fun placeAviatorBet(userId: String, stake: Double, autoCashout: Double?, slot: String): Double {
        advanceAviatorClock()
        if (avPhase != "BETTING") throw IllegalStateException("Wait for takeoff countdown")
        if (stake < 1.0) throw IllegalStateException("Minimum stake 1 Ṁ")
        val u = findUserObj(userId)
        val bal = u.getDouble("balance")
        if (bal < stake) throw IllegalStateException("Insufficient Curiosity Coins")
        u.put("balance", bal - stake)
        u.put("totalWagered", u.optDouble("totalWagered", 0.0) + stake)
        u.put("roundsCount", u.optInt("roundsCount", 0) + 1)
        u.put("favoriteGame", "aviator")
        avBets.add(AviatorBetRow("avb-${System.currentTimeMillis()}-$slot", slot, userId, u.getString("displayName"), stake, autoCashout, null, 0.0, "ACTIVE"))
        save()
        return u.getDouble("balance")
    }

    fun cashoutAviator(userId: String, betId: String?): Pair<Double, Double> {
        advanceAviatorClock()
        if (avPhase != "FLYING") throw IllegalStateException("Plane is not flying")
        var totalWon = 0.0
        val u = findUserObj(userId)
        for (i in avBets.indices) {
            val b = avBets[i]
            if (b.userId == userId && b.status == "ACTIVE" && (betId == null || b.betId == betId)) {
                val pay = (b.stake * avMult * 100).roundToInt() / 100.0
                avBets[i] = b.copy(status = "CASHED", cashedOutAt = avMult, payout = pay)
                totalWon += pay
            }
        }
        if (totalWon <= 0.0) throw IllegalStateException("No active bet")
        val nextBal = u.getDouble("balance") + totalWon
        u.put("balance", nextBal)
        u.put("totalWon", u.optDouble("totalWon", 0.0) + totalWon)
        u.put("winsCount", u.optInt("winsCount", 0) + 1)
        save()
        return totalWon to nextBal
    }

    fun startMines(userId: String, stake: Double, minesCount: Int): JSONObject {
        if (activeMinesOn) throw IllegalStateException("Finish current Mines board first")
        val count = minesCount.coerceIn(1, 20)
        if (stake < 1.0) throw IllegalStateException("Stake must be >= 1")
        val u = findUserObj(userId)
        val bal = u.getDouble("balance")
        if (bal < stake) throw IllegalStateException("Insufficient Curiosity Coins")
        u.put("balance", bal - stake)
        u.put("totalWagered", u.optDouble("totalWagered", 0.0) + stake)
        u.put("roundsCount", u.optInt("roundsCount", 0) + 1)
        u.put("favoriteGame", "mines")
        activeMinesStake = stake
        activeMinesCount = count
        activeMinesSet = (0 until 25).shuffled().take(count).toSet()
        activeMinesRevealed = mutableListOf()
        activeMinesOn = true
        save()
        return JSONObject().put("nextTileProb", (25 - count) / 25.0)
    }

    fun revealMine(userId: String, tile: Int): JSONObject {
        if (!activeMinesOn) throw IllegalStateException("No active board")
        val u = findUserObj(userId)
        if (tile in activeMinesSet) {
            activeMinesOn = false
            u.put("cashbackVault", u.optDouble("cashbackVault", 0.0) + (activeMinesStake * 0.08 * 100).roundToInt() / 100.0)
            save()
            return JSONObject()
                .put("status", "BUSTED")
                .put("mines", JSONArray(activeMinesSet.toList()))
                .put("revealed", JSONArray(activeMinesRevealed))
        }
        if (!activeMinesRevealed.contains(tile)) activeMinesRevealed.add(tile)
        var surv = 1.0
        for (i in activeMinesRevealed.indices) surv *= (25 - activeMinesCount - i).toDouble() / (25 - i)
        val mult = max(1.01, floor((0.97 / max(surv, 1e-9)) * 100) / 100.0)
        if (activeMinesRevealed.size >= 25 - activeMinesCount) {
            return cashoutMines(userId)
        }
        return JSONObject()
            .put("status", "SAFE")
            .put("currentMultiplier", mult)
            .put("nextTileProb", (25 - activeMinesCount - activeMinesRevealed.size).toDouble() / (25 - activeMinesRevealed.size))
            .put("revealed", JSONArray(activeMinesRevealed))
    }

    fun cashoutMines(userId: String): JSONObject {
        if (!activeMinesOn || activeMinesRevealed.isEmpty()) throw IllegalStateException("Reveal 1 tile first")
        var surv = 1.0
        for (i in activeMinesRevealed.indices) surv *= (25 - activeMinesCount - i).toDouble() / (25 - i)
        val mult = max(1.01, floor((0.97 / max(surv, 1e-9)) * 100) / 100.0)
        val pay = (activeMinesStake * mult * 100).roundToInt() / 100.0
        val u = findUserObj(userId)
        u.put("balance", u.getDouble("balance") + pay)
        u.put("totalWon", u.optDouble("totalWon", 0.0) + pay)
        u.put("winsCount", u.optInt("winsCount", 0) + 1)
        activeMinesOn = false
        save()
        return JSONObject()
            .put("status", "CASHED")
            .put("multiplier", mult)
            .put("payout", pay)
            .put("mines", JSONArray(activeMinesSet.toList()))
            .put("revealed", JSONArray(activeMinesRevealed))
    }

    fun getRooms(): List<RoomItem> {
        val arr = root.getJSONArray("rooms")
        return List(arr.length()) { i -> parseRoomObj(arr.getJSONObject(i)) }
    }

    private fun parseRoomObj(r: JSONObject): RoomItem {
        val mArr = r.optJSONArray("members") ?: JSONArray()
        val mems = List(mArr.length()) { j -> mArr.getJSONObject(j).optString("displayName") }
        val pArr = r.optJSONArray("plays") ?: JSONArray()
        val plays = List(pArr.length()) { j ->
            val p = pArr.getJSONObject(j)
            RoomPlayRow(
                id = p.getString("id"),
                userId = p.getString("userId"),
                displayName = p.getString("displayName"),
                pick = p.getString("pick"),
                stake = p.getDouble("stake"),
                multiplier = p.getDouble("multiplier"),
                payout = p.getDouble("payout"),
            )
        }
        return RoomItem(
            code = r.getString("code"),
            title = r.getString("title"),
            hostUserId = r.getString("hostUserId"),
            gameType = r.optString("gameType", "cricket"),
            entryStake = r.optDouble("entryStake", 50.0),
            maxPlayers = r.optInt("maxPlayers", 25),
            status = r.optString("status", "open"),
            members = mems,
            plays = plays,
        )
    }

    fun createRoom(userId: String, title: String, codeOpt: String?, gameType: String, stake: Double, maxPlayers: Int): RoomItem {
        val code = codeOpt?.trim()?.uppercase()?.takeIf { it.length >= 4 } ?: "SB-${(1000..9999).random()}"
        val rObj = makeRoomObj(code, title.ifBlank { "Game Room" }, userId, gameType, stake, maxPlayers)
        val arr = root.getJSONArray("rooms")
        val next = JSONArray().apply { put(rObj); for (i in 0 until arr.length()) put(arr.getJSONObject(i)) }
        root.put("rooms", next)
        save()
        return parseRoomObj(rObj)
    }

    fun updateAdminRoom(code: String, status: String): RoomItem {
        val arr = root.getJSONArray("rooms")
        for (i in 0 until arr.length()) {
            val r = arr.getJSONObject(i)
            if (r.getString("code") == code.uppercase()) {
                r.put("status", status)
                save()
                return parseRoomObj(r)
            }
        }
        throw IllegalStateException("Room not found")
    }

    fun joinRoom(userId: String, code: String): RoomItem {
        val u = findUserObj(userId)
        val arr = root.getJSONArray("rooms")
        val c = code.trim().uppercase()
        for (i in 0 until arr.length()) {
            val r = arr.getJSONObject(i)
            if (r.getString("code") == c) {
                if (r.optString("status", "open") == "closed") throw IllegalStateException("Room closed")
                val mems = r.getJSONArray("members")
                var exists = false
                for (j in 0 until mems.length()) {
                    if (mems.getJSONObject(j).optString("id") == u.getString("id")) exists = true
                }
                if (!exists) {
                    if (r.optString("status", "open") == "locked") throw IllegalStateException("Room is locked")
                    mems.put(JSONObject().put("id", u.getString("id")).put("displayName", u.getString("displayName")))
                    save()
                }
                return parseRoomObj(r)
            }
        }
        throw IllegalStateException("Room code not found")
    }

    fun playInRoom(userId: String, code: String, stake: Double, pick: String): Pair<RoomItem, UserProfile> {
        val u = findUserObj(userId)
        val bal = u.getDouble("balance")
        if (bal < stake) throw IllegalStateException("Insufficient Curiosity Coins")
        val arr = root.getJSONArray("rooms")
        val c = code.trim().uppercase()
        for (i in 0 until arr.length()) {
            val r = arr.getJSONObject(i)
            if (r.getString("code") == c) {
                if (r.optString("status", "open") != "open") throw IllegalStateException("Room is not open")
                val gType = r.optString("gameType", "cricket")
                val mult = when (gType) {
                    "spin" -> getSpinConfig("balanced").segments.random().multiplier
                    "aviator" -> if (Random.nextDouble() < 0.55) ((1.2 + Random.nextDouble() * 1.9) * 100).roundToInt() / 100.0 else 0.0
                    "mines" -> if (Random.nextDouble() < 0.6) ((1.3 + Random.nextDouble() * 1.4) * 100).roundToInt() / 100.0 else 0.0
                    else -> if (Random.nextDouble() < 0.52) 1.85 else 0.0
                }
                val pay = (stake * mult * 100).roundToInt() / 100.0
                u.put("balance", bal - stake + pay)
                u.put("totalWagered", u.optDouble("totalWagered", 0.0) + stake)
                u.put("totalWon", u.optDouble("totalWon", 0.0) + pay)
                if (pay < stake) {
                    u.put("cashbackVault", u.optDouble("cashbackVault", 0.0) + ((stake - pay) * 0.08 * 100).roundToInt() / 100.0)
                }
                val pArr = r.optJSONArray("plays") ?: JSONArray()
                val playObj = JSONObject()
                    .put("id", "rp-${System.currentTimeMillis()}")
                    .put("userId", u.getString("id"))
                    .put("displayName", u.getString("displayName"))
                    .put("pick", pick.ifBlank { "Play" })
                    .put("stake", stake)
                    .put("multiplier", mult)
                    .put("payout", pay)
                val nextPlays = JSONArray().apply {
                    put(playObj)
                    for (j in 0 until min(24, pArr.length())) put(pArr.getJSONObject(j))
                }
                r.put("plays", nextPlays)
                save()
                return parseRoomObj(r) to toUserProfile(u)
            }
        }
        throw IllegalStateException("Room not found")
    }

    fun quickId(playerId: String, displayName: String): UserProfile {
        val clean = playerId.trim().lowercase().replace(Regex("[^a-z0-9_-]"), "")
        if (clean.length < 3) throw IllegalStateException("Player ID must be at least 3 chars")
        val users = root.getJSONArray("users")
        for (i in 0 until users.length()) {
            val u = users.getJSONObject(i)
            if (u.getString("id") == clean || u.getString("username") == clean) {
                if (u.optString("status") == "suspended") throw IllegalStateException("Account suspended")
                if (u.has("password") && !u.isNull("password")) throw IllegalStateException("ID is password-protected; use Sign In")
                return toUserProfile(u)
            }
        }
        val created = makeUserObj(clean, clean, displayName.ifBlank { clean.uppercase() }, null, 2500.0, "player")
        users.put(created)
        save()
        return toUserProfile(created)
    }

    fun register(username: String, displayName: String, password: String, bioLock: Boolean, credId: String?): UserProfile {
        val clean = username.trim().lowercase().replace(Regex("[^a-z0-9_-]"), "")
        if (clean.length < 3) throw IllegalStateException("Player ID must be at least 3 chars")
        if (password.length < 6) throw IllegalStateException("Password must be >= 6 chars")
        val users = root.getJSONArray("users")
        for (i in 0 until users.length()) {
            if (users.getJSONObject(i).getString("id") == clean) throw IllegalStateException("Player ID already exists")
        }
        val created = makeUserObj(clean, clean, displayName.ifBlank { clean }, password, 2500.0, "player").apply {
            put("biometricEnabled", bioLock && credId != null)
            put("credentialId", credId ?: "")
        }
        users.put(created)
        save()
        return toUserProfile(created)
    }

    fun login(identifier: String, password: String): UserProfile {
        val clean = identifier.trim().lowercase()
        val users = root.getJSONArray("users")
        for (i in 0 until users.length()) {
            val u = users.getJSONObject(i)
            if (u.getString("id").lowercase() == clean || u.getString("username").lowercase() == clean) {
                if (u.optString("status") == "suspended") throw IllegalStateException("Account suspended")
                val pw = u.optString("password", "")
                if (pw != password) throw IllegalStateException("Invalid Player ID or password")
                return toUserProfile(u)
            }
        }
        throw IllegalStateException("Invalid Player ID or password")
    }

    fun registerBiometric(userId: String, credId: String): UserProfile {
        val u = findUserObj(userId)
        u.put("biometricEnabled", true)
        u.put("credentialId", credId)
        save()
        return toUserProfile(u)
    }

    fun loginBiometric(identifier: String, credId: String): UserProfile {
        val clean = identifier.trim().lowercase()
        val users = root.getJSONArray("users")
        for (i in 0 until users.length()) {
            val u = users.getJSONObject(i)
            if (u.optBoolean("biometricEnabled", false) && u.optString("credentialId") == credId &&
                (clean.isEmpty() || u.getString("id").lowercase() == clean)
            ) {
                return toUserProfile(u)
            }
        }
        throw IllegalStateException("Fingerprint passkey not recognized")
    }

    fun updateProfile(userId: String, displayName: String): UserProfile {
        val u = findUserObj(userId)
        if (displayName.isNotBlank()) u.put("displayName", displayName.trim().take(40))
        save()
        return toUserProfile(u)
    }

    fun getAdminDashboard(userId: String): AdminDashboardData {
        val me = findUserObj(userId)
        if (me.getString("role") != "admin") throw IllegalStateException("Admin privileges required")
        val uArr = root.getJSONArray("users")
        val rows = List(uArr.length()) { i ->
            val u = uArr.getJSONObject(i)
            val w = u.optDouble("totalWagered", 0.0)
            val won = u.optDouble("totalWon", 0.0)
            val r = u.optInt("roundsCount", 0)
            val wins = u.optInt("winsCount", 0)
            val wr = if (r > 0) ((wins.toDouble() / r) * 1000).roundToInt() / 10.0 else 0.0
            AdminUserRow(
                id = u.getString("id"),
                username = u.getString("username"),
                displayName = u.getString("displayName"),
                role = u.getString("role"),
                status = u.optString("status", "active"),
                balance = u.getDouble("balance"),
                netPnl = won - w,
                winRatePct = wr,
                riskTier = if (w > 1000) "High-Roller" else if (w > 200) "Balanced" else "Steady",
                favoriteGame = u.optString("favoriteGame", "cricket"),
                biometricEnabled = u.optBoolean("biometricEnabled", false),
            )
        }
        val mkts = getMarkets(null)
        val matches = getMatches()
        val rms = getRooms()
        var roundsSum = 0
        for (i in 0 until uArr.length()) {
            roundsSum += uArr.getJSONObject(i).optInt("roundsCount", 0)
        }
        val sum = AdminSummary(
            humanUsers = rows.size,
            biometricUsers = rows.count { it.biometricEnabled },
            liveMatches = matches.count { it.status == "LIVE" },
            openMarkets = mkts.count { !it.isResolved },
            totalRounds = roundsSum,
            totalVolume = rows.sumOf { it.balance },
        )
        return AdminDashboardData(sum, rows, rms, mkts)
    }

    fun adminUserAction(adminId: String, targetId: String, deltaCoins: Double?, nextStatus: String?) {
        val me = findUserObj(adminId)
        if (me.getString("role") != "admin") throw IllegalStateException("Admin privileges required")
        val target = findUserObj(targetId)
        if (deltaCoins != null && deltaCoins != 0.0) {
            target.put("balance", max(0.0, target.getDouble("balance") + deltaCoins))
        }
        if (nextStatus != null) {
            target.put("status", nextStatus)
        }
        save()
    }

    private data class DeckCard(
        val rank: String,
        val rankVal: Int,
        val dtVal: Int,
        val suitSymbol: String,
        val isRed: Boolean,
    ) {
        fun toItem() = CardItem(rank, suitSymbol, isRed)
    }

    private fun shuffledDeck(): List<DeckCard> {
        val suits = listOf(
            "♠" to false,
            "♥" to true,
            "♦" to true,
            "♣" to false,
        )
        val ranks = listOf(
            Triple("A", 14, 1), Triple("2", 2, 2), Triple("3", 3, 3), Triple("4", 4, 4),
            Triple("5", 5, 5), Triple("6", 6, 6), Triple("7", 7, 7), Triple("8", 8, 8),
            Triple("9", 9, 9), Triple("10", 10, 10), Triple("J", 11, 11), Triple("Q", 12, 12), Triple("K", 13, 13),
        )
        val deck = mutableListOf<DeckCard>()
        for ((sym, red) in suits) {
            for ((r, rv, dv) in ranks) {
                deck.add(DeckCard(r, rv, dv, sym, red))
            }
        }
        return deck.shuffled()
    }

    private fun evalTeenpattiHand(cards: List<DeckCard>): Pair<Int, Pair<String, List<Double>>> {
        val vals = cards.map { it.rankVal }.sortedDescending()
        val isFlush = cards[0].suitSymbol == cards[1].suitSymbol && cards[1].suitSymbol == cards[2].suitSymbol
        val seqHigh = when {
            vals[0] == 14 && vals[1] == 3 && vals[2] == 2 -> 13.5
            vals[0] - 1 == vals[1] && vals[1] - 1 == vals[2] -> vals[0].toDouble()
            else -> 0.0
        }
        return when {
            vals[0] == vals[1] && vals[1] == vals[2] -> 6 to ("Trail (Trio)" to listOf(vals[0].toDouble()))
            isFlush && seqHigh > 0.0 -> 5 to ("Pure Sequence" to listOf(seqHigh))
            seqHigh > 0.0 -> 4 to ("Sequence" to listOf(seqHigh))
            isFlush -> 3 to ("Color" to vals.map { it.toDouble() })
            vals[0] == vals[1] || vals[1] == vals[2] -> {
                val pr = vals[1].toDouble()
                val odd = (if (vals[0] == vals[1]) vals[2] else vals[0]).toDouble()
                2 to ("Pair" to listOf(pr, odd))
            }
            else -> 1 to ("High Card" to vals.map { it.toDouble() })
        }
    }

    private fun settleLocalRound(u: JSONObject, stake: Double, basePayout: Double, mult: Double, favGame: String): Triple<Double, Double, Double> {
        val isWin = mult >= 1.0
        val streak = if (isWin) u.optInt("winStreak", 0) + 1 else 0
        u.put("winStreak", streak)
        val streakBonus = if (isWin && streak >= 3) ((basePayout * 0.05) * 100).roundToInt() / 100.0 else 0.0
        val finalPay = min(25000.0, ((basePayout + streakBonus) * 100).roundToInt() / 100.0)
        val cb = if (finalPay < stake) (((stake - finalPay) * 0.08) * 100).roundToInt() / 100.0 else 0.0
        u.put("cashbackVault", u.optDouble("cashbackVault", 0.0) + cb)
        u.put("balance", u.getDouble("balance") - stake + finalPay)
        u.put("totalWagered", u.optDouble("totalWagered", 0.0) + stake)
        u.put("totalWon", u.optDouble("totalWon", 0.0) + finalPay)
        u.put("roundsCount", u.optInt("roundsCount", 0) + 1)
        if (isWin) u.put("winsCount", u.optInt("winsCount", 0) + 1)
        u.put("favoriteGame", favGame)
        save()
        return Triple(finalPay, streakBonus, cb)
    }

    fun playCricketFancy(userId: String, matchId: String, fancyKind: String, pick: String, stake: Double): FancyPlayResult {
        val u = findUserObj(userId)
        val bal = u.getDouble("balance")
        if (stake < 10.0) throw IllegalStateException("Minimum Fancy stake is 10 CC")
        if (bal < stake) throw IllegalStateException("Insufficient Curiosity Coins")
        val roll = Random.nextDouble()
        val (result, mult) = when (fancyKind) {
            "ballbyball" -> {
                val outcome = when {
                    roll < 0.06 -> "WICKET"
                    roll < 0.25 -> "BOUNDARY"
                    roll < 0.65 -> "1_TO_3"
                    else -> "DOT"
                }
                val m = mapOf("DOT" to 2.35, "1_TO_3" to 2.05, "BOUNDARY" to 3.75, "WICKET" to 12.0)[outcome] ?: 0.0
                outcome to (if (pick == outcome) m else 0.0)
            }
            "oddeven" -> {
                val outcome = if (roll < 0.485) "ODD" else "EVEN"
                outcome to (if (pick == outcome) 1.92 else 0.0)
            }
            else -> {
                val hitYes = roll < 0.49
                val won = (pick == "YES" && hitYes) || (pick == "NO" && !hitYes)
                (if (hitYes) "LINE_YES" else "LINE_NO") to (if (won) (if (pick == "YES") 2.05 else 1.95) else 0.0)
            }
        }
        val basePay = ((stake * mult) * 100).roundToInt() / 100.0
        val (finalPay, _, _) = settleLocalRound(u, stake, basePay, mult, "cricket")
        return FancyPlayResult(fancyKind, pick, result, mult, finalPay, u.getDouble("balance"))
    }

    fun playCardGame(userId: String, gameType: String, pick: String, stake: Double): CardRoundResult {
        val u = findUserObj(userId)
        val bal = u.getDouble("balance")
        if (stake < 1.0) throw IllegalStateException("Stake must be >= 1 CC")
        if (bal < stake) throw IllegalStateException("Insufficient Curiosity Coins")
        val deck = shuffledDeck()
        return when (gameType) {
            "teenpatti" -> {
                val a = deck.subList(0, 3)
                val b = deck.subList(3, 6)
                val (lvlA, pairA) = evalTeenpattiHand(a)
                val (lvlB, pairB) = evalTeenpattiHand(b)
                var cmp = lvlA.compareTo(lvlB)
                if (cmp == 0) {
                    val ka = pairA.second
                    val kb = pairB.second
                    for (i in 0 until max(ka.size, kb.size)) {
                        val c = (ka.getOrNull(i) ?: 0.0).compareTo(kb.getOrNull(i) ?: 0.0)
                        if (c != 0) { cmp = c; break }
                    }
                }
                val winner = when { cmp > 0 -> "PLAYER_A"; cmp < 0 -> "PLAYER_B"; else -> "TIE" }
                val ppMults = mapOf(6 to 30.0, 5 to 14.0, 4 to 5.5, 3 to 3.5, 2 to 2.0, 1 to 0.0)
                val mult = when (pick) {
                    "PAIR_PLUS_A" -> ppMults[lvlA] ?: 0.0
                    "PAIR_PLUS_B" -> ppMults[lvlB] ?: 0.0
                    "TIE" -> if (winner == "TIE") 24.0 else 0.0
                    else -> if (pick == winner) 1.94 else 0.0
                }
                val (pay, sb, cb) = settleLocalRound(u, stake, stake * mult, mult, "teenpatti")
                CardRoundResult(
                    gameType = "teenpatti", pick = pick, pickLabel = pick.replace('_', ' '), winner = winner,
                    multiplier = mult, payout = pay, streakBonus = sb, cashbackEarned = cb,
                    cardsA = a.map { it.toItem() }, cardsB = b.map { it.toItem() },
                    handNameA = pairA.first, handNameB = pairB.first, newBalance = u.getDouble("balance"),
                )
            }
            "andarbahar" -> {
                val joker = deck[0]
                val andar = mutableListOf<DeckCard>()
                val bahar = mutableListOf<DeckCard>()
                var winner = "ANDAR"
                for (i in 1 until deck.size) {
                    val c = deck[i]
                    if (i % 2 == 1) { andar.add(c); if (c.rank == joker.rank) { winner = "ANDAR"; break } }
                    else { bahar.add(c); if (c.rank == joker.rank) { winner = "BAHAR"; break } }
                }
                val mult = when {
                    pick == "ANDAR" && winner == "ANDAR" -> 1.88
                    pick == "BAHAR" && winner == "BAHAR" -> 1.98
                    pick == "JOKER_LOW" && joker.dtVal <= 6 -> 2.05
                    pick == "JOKER_7" && joker.dtVal == 7 -> 11.0
                    pick == "JOKER_HIGH" && joker.dtVal >= 8 -> 2.05
                    else -> 0.0
                }
                val (pay, sb, cb) = settleLocalRound(u, stake, stake * mult, mult, "andarbahar")
                CardRoundResult(
                    gameType = "andarbahar", pick = pick, pickLabel = pick.replace('_', ' '), winner = winner,
                    multiplier = mult, payout = pay, streakBonus = sb, cashbackEarned = cb,
                    cardsA = andar.takeLast(5).map { it.toItem() }, cardsB = bahar.takeLast(5).map { it.toItem() },
                    joker = joker.toItem(), newBalance = u.getDouble("balance"),
                )
            }
            "dragontiger" -> {
                val dragon = deck[0]
                val tiger = deck[1]
                val winner = when { dragon.dtVal > tiger.dtVal -> "DRAGON"; tiger.dtVal > dragon.dtVal -> "TIGER"; else -> "TIE" }
                val mult = when (pick) {
                    "TIE" -> if (winner == "TIE") 11.0 else 0.0
                    "DRAGON" -> if (winner == "DRAGON") 1.94 else if (winner == "TIE") 0.5 else 0.0
                    "TIGER" -> if (winner == "TIGER") 1.94 else if (winner == "TIE") 0.5 else 0.0
                    "DRAGON_RED" -> if (dragon.isRed) 1.92 else 0.0
                    "DRAGON_BLACK" -> if (!dragon.isRed) 1.92 else 0.0
                    else -> 0.0
                }
                val (pay, sb, cb) = settleLocalRound(u, stake, stake * mult, mult, "dragontiger")
                CardRoundResult(
                    gameType = "dragontiger", pick = pick, pickLabel = pick.replace('_', ' '), winner = winner,
                    multiplier = mult, payout = pay, streakBonus = sb, cashbackEarned = cb,
                    cardsA = listOf(dragon.toItem()), cardsB = listOf(tiger.toItem()), newBalance = u.getDouble("balance"),
                )
            }
            "lucky7" -> {
                val card = deck[0]
                val zone = when { card.dtVal < 7 -> "LOW_7"; card.dtVal > 7 -> "HIGH_7"; else -> "EXACT_7" }
                val mult = when {
                    pick == zone -> if (zone == "EXACT_7") 11.0 else 1.94
                    pick == "RED" && card.isRed -> 1.94
                    pick == "BLACK" && !card.isRed -> 1.94
                    pick == "ODD" && card.dtVal % 2 == 1 -> 1.94
                    pick == "EVEN" && card.dtVal % 2 == 0 -> 1.94
                    else -> 0.0
                }
                val (pay, sb, cb) = settleLocalRound(u, stake, stake * mult, mult, "lucky7")
                CardRoundResult(
                    gameType = "lucky7", pick = pick, pickLabel = pick.replace('_', ' '), winner = zone,
                    multiplier = mult, payout = pay, streakBonus = sb, cashbackEarned = cb,
                    cardsA = listOf(card.toItem()), newBalance = u.getDouble("balance"),
                )
            }
            else -> {
                val flip = if (Random.nextDouble() < 0.5) "HEADS" else "TAILS"
                val mult = if (pick == flip) 1.94 else 0.0
                val (pay, sb, cb) = settleLocalRound(u, stake, stake * mult, mult, "coinflip")
                CardRoundResult(
                    gameType = "coinflip", pick = pick, pickLabel = pick, winner = flip,
                    multiplier = mult, payout = pay, streakBonus = sb, cashbackEarned = cb,
                    flipResult = flip, newBalance = u.getDouble("balance"),
                )
            }
        }
    }
}
