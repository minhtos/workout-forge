import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { addExerciseToDay, createBlock, type BlockIntent } from './domain/program'
import { emptyState } from './domain/storage'

beforeEach(() => window.localStorage.clear())
afterEach(cleanup)

const OLD = '2026-09-01T09:00:00.000Z'
const row = (setIndex: number, weight: number, reps: number) => ({ id: `fail-${setIndex}`, sessionId: 'fail', workoutId: 'w4-d1', exerciseId: 'barbell-bench-press', exerciseName: 'Barbell Bench Press', setIndex, weight, reps, rir: 0, weightUnit: 'lb' as const, completedAt: `2026-09-22T10:0${setIndex}:00.000Z`, weekNumber: 4, repRange: { min: 6, max: 10 }, targetRir: 0 })
const history = [row(1, 200, 6), row(2, 195, 6), row(3, 190, 5)]
const feedback = [{ sessionId: 'fail', blockId: OLD, group: 'Chest', effort: 'right', pump: 'high', summaryDone: true, at: '2026-09-22T10:30:00.000Z' }]

/** A bench-press block that has not started, after a 0 RIR block: starting it carries the weights over. */
function startBlockWith(intent: BlockIntent | null) {
  let block = createBlock(2, 4, 1, intent)
  for (const day of [0, 1]) block = addExerciseToDay(block, day, 'barbell-bench-press')
  window.localStorage.setItem('workout-forge:v3', JSON.stringify({ ...emptyState(), block, history, feedback }))
  render(<App />)
  const start = screen.queryByRole('button', { name: /get started/i })
  if (start) fireEvent.click(start)
  fireEvent.click(screen.getByRole('button', { name: /start block/i }))
  fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
}

describe('setup: what each goal does', () => {
  it('says so on the goal buttons', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /get started/i }))
    const hints = within(screen.getByRole('group', { name: 'Block goal' })).getAllByRole('button').map((button) => button.querySelector('span')?.textContent)
    expect(hints).toEqual(['Standard plan: 3 reps in reserve down to 0', 'Every week 1 rep closer to failure', 'Easier first 2 weeks, lighter first weights'])
  })
})

describe('the block goal in a session', () => {
  it('eases a comeback block in: RIR 5, a lighter first weight, and a note saying why', () => {
    startBlockWith('comeback')
    expect(screen.getByText('RIR 5')).toBeTruthy()
    expect((screen.getByLabelText('Set 1 weight') as HTMLInputElement).value).toBe('175')
    fireEvent.click(screen.getByRole('button', { name: /last time & suggestion/i }))
    expect(screen.getByText(/eased in for your comeback/i)).toBeTruthy()
  })

  it('pushes: RIR 2 in week 1 with the usual first weight', () => {
    startBlockWith('push')
    expect(screen.getByText('RIR 2')).toBeTruthy()
    expect((screen.getByLabelText('Set 1 weight') as HTMLInputElement).value).toBe('185')
  })

  it('leaves a block with no goal as it was: RIR 3 and no comeback note', () => {
    startBlockWith(null)
    expect(screen.getByText('RIR 3')).toBeTruthy()
    expect((screen.getByLabelText('Set 1 weight') as HTMLInputElement).value).toBe('185')
    fireEvent.click(screen.getByRole('button', { name: /last time & suggestion/i }))
    expect(screen.queryByText(/comeback/i)).toBeNull()
  })
})

describe('the saved target follows the goal', () => {
  const savedTargets = () => (JSON.parse(window.localStorage.getItem('workout-forge:v3') ?? '{}') as { history: { id: string; targetRir: number }[] }).history.filter((set) => set.id !== undefined && !set.id.startsWith('fail-')).map((set) => set.targetRir)

  it.each([['comeback', 5], ['push', 2], [null, 3]] as const)('saves a week 1 set for %s with targetRir %i', (intent, targetRir) => {
    startBlockWith(intent)
    fireEvent.click(screen.getByRole('button', { name: 'Complete set 1' }))
    expect(savedTargets()).toEqual([targetRir])
  })
})
