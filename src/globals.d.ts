declare const __APP_VERSION__: string

/** The parts of Cloudflare's Turnstile script the app uses (views/Turnstile.tsx). */
interface TurnstileApi {
  render: (container: HTMLElement, options: {
    sitekey: string
    theme: 'auto'
    size: 'flexible' | 'compact'
    callback: (token: string) => void
    'expired-callback': () => void
    'timeout-callback': () => void
    'error-callback': () => void
  }) => string
  remove: (widgetId: string) => void
}

interface Window { turnstile?: TurnstileApi }
