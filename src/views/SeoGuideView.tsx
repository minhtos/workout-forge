import { sampleWeek } from '../domain/sampleData'
import { BrandMark } from './BrandMark'
import { getSeoGuide, seoGuides, type SeoGuide, type SeoGuideSlug } from './seoGuides'

interface Props {
  slug: SeoGuideSlug
  onStart: (preset?: SeoGuide['preset']) => void
  onHome?: () => void
}

export function SeoGuideView({ slug, onStart, onHome }: Props) {
  const guide = getSeoGuide(slug)
  const otherGuides = seoGuides.filter((item) => item.slug !== slug)

  return <div className="landing">
    <header className="landing-bar">
      <a className="landing-brand" href="/" onClick={(event) => { if (onHome) { event.preventDefault(); onHome() } }}>
        <BrandMark size={44} decorative /><span>Workout Forge</span>
      </a>
      <nav className="landing-nav" aria-label="Page">
        <a className="landing-link" href="/" onClick={(event) => { if (onHome) { event.preventDefault(); onHome() } }}>Overview</a>
        <button type="button" className="primary-button" onClick={() => onStart(guide.preset)}>Open builder</button>
      </nav>
    </header>
    <main className="landing-main">
      <section className="landing-hero" aria-labelledby="guide-title">
        <div className="landing-copy">
          <span className="eyebrow">{guide.eyebrow}</span>
          <h1 id="guide-title">{guide.headline} <span>{guide.headlineAccent}</span></h1>
          <p>{guide.lede}</p>
          <div className="landing-actions">
            <button type="button" className="primary-button large" onClick={() => onStart(guide.preset)}>{guide.ctaLabel}</button>
            <span>{guide.ctaNote}</span>
          </div>
        </div>
      </section>

      {guide.showSampleWeek && <section className="landing-week" aria-labelledby="guide-week-title">
        <div className="landing-inner">
          <h2 id="guide-week-title">Sample Week 1 — Push | Pull | Legs</h2>
          <p className="landing-lede">Generated directly by the Workout Forge block builder. Keep the defaults or swap any exercise to match your equipment.</p>
          <div className="week-grid">
            {sampleWeek.map((workout) => <article className="week-card" key={workout.id}>
              <h3>{workout.title}</h3>
              <ul>{workout.exercises.map((exercise) => <li key={exercise.id}><span>{exercise.name}</span><span className="week-sets">{exercise.sets} × {exercise.repRange.min}–{exercise.repRange.max}</span></li>)}</ul>
            </article>)}
          </div>
        </div>
      </section>}

      <section className="landing-features" aria-labelledby="guide-highlights-title">
        <div className="landing-inner">
          <h2 id="guide-highlights-title">{guide.highlightsTitle}</h2>
          <div className="feature-grid">
            {guide.highlights.map((item, index) => <article key={item.title} className="feature-card">
              <span className="feature-number">{String(index + 1).padStart(2, '0')}</span>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </article>)}
          </div>
        </div>
      </section>

      <section className="landing-peek" aria-labelledby="guide-details-title">
        <div className="landing-inner">
          <h2 id="guide-details-title">{guide.detailsTitle}</h2>
          <p className="landing-lede">{guide.detailsIntro}</p>
          <dl className="guide-detail-list">
            {guide.details.map((row) => <div key={row.label} className="guide-detail-row">
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>)}
          </dl>
          <div className="landing-actions">
            <button type="button" className="primary-button large" onClick={() => onStart(guide.preset)}>{guide.ctaLabel}</button>
            <span>{guide.ctaNote}</span>
          </div>
        </div>
      </section>
    </main>
    <footer className="landing-foot">
      <span>Workouts save on your device, and back up to your account if you create one.</span>
      <nav className="landing-foot-links" aria-label="More guides">
        <a href="/">Home</a>
        {otherGuides.map((item) => <a key={item.slug} href={`/${item.slug}`}>{item.breadcrumbName}</a>)}
      </nav>
      <span>Workout Forge · early access</span>
    </footer>
  </div>
}
