import { describe, expect, it } from 'vitest'
import { createBlock, listWorkouts, trainingIntent, type Block } from './program'

const firstDayRirs = (block: Block) => listWorkouts(block).filter((workout) => workout.dayIndex === 0).map((workout) => (workout.target.kind === 'deload' ? 'deload' : workout.target.targetRir))

describe('trainingIntent', () => {
  it('is the block goal, or null without one', () => {
    expect(trainingIntent(createBlock(3, 6))).toBeNull()
    expect(trainingIntent(createBlock(3, 6, 1, 'consistent'))).toBe('consistent')
    expect(trainingIntent(createBlock(3, 6, 1, 'push'))).toBe('push')
    expect(trainingIntent(createBlock(3, 6, 1, 'comeback'))).toBe('comeback')
  })
  it('keeps comeback on part 1 of a 12-week program only', () => {
    expect(trainingIntent(createBlock(3, 6, 2, 'comeback'))).toBe('comeback')
    expect(trainingIntent({ ...createBlock(3, 6, 2, 'comeback'), part: 2 })).toBeNull()
  })
  it('keeps push on both parts', () => expect(trainingIntent({ ...createBlock(3, 6, 2, 'push'), part: 2 })).toBe('push'))
})

describe('listWorkouts with a block goal', () => {
  it('shifts push and comeback weeks, and leaves null and consistent alone', () => {
    expect(firstDayRirs(createBlock(3, 6))).toEqual([3, 2, 2, 1, 1, 0, 'deload'])
    expect(firstDayRirs(createBlock(3, 6, 1, 'consistent'))).toEqual([3, 2, 2, 1, 1, 0, 'deload'])
    expect(firstDayRirs(createBlock(3, 6, 1, 'push'))).toEqual([2, 1, 1, 0, 0, 0, 'deload'])
    expect(firstDayRirs(createBlock(3, 6, 1, 'comeback'))).toEqual([5, 3, 2, 1, 1, 0, 'deload'])
  })
  it('gives part 2 of a comeback program the standard schedule, but still shifts push', () => {
    expect(firstDayRirs({ ...createBlock(3, 6, 2, 'comeback'), part: 2 })).toEqual([3, 2, 2, 1, 1, 0, 'deload'])
    expect(firstDayRirs({ ...createBlock(3, 6, 2, 'push'), part: 2 })).toEqual([2, 1, 1, 0, 0, 0, 'deload'])
  })
  it('does not change linear (5x5) blocks whatever the goal', () => {
    const linear = (intent: Parameters<typeof createBlock>[3]) => listWorkouts({ ...createBlock(3, 6, 1, intent), progression: 'linear' }).map((workout) => workout.target)
    expect(linear('push')).toEqual(linear(null))
    expect(linear('comeback')).toEqual(linear(null))
    expect(firstDayRirs({ ...createBlock(3, 6, 1, 'comeback'), progression: 'linear' })).toEqual([2, 2, 2, 2, 2, 2, 'deload'])
  })
})
