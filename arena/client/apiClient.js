import { getLocalEngine } from './localEngine'

const REMOTE_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '')

export const APK_DOWNLOAD_URL =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? '/downloads/superbetti.apk'
    : 'https://github.com/tyoras9686-ui/Super-Betti/raw/main/superbetti.apk'

let modePromise = null

export async function detectBackendMode() {
  if (!modePromise) {
    modePromise = (async () => {
      if (
        !REMOTE_BASE &&
        typeof window !== 'undefined' &&
        (window.location.hostname.endsWith('.web.app') ||
          window.location.hostname.endsWith('.firebaseapp.com'))
      ) {
        return 'local'
      }
      try {
        const ctrl = new AbortController()
        const timer = setTimeout(() => ctrl.abort(), 1200)
        const res = await fetch(`${REMOTE_BASE}/healthz`, { signal: ctrl.signal })
        clearTimeout(timer)
        const ct = res.headers.get('content-type') || ''
        if (res.ok && ct.includes('application/json')) {
          const j = await res.json()
          if (j && j.ok) return 'remote'
        }
      } catch {
        // Fallback cleanly to local browser engine on static hosting
      }
      return 'local'
    })()
  }
  return modePromise
}

export async function callApi(path, opts = {}, { sessionToken, userId }) {
  const mode = await detectBackendMode()
  if (mode === 'local') {
    const uid = sessionToken?.startsWith('local_') ? sessionToken.slice(6) : userId
    return getLocalEngine().handle(path, opts, uid)
  }

  const authHeaders = sessionToken
    ? { Authorization: `Bearer ${sessionToken}` }
    : { 'X-User-Id': userId }

  const res = await fetch(`${REMOTE_BASE}${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
      ...(opts.headers || {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Request failed')
  return data
}

export async function subscribeLiveUpdates(onEvent) {
  const mode = await detectBackendMode()
  if (mode === 'local') {
    return getLocalEngine().subscribe(onEvent)
  }

  const wsUrl = REMOTE_BASE
    ? REMOTE_BASE.replace(/^http/, 'ws') + '/ws'
    : `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`

  const ws = new WebSocket(wsUrl)
  ws.onmessage = (ev) => {
    try {
      onEvent(JSON.parse(ev.data))
    } catch {
      // ignore
    }
  }
  return () => ws.close()
}
