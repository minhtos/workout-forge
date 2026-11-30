import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { addExerciseToDay, baseExercises, createBlock } from './domain/program'
import { applyWorkoutSet, findWorkoutSet } from './domain/workoutSets'
import { emptyState } from './domain/storage'

beforeEach(() => { window.localStorage.clear(); vi.spyOn(window, 'confirm').mockReturnValue(true) })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

/** Fresh visitors see the landing page first; this renders the app and gets past it. */
function renderApp() {
  render(<App />)
  const start = screen.queryByRole('button', { name: /get started/i })
  if (start) fireEvent.click(start)
}
function openPlanner(days: '2' | '3' | '4' = '2', weeks: '4' | '6' = '4') {
  renderApp()
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`${days} days`, 'i') }))
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`${weeks} weeks`, 'i') }))
  fireEvent.click(screen.getByRole('button', { name: /choose exercises/i }))
}
function addToDay(day: number, ...names: string[]) {
  fireEvent.click(screen.getAllByRole('button', { name: /add exercise/i })[day - 1])
  for (const name of names) fireEvent.click(within(screen.getByRole('group', { name: new RegExp(`Day ${day}`) })).getByRole('button', { name: new RegExp(`^${name}`, 'i') }))
  fireEvent.click(screen.getByRole('button', { name: /close menu/i }))
}
const planTwoDays = () => { openPlanner(); addToDay(1, 'Barbell Bench Press', 'Cable Pushdown'); addToDay(2, 'Pull-ups') }
const savedState = () => JSON.parse(window.localStorage.getItem('workout-forge:v3') ?? '{}') as { history?: unknown[] }

describe('Workout Forge gym flow', () => {
  it('shows the plate brand mark, not a tile, in the app header', () => {
    renderApp()
    const header = screen.getByRole('banner')
    const mark = within(header).getByRole('img', { name: 'Workout Forge' })
    expect(mark.getAttribute('data-testid')).toBe('brand-mark')
    expect(header.textContent).not.toMatch(/^WF/)
  })

  it('offers 2, 3 and 4 days and 4, 6, 8 or 12 weeks, and nothing else', () => {
    renderApp()
    expect(screen.getAllByRole('button', { name: /days per week/i }).map((button) => button.getAttribute('aria-label'))).toEqual(['2 days per week', '3 days per week', '4 days per week'])
    expect(screen.getAllByRole('button', { name: /^\d+ weeks$/i }).map((button) => button.getAttribute('aria-label'))).toEqual(['4 weeks', '6 weeks', '8 weeks', '12 weeks'])
    fireEvent.click(screen.getByRole('button', { name: /^2 days/i }))
    expect(screen.getByText(/2 days × 4 weeks \+ deload/i)).toBeTruthy()
    expect(screen.getByText(/10 sessions/)).toBeTruthy()
  })

  it('lets the user build each day from a menu, and only starts when every day has an exercise', () => {
    openPlanner()
    const start = screen.getByRole('button', { name: /start block/i }) as HTMLButtonElement
    expect(start.disabled).toBe(true)
    expect(screen.getByText(/add at least one exercise to day 1/i)).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Day 1 name'), { target: { value: 'Upper' } })
    fireEvent.click(screen.getAllByRole('button', { name: /add exercise/i })[0])
    fireEvent.click(screen.getByRole('button', { name: /^Chest$/ }))
    fireEvent.click(screen.getByRole('button', { name: /barbell bench press/i }))
    fireEvent.click(screen.getByRole('button', { name: /close menu/i }))
    expect(start.disabled).toBe(true)
    expect(screen.getByText(/add at least one exercise to day 2/i)).toBeTruthy()

    fireEvent.click(screen.getAllByRole('button', { name: /add exercise/i })[0])
    fireEvent.change(screen.getByLabelText('New exercise name'), { target: { value: 'Weighted Dips' } })
    fireEvent.change(screen.getByLabelText('New exercise muscle group'), { target: { value: 'Triceps' } })
    fireEvent.click(screen.getByRole('button', { name: /create & add/i }))
    expect(screen.getAllByText('Weighted Dips').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: /close menu/i }))
    expect(start.disabled).toBe(true)
    addToDay(2, 'Pull-ups')
    expect(start.disabled).toBe(false)
  })

  it('locks the plan on start and shows only the current day', () => {
    planTwoDays()
    fireEvent.click(screen.getByRole('button', { name: /start block/i }))

    expect(screen.getByRole('heading', { name: 'Day 1' })).toBeTruthy()
    expect(screen.getByText(/week 1 of 5 · day 1 of 2/i)).toBeTruthy()
    expect(screen.getByText('Barbell Bench Press')).toBeTruthy()
    expect(screen.queryByText('Pull-ups')).toBeNull()
    expect(screen.queryByRole('button', { name: /add exercise/i })).toBeNull()
  })

  it('saves every set as it is logged and resumes the session after a reload', () => {
    planTwoDays()
    fireEvent.click(screen.getByRole('button', { name: /start block/i }))
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))

    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
    expect(screen.getByRole('alert').textContent).toMatch(/enter a weight/i)
    expect(savedState().history).toHaveLength(0)

    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: '135' } })
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
    expect(savedState().history).toHaveLength(1)

    cleanup()
    renderApp()
    expect(screen.getByRole('heading', { name: 'Day 1' })).toBeTruthy()
    expect((screen.getByLabelText('Set 1 weight') as HTMLInputElement).value).toBe('135')

    fireEvent.click(screen.getByRole('button', { name: 'Undo set 1' }))
    expect(savedState().history).toHaveLength(0)
  })

  it('folds last time and the suggestion into one closed row per exercise, opened by tapping it', () => {
    planTwoDays()
    fireEvent.click(screen.getByRole('button', { name: /start block/i }))
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))

    const toggles = screen.getAllByRole('button', { name: /last time & suggestion/i })
    expect(toggles).toHaveLength(2)
    expect(toggles[0].getAttribute('aria-expanded')).toBe('false')
    const panel = (toggle: HTMLElement) => document.getElementById(toggle.getAttribute('aria-controls') ?? '')
    expect(panel(toggles[0])?.hidden).toBe(true)
    expect(panel(toggles[1])?.hidden).toBe(true)

    fireEvent.click(toggles[0])
    expect(toggles[0].getAttribute('aria-expanded')).toBe('true')
    expect(panel(toggles[0])?.hidden).toBe(false)
    expect(panel(toggles[0])?.querySelector('.suggestion')).not.toBeNull()
    expect(toggles[1].getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(toggles[0])
    expect(panel(toggles[0])?.hidden).toBe(true)

    cleanup()
    renderApp()
    expect(screen.getAllByRole('button', { name: /last time & suggestion/i })[0].getAttribute('aria-expanded')).toBe('false')
  })

  describe('plate blocks', () => {
    const blocks = () => Array.from(document.querySelectorAll('.plate-block')).map((block) => block.textContent)
    const row = () => document.querySelector('.plate-row')?.getAttribute('aria-label')
    const note = () => document.querySelector('.plate-note')?.textContent
    const startSession = () => {
      planTwoDays()
      fireEvent.click(screen.getByRole('button', { name: /start block/i }))
      fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    }
    const setWeight = (value: string, label = 'Set 1 weight') => fireEvent.change(screen.getByLabelText(label), { target: { value } })

    it('renders the bar first, then every plate on one side labeled, heaviest first, updating with the weight', () => {
      startSession()
      expect(document.querySelectorAll('.plate-blocks')).toHaveLength(0)
      setWeight('100')
      expect(blocks()).toEqual(['Bar 45', '25', '2.5'])
      expect(note()).toBe('per side')
      expect(document.querySelectorAll('.plate-block.is-lightest')).toHaveLength(1)
      expect(document.querySelector('.plate-block.is-lightest')?.textContent).toBe('25')
      setWeight('225')
      expect(blocks()).toEqual(['Bar 45', '45', '45']) // the heaviest plates share the lightest grey
      expect(document.querySelectorAll('.plate-block.is-lightest')).toHaveLength(2)
      expect(document.querySelector('.plate-block.is-bar')?.classList.contains('is-lightest')).toBe(false)
      // grey only: orange is reserved for real controls
      expect(document.querySelector('.plate-blocks [class*="primary"], .plate-blocks [class*="accent"], .plate-blocks [class*="is-top"]')).toBeNull()
      expect(row()).toBe('Bar 45 lb, plates per side: 45 and 45 — total 225 lb')
      setWeight('155')
      expect(blocks()).toEqual(['Bar 45', '45', '10'])
      expect(row()).toBe('Bar 45 lb, plates per side: 45 and 10 — total 155 lb')
      setWeight('100')
      for (const block of document.querySelectorAll<HTMLElement>('.plate-block')) expect(block.style.width + block.style.minWidth).toBe('') // width comes from the one CSS rule
      setWeight('155')
      expect(document.querySelectorAll('.plate-block[aria-hidden="true"]')).toHaveLength(3)
      expect(document.querySelector('.plate-row')?.getAttribute('role')).toBe('img')
    })

    it('shows only the bar block and "Bar only" at or below the bar', () => {
      startSession()
      setWeight('45')
      expect(blocks()).toEqual(['Bar 45'])
      expect(note()).toBe('Bar only')
      expect(row()).toBe('Bar 45 lb, no plates — total 45 lb')
      setWeight('40')
      expect(note()).toBe('Bar only · makes 45 lb')
    })

    it('shows the closest loadable combo and what it makes when the target is unmakeable', () => {
      startSession()
      setWeight('99')
      expect(blocks()).toEqual(['Bar 45', '25'])
      expect(note()).toBe('per side · makes 95 lb')
      expect(row()).toBe('Bar 45 lb, plates per side: 25 — total 95 lb')
      setWeight('47.5')
      expect(blocks()).toEqual(['Bar 45'])
      expect(note()).toBe('Bar only · makes 45 lb')
    })

    it('follows the first unchecked set and ignores non-barbell lifts', () => {
      startSession()
      setWeight('135')
      setWeight('60', 'Cable Pushdown Set 1 weight')
      expect(document.querySelectorAll('.plate-blocks')).toHaveLength(1)
      fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
      setWeight('45', 'Set 2 weight')
      expect(blocks()).toEqual(['Bar 45'])
    })
  })

  it('advances to the next day after finishing', () => {
    planTwoDays()
    fireEvent.click(screen.getByRole('button', { name: /start block/i }))
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: '135' } })
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
    fireEvent.click(screen.getByRole('button', { name: /finish workout/i }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))

    expect(screen.getByRole('heading', { name: 'Day 2' })).toBeTruthy()
    expect(screen.getByText(/week 1 of 5 · day 2 of 2/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Progress' }))
    expect(within(screen.getByRole('region', { name: /progress/i })).getByText(/barbell bench press: 135 lb × 6/i)).toBeTruthy()
  })

  it('starts a Workout Set with a default exercise in every slot, which can be swapped', () => {
    openPlanner('3', '4')
    expect(screen.getAllByText(/Recommended for \d-day program/i)).toHaveLength(7)
    fireEvent.click(screen.getByRole('button', { name: 'Use Push | Pull | Legs' }))
    const start = screen.getByRole('button', { name: /start block/i }) as HTMLButtonElement
    expect(start.disabled).toBe(false)
    expect(screen.queryByText(/choose an exercise for every slot/i)).toBeNull()
    const first = screen.getByLabelText('Day 1 exercise 1 choice') as HTMLSelectElement
    expect(first.value).toBe('barbell-bench-press')
    fireEvent.change(first, { target: { value: 'barbell-incline-bench-press' } })
    expect(first.value).toBe('barbell-incline-bench-press')
    fireEvent.click(start)
    expect(screen.getByText(/week 1 of 5 · day 1 of 3/i)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Push' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Barbell Incline Bench Press' })).toBeTruthy()
  })

  it('still lets you choose every slot yourself', () => {
    openPlanner('3', '4')
    fireEvent.click(screen.getByRole('button', { name: 'Use Push | Pull | Legs' }))
    const start = screen.getByRole('button', { name: /start block/i }) as HTMLButtonElement

    const days = [['Barbell Bench Press', 'Barbell Incline Bench Press', 'Dumbbell Incline Bench Press', 'Machine Incline Press', 'Cable Pushdown', 'Cable Rope Pushdown'], ['Pull-ups', 'Pull-down', 'Row Machine', 'Barbell Row', 'Cable Curls', 'Barbell Curls'], ['Barbell Squat', 'Hack Squat', 'Leg Press Machine', 'Dumbbell RDL', 'Seated Leg Curl', 'Lying Leg Curl']]
    const idFor = (name: string) => baseExercises.find((item) => item.name === name)?.id ?? name
    days.forEach((names, day) => names.forEach((name, slot) => fireEvent.change(screen.getByLabelText(`Day ${day + 1} exercise ${slot + 1} choice`), { target: { value: idFor(name) } })))
    expect(start.disabled).toBe(false)
    fireEvent.click(start)
    expect(screen.getByText(/week 1 of 5 · day 1 of 3/i)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Push' })).toBeTruthy()
  })

  it('starts the 5x5 set ready to go and alternates workouts', () => {
    openPlanner('3', '4')
    fireEvent.click(screen.getByRole('button', { name: 'Use StrongLifts 5x5' }))
    fireEvent.click(screen.getByRole('button', { name: /start block/i }))
    expect(screen.getByRole('heading', { name: 'Workout A' })).toBeTruthy()
    expect(screen.getAllByText(/5 sets × 5 reps/).length).toBe(3)
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    expect(screen.queryByText(/RIR TARGET/)).toBeNull()
    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: '45' } })
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
    fireEvent.click(screen.getByRole('button', { name: /finish workout/i }))
    expect(screen.getByRole('heading', { name: 'Workout B' })).toBeTruthy()
  })

  it('fills the weight for the remaining sets when you enter set 1', () => {
    planTwoDays()
    fireEvent.click(screen.getByRole('button', { name: /start block/i }))
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: '185' } })
    expect((screen.getByLabelText('Set 2 weight') as HTMLInputElement).value).toBe('185')
    expect((screen.getByLabelText('Set 3 weight') as HTMLInputElement).value).toBe('185')
    fireEvent.change(screen.getByLabelText('Set 2 weight'), { target: { value: '175' } })
    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: '190' } })
    expect((screen.getByLabelText('Set 2 weight') as HTMLInputElement).value).toBe('175')
    expect((screen.getByLabelText('Set 3 weight') as HTMLInputElement).value).toBe('190')
  })

  it('lets you add and remove sets during a workout, keeping saved sets safe', () => {
    planTwoDays()
    fireEvent.click(screen.getByRole('button', { name: /start block/i }))
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    const addBench = () => fireEvent.click(screen.getByRole('button', { name: 'Add set to Barbell Bench Press' }))
    const removeBench = screen.getByRole('button', { name: 'Remove last set from Barbell Bench Press' }) as HTMLButtonElement

    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: '135' } })
    addBench()
    expect((screen.getByLabelText('Set 4 weight') as HTMLInputElement).value).toBe('135')
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 4' }))
    expect(removeBench.disabled).toBe(true)
    expect(savedState().history).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Undo set 4' }))
    expect(removeBench.disabled).toBe(false)
    fireEvent.click(removeBench)
    expect(screen.queryByLabelText('Set 4 weight')).toBeNull()
    expect(savedState().history).toHaveLength(0)
  })

  it('lets you skip an exercise, and restore it, until a set is checked off', () => {
    planTwoDays()
    fireEvent.click(screen.getByRole('button', { name: /start block/i }))
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    const skipBench = () => screen.getByRole('button', { name: 'Skip Barbell Bench Press' }) as HTMLButtonElement
    fireEvent.click(skipBench())
    expect(screen.getByText(/skipped for this session/i)).toBeTruthy()
    expect(screen.queryByLabelText('Set 1 weight')).toBeNull()
    expect(screen.getByText(/0 \/ 3 sets saved/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Restore Barbell Bench Press' }))
    expect((screen.getByLabelText('Set 1 weight') as HTMLInputElement).value).toBeDefined()
    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: '135' } })
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
    expect(skipBench().disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Undo set 1' }))
    expect(skipBench().disabled).toBe(false)
  })

  it('shows the rest timer only when it is switched on in Settings, and remembers the choice', () => {
    planTwoDays()
    fireEvent.click(screen.getByRole('button', { name: /start block/i }))
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    const logSet = (setNumber: number) => {
      fireEvent.change(screen.getByLabelText(`Set ${setNumber} weight`), { target: { value: '135' } })
      fireEvent.click(screen.getByRole('button', { name: `Complete set ${setNumber}` }))
    }

    logSet(1)
    expect(screen.queryByRole('timer')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    const toggle = screen.getByRole('switch', { name: /rest timer/i })
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Workout' }))
    logSet(2)
    expect(screen.getByRole('timer', { name: /rest timer/i })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /dismiss rest timer/i }))
    expect(screen.queryByRole('timer')).toBeNull()

    cleanup()
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('switch', { name: /rest timer/i }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('switch', { name: /rest timer/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Workout' }))
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 3' }))
    expect(screen.queryByRole('timer')).toBeNull()
  })

  it('keeps exercises you turn off in the library out of the planner menus', () => {
    openPlanner()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: /open library/i }))
    expect(screen.getByRole('heading', { name: 'Exercise library' })).toBeTruthy()
    for (const group of ['Forearms', 'Core', 'Glutes', 'Calves']) expect(screen.getByRole('region', { name: `${group} exercises` })).toBeTruthy()
    expect(screen.getByText('Leg Extension')).toBeTruthy()
    expect(screen.queryByText('Quad Extension')).toBeNull()

    const bench = screen.getByRole('switch', { name: 'Use Barbell Bench Press' })
    expect(bench.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(bench)
    expect(bench.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: 'Turn all Calves exercises off' }))

    fireEvent.click(screen.getByRole('button', { name: 'Workout Forge home' }))
    fireEvent.click(screen.getAllByRole('button', { name: /add exercise/i })[0])
    const picker = within(screen.getByRole('group', { name: /Day 1/ }))
    expect(picker.queryByRole('button', { name: /^Barbell Bench Press/ })).toBeNull()
    expect(picker.getByRole('button', { name: /^Barbell Incline Bench Press/ })).toBeTruthy()
    fireEvent.click(picker.getByRole('button', { name: 'Calves' }))
    expect(screen.getByText(/nothing is turned on here/i)).toBeTruthy()
  })

  it('adds, edits and deletes your own exercise in the library', () => {
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: /open library/i }))
    fireEvent.change(screen.getByLabelText('Exercise name'), { target: { value: 'Weighted Dips' } })
    fireEvent.change(screen.getByLabelText('Muscle group'), { target: { value: 'Triceps' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(within(screen.getByRole('region', { name: 'Triceps exercises' })).getByText('Weighted Dips')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Exercise name'), { target: { value: 'pull-ups' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByRole('alert').textContent).toMatch(/already in the library/i)

    fireEvent.click(screen.getByRole('button', { name: 'Edit Weighted Dips' }))
    fireEvent.change(screen.getByLabelText('Rename Weighted Dips'), { target: { value: 'Ring Dips' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('Ring Dips')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Delete Ring Dips' }))
    expect(screen.queryByText('Ring Dips')).toBeNull()
  })

  it('stops at 12 exercises in a muscle group, in the library and in the planner', () => {
    openPlanner()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: /open library/i }))
    for (let n = 1; n <= 7; n += 1) {
      fireEvent.change(screen.getByLabelText('Exercise name'), { target: { value: `Triceps move ${n}` } })
      fireEvent.change(screen.getByLabelText('Muscle group'), { target: { value: 'Triceps' } })
      fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    }
    const triceps = within(screen.getByRole('region', { name: 'Triceps exercises' }))
    expect(triceps.getByText('Triceps move 7')).toBeTruthy()
    expect(triceps.getByText(/12\/12 · full/)).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Exercise name'), { target: { value: 'One more' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByRole('alert').textContent).toMatch(/already has 12 exercises/i)
    expect(screen.queryByText('One more')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Workout Forge home' }))
    fireEvent.click(screen.getAllByRole('button', { name: /add exercise/i })[0])
    fireEvent.change(screen.getByLabelText('New exercise name'), { target: { value: 'Overflow' } })
    fireEvent.change(screen.getByLabelText('New exercise muscle group'), { target: { value: 'Triceps' } })
    fireEvent.click(screen.getByRole('button', { name: /create & add/i }))
    expect(screen.getByRole('alert').textContent).toMatch(/already has 12 exercises/i)
  })

  /** A two-day Chest block (bench, then incline, both days) with week 1 logged; `done` lists the workouts already finished. */
  function chestWeekOne(done: string[], extra: Record<string, unknown> = {}, feedback: unknown[] = []) {
    let block = createBlock(2, 4)
    for (const day of [0, 1]) for (const id of ['barbell-bench-press', 'barbell-incline-bench-press']) block = addExerciseToDay(block, day, id)
    block = { ...block, locked: true, startedAt: '2026-09-28T09:00:00.000Z', completedIds: done }
    const sessionId = '550e8400-e29b-41d4-a716-446655440000'
    const history = ['barbell-bench-press', 'barbell-incline-bench-press'].flatMap((id) => [1, 2, 3].map((n) => ({ id: `${sessionId}-${id}-${n}`, sessionId, workoutId: 'w1-d1', exerciseId: id, exerciseName: id, setIndex: n, weight: 100, reps: 8, rir: 3, weightUnit: 'lb' as const, completedAt: `2026-09-28T10:0${n}:00.000Z`, weekNumber: 1, repRange: { min: 6, max: 10 }, targetRir: 3 })))
    window.localStorage.setItem('workout-forge:v3', JSON.stringify({ ...emptyState(), block, history, feedback, ...extra }))
  }

  it('asks recovery once a week, after the first set of the first exercise, then effort and pump, and the next sessions follow the answers', () => {
    chestWeekOne(['w1-d1', 'w1-d2'])

    renderApp()
    expect(screen.getByText(/week 2 of 5 · day 1 of 2/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))

    // the bench press is not finished: the question comes after its first set
    expect(screen.getByRole('dialog', { name: /chest recovery/i })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /still sore/i }))
    expect(screen.queryByRole('dialog')).toBeNull()
    // and the answer resizes only that exercise's remaining sets today
    expect(screen.getByLabelText('Set 2 weight')).toBeTruthy()
    expect(screen.queryByLabelText('Set 3 weight')).toBeNull()
    expect(screen.getByLabelText('Barbell Incline Bench Press Set 3 weight')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Complete set 2' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    for (const n of [1, 2, 3]) fireEvent.click(screen.getByRole('button', { name: `Complete Barbell Incline Bench Press set ${n}` }))
    expect(screen.getByRole('dialog', { name: /chest work/i })).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /easy/i }))
    fireEvent.click(screen.getByRole('button', { name: /^low/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.queryByRole('dialog')).toBeNull()

    const saved = JSON.parse(window.localStorage.getItem('workout-forge:v3') ?? '{}') as { feedback: Record<string, unknown>[] }
    expect(saved.feedback).toHaveLength(1)
    expect(saved.feedback[0]).toMatchObject({ group: 'Chest', soreness: 'sore', effort: 'easy', pump: 'low', summaryDone: true, blockId: '2026-09-28T09:00:00.000Z', workoutId: 'w2-d1', exerciseId: 'barbell-bench-press' })

    fireEvent.click(screen.getByRole('button', { name: /finish workout/i }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText(/week 2 of 5 · day 2 of 2/i)).toBeTruthy()

    // the second Chest workout of the week follows the effort and pump answers but keeps the planned sets, and asks no recovery
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    expect((screen.getByLabelText('Set 1 weight') as HTMLInputElement).value).toBe('105')
    for (const toggle of screen.getAllByRole('button', { name: /last time & suggestion/i })) fireEvent.click(toggle)
    expect(screen.getAllByText(/last time was easy: \+5 lb\. low pump: \+1 rep/i)).toHaveLength(2)
    expect((screen.getByLabelText('Set 1 reps') as HTMLSelectElement).value).toBe('10')
    expect(screen.getByLabelText('Set 3 weight')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /finish workout/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))

    // next week's check workout starts the first exercise with the set that came off, and nothing else
    expect(screen.getByText(/week 3 of 5 · day 1 of 2/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    expect(screen.getByLabelText('Set 2 weight')).toBeTruthy()
    expect(screen.queryByLabelText('Set 3 weight')).toBeNull()
    expect(screen.getByLabelText('Barbell Incline Bench Press Set 3 weight')).toBeTruthy()
  })

  it('"recovered early" adds a set to the first exercise right away, keeps the sets already done, and leaves the others alone', () => {
    chestWeekOne(['w1-d1', 'w1-d2'])

    renderApp()
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
    fireEvent.click(screen.getByRole('button', { name: /recovered early/i }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByLabelText('Set 4 weight')).toBeTruthy()
    expect(screen.queryByLabelText('Set 5 weight')).toBeNull()
    expect(screen.getByRole('button', { name: 'Undo set 1' })).toBeTruthy()
    expect(screen.queryByLabelText('Barbell Incline Bench Press Set 4 weight')).toBeNull()
  })

  it('a skipped (neutral) recovery answer is recorded but keeps the sets you added by hand', () => {
    chestWeekOne(['w1-d1', 'w1-d2'])

    renderApp()
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Add set to Barbell Bench Press' }))
    expect(screen.getByLabelText('Set 4 weight')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByLabelText('Set 4 weight')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Undo set 1' })).toBeTruthy()
    const saved = JSON.parse(window.localStorage.getItem('workout-forge:v3') ?? '{}') as { feedback: Record<string, unknown>[] }
    expect(saved.feedback[0]).toMatchObject({ group: 'Chest', soreness: 'ontime', templateIndex: 0, exerciseId: 'barbell-bench-press' })
  })

  it('does not ask recovery in the second Chest workout of the week, and does not move its sets', () => {
    chestWeekOne(['w1-d1'], {}, [{ sessionId: 'a', blockId: '2026-09-28T09:00:00.000Z', group: 'Chest', soreness: 'early', workoutId: 'w1-d1', exerciseId: 'barbell-bench-press', at: '2026-09-28T10:30:00.000Z' }])

    renderApp()
    expect(screen.getByText(/week 1 of 5 · day 2 of 2/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    expect(screen.queryByLabelText('Set 4 weight')).toBeNull()
    expect(screen.getByLabelText('Set 3 weight')).toBeTruthy()
    for (const n of [1, 2, 3]) fireEvent.click(screen.getByRole('button', { name: `Complete set ${n}` }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('keeps sets earned before workouts were recorded on answers, when they came from the week\'s check workout', () => {
    const block = '2026-09-28T09:00:00.000Z'
    // the entries have no workoutId: history places session 550e... in w1-d1 (the check workout), and "other" nowhere
    chestWeekOne(['w1-d1', 'w1-d2'], {}, [
      { sessionId: '550e8400-e29b-41d4-a716-446655440000', blockId: block, group: 'Chest', soreness: 'early', at: '2026-09-28T10:30:00.000Z' },
      { sessionId: 'other', blockId: block, group: 'Chest', soreness: 'early', at: '2026-09-28T11:30:00.000Z' },
    ])

    renderApp()
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    expect(screen.getByLabelText('Set 4 weight')).toBeTruthy()
    expect(screen.queryByLabelText('Set 5 weight')).toBeNull()
    expect(screen.queryByLabelText('Barbell Incline Bench Press Set 4 weight')).toBeNull()
  })

  it('asks the effort and pump question on finish for a muscle group you only started, and lets you skip', () => {
    planTwoDays()
    fireEvent.click(screen.getByRole('button', { name: /start block/i }))
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: '135' } })
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /finish workout/i }))
    expect(screen.getByRole('dialog', { name: /chest work/i })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.getByRole('heading', { name: 'Day 2' })).toBeTruthy()
    const saved = JSON.parse(window.localStorage.getItem('workout-forge:v3') ?? '{}') as { feedback: Record<string, unknown>[] }
    expect(saved.feedback[0]).toMatchObject({ group: 'Chest', summaryDone: true })
    expect(saved.feedback[0].effort).toBeUndefined()
  })

  it('has no per-set RIR box, and remembers the rep target so a short set can be recognised later', () => {
    let block = createBlock(2, 4)
    for (const day of [0, 1]) block = addExerciseToDay(block, day, 'barbell-bench-press')
    block = { ...block, locked: true, startedAt: '2026-09-28T09:00:00.000Z', completedIds: ['w1-d1'] }
    const sessionId = '550e8400-e29b-41d4-a716-446655440000'
    const history = [1, 2, 3].map((n) => ({ id: `${sessionId}-barbell-bench-press-${n}`, sessionId, workoutId: 'w1-d1', exerciseId: 'barbell-bench-press', exerciseName: 'Barbell Bench Press', setIndex: n, weight: 100, reps: 8, rir: 3, weightUnit: 'lb' as const, completedAt: `2026-09-28T10:0${n}:00.000Z`, weekNumber: 1, repRange: { min: 6, max: 10 }, targetRir: 3 }))
    window.localStorage.setItem('workout-forge:v3', JSON.stringify({ ...emptyState(), block, history }))

    renderApp()
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    expect(screen.queryByLabelText('Set 1 RIR')).toBeNull()
    expect((screen.getByLabelText('Set 1 reps') as HTMLSelectElement).value).toBe('9')

    fireEvent.change(screen.getByLabelText('Set 1 reps'), { target: { value: '7' } })
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
    const saved = JSON.parse(window.localStorage.getItem('workout-forge:v3') ?? '{}') as { history: { setIndex: number; reps: number; targetReps?: number; rir: number }[] }
    const set = saved.history.find((entry) => entry.setIndex === 1 && entry.reps === 7)
    expect(set).toMatchObject({ reps: 7, targetReps: 9, rir: 3 })
  })

  it('starts a new block from the last block\'s 0 RIR week, ignoring the deload, and carries sets over', () => {
    const OLD = '2026-09-01T09:00:00.000Z'
    let block = createBlock(2, 4)
    for (const day of [0, 1]) block = addExerciseToDay(block, day, 'barbell-bench-press')
    const row = (sessionId: string, setIndex: number, weight: number, reps: number, completedAt: string, extra: Record<string, unknown>) => ({ id: `${sessionId}-${setIndex}`, sessionId, workoutId: 'w4-d1', exerciseId: 'barbell-bench-press', exerciseName: 'Barbell Bench Press', setIndex, weight, reps, rir: 0, weightUnit: 'lb' as const, completedAt, weekNumber: 4, repRange: { min: 6, max: 10 }, targetRir: 0, ...extra })
    const history = [
      row('fail', 1, 200, 6, '2026-09-22T10:00:00.000Z', {}), row('fail', 2, 195, 6, '2026-09-22T10:05:00.000Z', {}), row('fail', 3, 190, 5, '2026-09-22T10:10:00.000Z', {}),
      ...[1, 2, 3].map((n) => row('deload', n, 100, 6, `2026-09-29T10:0${n}:00.000Z`, { weekNumber: 5, targetRir: 3, deload: true })),
    ]
    const feedback = [
      { sessionId: 'a', blockId: OLD, group: 'Chest', soreness: 'early', workoutId: 'w1-d1', templateIndex: 0, exerciseId: 'barbell-bench-press', at: '2026-09-02T10:00:00.000Z' },
      { sessionId: 'b', blockId: OLD, group: 'Chest', soreness: 'early', workoutId: 'w2-d1', templateIndex: 0, exerciseId: 'barbell-bench-press', at: '2026-09-09T10:00:00.000Z' },
      { sessionId: 'fail', blockId: OLD, group: 'Chest', effort: 'right', pump: 'high', summaryDone: true, at: '2026-09-22T10:30:00.000Z' },
    ]
    window.localStorage.setItem('workout-forge:v3', JSON.stringify({ ...emptyState(), block, history, feedback }))

    renderApp()
    fireEvent.click(screen.getByRole('button', { name: /start block/i }))
    expect(screen.getByRole('note').textContent).toMatch(/1 exercise starts from your last 0 RIR numbers/i)
    const stored = JSON.parse(window.localStorage.getItem('workout-forge:v3') ?? '{}') as { block: { startOffsets: Record<string, number> } }
    expect(stored.block.startOffsets).toEqual({ '0|Chest': 1 })

    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    expect((screen.getByLabelText('Set 1 weight') as HTMLInputElement).value).toBe('185')
    expect((screen.getByLabelText('Set 1 reps') as HTMLSelectElement).value).toBe('6')
    expect(screen.getByLabelText('Set 4 weight')).toBeTruthy()
    expect(screen.queryByLabelText('Set 5 weight')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /last time & suggestion/i }))
    expect(screen.getByText(/based on 200 lb × 6 at 0 RIR last block/i)).toBeTruthy()
  })

  it('marks sets done in a deload week so they are never used as a starting point', () => {
    let block = createBlock(2, 4)
    for (const day of [0, 1]) block = addExerciseToDay(block, day, 'barbell-bench-press')
    const sessionId = '550e8400-e29b-41d4-a716-446655440000'
    const history = [1, 2, 3].map((n) => ({ id: `${sessionId}-${n}`, sessionId, workoutId: 'w4-d2', exerciseId: 'barbell-bench-press', exerciseName: 'Barbell Bench Press', setIndex: n, weight: 200, reps: 6, rir: 0, weightUnit: 'lb' as const, completedAt: `2026-09-22T10:0${n}:00.000Z`, weekNumber: 4, repRange: { min: 6, max: 10 }, targetRir: 0, targetReps: 6 }))
    const completedIds = ['w1-d1', 'w1-d2', 'w2-d1', 'w2-d2', 'w3-d1', 'w3-d2', 'w4-d1', 'w4-d2']
    window.localStorage.setItem('workout-forge:v3', JSON.stringify({ ...emptyState(), block: { ...block, locked: true, startedAt: '2026-09-01T09:00:00.000Z', completedIds }, history }))

    renderApp()
    expect(screen.getByText(/week 5 of 5 · deload/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect((screen.getByLabelText('Set 1 weight') as HTMLInputElement).value).toBe('100')
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
    const saved = JSON.parse(window.localStorage.getItem('workout-forge:v3') ?? '{}') as { history: { weekNumber: number; deload?: boolean }[] }
    expect(saved.history.find((entry) => entry.weekNumber === 5)).toMatchObject({ deload: true })
  })

  it('rescales reps when you change the weight, to keep the week\'s target RIR', () => {
    let block = createBlock(2, 4)
    for (const day of [0, 1]) block = addExerciseToDay(block, day, 'barbell-bench-press')
    block = { ...block, locked: true, startedAt: '2026-09-28T09:00:00.000Z', completedIds: ['w1-d1'] }
    const sessionId = '550e8400-e29b-41d4-a716-446655440000'
    const history = [1, 2, 3].map((n) => ({ id: `${sessionId}-${n}`, sessionId, workoutId: 'w1-d1', exerciseId: 'barbell-bench-press', exerciseName: 'Barbell Bench Press', setIndex: n, weight: 200, reps: 6, rir: 3, weightUnit: 'lb' as const, completedAt: `2026-09-28T10:0${n}:00.000Z`, weekNumber: 1, repRange: { min: 6, max: 10 }, targetRir: 3, targetReps: 6 }))
    window.localStorage.setItem('workout-forge:v3', JSON.stringify({ ...emptyState(), block, history }))

    renderApp()
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    const reps = (n: number) => (screen.getByLabelText(`Set ${n} reps`) as HTMLSelectElement).value
    expect(screen.queryByRole('status')).toBeNull()
    expect([reps(1), reps(2), reps(3)]).toEqual(['7', '7', '7'])

    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: '190' } })
    expect([reps(1), reps(2), reps(3)]).toEqual(['7', '7', '7'])
    expect(screen.getByRole('status').textContent).toMatch(/At 190 lb, about 7 reps leaves 3 in reserve/)

    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: '170' } })
    expect([reps(1), reps(2), reps(3)]).toEqual(['10', '10', '10'])

    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: '100' } })
    expect(reps(1)).toBe('12')
    expect(screen.getByRole('status').textContent).toMatch(/light for this week's target.*capped at 12/i)

    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: '320' } })
    expect(reps(1)).toBe('1')
    expect(screen.getByRole('status').textContent).toMatch(/very heavy/i)
  })

  it('changes only the set you edit once earlier sets are finished, and never touches a finished set', () => {
    let block = createBlock(2, 4)
    for (const day of [0, 1]) block = addExerciseToDay(block, day, 'barbell-bench-press')
    block = { ...block, locked: true, startedAt: '2026-09-28T09:00:00.000Z', completedIds: ['w1-d1'] }
    const sessionId = '550e8400-e29b-41d4-a716-446655440000'
    const history = [1, 2, 3].map((n) => ({ id: `${sessionId}-${n}`, sessionId, workoutId: 'w1-d1', exerciseId: 'barbell-bench-press', exerciseName: 'Barbell Bench Press', setIndex: n, weight: 200, reps: 6, rir: 3, weightUnit: 'lb' as const, completedAt: `2026-09-28T10:0${n}:00.000Z`, weekNumber: 1, repRange: { min: 6, max: 10 }, targetRir: 3, targetReps: 6 }))
    window.localStorage.setItem('workout-forge:v3', JSON.stringify({ ...emptyState(), block, history }))

    renderApp()
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
    fireEvent.change(screen.getByLabelText('Set 2 weight'), { target: { value: '170' } })
    const reps = (n: number) => (screen.getByLabelText(`Set ${n} reps`) as HTMLSelectElement).value
    expect([reps(1), reps(2), reps(3)]).toEqual(['7', '10', '7'])
    const saved = JSON.parse(window.localStorage.getItem('workout-forge:v3') ?? '{}') as { history: { setIndex: number; weight: number; reps: number; targetReps?: number }[] }
    expect(saved.history.find((entry) => entry.setIndex === 1 && entry.weight === 200 && entry.reps === 7)).toMatchObject({ targetReps: 7 })
  })

  it('leaves reps alone when there is no history, and in 5x5 and deload weeks', () => {
    planTwoDays()
    fireEvent.click(screen.getByRole('button', { name: /start block/i }))
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: '135' } })
    expect((screen.getByLabelText('Set 1 reps') as HTMLSelectElement).value).toBe('6')
    expect(screen.queryByRole('status')).toBeNull()
    cleanup()
    window.localStorage.clear()

    const strength = { ...applyWorkoutSet(createBlock(3, 4), findWorkoutSet('strength-5x5')!), locked: true, startedAt: '2026-09-28T09:00:00.000Z' }
    const squats = [1, 2, 3, 4, 5].map((n) => ({ id: `sq-${n}`, sessionId: 'sq', workoutId: 'w1-d1', exerciseId: 'barbell-squat', exerciseName: 'Barbell Squat', setIndex: n, weight: 135, reps: 5, rir: 2, weightUnit: 'lb' as const, completedAt: `2026-09-28T10:0${n}:00.000Z`, weekNumber: 1, repRange: { min: 5, max: 5 }, targetRir: 2, targetReps: 5 }))
    window.localStorage.setItem('workout-forge:v3', JSON.stringify({ ...emptyState(), block: { ...strength, completedIds: [] }, history: squats }))
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: '100' } })
    expect((screen.getByLabelText('Set 1 reps') as HTMLSelectElement).value).toBe('5')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('caps reps at 15 on a machine exercise, where a barbell lift stops at 12', () => {
    let block = createBlock(2, 4)
    for (const day of [0, 1]) block = addExerciseToDay(block, day, 'machine-chest-press')
    block = { ...block, locked: true, startedAt: '2026-09-28T09:00:00.000Z', completedIds: ['w1-d1'] }
    const sessionId = '550e8400-e29b-41d4-a716-446655440000'
    const history = [1, 2, 3].map((n) => ({ id: `${sessionId}-${n}`, sessionId, workoutId: 'w1-d1', exerciseId: 'machine-chest-press', exerciseName: 'Machine Chest Press', setIndex: n, weight: 150, reps: 8, rir: 3, weightUnit: 'lb' as const, completedAt: `2026-09-28T10:0${n}:00.000Z`, weekNumber: 1, repRange: { min: 8, max: 15 }, targetRir: 3, targetReps: 8 }))
    window.localStorage.setItem('workout-forge:v3', JSON.stringify({ ...emptyState(), block, history }))

    renderApp()
    fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: '90' } })
    expect((screen.getByLabelText('Set 1 reps') as HTMLSelectElement).value).toBe('15')
    expect(screen.getByRole('status').textContent).toMatch(/capped at 15/i)
  })

  it('shows each exercise\'s rep max in the library, and lets you mark your own as a large compound lift', () => {
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: /open library/i }))
    const maxOf = (name: string) => screen.getByText(name).closest('.library-name')?.textContent ?? ''
    expect(maxOf('Barbell Row')).toMatch(/max 12/)
    expect(maxOf('Row Machine')).toMatch(/max 15/)
    expect(maxOf('Barbell Squat')).toMatch(/max 12/)
    expect(maxOf('Hack Squat')).toMatch(/max 12/)
    expect(maxOf('Leg Press Machine')).toMatch(/max 12/)
    expect(maxOf('Assisted Pull-ups')).toMatch(/max 12/)
    expect(maxOf('Machine Hip Thrust')).toMatch(/max 12/)
    expect(maxOf('Pull-down')).toMatch(/max 15/)
    expect(maxOf('Leg Extension')).toMatch(/max 15/)

    fireEvent.change(screen.getByLabelText('Exercise name'), { target: { value: 'Pendlay Row' } })
    fireEvent.change(screen.getByLabelText('Muscle group'), { target: { value: 'Back' } })
    fireEvent.click(screen.getByLabelText(/Large compound lift/))
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(maxOf('Pendlay Row')).toMatch(/max 12/)

    fireEvent.change(screen.getByLabelText('Exercise name'), { target: { value: 'Cable Row 2' } })
    fireEvent.change(screen.getByLabelText('Muscle group'), { target: { value: 'Back' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(maxOf('Cable Row 2')).toMatch(/max 15/)

    fireEvent.click(screen.getByRole('button', { name: 'Edit Cable Row 2' }))
    fireEvent.click(screen.getByLabelText('Cable Row 2 is a large compound lift'))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(maxOf('Cable Row 2')).toMatch(/max 12/)
  })

  describe('progress charts', () => {
    const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
    const row = (sessionId: string, setIndex: number, weight: number, reps: number, days: number, extra: Record<string, unknown> = {}) => ({ id: `${sessionId}-${setIndex}`, sessionId, workoutId: 'w1-d1', exerciseId: 'barbell-bench-press', exerciseName: 'Barbell Bench Press', setIndex, weight, reps, rir: 0, weightUnit: 'lb' as const, completedAt: daysAgo(days), weekNumber: 1, repRange: { min: 6, max: 12 }, targetRir: 0, targetReps: reps, ...extra })
    const seed = () => {
      const history = [
        row('b0', 1, 190, 6, 100), row('b1', 1, 200, 6, 16), row('b2', 1, 205, 6, 9), row('b3', 1, 210, 6, 2), row('b3', 2, 205, 6, 2),
        row('d1', 1, 100, 6, 1, { deload: true, weekNumber: 5, targetRir: 3 }),
        row('p1', 1, 0, 8, 5, { exerciseId: 'pull-ups', exerciseName: 'Pull-ups' }),
      ]
      window.localStorage.setItem('workout-forge:v3', JSON.stringify({ ...emptyState(), history }))
      renderApp()
      fireEvent.click(screen.getByRole('button', { name: 'Progress' }))
    }

    it('shows an estimated-max line for the most-trained exercise, leaving deload sessions out', () => {
      seed()
      expect(screen.getByRole('heading', { name: 'Estimated max: Barbell Bench Press' })).toBeTruthy()
      const chart = screen.getByRole('group', { name: /Estimated max for Barbell Bench Press: 3 sessions/ })
      expect(chart.getAttribute('aria-label')).toMatch(/lb on .* to \d+ lb on /)
      const table = within(screen.getByRole('region', { name: /Estimated max/ }))
      expect(table.getAllByRole('row')).toHaveLength(4)
      expect(table.queryByText('100 × 6')).toBeNull()
    })

    it('shows the same details on keyboard focus as on hover', () => {
      seed()
      const chart = screen.getByRole('group', { name: /Estimated max for Barbell Bench Press/ })
      fireEvent.keyDown(chart, { key: 'ArrowRight' })
      expect(screen.getByRole('status').textContent).toMatch(/estimated max/)
      expect(screen.getByRole('status').textContent).toMatch(/Top set 210 × 6/)
      fireEvent.keyDown(chart, { key: 'ArrowLeft' })
      expect(screen.getByRole('status').textContent).toMatch(/Top set 205 × 6/)
      fireEvent.keyDown(chart, { key: 'Escape' })
      expect(screen.queryByRole('status')).toBeNull()
    })

    it('shows sets per week as columns with a table twin, and a tooltip per week from the keyboard', () => {
      seed()
      const chart = screen.getByRole('group', { name: /Sets per week for all muscle groups: 6 sets over the last 12 weeks/ })
      const rows = within(screen.getByRole('region', { name: /Sets per week/ })).getAllByRole('row')
      expect(rows).toHaveLength(13)
      fireEvent.keyDown(chart, { key: 'End' })
      expect(screen.getByRole('status').textContent).toMatch(/Week of/)
      expect(screen.getByRole('status').textContent).toMatch(/sets?/)
      expect(screen.getByRole('status').textContent).toMatch(/Volume/)
    })

    it('scopes the charts with the time range, muscle group and exercise filters', () => {
      seed()
      const sessions = () => screen.getByRole('group', { name: /Estimated max for Barbell Bench Press/ }).getAttribute('aria-label')
      expect(sessions()).toMatch(/3 sessions/)
      fireEvent.click(screen.getByRole('button', { name: '26 weeks' }))
      expect(sessions()).toMatch(/4 sessions/)
      fireEvent.click(screen.getByRole('button', { name: '4 weeks' }))
      expect(sessions()).toMatch(/3 sessions/)

      fireEvent.change(screen.getByLabelText('Muscle group'), { target: { value: 'Back' } })
      expect(screen.getByRole('heading', { name: 'Sets per week: Back' })).toBeTruthy()
      expect((screen.getByLabelText('Exercise') as HTMLSelectElement).value).toBe('pull-ups')
      expect(screen.getByText(/Log Pull-ups again to see a trend. One session so far: 8 reps/)).toBeTruthy()

      fireEvent.change(screen.getByLabelText('Muscle group'), { target: { value: 'all' } })
      fireEvent.change(screen.getByLabelText('Exercise'), { target: { value: 'pull-ups' } })
      expect(screen.getByRole('heading', { name: 'Best set: Pull-ups' })).toBeTruthy()
    })

    it('says so when nothing is in range, and draws nothing before the first workout', () => {
      cleanup()
      window.localStorage.clear()
      renderApp()
      fireEvent.click(screen.getByRole('button', { name: 'Progress' }))
      expect(screen.queryByLabelText('Time range')).toBeNull()
      expect(screen.getByText(/Your first completed set starts the record/)).toBeTruthy()
    })
  })
})

describe('longer programs', () => {
  it('previews 8 and 12 week programs, and 12 weeks is two 6-week parts', () => {
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: /^2 days/i }))
    fireEvent.click(screen.getByRole('button', { name: '8 weeks' }))
    expect(screen.getByText(/2 days × 8 weeks \+ deload/i)).toBeTruthy()
    expect(screen.getByText(/18 sessions/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '12 weeks' }))
    expect(screen.getByText(/2 days × 12 weeks \(2 × 6, each with a deload\)/i)).toBeTruthy()
    expect(screen.getByText(/28 sessions/)).toBeTruthy()
  })

  it('offers part 2 when part 1 of a 12-week program is done, then starts it fresh', () => {
    let block = createBlock(2, 6, 2)
    for (const day of [0, 1]) block = addExerciseToDay(block, day, 'barbell-bench-press')
    const completedIds = Array.from({ length: 7 }, (_, week) => [`w${week + 1}-d1`, `w${week + 1}-d2`]).flat()
    window.localStorage.setItem('workout-forge:v3', JSON.stringify({ ...emptyState(), block: { ...block, locked: true, startedAt: '2026-10-01T09:00:00.000Z', completedIds } }))
    render(<App />)
    expect(screen.getByText(/part 1 of 2 complete/i)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /start workout/i })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /start part 2/i }))
    expect(screen.getByText(/part 2 of 2 · week 1 of 7 · day 1 of 2/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: /start workout/i })).toBeTruthy()
    expect((JSON.parse(window.localStorage.getItem('workout-forge:v3') ?? '{}') as { block: { part: number; completedIds: string[] } }).block).toMatchObject({ part: 2, completedIds: [] })
  })
})

describe('plan screen', () => {
  it('can go from a Workout Set back to a blank custom plan, and then add exercises', () => {
    openPlanner()
    const custom = screen.getByRole('button', { name: 'Create my custom plan' }) as HTMLButtonElement
    expect(custom.disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Use Whole Body' }))
    expect(screen.getByLabelText('Day 1 exercise 1 choice')).toBeTruthy()
    expect(custom.disabled).toBe(false)
    fireEvent.click(custom)
    expect(screen.queryByLabelText('Day 1 exercise 1 choice')).toBeNull()
    expect((screen.getByLabelText('Day 1 name') as HTMLInputElement).value).toBe('Day 1')
    expect(custom.disabled).toBe(true)
    addToDay(1, 'Barbell Bench Press')
    expect(screen.getByText('Barbell Bench Press')).toBeTruthy()
  })
})

describe('landing page', () => {
  it('greets a first-time visitor and opens setup without an account', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: /get measurably stronger/i })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: /set up your next block/i })).toBeNull()
    expect(screen.getByRole('heading', { name: /what is a deload/i })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /get started free/i }))
    expect(screen.getByRole('heading', { name: /set up your next block/i })).toBeTruthy()
  })

  it('skips the landing page when there is already a plan on the device', () => {
    window.localStorage.setItem('workout-forge:v3', JSON.stringify({ ...emptyState(), block: createBlock(2, 4) }))
    render(<App />)
    expect(screen.queryByRole('button', { name: /get started free/i })).toBeNull()
  })
})

describe('navigation icons', () => {
  it('draws every nav icon from the shared 24 grid, 1.8 stroke, round caps and joins', () => {
    window.localStorage.setItem('workout-forge:v3', JSON.stringify({ ...emptyState(), block: { ...createBlock(2, 4), locked: true, startedAt: '2026-09-28T09:00:00.000Z' } }))
    render(<App />)
    const icons = within(screen.getByRole('navigation', { name: /primary/i })).getAllByRole('button').map((button) => button.querySelector('svg'))
    expect(icons).toHaveLength(3)
    for (const icon of icons) {
      expect(icon?.getAttribute('viewBox')).toBe('0 0 24 24')
      expect(icon?.getAttribute('stroke-width')).toBe('1.8')
      expect(icon?.getAttribute('stroke-linecap')).toBe('round')
      expect(icon?.getAttribute('stroke-linejoin')).toBe('round')
      expect(icon?.getAttribute('aria-hidden')).toBe('true')
    }
  })
})

describe('personal records and haptics', () => {
  const priorId = '550e8400-e29b-41d4-a716-446655440000'
  const prior = [1, 2, 3].map((n) => ({ id: `${priorId}-${n}`, sessionId: priorId, workoutId: 'w1-d1', exerciseId: 'barbell-bench-press', exerciseName: 'Barbell Bench Press', setIndex: n, weight: 100, reps: 8, rir: 3, weightUnit: 'lb' as const, completedAt: `2026-09-28T10:0${n}:00.000Z`, weekNumber: 1, repRange: { min: 6, max: 10 }, targetRir: 3, targetReps: 8 }))
  const lockedBlock = () => {
    let block = createBlock(2, 4)
    for (const day of [0, 1]) block = addExerciseToDay(block, day, 'barbell-bench-press')
    return { ...block, locked: true, startedAt: '2026-09-28T09:00:00.000Z', completedIds: ['w1-d1'] }
  }
  const seed = (history: unknown[]) => window.localStorage.setItem('workout-forge:v3', JSON.stringify({ ...emptyState(), block: lockedBlock(), history }))
  const banner = () => document.querySelector('.pr-banner')
  const startSession = () => { renderApp(); fireEvent.click(screen.getByRole('button', { name: /start workout/i })) }
  const completeSet1At = (weight: string) => {
    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: weight } })
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
  }
  const vibrate = vi.fn()
  beforeEach(() => { vibrate.mockClear(); Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true }) })
  afterEach(() => { Reflect.deleteProperty(navigator, 'vibrate') })

  it('shows a dismissible banner under the set table when a set beats every earlier session, and keeps it dismissed across Back and Resume', () => {
    seed(prior)
    startSession()
    expect(banner()).toBeNull()
    completeSet1At('150')

    const found = banner()
    expect(found?.getAttribute('role')).toBe('status')
    expect(found?.closest('.exercise-card')).not.toBeNull()
    expect(found?.previousElementSibling?.getAttribute('role')).toBe('table')
    expect(found?.textContent).toMatch(/personal record/i)
    expect(found?.textContent).toMatch(/150 lb × \d+.*100 lb × 8/)

    fireEvent.click(within(found as HTMLElement).getByRole('button', { name: /dismiss personal record/i }))
    expect(banner()).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /back/i }))
    fireEvent.click(screen.getByRole('button', { name: /resume workout/i }))
    expect(banner()).toBeNull()
  })

  it('animates only what just happened: the check on the set completed now, the banner only when it appears after the view opened', () => {
    seed(prior)
    startSession()
    completeSet1At('150')
    expect(screen.getByRole('button', { name: 'Undo set 1' }).className).toContain('just-done')
    expect(banner()?.className).toContain('pr-enter')

    // Back and Resume remount the session view: the same check and banner are simply there, with no entrance.
    fireEvent.click(screen.getByRole('button', { name: /back/i }))
    fireEvent.click(screen.getByRole('button', { name: /resume workout/i }))
    expect(screen.getByRole('button', { name: 'Undo set 1' }).className).not.toContain('just-done')
    expect(banner()).not.toBeNull()
    expect(banner()?.className).not.toContain('pr-enter')

    fireEvent.click(screen.getByRole('button', { name: 'Complete set 2' }))
    expect(screen.getByRole('button', { name: 'Undo set 2' }).className).toContain('just-done')
    expect(screen.getByRole('button', { name: 'Undo set 1' }).className).not.toContain('just-done')
  })

  it('shows no banner in the first session for an exercise', () => {
    seed([])
    startSession()
    completeSet1At('150')
    expect(banner()).toBeNull()
    expect(vibrate).toHaveBeenCalledWith(10)
  })

  it('never celebrates a deload set', () => {
    const history = prior.map((entry) => ({ ...entry, weekNumber: 4, workoutId: 'w4-d2', targetRir: 0, completedAt: entry.completedAt.replace('09-28', '09-22') }))
    const completedIds = ['w1-d1', 'w1-d2', 'w2-d1', 'w2-d2', 'w3-d1', 'w3-d2', 'w4-d1', 'w4-d2']
    window.localStorage.setItem('workout-forge:v3', JSON.stringify({ ...emptyState(), block: { ...lockedBlock(), completedIds }, history }))
    startSession()
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
    fireEvent.change(screen.getByLabelText('Set 2 weight'), { target: { value: '400' } })
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 2' }))
    expect((savedState().history as { weekNumber: number; deload?: boolean }[]).filter((entry) => entry.weekNumber === 5 && entry.deload)).toHaveLength(2)
    expect(banner()).toBeNull()
  })

  it('gives a 10ms tick when a set is saved, and not on undo or when the set is rejected', () => {
    seed(prior)
    startSession()
    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
    expect(screen.getByRole('alert').textContent).toMatch(/enter a weight/i)
    expect(vibrate).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Set 1 weight'), { target: { value: '100' } })
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
    expect(vibrate).toHaveBeenCalledTimes(1)
    expect(vibrate).toHaveBeenCalledWith(10)

    fireEvent.click(screen.getByRole('button', { name: 'Undo set 1' }))
    expect(vibrate).toHaveBeenCalledTimes(1)
  })

  it('still saves the set when the device cannot vibrate', () => {
    Reflect.deleteProperty(navigator, 'vibrate')
    seed(prior)
    startSession()
    expect(() => completeSet1At('100')).not.toThrow()
    expect(savedState().history).toHaveLength(4)
  })
})

describe('New block tombstone (saved state)', () => {
  type Saved = { block: { locked?: boolean } | null; blockClearedAt: string | null }
  const saved = () => JSON.parse(window.localStorage.getItem('workout-forge:v3') ?? '{}') as Saved
  const lockedState = () => {
    let block = createBlock(2, 4)
    for (const day of [0, 1]) block = addExerciseToDay(block, day, 'barbell-bench-press')
    return { ...emptyState(), block: { ...block, locked: true, startedAt: '2026-09-28T09:00:00.000Z' } }
  }

  it('keeps the tombstone through Continue and Back, and clears it only when the new block starts', () => {
    window.localStorage.setItem('workout-forge:v3', JSON.stringify(lockedState()))
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'New block' }))
    expect(saved().blockClearedAt).not.toBeNull()
    expect(saved().block).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /choose exercises/i }))
    expect(saved().blockClearedAt).not.toBeNull()
    const tombstone = saved().blockClearedAt
    fireEvent.click(screen.getByRole('button', { name: /back/i }))
    expect(saved().blockClearedAt).toBe(tombstone)
    fireEvent.click(screen.getByRole('button', { name: /choose exercises/i }))
    addToDay(1, 'Barbell Bench Press')
    addToDay(2, 'Pull-ups')
    fireEvent.click(screen.getByRole('button', { name: /start block/i }))
    expect(saved().blockClearedAt).toBeNull()
    expect(saved().block?.locked).toBe(true)
  })

  it('never creates a tombstone when there was no block to discard', () => {
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: /choose exercises/i }))
    fireEvent.click(screen.getByRole('button', { name: /back/i }))
    expect(saved().blockClearedAt ?? null).toBeNull()
  })

  it('never creates a tombstone when Settings > New block is used with no block', () => {
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'New block' }))
    expect(saved().block).toBeNull()
    expect(saved().blockClearedAt ?? null).toBeNull()
  })

  it('does not tombstone an unstarted blank draft', () => {
    window.localStorage.setItem('workout-forge:v3', JSON.stringify({ ...emptyState(), block: createBlock(2, 4) }))
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'New block' }))
    expect(saved().block).toBeNull()
    expect(saved().blockClearedAt ?? null).toBeNull()
  })
})
