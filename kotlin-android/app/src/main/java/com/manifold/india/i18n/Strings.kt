package com.manifold.india.i18n

data class LangOption(val code: String, val label: String)

val SUPPORTED_LANGUAGES = listOf(
    LangOption("en", "EN"),
    LangOption("hi", "हिन्दी"),
    LangOption("ta", "தமிழ்"),
    LangOption("te", "తెలుగు"),
    LangOption("kn", "ಕನ್ನಡ"),
)

private val strings = mapOf(
    "en" to mapOf(
        "home" to "Home",
        "cricket" to "Cricket",
        "spin" to "Spin",
        "aviator" to "Aviator",
        "mines" to "Mines",
        "account" to "Account",
        "signIn" to "Sign In",
        "signUp" to "Create Account",
        "signOut" to "Sign Out",
        "saveProfile" to "Save Profile",
    ),
    "hi" to mapOf(
        "home" to "होम",
        "cricket" to "क्रिकेट",
        "spin" to "स्पिन",
        "aviator" to "एविएटर",
        "mines" to "माइंस",
        "account" to "अकाउंट",
        "signIn" to "लॉग इन",
        "signUp" to "नया अकाउंट",
        "signOut" to "लॉग आउट",
        "saveProfile" to "सेव करें",
    ),
    "ta" to mapOf(
        "home" to "முகப்பு",
        "cricket" to "கிரிக்கெட்",
        "spin" to "சுழற்று",
        "aviator" to "ஏவியேட்டர்",
        "mines" to "மைன்ஸ்",
        "account" to "கணக்கு",
        "signIn" to "உள்நுழைக",
        "signUp" to "கணக்கு உருவாக்கு",
        "signOut" to "வெளியேறு",
        "saveProfile" to "சேமி",
    ),
    "te" to mapOf(
        "home" to "హోమ్",
        "cricket" to "క్రికెట్",
        "spin" to "స్పిన్",
        "aviator" to "ఏవియేటర్",
        "mines" to "మైన్స్",
        "account" to "ఖాతా",
        "signIn" to "సైన్ ఇన్",
        "signUp" to "ఖాతా సృష్టించు",
        "signOut" to "సైన్ అవుట్",
        "saveProfile" to "సేవ్ చేయి",
    ),
    "kn" to mapOf(
        "home" to "ಹೋಮ್",
        "cricket" to "ಕ್ರಿಕೆಟ್",
        "spin" to "ಸ್ಪಿನ್",
        "aviator" to "ಏವಿಯೇಟರ್",
        "mines" to "ಮೈನ್ಸ್",
        "account" to "ಖಾತೆ",
        "signIn" to "ಸೈನ್ ಇನ್",
        "signUp" to "ಖಾತೆ ರಚಿಸಿ",
        "signOut" to "ಸೈನ್ ಔಟ್",
        "saveProfile" to "ಉಳಿಸಿ",
    ),
)

fun tr(lang: String, key: String): String =
    strings[lang]?.get(key) ?: strings["en"]?.get(key) ?: key
