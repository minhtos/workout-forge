import { useEffect, useRef } from 'react'

const scriptUrl = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

let loading: Promise<TurnstileApi> | null = null

/** Adds Cloudflare's script the first time a widget is needed. A failed load is forgotten so the next widget tries again. */
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const fail = () => { loading = null; script.remove(); reject(new Error('Turnstile did not load')) }
    script.src = scriptUrl
    script.async = true
    script.onload = () => { if (window.turnstile) resolve(window.turnstile); else fail() }
    script.onerror = fail
    document.head.append(script)
  })
  return loading
}

interface Props {
  siteKey: string
  /** The current token, or null when there is none to send (not solved yet, expired or errored). */
  onToken: (token: string | null) => void
  onLoadFail: (failed: true) => void
}

/** One Cloudflare Turnstile widget. Tokens are single-use: give it a new `key` to get another. */
export function Turnstile({ siteKey, onToken, onLoadFail }: Props) {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    let remove: (() => void) | undefined
    loadTurnstile().then((api) => {
      const element = container.current
      if (cancelled || !element) return
      const clear = () => onToken(null)
      const id = api.render(element, {
        sitekey: siteKey,
        theme: 'auto',
        // The flexible widget is at least 300px wide, which the sign-in modal is not on small phones.
        size: element.clientWidth > 0 && element.clientWidth < 300 ? 'compact' : 'flexible',
        callback: onToken,
        'expired-callback': clear,
        'timeout-callback': clear,
        'error-callback': () => { clear(); onLoadFail(true) },
      })
      remove = () => api.remove(id)
    }).catch(() => { if (!cancelled) onLoadFail(true) })
    return () => { cancelled = true; remove?.() }
  }, [siteKey, onToken, onLoadFail])

  return <div className="auth-captcha" ref={container} />
}
