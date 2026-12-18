import { renderToString } from 'react-dom/server'
import { LandingView } from './views/LandingView'
import { SeoGuideView } from './views/SeoGuideView'
import type { SeoGuideSlug } from './views/seoGuides'

/** Build-time only (scripts/prerender.mjs): the landing as static HTML for crawlers and first paint. The client replaces it on mount. */
export function render(): string {
  const noop = () => {}
  const unavailable = async () => ({ ok: false, message: '' })
  return renderToString(<LandingView cloudEnabled onStart={noop} onSignIn={unavailable} onSignUp={unavailable} onReset={unavailable} onFeedback={unavailable} />)
}

export function renderGuide(slug: SeoGuideSlug): string {
  const noop = () => {}
  return renderToString(<SeoGuideView slug={slug} onStart={noop} />)
}

export { faqJsonLd } from './views/landingFaq'
export { seoGuides, guideJsonLd } from './views/seoGuides'
