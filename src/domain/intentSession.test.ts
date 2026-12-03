import { describe, expect, it } from 'vitest'
import type { SessionFeedback } from './autoregulation'
import { addExerciseToDay, createBlock, findWorkout, listWorkouts, mergeCatalog, resolveWorkout, type Block, type BlockIntent } from './program'
import { buildInitialSets, suggestionText, type TuneContext } from './session'
import type { CompletedSetRecord } from './storage'
import { carryOverFor, comebackReserve, carryOverReserve, startingWeight } from './transition'

const catalog = mergeCatalog([])
const OLD_BLOCK = '2026-09-01T09:00:00.000Z'
const NEW_BLOCK = '2026-10-05T09:00:00.000Z'

const record = (setIndex: number, weight: number, reps: number): CompletedSetRecord => ({
  id: `fail-${setIndex}`, sessionId: 'fail', workoutId: 'w4-d1', exerciseId: 'barbell-bench-press', exerciseName: 'Barbell Bench Press', setIndex, weight, reps, rir: 0, weightUnit: 'lb',
  completedAt: `2026-09-22T10:0${setIndex}:00.000Z`, weekNumber: 4, repRange: { min: 6, max: 10 }, targetRir: 0,
})
const failureWeek = [record(1, 200, 6), record(2, 195, 6), record(3, 190, 5)]
const easy: SessionFeedback = { sessionId: 'fail', blockId: OLD_BLOCK, group: 'Chest', effort: 'easy', summaryDone: true, at: '2026-09-22T10:30:00.000Z' }

const blockFor = (intent: BlockIntent | null, progression: 'rir' | 'linear' = 'rir'): Block => {
  let block = createBlock(2, 4, 1, intent)
  for (const day of [0, 1]) block = addExerciseToDay(block, day, 'barbell-bench-press')
  return { ...block, progression, locked: true, startedAt: NEW_BLOCK }
}
const workoutOf = (block: Block, id = 'w1-d1') => resolveWorkout(block, findWorkout(block, id)!, catalog)
const tuneFor = (intent: BlockIntent | null, feedback: SessionFeedback[] = []): TuneContext => ({ feedback, blockId: NEW_BLOCK, intent })
const firstSet = (block: Block, tune: TuneContext | undefined, id = 'w1-d1') => buildInitialSets(workoutOf(block, id), failureWeek, 'new', tune)['barbell-bench-press'][0]
const suggestion = (block: Block, tune: TuneContext | undefined, id = 'w1-d1') => { const workout = workoutOf(block, id); return suggestionText(workout.exercises[0], workout, failureWeek, tune) }

describe('starting weight reserve', () => {
  it('defaults to 3 in reserve, exactly as before', () => {
    expect(carryOverReserve).toBe(3)
    expect(startingWeight(200, 6, 6)).toBe(185)
    expect(startingWeight(200, 6, 6, carryOverReserve)).toBe(185)
  })
  it('leaves 5 in reserve for a comeback, which is lighter', () => {
    expect(comebackReserve).toBe(5)
    expect(startingWeight(200, 6, 6, comebackReserve)).toBe(175)
  })
})

describe('carryOverFor with a comeback', () => {
  const bench = workoutOf(blockFor('comeback')).exercises[0]
  const carry = (comeback: boolean | undefined, last = failureWeek, feedback: SessionFeedback[] = []) => carryOverFor({ exercise: bench, last, blockId: NEW_BLOCK, feedback, comeback })

  it('is lighter and marked eased in', () => {
    expect(carry(true)).toMatchObject({ weight: 175, reps: 6, easedIn: true, easy: false })
  })
  it('is unchanged without a comeback', () => {
    expect(carry(undefined)).toMatchObject({ weight: 185, easedIn: false })
    expect(carry(false)).toMatchObject({ weight: 185, easedIn: false })
  })
  it('still adds the felt-easy step on a comeback', () => {
    expect(carry(true, failureWeek, [easy])).toMatchObject({ weight: 180, easy: true, easedIn: true })
  })
  it('keeps the 0 RIR gate', () => {
    expect(carry(true, failureWeek.map((set) => ({ ...set, targetRir: 1 })))).toBeNull()
    expect(carry(true, [])).toBeNull()
  })
})

describe('the carry-over gate in an abandoned block', () => {
  // Abandoned after week 3 of 4: the last logged week carries that week's target RIR for the goal.
  const week3 = (intent: BlockIntent | null) => listWorkouts(createBlock(2, 4, 1, intent)).find((workout) => workout.weekNumber === 3 && workout.dayIndex === 0)!.target.targetRir
  const carryFromWeek3 = (intent: BlockIntent | null) => carryOverFor({ exercise: workoutOf(blockFor(intent)).exercises[0], last: failureWeek.map((set) => ({ ...set, weekNumber: 3, targetRir: week3(intent) })), blockId: NEW_BLOCK, feedback: [] })

  it('treats week 3 of a push block as a 0 RIR week, so it carries over', () => {
    expect(week3('push')).toBe(0)
    expect(carryFromWeek3('push')).toMatchObject({ weight: 185, reps: 6 })
  })
  it('does not carry over from week 3 of a null or consistent block', () => {
    expect(week3(null)).toBe(1)
    expect(carryFromWeek3(null)).toBeNull()
    expect(carryFromWeek3('consistent')).toBeNull()
  })
})

describe('session prefill and suggestion by goal', () => {
  it('prefills the lighter weight and RIR 5 in week 1 of a comeback', () => {
    expect(firstSet(blockFor('comeback'), tuneFor('comeback'))).toMatchObject({ weight: '175', reps: '6', rir: '5' })
  })
  it('is identical for null and consistent goals', () => {
    const base = firstSet(blockFor(null), tuneFor(null))
    expect(base).toMatchObject({ weight: '185', rir: '3' })
    expect(firstSet(blockFor('consistent'), tuneFor('consistent'))).toEqual(base)
    expect(firstSet(blockFor(null), { feedback: [], blockId: NEW_BLOCK })).toEqual(base)
    expect(suggestion(blockFor('consistent'), tuneFor('consistent'))).toBe(suggestion(blockFor(null), tuneFor(null)))
  })
  it('prefills RIR 2 in week 1 of push, with the weight still sized for 3 in reserve', () => {
    expect(firstSet(blockFor('push'), tuneFor('push'))).toMatchObject({ weight: '185', rir: '2' })
  })
  it('explains the eased-in weight only for a comeback carry-over', () => {
    expect(suggestion(blockFor('comeback'), tuneFor('comeback'))).toBe('Aim for 175 lb × 6. New block: based on 200 lb × 6 at 0 RIR last block (estimated max 240 lb), eased in for your comeback.')
    expect(suggestion(blockFor('comeback'), tuneFor('comeback', [easy]))).toMatch(/plus a step because it felt easy, eased in for your comeback\.$/)
    expect(suggestion(blockFor('push'), tuneFor('push'))).not.toMatch(/comeback/)
    expect(suggestion(blockFor(null), tuneFor(null))).not.toMatch(/comeback/)
  })
  it('does not mention a comeback when there is no carry-over', () => {
    const block = blockFor('comeback')
    const workout = workoutOf(block, 'w2-d1')
    const last = failureWeek.map((set) => ({ ...set, targetRir: 3 }))
    expect(suggestionText(workout.exercises[0], workout, last, tuneFor('comeback'))).not.toMatch(/comeback/)
  })
  it('leaves a linear block identical whatever the goal', () => {
    for (const intent of ['push', 'comeback'] as const) {
      expect(firstSet(blockFor(intent, 'linear'), tuneFor(intent))).toEqual(firstSet(blockFor(null, 'linear'), tuneFor(null)))
      expect(suggestion(blockFor(intent, 'linear'), tuneFor(intent))).toBe(suggestion(blockFor(null, 'linear'), tuneFor(null)))
    }
  })
})
