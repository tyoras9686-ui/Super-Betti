package com.manifold.india.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// Exact Manifold Markets Palette from web/styles/globals.css
val ManifoldIndigo = Color(0xFF4F46E5)
val ManifoldIndigoLight = Color(0xFF6366F1)
val ManifoldTealYes = Color(0xFF14B8A6)
val ManifoldCoralNo = Color(0xFFF75836)
val ManifoldAmber = Color(0xFFF59E0B)

val LightCanvas50 = Color(0xFFF4F3FB)
val LightCanvas0 = Color(0xFFFDFEFF)
val LightInk900 = Color(0xFF161537)
val LightInk500 = Color(0xFF767693)

val DarkCanvas50 = Color(0xFF1E293B)
val DarkCanvas0 = Color(0xFF0F1729)
val DarkInk900 = Color(0xFFECEDF8)
val DarkInk500 = Color(0xFF9E9FBD)

private val LightColors = lightColorScheme(
    primary = ManifoldIndigo,
    secondary = ManifoldTealYes,
    error = ManifoldCoralNo,
    background = LightCanvas50,
    surface = LightCanvas0,
    onBackground = LightInk900,
    onSurface = LightInk900,
    onSurfaceVariant = LightInk500,
)

private val DarkColors = darkColorScheme(
    primary = ManifoldIndigoLight,
    secondary = ManifoldTealYes,
    error = ManifoldCoralNo,
    background = DarkCanvas50,
    surface = DarkCanvas0,
    onBackground = DarkInk900,
    onSurface = DarkInk900,
    onSurfaceVariant = DarkInk500,
)

@Composable
fun ManifoldTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        content = content
    )
}
