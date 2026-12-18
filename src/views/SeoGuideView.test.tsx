import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SeoGuideView } from './SeoGuideView'
import { guideJsonLd, matchSeoGuide, seoGuides } from './seoGuides'

afterEach(cleanup)

describe('SeoGuideView', () => {
  it('matches the three static SEO routes with or without trailing slashes', () => {
    expect(matchSeoGuide('/push-pull-legs-program')).toBe('push-pull-legs-program')
    expect(matchSeoGuide('/push-pull-legs-program/')).toBe('push-pull-legs-program')
    expect(matchSeoGuide('/rir-workout-tracker')).toBe('rir-workout-tracker')
    expect(matchSeoGuide('/offline-workout-log')).toBe('offline-workout-log')
    expect(matchSeoGuide('/')).toBeNull()
    expect(matchSeoGuide('/unknown')).toBeNull()
  })

  it.each(seoGuides)('renders semantic headings, CTA, and valid JSON-LD for /$slug', (guide) => {
    const onStart = vi.fn()
    render(<SeoGuideView slug={guide.slug} onStart={onStart} />)

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { name: guide.highlightsTitle })).toBeTruthy()
    expect(screen.getByRole('heading', { name: guide.detailsTitle })).toBeTruthy()

    const ctaButtons = screen.getAllByRole('button', { name: guide.ctaLabel })
    expect(ctaButtons.length).toBeGreaterThanOrEqual(1)
    fireEvent.click(ctaButtons[0])
    expect(onStart).toHaveBeenCalledWith(guide.preset)

    const ld = guideJsonLd(guide)
    expect(ld['@context']).toBe('https://schema.org')
    expect(ld['@graph'].map((node) => node['@type'])).toEqual(['WebSite', 'WebPage', 'BreadcrumbList'])
  })

  it('shows the generated Push | Pull | Legs sample week on /push-pull-legs-program', () => {
    render(<SeoGuideView slug="push-pull-legs-program" onStart={vi.fn()} />)
    expect(screen.getByRole('heading', { name: /sample week 1 — push \| pull \| legs/i })).toBeTruthy()
    expect(screen.getAllByText(/barbell bench press/i).length).toBeGreaterThan(0)
  })
})
