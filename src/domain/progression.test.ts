import { describe, expect, it } from 'vitest'
import { deloadLoad, getWeekTarget, intentRirShift, lengthLabel, lengthOf, lengthOptions, shapeOf, totalWeeks, type ProgramDurationWeeks } from './progression'
import type { BlockIntent } from './program'

const schedule = (weeks: ProgramDurationWeeks) => Array.from({ length: totalWeeks(weeks) }, (_, index) => { const target = getWeekTarget(weeks, index + 1); return target.kind === 'deload' ? 'deload' : target.targetRir })

describe('RIR block schedules', () => {
  it('offers 4, 6, 8 and 12 week programs', () => expect(lengthOptions).toEqual([4, 6, 8, 12]))
  it('8 weeks: 3, 3, 2, 2, 1, 1, 0, 0 then a deload', () => {
    expect(schedule(8)).toEqual([3, 3, 2, 2, 1, 1, 0, 0, 'deload'])
    expect(totalWeeks(8)).toBe(9)
  })
  it('12 weeks is two 6-week parts, each with its own deload', () => {
    expect(shapeOf(12)).toEqual({ durationWeeks: 6, parts: 2 })
    expect(shapeOf(8)).toEqual({ durationWeeks: 8, parts: 1 })
    expect(lengthOf({ durationWeeks: 6, parts: 2 })).toBe(12)
    expect(lengthOf({ durationWeeks: 6 })).toBe(6)
    expect(lengthLabel(12)).toBe('12 weeks (2 × 6, each with a deload)')
    expect(lengthLabel(8)).toBe('8 weeks + deload')
  })
  it('4 weeks: 3, 2, 1, 0 then a deload', () => {
    expect(schedule(4)).toEqual([3, 2, 1, 0, 'deload'])
    expect(totalWeeks(4)).toBe(5)
  })
  it('6 weeks: 3, 2, 2, 1, 1, 0 then a deload', () => {
    expect(schedule(6)).toEqual([3, 2, 2, 1, 1, 0, 'deload'])
    expect(totalWeeks(6)).toBe(7)
  })
  it('deload runs at half load with 3 RIR', () => expect(getWeekTarget(4, 5)).toEqual({ kind: 'deload', loadMultiplier: 0.5, targetRir: 3 }))
  it('rejects weeks outside the block', () => expect(() => getWeekTarget(4, 6)).toThrow(RangeError))
  it('rounds deload loads to 2.5 lb', () => expect(deloadLoad(135, 0.5)).toBe(67.5))
})

describe('block goal shifts the RIR schedule', () => {
  const goalSchedule = (weeks: ProgramDurationWeeks, intent: BlockIntent | null) => Array.from({ length: totalWeeks(weeks) }, (_, index) => { const target = getWeekTarget(weeks, index + 1, intent); return target.kind === 'deload' ? 'deload' : target.targetRir })
  const standard = { 4: [3, 2, 1, 0, 'deload'], 6: [3, 2, 2, 1, 1, 0, 'deload'], 8: [3, 3, 2, 2, 1, 1, 0, 0, 'deload'] }
  const push = { 4: [2, 1, 0, 0, 'deload'], 6: [2, 1, 1, 0, 0, 0, 'deload'], 8: [2, 2, 1, 1, 0, 0, 0, 0, 'deload'] }
  const comeback = { 4: [5, 3, 1, 0, 'deload'], 6: [5, 3, 2, 1, 1, 0, 'deload'], 8: [5, 4, 2, 2, 1, 1, 0, 0, 'deload'] }
  const lengths: ProgramDurationWeeks[] = [4, 6, 8]

  it.each(lengths)('null and consistent leave the %i-week schedule alone', (weeks) => {
    expect(goalSchedule(weeks, null)).toEqual(standard[weeks])
    expect(goalSchedule(weeks, 'consistent')).toEqual(standard[weeks])
    expect(schedule(weeks)).toEqual(standard[weeks])
  })
  it.each(lengths)('push is one rep closer to failure every work week, floored at 0 (%i weeks)', (weeks) => expect(goalSchedule(weeks, 'push')).toEqual(push[weeks]))
  it.each(lengths)('comeback is easier in weeks 1 and 2 only (%i weeks)', (weeks) => expect(goalSchedule(weeks, 'comeback')).toEqual(comeback[weeks]))
  it('the deload week is the same for every goal and length', () => {
    for (const weeks of lengths) for (const intent of [null, 'consistent', 'push', 'comeback'] as const) expect(getWeekTarget(weeks, totalWeeks(weeks), intent)).toEqual({ kind: 'deload', loadMultiplier: 0.5, targetRir: 3 })
  })
  it('intentRirShift caps comeback at 5 and floors push at 0', () => {
    expect(intentRirShift(4, 1, 'comeback')).toBe(5)
    expect(intentRirShift(5, 2, 'comeback')).toBe(5)
    expect(intentRirShift(3, 3, 'comeback')).toBe(3)
    expect(intentRirShift(0, 3, 'push')).toBe(0)
    expect(intentRirShift(3, 1, 'push')).toBe(2)
    expect(intentRirShift(3, 1, null)).toBe(3)
  })
})
