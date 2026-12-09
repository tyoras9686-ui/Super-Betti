package com.manifold.india.data

data class UserProfile(
    val id: String,
    val username: String,
    val displayName: String,
    val balance: Double,
    val role: String,
    val biometricEnabled: Boolean = false,
)

data class AdminSummary(
    val humanUsers: Int = 0,
    val biometricUsers: Int = 0,
    val liveMatches: Int = 0,
    val openMarkets: Int = 0,
    val totalRounds: Int = 0,
    val totalVolume: Double = 0.0,
)

data class CricketMatch(
    val id: String,
    val title: String,
    val league: String,
    val teamA: String,
    val teamB: String,
    val teamAShort: String,
    val teamBShort: String,
    val venue: String,
    val status: String,
    val scoreA: Int,
    val wicketsA: Int,
    val ballsA: Int,
    val scoreB: Int,
    val wicketsB: Int,
    val ballsB: Int,
    val fairWinProbA: Double,
    val lastBallEvent: String,
    val crr: Double = 0.0,
    val rrr: Double? = null,
    val recentBalls: List<String> = emptyList(),
)

data class RoomItem(
    val code: String,
    val title: String,
    val hostUserId: String,
    val members: List<String>,
)

data class MarketItem(
    val id: String,
    val slug: String,
    val category: String,
    val question: String,
    val description: String,
    val matchId: String?,
    val prob: Double,
    val backYes: Double = 2.0,
    val layYes: Double = 2.04,
    val backNo: Double = 2.0,
    val volume: Double,
    val isResolved: Boolean,
    val resolution: String?,
    val probHistory: List<Double>,
)

data class SpinSegment(
    val index: Int,
    val id: String,
    val weight: Int,
    val probability: Double,
    val multiplier: Double,
    val label: String,
    val colorHex: String,
)

data class SpinConfig(
    val riskMode: String,
    val theoreticalRtp: Double,
    val houseEdge: Double,
    val segments: List<SpinSegment>,
)

data class SpinResult(
    val segment: SpinSegment,
    val stake: Double,
    val payout: Double,
    val netProfit: Double,
    val newBalance: Double,
)

data class AviatorBetRow(
    val betId: String,
    val slot: String,
    val userId: String,
    val displayName: String,
    val stake: Double,
    val autoCashout: Double?,
    val cashedOutAt: Double?,
    val payout: Double,
    val status: String,
)

data class AviatorState(
    val roundId: String,
    val roundNumber: Int,
    val phase: String,
    val multiplier: Double,
    val bettingCountdownMs: Long,
    val crashPoint: Double?,
    val bets: List<AviatorBetRow>,
)
