import { useEffect, useState } from 'react'
import { Download, Fingerprint, Shield, X } from 'lucide-react'
import { APK_DOWNLOAD_URL } from '../apiClient'
import { enrollBiometricPasskey, verifyBiometricPasskey } from '../biometric'
import { LANGUAGES, t } from '../i18n'

export function AccountModal({
  open,
  lang,
  user,
  hasToken,
  api,
  onClose,
  onAuthSuccess,
  onLogout,
  onProfileUpdated,
  onOpenAdmin,
  onToast,
}) {
  const [tab, setTab] = useState(hasToken ? 'profile' : 'login')
  const [quickId, setQuickId] = useState('')
  const [quickName, setQuickName] = useState('')
  const [loginForm, setLoginForm] = useState({ identifier: '', password: '' })
  const [regForm, setRegForm] = useState({
    username: '',
    displayName: '',
    email: '',
    phone: '',
    password: '',
    biometricEnabled: true,
    preferredLang: lang,
  })
  const [profileForm, setProfileForm] = useState({
    displayName: user?.displayName || '',
    bio: user?.bio || '',
    preferredLang: user?.preferredLang || lang,
  })
  const [history, setHistory] = useState(null)

  useEffect(() => {
    if (!open) return
    setProfileForm({
      displayName: user?.displayName || '',
      bio: user?.bio || '',
      preferredLang: user?.preferredLang || lang,
    })
    if (tab === 'history') {
      api('/api/me/history').then(setHistory).catch(() => {})
    }
  }, [open, tab, user?.id])

  if (!open) return null

  async function submitLogin(e) {
    e.preventDefault()
    try {
      const res = await api('/api/auth/login', { method: 'POST', body: loginForm })
      onAuthSuccess(res)
      onClose()
      onToast(`Welcome back, ${res.user.displayName}`)
    } catch (err) {
      onToast(err.message, true)
    }
  }

  async function submitRegister(e) {
    e.preventDefault()
    try {
      let bioPayload = { biometricEnabled: false }
      if (regForm.biometricEnabled) {
        try {
          const enrolled = await enrollBiometricPasskey(regForm.username, regForm.displayName || regForm.username)
          bioPayload = { biometricEnabled: true, ...enrolled }
        } catch {
          bioPayload = { biometricEnabled: false }
        }
      }
      const res = await api('/api/auth/register', { method: 'POST', body: { ...regForm, ...bioPayload } })
      onAuthSuccess(res)
      onClose()
      onToast(
        bioPayload.biometricEnabled
          ? `ID @${res.user.id} created with Fingerprint Lock! +Ṁ2,500`
          : `ID @${res.user.id} created! +Ṁ2,500 bonus`
      )
    } catch (err) {
      onToast(err.message, true)
    }
  }

  async function handleBiometricLogin() {
    try {
      const payload = await verifyBiometricPasskey(loginForm.identifier)
      const res = await api('/api/auth/biometric/login', { method: 'POST', body: payload })
      onAuthSuccess(res)
      onClose()
      onToast(`Fingerprint verified: ${res.user.displayName}`)
    } catch (err) {
      onToast(err.message, true)
    }
  }

  async function handleEnableBiometricOnProfile() {
    if (!user) return
    try {
      const enrolled = await enrollBiometricPasskey(user.id, user.displayName)
      const res = await api('/api/auth/biometric/register', { method: 'POST', body: enrolled })
      onProfileUpdated(res.user)
      onToast('Fingerprint / Passkey enabled on this device')
    } catch (err) {
      onToast(err.message, true)
    }
  }

  async function submitProfile(e) {
    e.preventDefault()
    try {
      const res = await api('/api/me/profile', { method: 'PATCH', body: profileForm })
      onProfileUpdated(res.user)
      onToast('Profile saved')
      onClose()
    } catch (err) {
      onToast(err.message, true)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-ink-200 bg-canvas-0 p-5 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 pb-3">
          <div className="flex flex-wrap gap-1.5">
            {['quickid', 'profile', 'history', 'login', 'register'].map((key) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  tab === key ? 'bg-primary-600 text-white' : 'bg-ink-100 text-ink-700'
                }`}
              >
                {key === 'quickid'
                  ? 'ID Only'
                  : key === 'profile'
                  ? t(lang, 'profile')
                  : key === 'history'
                  ? t(lang, 'history')
                  : key === 'login'
                  ? t(lang, 'signIn')
                  : t(lang, 'signUp')}
              </button>
            ))}
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-ink-500 hover:bg-ink-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        {tab === 'quickid' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              try {
                const res = await api('/api/auth/quick-id', {
                  method: 'POST',
                  body: { playerId: quickId, displayName: quickName || quickId, preferredLang: lang },
                })
                onAuthSuccess(res)
                onClose()
                onToast(`Playing as ${res.user.displayName} (ID: ${res.user.id})`)
              } catch (err) {
                onToast(err.message, true)
              }
            }}
            className="mt-4 space-y-3"
          >
            <div className="flex items-center justify-between text-xs text-ink-500">
              <span>Enter or generate any Player ID to play with friends</span>
              <button
                type="button"
                onClick={() => setQuickId(`sb_${Math.floor(1000 + Math.random() * 9000)}`)}
                className="font-semibold text-primary-600 hover:underline"
              >
                Generate ID
              </button>
            </div>
            <input
              required
              placeholder="Player ID (e.g. rohit_07 or sb_4821)"
              value={quickId}
              onChange={(e) => setQuickId(e.target.value)}
              className="w-full rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2.5 text-sm text-ink-900"
            />
            <input
              placeholder="Display Name (optional)"
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              className="w-full rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2.5 text-sm text-ink-900"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-yes-600 py-2.5 text-sm font-bold text-white hover:bg-yes-500"
            >
              Play with This ID (+Ṁ2,500)
            </button>
          </form>
        )}

        {tab === 'profile' && (
          <form onSubmit={submitProfile} className="mt-4 space-y-3">
            <div className="flex items-center justify-between rounded-xl bg-canvas-50 p-3 text-xs">
              <div>
                <div className="font-bold text-ink-900">@{user?.username}</div>
                <div className="text-ink-500">
                  Wagered Ṁ{Math.round(user?.totalWagered || 0)} • Won Ṁ{Math.round(user?.totalWon || 0)}
                </div>
              </div>
              <div className="font-mono text-base font-bold text-yes-600">
                Ṁ{Math.floor(user?.balance || 0).toLocaleString('en-IN')}
              </div>
            </div>

            <input
              value={profileForm.displayName}
              onChange={(e) => setProfileForm((p) => ({ ...p, displayName: e.target.value }))}
              placeholder="Display Name"
              className="w-full rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
            />
            <input
              value={profileForm.bio}
              onChange={(e) => setProfileForm((p) => ({ ...p, bio: e.target.value }))}
              placeholder="Short bio"
              className="w-full rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
            />
            <select
              value={profileForm.preferredLang}
              onChange={(e) => setProfileForm((p) => ({ ...p, preferredLang: e.target.value }))}
              className="w-full rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="flex-1 rounded-xl bg-primary-600 py-2.5 text-sm font-bold text-white hover:bg-primary-700"
              >
                Save Profile
              </button>
              {!user?.biometricEnabled && (
                <button
                  type="button"
                  onClick={handleEnableBiometricOnProfile}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-primary-600/40 px-3 py-2.5 text-xs font-semibold text-primary-600 hover:bg-primary-600/10"
                >
                  <Fingerprint className="h-4 w-4" /> Enable Fingerprint
                </button>
              )}
              {user?.role === 'admin' && onOpenAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenAdmin()
                    onClose()
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-yes-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-yes-500"
                >
                  <Shield className="h-4 w-4" /> Admin Console
                </button>
              )}
              {hasToken && (
                <button
                  type="button"
                  onClick={() => {
                    onLogout()
                    onClose()
                  }}
                  className="rounded-xl border border-no-500/40 px-4 py-2.5 text-xs font-semibold text-no-600"
                >
                  {t(lang, 'signOut')}
                </button>
              )}
            </div>
          </form>
        )}

        {tab === 'login' && (
          <form onSubmit={submitLogin} className="mt-4 space-y-3">
            <input
              required
              placeholder="Player ID, Username, Email, or Admin ID"
              value={loginForm.identifier}
              onChange={(e) => setLoginForm((p) => ({ ...p, identifier: e.target.value }))}
              className="w-full rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2.5 text-sm text-ink-900"
            />
            <input
              required
              type="password"
              placeholder="Password"
              value={loginForm.password}
              onChange={(e) => setLoginForm((p) => ({ ...p, password: e.target.value }))}
              className="w-full rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2.5 text-sm text-ink-900"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-primary-600 py-2.5 text-sm font-bold text-white hover:bg-primary-700"
            >
              {t(lang, 'signIn')} (Player / Admin)
            </button>
            <button
              type="button"
              onClick={handleBiometricLogin}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-ink-200 bg-canvas-50 py-2.5 text-xs font-semibold text-ink-800 hover:bg-ink-100"
            >
              <Fingerprint className="h-4 w-4 text-primary-600" />
              Sign In with Fingerprint / Passkey
            </button>
          </form>
        )}

        {tab === 'register' && (
          <form onSubmit={submitRegister} className="mt-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-ink-500">
              <span>Choose your unique Player ID &amp; Password</span>
              <button
                type="button"
                onClick={() => setRegForm((p) => ({ ...p, username: `sb_${Math.floor(1000 + Math.random() * 9000)}` }))}
                className="font-semibold text-primary-600 hover:underline"
              >
                Generate ID
              </button>
            </div>
            <input
              required
              placeholder="Player ID (e.g. rohan_07)"
              value={regForm.username}
              onChange={(e) => setRegForm((p) => ({ ...p, username: e.target.value }))}
              className="w-full rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
            />
            <input
              required
              placeholder="Full Name"
              value={regForm.displayName}
              onChange={(e) => setRegForm((p) => ({ ...p, displayName: e.target.value }))}
              className="w-full rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="email"
                placeholder="Email (optional)"
                value={regForm.email}
                onChange={(e) => setRegForm((p) => ({ ...p, email: e.target.value }))}
                className="rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
              />
              <input
                placeholder="Phone (optional)"
                value={regForm.phone}
                onChange={(e) => setRegForm((p) => ({ ...p, phone: e.target.value }))}
                className="rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
              />
            </div>
            <input
              required
              type="password"
              minLength={6}
              placeholder="Set Password (min 6 chars)"
              value={regForm.password}
              onChange={(e) => setRegForm((p) => ({ ...p, password: e.target.value }))}
              className="w-full rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2 text-sm text-ink-900"
            />
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-ink-200 bg-canvas-50 px-3 py-2 text-xs font-medium text-ink-800">
              <input
                type="checkbox"
                checked={regForm.biometricEnabled}
                onChange={(e) => setRegForm((p) => ({ ...p, biometricEnabled: e.target.checked }))}
                className="h-4 w-4 accent-primary-600"
              />
              <Fingerprint className="h-4 w-4 text-primary-600" />
              <span>Enable Fingerprint / Device Biometric Unlock</span>
            </label>
            <button
              type="submit"
              className="w-full rounded-xl bg-yes-600 py-2.5 text-sm font-bold text-white hover:bg-yes-500"
            >
              {t(lang, 'signUp')} (+Ṁ2,500)
            </button>
          </form>
        )}

        {tab === 'history' && (
          <div className="mt-4 max-h-72 space-y-2 overflow-y-auto text-xs">
            {!history ? (
              <div className="text-ink-500">Loading...</div>
            ) : (
              <>
                {history.games.map((g) => (
                  <div key={g.id} className="flex justify-between rounded-lg bg-canvas-50 px-3 py-2">
                    <span className="font-semibold uppercase text-ink-800">{g.game_type}</span>
                    <span className="font-mono">
                      Ṁ{g.stake} → <strong className={g.payout > 0 ? 'text-yes-600' : 'text-ink-500'}>Ṁ{g.payout}</strong>
                    </span>
                  </div>
                ))}
                {history.bets.map((b) => (
                  <div key={b.id} className="flex justify-between rounded-lg bg-canvas-50 px-3 py-2">
                    <span className="truncate pr-2 text-ink-800">{b.question}</span>
                    <span className="shrink-0 font-mono font-semibold text-primary-600">
                      {b.outcome} Ṁ{Math.abs(Math.round(b.amount))}
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>
        )}
        <div className="mt-4 border-t border-ink-100 pt-3 flex items-center justify-between text-xs">
          <span className="text-ink-500">Android App (`superbetti.apk`)</span>
          <a
            href={APK_DOWNLOAD_URL}
            download="superbetti.apk"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-ink-100 px-3 py-1.5 font-semibold text-ink-900 hover:bg-ink-200"
          >
            <Download className="h-3.5 w-3.5 text-primary-600" />
            Download APK
          </a>
        </div>
      </div>
    </div>
  )
}
