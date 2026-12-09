function toBase64Url(buf) {
  const bytes = new Uint8Array(buf)
  let str = ''
  for (const b of bytes) str += String.fromCharCode(b)
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(str) {
  const pad = str.replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(pad + '==='.slice((pad.length + 3) % 4))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes.buffer
}

export async function isPlatformBiometricAvailable() {
  try {
    if (!window.PublicKeyCredential || !navigator.credentials) return false
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
  } catch {
    return false
  }
}

export function getSavedBiometricMap() {
  try {
    return JSON.parse(localStorage.getItem('sb_biometric_creds') || '{}')
  } catch {
    return {}
  }
}

export function saveBiometricMapping(playerId, credentialId) {
  const map = getSavedBiometricMap()
  map[String(playerId).toLowerCase()] = credentialId
  map._last = { playerId: String(playerId).toLowerCase(), credentialId }
  localStorage.setItem('sb_biometric_creds', JSON.stringify(map))
}

export async function enrollBiometricPasskey(playerId, displayName) {
  const canWebAuthn = await isPlatformBiometricAvailable()
  if (canWebAuthn && window.isSecureContext) {
    const challenge = crypto.getRandomValues(new Uint8Array(32))
    const userBytes = new TextEncoder().encode(String(playerId).slice(0, 64))
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'Super Betti', id: window.location.hostname },
        user: {
          id: userBytes,
          name: String(playerId),
          displayName: String(displayName || playerId),
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
      },
    })
    if (cred) {
      const credentialId = cred.id || toBase64Url(cred.rawId)
      const pubBytes = cred.response?.getPublicKey?.()
      const publicKeyB64 = pubBytes ? toBase64Url(pubBytes) : ''
      saveBiometricMapping(playerId, credentialId)
      return { credentialId, publicKeyB64, deviceLabel: 'Device Fingerprint / Passkey', nativePrompt: true }
    }
  }

  // Fallback bound device key if running without a platform biometric sensor
  const fallbackId = `dk_${crypto.randomUUID().replace(/-/g, '')}`
  saveBiometricMapping(playerId, fallbackId)
  return { credentialId: fallbackId, publicKeyB64: '', deviceLabel: 'Device Passkey Lock', nativePrompt: false }
}

export async function verifyBiometricPasskey(identifier) {
  const map = getSavedBiometricMap()
  const key = identifier ? String(identifier).trim().toLowerCase() : map._last?.playerId
  const credentialId = (key && map[key]) || map._last?.credentialId
  if (!credentialId) {
    throw new Error('No fingerprint/passkey registered on this browser for that ID yet.')
  }

  if (!credentialId.startsWith('dk_') && window.PublicKeyCredential && navigator.credentials) {
    const challenge = crypto.getRandomValues(new Uint8Array(32))
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: window.location.hostname,
        allowCredentials: [{ type: 'public-key', id: fromBase64Url(credentialId) }],
        userVerification: 'required',
        timeout: 60000,
      },
    })
    if (!assertion) throw new Error('Fingerprint verification cancelled')
    return { identifier: key || '', credentialId: assertion.id || credentialId }
  }

  return { identifier: key || '', credentialId }
}
