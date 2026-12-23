package com.manifold.india.data

data class UserProfile(
    val id: String,
    val username: String,
    val displayName: String,
    val balance: Double,
    val role: String,
    val status: String = "active",
    val biometricEnabled: Boolean = false,
    val cashbackVault: Double = 0.0,
    val winStreak: Int = 0,
    val totalWagered: Double = 0.0,
    val totalWon: Double = 0.0,
)

data class AdminUserRow(
    val id: String,
    val username: String,
    val displayName: String,
    val role: String,
    val status: String,
    val balance: Double,
    val netPnl: Double,
    val winRatePct: Double,
    val riskTier: String,
    val favoriteGame: String,
    val biometricEnabled: Boolean,
)

data class AdminDashboardData(
    val summary: AdminSummary,
    val users: List<AdminUserRow>,
    val rooms: List<RoomItem>,
    val markets: List<MarketItem>,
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
    val innings: Int = 1,
    val nextBallLabel: String = "0.1",
    val currentOver: Int = 1,
    val ballsInOver: Int = 0,
    val overBalls: List<String> = emptyList(),
    val currentOverRuns: Int = 0,
)

data class CricketMicroBet(
    val id: String,
    val matchId: String,
    val scope: String,
    val targetOver: Int,
    val targetBall: Int?,
    val pick: String,
    val stake: Double,
    val multiplier: Double,
    val status: String,
    val payout: Double,
    val actualOutcome: String?,
)

data class RoomPlayRow(
    val id: String,
    val userId: String,
    val displayName: String,
    val pick: String,
    val stake: Double,
    val multiplier: Double,
    val payout: Double,
)

data class RoomItem(
    val code: String,
    val title: String,
    val hostUserId: String,
    val gameType: String = "cricket",
    val entryStake: Double = 50.0,
    val maxPlayers: Int = 25,
    val status: String = "open",
    val members: List<String> = emptyList(),
    val plays: List<RoomPlayRow> = emptyList(),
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

data class CardItem(
    val rank: String,
    val suitSymbol: String,
    val isRed: Boolean,
)

data class CardRoundResult(
    val gameType: String,
    val pick: String,
    val pickLabel: String,
    val winner: String,
    val multiplier: Double,
    val payout: Double,
    val streakBonus: Double = 0.0,
    val cashbackEarned: Double = 0.0,
    val cardsA: List<CardItem> = emptyList(),
    val cardsB: List<CardItem> = emptyList(),
    val joker: CardItem? = null,
    val handNameA: String? = null,
    val handNameB: String? = null,
    val flipResult: String? = null,
    val newBalance: Double,
)

data class FancyPlayResult(
    val fancyKind: String,
    val pick: String,
    val result: String,
    val multiplier: Double,
    val payout: Double,
    val newBalance: Double,
)
