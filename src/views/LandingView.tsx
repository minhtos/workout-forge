import { useEffect, useState } from 'react'
import { findPersonalRecord, recordText } from '../domain/personalRecord'
import { baseExercises, type ScheduledWorkout } from '../domain/program'
import { muscleMapView } from '../domain/muscleVolume'
import { sampleHistory, sampleNow, sampleRecordSessionId, sampleWeek } from '../domain/sampleData'
import { completedSessions } from '../domain/weekly'
import { AuthForm, type AuthResult } from './AuthForm'
import { BrandMark } from './BrandMark'
import { FeedbackForm } from './FeedbackForm'
import { faq } from './landingFaq'
import { MuscleMap } from './MuscleMap'

interface Props {
  cloudEnabled: boolean
  onStart: () => void
  onSignIn: (email: string, password: string, captchaToken?: string) => Promise<AuthResult>
  onSignUp: (email: string, password: string, captchaToken?: string) => Promise<AuthResult>
  onReset: (email: string, captchaToken?: string) => Promise<AuthResult>
  onFeedback: (message: string, email: string) => Promise<AuthResult>
}

const features = [
  { title: 'A plan built around your week', body: 'Choose 2, 3 or 4 training days and a 4, 6, 8 or 12-week program, with a deload at the end of each block. Start from a ready-made split or pick every exercise yourself.' },
  { title: 'Log sets in seconds', body: 'Weight and reps for every set, with big touch targets for one-handed use at the gym. Each set saves the moment you check it off, even offline. A plate calculator shows what to load on each side of the bar.' },
  { title: 'Know what to lift next', body: 'Targets follow reps in reserve, and your answers on soreness, effort and pump set the next weight, reps and sets. Stall for two sessions and the weight backs off.' },
  { title: 'What is a deload?', body: 'The last week of every block is a deload: the same exercises at about half your usual weight, stopping well short of failure. Hard weeks stack up fatigue in your muscles, joints and recovery. A lighter week lets it clear while you keep your strength, so you start the next block fresher and ready to lift heavier. The app works out the weight for you.' },
]

const steps = [
  { title: 'Build your block', body: 'Pick your days and a ready-made split — or choose every exercise yourself. The plan, the weights and the deload are worked out for you.' },
  { title: 'Log every set', body: 'Big targets, one hand, mid-workout. Check a set off and it is saved on the spot, with or without a connection.' },
  { title: 'Lift more next time', body: 'Your soreness, effort and pump answers set the next session’s weight, reps and sets. No spreadsheets, no guessing.' },
]

// Offline: the app shell is precached by the service worker (vite.config.ts) and every set is written to localStorage
// as it is checked off. Data: localStorage on the device; signed-in users also back up sessions (sync.ts) and the plan (programSync.ts).
// The FAQ lives in landingFaq.ts so the build can emit the same text as structured data.

/** The hero's visuals are drawn by the app's own code from fixed sample data, not from mock-ups. */
const sampleRecord = findPersonalRecord(sampleHistory, sampleRecordSessionId, 'barbell-bench-press')
const sampleMap = muscleMapView(completedSessions(sampleHistory, null), baseExercises, sampleNow, null)


function PhonePreview({ workout }: { workout: ScheduledWorkout }) {
  const [first, ...rest] = workout.exercises
  return <div className="phone" role="img" aria-label={`Preview of a Workout Forge session: ${workout.title}, starting with ${first.name}`}>
    <div className="phone-notch" aria-hidden="true" />
    <div className="phone-head">
      <span className="phone-eyebrow">Today</span>
      <span className="phone-title">{workout.title}</span>
      <span className="phone-sub">Week 1 · {workout.exercises.length} exercises</span>
    </div>
    <div className="phone-exercise current">
      <div className="phone-exercise-row"><strong>{first.name}</strong><span>{first.sets} × {first.repRange.min}–{first.repRange.max}</span></div>
      <div className="phone-sets" aria-hidden="true">
        {Array.from({ length: first.sets }, (_, index) => <span key={index} className={index < first.sets - 1 ? 'phone-set done' : 'phone-set'}>{index < first.sets - 1 ? '✓' : index + 1}</span>)}
      </div>
    </div>
    {rest.slice(0, 3).map((exercise) => <div className="phone-exercise" key={exercise.id}>
      <div className="phone-exercise-row"><strong>{exercise.name}</strong><span>{exercise.sets} × {exercise.repRange.min}–{exercise.repRange.max}</span></div>
    </div>)}
    <div className="phone-next"><span>Up next</span><strong>{rest[0]?.name}</strong></div>
  </div>
}

export function LandingView({ cloudEnabled, onStart, onSignIn, onSignUp, onReset, onFeedback }: Props) {
  const [signInOpen, setSignInOpen] = useState(false)

  useEffect(() => {
    if (!signInOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSignInOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [signInOpen])

  return <div className="landing">
    <header className="landing-bar">
      <div className="landing-brand"><BrandMark size={44} decorative /><span>Workout Forge</span></div>
      <nav className="landing-nav" aria-label="Page">
        {cloudEnabled && <button type="button" className="landing-link" onClick={() => setSignInOpen(true)}>Sign in</button>}
        <a className="landing-badge" href="#feedback">Early access · feedback welcome</a>
      </nav>
    </header>
    <main className="landing-main">
    <section className="landing-hero" aria-labelledby="landing-title">
      <div className="landing-copy">
        <h1 id="landing-title">Get measurably stronger, <span>week after week.</span></h1>
        <p>Workout Forge is a free workout planner and training log. It builds your training block, logs your sets, and tells you what to lift next, based on how the last session actually went. It works offline.</p>
        <div className="landing-actions"><button type="button" className="primary-button large" onClick={onStart}>Get started free</button><span>No account needed. Your data stays on your device.</span></div>
        <p className="landing-note">Early access, built in public. What ships next comes from your feedback.</p>
      </div>
      <div className="landing-visuals">
        {sampleRecord && <article className="sample-record" aria-label="Sample personal record">
          <span className="eyebrow">Personal record</span>
          <strong className="sample-record-name">{sampleRecord.set.exerciseName}</strong>
          <p>{recordText(sampleRecord)}</p>
          <p className="sample-caption">Sample data</p>
        </article>}
        <MuscleMap view={sampleMap} idPrefix="landing-map" focusable guidance={false} caption="Sample data" period="A sample week" />
      </div>
    </section>
    <section className="landing-peek" aria-labelledby="peek-title">
      <div className="landing-inner peek-grid">
        <PhonePreview workout={sampleWeek[0]} />
        <div className="peek-copy">
          <h2 id="peek-title">How it works</h2>
          <ol className="steps">
            {steps.map((step, index) => <li key={step.title} className="step"><span className="feature-number">{String(index + 1).padStart(2, '0')}</span><div><h3>{step.title}</h3><p>{step.body}</p></div></li>)}
          </ol>
        </div>
      </div>
    </section>
    <section className="landing-week" aria-labelledby="week-title">
      <div className="landing-inner">
        <h2 id="week-title">A week, built for you</h2>
        <p className="landing-lede">This is week 1 of the Push | Pull | Legs split, generated by the same builder the app uses. Pick a different split — or every exercise — and yours looks like this in about a minute.</p>
        <div className="week-grid">
          {sampleWeek.map((workout) => <article className="week-card" key={workout.id}>
            <h3>{workout.title}</h3>
            <ul>{workout.exercises.map((exercise) => <li key={exercise.id}><span>{exercise.name}</span><span className="week-sets">{exercise.sets} × {exercise.repRange.min}–{exercise.repRange.max}</span></li>)}</ul>
          </article>)}
        </div>
      </div>
    </section>
    <section className="landing-features" aria-labelledby="features-title">
      <div className="landing-inner">
        <h2 id="features-title">What you get</h2>
        <div className="feature-grid">{features.map((feature, index) => <article key={feature.title} className="feature-card"><span className="feature-number">{String(index + 1).padStart(2, '0')}</span><h3>{feature.title}</h3><p>{feature.body}</p></article>)}</div>
      </div>
    </section>
    <section className="landing-faq" aria-labelledby="faq-title">
      <div className="landing-inner">
        <h2 id="faq-title">Questions</h2>
        <div className="faq-list">{faq.map((item) => <details key={item.question} className="faq-item"><summary>{item.question}</summary><p>{item.answer}</p></details>)}</div>
      </div>
    </section>
    <section className="landing-feedback" id="feedback" aria-labelledby="feedback-title">
      <div className="landing-inner feedback-grid">
        <div>
          <h2 id="feedback-title">Help shape it</h2>
          <p className="landing-lede">Workout Forge is in early access and built in the open. Missing an exercise? Something feel off mid-workout? Tell us — feedback is read by a human and decides what gets built next.</p>
        </div>
        {cloudEnabled
          ? <FeedbackForm idPrefix="landing-feedback" onSubmit={onFeedback} />
          : <p className="landing-lede">Feedback is unavailable in this build.</p>}
      </div>
    </section>
    </main>
    <footer className="landing-foot">
      <span>Workouts save on your device, and back up to your account if you create one.</span>
      <nav className="landing-foot-links" aria-label="Guides">
        <a href="/push-pull-legs-program">Push / Pull / Legs</a>
        <a href="/rir-workout-tracker">RIR Tracker</a>
        <a href="/offline-workout-log">Offline Gym Log</a>
      </nav>
      <span>Workout Forge · early access</span>
    </footer>
    {cloudEnabled && signInOpen && <div className="modal-backdrop" onClick={(event) => { if (event.target === event.currentTarget) setSignInOpen(false) }}>
      <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="signin-modal-title">
        <div className="modal-head">
          <h2 id="signin-modal-title">Sign in</h2>
          <button type="button" className="modal-close" onClick={() => setSignInOpen(false)} aria-label="Close sign in">×</button>
        </div>
        <p className="modal-lede">An account is only for backup and using more than one device. You can start without one.</p>
        <AuthForm idPrefix="landing" onSignIn={onSignIn} onSignUp={onSignUp} onReset={onReset} />
      </div>
    </div>}
  </div>
}
