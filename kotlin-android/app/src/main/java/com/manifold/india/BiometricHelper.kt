package com.manifold.india

import android.content.Context
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import java.util.UUID

object BiometricHelper {
    private const val PREF = "sb_biometric_prefs"

    fun getOrCreateCredentialId(context: Context, playerId: String): String {
        val prefs = context.getSharedPreferences(PREF, Context.MODE_PRIVATE)
        val clean = playerId.trim().lowercase()
        val key = "cred_$clean"
        val existing = prefs.getString(key, null)
        if (!existing.isNullOrBlank()) {
            prefs.edit().putString("last_id", clean).apply()
            return existing
        }
        val created = "apk_bio_${UUID.randomUUID().toString().replace("-", "")}"
        prefs.edit().putString(key, created).putString("last_id", clean).apply()
        return created
    }

    fun getSavedCredential(context: Context, identifier: String): Pair<String, String>? {
        val prefs = context.getSharedPreferences(PREF, Context.MODE_PRIVATE)
        val clean = identifier.trim().lowercase().ifBlank { prefs.getString("last_id", "") ?: "" }
        if (clean.isBlank()) return null
        val cred = prefs.getString("cred_$clean", null) ?: return null
        return clean to cred
    }

    fun promptFingerprint(
        context: Context,
        title: String = "Super Betti Fingerprint",
        subtitle: String = "Confirm your biometric identity",
        onSuccess: () -> Unit,
        onError: (String) -> Unit,
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            runCatching {
                val prompt = BiometricPrompt.Builder(context)
                    .setTitle(title)
                    .setSubtitle(subtitle)
                    .setNegativeButton("Cancel", context.mainExecutor) { _, _ ->
                        onError("Fingerprint verification cancelled")
                    }
                    .build()
                val signal = CancellationSignal()
                prompt.authenticate(signal, context.mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult?) {
                        onSuccess()
                    }

                    override fun onAuthenticationError(errorCode: Int, errString: CharSequence?) {
                        onError(errString?.toString() ?: "Biometric unavailable")
                    }
                })
            }.onFailure {
                onError(it.message ?: "Biometric sensor unavailable on this device")
            }
        } else {
            onError("Fingerprint prompt requires Android 9+")
        }
    }
}
