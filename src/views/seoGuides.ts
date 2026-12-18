import type { TrainingDaysPerWeek } from '../domain/program'
import type { ProgramLength } from '../domain/progression'

export type SeoGuideSlug = 'push-pull-legs-program' | 'rir-workout-tracker' | 'offline-workout-log'

export interface SeoGuide {
  slug: SeoGuideSlug
  title: string
  description: string
  breadcrumbName: string
  eyebrow: string
  headline: string
  headlineAccent: string
  lede: string
  ctaLabel: string
  ctaNote: string
  preset?: { days?: TrainingDaysPerWeek; weeks?: ProgramLength }
  showSampleWeek?: boolean
  highlightsTitle: string
  highlights: { title: string; body: string }[]
  detailsTitle: string
  detailsIntro: string
  details: { label: string; value: string }[]
}

export const seoGuides: SeoGuide[] = [
  {
    slug: 'push-pull-legs-program',
    title: '6-Week Push/Pull/Legs Program Builder with Auto-Deload — Workout Forge',
    description: 'Build a free 6-week Push, Pull, Legs training block with automatic RIR progression and a built-in Week 6 deload. Customize every exercise and log offline with no account.',
    breadcrumbName: 'Push / Pull / Legs Program',
    eyebrow: '3-day split · 6-week block',
    headline: '6-week Push / Pull / Legs,',
    headlineAccent: 'with deload built in.',
    lede: 'Start from a ready-made Push, Pull, Legs split or swap any exercise to fit your gym. Workout Forge structures 5 progressive weeks and automatically calculates your Week 6 deload weights.',
    ctaLabel: 'Build your 6-week PPL block',
    ctaNote: 'Free, no account needed. Pre-selects 3 days and a 6-week block.',
    preset: { days: 3, weeks: 6 },
    showSampleWeek: true,
    highlightsTitle: 'How the 6-week PPL block works',
    highlights: [
      { title: 'Push, Pull, and Legs balanced', body: 'Each day groups overlapping movement patterns—pressing on Push, rowing and vertical pulls on Pull, squats and hinges on Legs—so joints and muscles recover between sessions.' },
      { title: 'Progressive RIR targets', body: 'Week 1 opens with reps in reserve so you establish clean working weights, then effort ramps week by week toward 0–1 RIR in Week 5.' },
      { title: 'Automatic Week 6 deload', body: 'The final week keeps your same exercises at roughly half your usual load, well short of failure, clearing fatigue so you start the next block fresher.' },
      { title: 'Swap any lift in seconds', body: 'Prefer dumbbells over barbells, or need a machine swap? Replace any slot, adjust set counts, or add your own custom exercises before locking the block.' },
    ],
    detailsTitle: 'Week-by-week block structure',
    detailsIntro: 'Every 6-week block in Workout Forge pairs progressive overload with a planned recovery week at the end.',
    details: [
      { label: 'Weeks 1–2', value: 'Build momentum with 3–2 RIR targets and establish baseline loads across Push, Pull, and Legs.' },
      { label: 'Weeks 3–4', value: 'Push closer to failure (2–1 RIR) while soreness, effort, and pump answers tune set volume.' },
      { label: 'Week 5', value: 'Peak accumulation week (0–1 RIR) to set new rep and weight personal records.' },
      { label: 'Week 6', value: 'Automatic deload week at lighter loads to shed fatigue before starting your next block.' },
    ],
  },
  {
    slug: 'rir-workout-tracker',
    title: 'RIR Workout Tracker & Auto-Regulation Training Log — Workout Forge',
    description: 'Track Reps in Reserve (RIR) and auto-regulate sets, reps, and weights using soreness, effort, and pump feedback. Free, local-first gym log with automatic stall backoff.',
    breadcrumbName: 'RIR Workout Tracker',
    eyebrow: 'Reps in reserve · auto-regulation',
    headline: 'Track RIR and know',
    headlineAccent: 'what to lift next.',
    lede: 'Workout Forge pairs Reps in Reserve (RIR) targets with quick post-session soreness, effort, and pump check-ins—automatically adjusting your next weight, reps, and sets without spreadsheets.',
    ctaLabel: 'Start tracking with RIR',
    ctaNote: 'Free, no account needed. Works offline right in your browser.',
    highlightsTitle: 'Auto-regulation without spreadsheets',
    highlights: [
      { title: 'Clear RIR targets every week', body: 'Every working set shows the week’s target RIR and suggested weight and reps so you know how hard to push without guessing.' },
      { title: 'Soreness tunes your volume', body: 'Tell the app how recovered each muscle group felt—recovered early, right on time, or still sore—and it adjusts set count automatically.' },
      { title: 'Effort and pump guide progression', body: 'Quick end-of-workout feedback on effort and pump shapes next week’s volume and keeps high-stimulus work dialed in.' },
      { title: 'Two-session stall backoff', body: 'Miss your target for two consecutive sessions on a lift and Workout Forge automatically backs the weight off so you can rebuild cleanly.' },
    ],
    detailsTitle: 'What changes between sessions',
    detailsIntro: 'Instead of rigid percentages that ignore sleep, stress, or recovery, each session adapts to how the last one actually went.',
    details: [
      { label: 'Weight & rep rescaling', value: 'Change the load on a working set and Workout Forge rescales target reps to stay aligned with the week’s RIR.' },
      { label: 'Per-muscle set tuning', value: 'Soreness, effort, and pump answers add or trim sets where needed rather than changing the entire workout blindly.' },
      { label: 'Built-in plate calculator', value: 'Barbell lifts show the exact plates to load on each side of the bar for your current working weight.' },
      { label: 'Carry-over between blocks', value: 'Finished blocks carry your peak performance forward into the next training block automatically.' },
    ],
  },
  {
    slug: 'offline-workout-log',
    title: 'Free Offline Workout Log (PWA) — No Account Required — Workout Forge',
    description: 'Log every gym set offline with no account and no subscription. Workout Forge installs as a fast PWA on iPhone and Android and saves every set directly on your device.',
    breadcrumbName: 'Offline Workout Log',
    eyebrow: 'Local-first PWA · zero signal needed',
    headline: 'A gym log that works',
    headlineAccent: 'with zero signal.',
    lede: 'Basement gyms, concrete walls, and airplane mode should never lose a set. Workout Forge runs locally on your phone, installs from your browser with no app store, and saves every check-off instantly.',
    ctaLabel: 'Start logging offline',
    ctaNote: 'Free forever. No account required—your data stays on your device.',
    highlightsTitle: 'Built for the gym floor',
    highlights: [
      { title: 'Instant on-device saving', body: 'Every set writes straight to local device storage the moment you tap it. Close the browser or lose signal mid-workout and resume right where you left off.' },
      { title: 'Install on iPhone & Android', body: 'Add Workout Forge to your home screen directly from Safari or Chrome. The app shell is cached offline by its service worker.' },
      { title: 'No account or paywall', body: 'Open the app, build your training block, and log your workout immediately. No sign-up wall, no subscription, and no ads.' },
      { title: 'Optional backup & JSON export', body: 'Keep everything strictly on-device with one-tap JSON export, or optionally create an account to back up and sync across devices when back online.' },
    ],
    detailsTitle: 'How local-first storage works',
    detailsIntro: 'Your training history belongs to you—accessible whether your phone has full 5G or zero bars.',
    details: [
      { label: 'Offline app shell', value: 'A service worker precaches the interface so Workout Forge opens cleanly even in airplane mode.' },
      { label: 'One-handed logging', value: 'Large touch targets, weight/rep controls, and an optional rest timer built for quick use between sets.' },
      { label: 'Automatic background sync', value: 'If you opt into an account, offline sessions queue locally and back up automatically once you reconnect.' },
      { label: 'Portable data', value: 'Export or import your full workout history and custom exercises as a plain JSON file anytime from Settings.' },
    ],
  },
]

export function matchSeoGuide(pathname: string): SeoGuideSlug | null {
  const clean = pathname.replace(/^\/+|\/+$/g, '')
  return seoGuides.find((guide) => guide.slug === clean)?.slug ?? null
}

export function getSeoGuide(slug: SeoGuideSlug): SeoGuide {
  return seoGuides.find((guide) => guide.slug === slug) ?? seoGuides[0]
}

export function guideJsonLd(guide: SeoGuide) {
  const url = `https://workoutforge.app/${guide.slug}`
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': 'https://workoutforge.app/#website',
        name: 'Workout Forge',
        url: 'https://workoutforge.app/',
      },
      {
        '@type': 'WebPage',
        '@id': `${url}#webpage`,
        url,
        name: guide.title,
        description: guide.description,
        isPartOf: { '@id': 'https://workoutforge.app/#website' },
        about: { '@id': 'https://workoutforge.app/#app' },
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${url}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Workout Forge', item: 'https://workoutforge.app/' },
          { '@type': 'ListItem', position: 2, name: guide.breadcrumbName, item: url },
        ],
      },
    ],
  }
}
