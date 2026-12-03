import { roundWeight } from './weights'
import { listWorkouts, type Block, type BlockIntent, type ExercisePrescription, type ScheduledWorkout } from './program'
import { feedbackFor, missedReps, nextSetTarget, usesFeedback, type SessionFeedback } from './autoregulation'
import { deloadLoad, linearIncrement } from './progression'
import { carryOverFor } from './transition'
import { fitTarget, fullInventory, type EquipmentInventory } from './equipment'
import type { CompletedSetRecord, SetEntry } from './storage'

/** The most recent earlier sessions that included this exercise, newest first, each with its sets in order. */
function recentSessions(history: CompletedSetRecord[], exerciseId: string, excludeSessionId: string, count: number): CompletedSetRecord[][] {
  // Deload sessions are skipped: they are half-weight by design and must never become the starting point for later weeks or blocks.
  const bySession = new Map<string, CompletedSetRecord[]>()
  for (const set of history) {
    if (set.exerciseId !== exerciseId || set.sessionId === excludeSessionId || set.deload) continue
    bySession.set(set.sessionId, [...(bySession.get(set.sessionId) ?? []), set])
  }
  const finishedAt = (sets: CompletedSetRecord[]) => sets.reduce((latest, set) => (set.completedAt > latest ? set.completedAt : latest), '')
  return [...bySession.values()].sort((a, b) => finishedAt(b).localeCompare(finishedAt(a))).slice(0, count).map((sets) => sets.sort((a, b) => a.setIndex - b.setIndex))
}

/** Sets from the most recent earlier session that included this exercise. */
export const lastSessionSets = (history: CompletedSetRecord[], exerciseId: string, excludeSessionId: string): CompletedSetRecord[] => recentSessions(history, exerciseId, excludeSessionId, 1)[0] ?? []

/** Sets from the session before the most recent one; used to spot a stall. */
export const previousSessionSets = (history: CompletedSetRecord[], exerciseId: string, excludeSessionId: string): CompletedSetRecord[] => recentSessions(history, exerciseId, excludeSessionId, 2)[1] ?? []

/** Linear progression: repeat the working weight until every prescribed set hits the target reps, then add the increment. */
export function linearNext(exercise: ExercisePrescription, last: CompletedSetRecord[]): { weight: number; reps: number; added: boolean } {
  const weight = Math.max(...last.map((set) => set.weight))
  const target = exercise.repRange.max
  const added = last.length >= exercise.sets && last.every((set) => set.reps >= target)
  return { weight: roundWeight(added ? weight + linearIncrement(exercise.id) : weight), reps: target, added }
}

/** Feedback the engine uses to tune a session: what was answered after earlier sessions, and which block it belongs to. */
export interface TuneContext { feedback: SessionFeedback[]; blockId: string | null; /** The goal that shapes this block's training (see trainingIntent). */ intent?: BlockIntent | null }

/** A fresh set. The rep target is remembered so a set that falls short can be recognised later. */
const entryFor = (weight: number | string, reps: number, targetRir: string): SetEntry => ({ weight: String(weight), reps: String(reps), rir: targetRir, complete: false, targetReps: reps })

/** Builds the session's rows from a workout whose sets are already tuned (see tuneWorkoutSets). Each target is fitted to the equipment owned (see fitTarget). */
export function buildInitialSets(workout: ScheduledWorkout, history: CompletedSetRecord[], sessionId: string, tune?: TuneContext, inventory: EquipmentInventory = fullInventory): Record<string, SetEntry[]> {
  const targetRir = String(workout.target.targetRir)
  const tuning = tune && usesFeedback(workout) ? tune : undefined
  return Object.fromEntries(workout.exercises.map((exercise) => {
    const last = lastSessionSets(history, exercise.id, sessionId)
    const previous = previousSessionSets(history, exercise.id, sessionId)
    const fb = tuning && last.length ? feedbackFor(tuning.feedback, last[0].sessionId, exercise.category) : undefined
    const carry = tuning ? carryOverFor({ exercise, last, blockId: tuning.blockId, feedback: tuning.feedback, comeback: tuning.intent === 'comeback' }) : null
    const entries = Array.from({ length: exercise.sets }, (_, index): SetEntry => {
      const base = last[index] ?? last[last.length - 1]
      if (!base) return entryFor('', exercise.repRange.min, targetRir)
      const top = Math.max(...last.map((set) => set.weight))
      const fitted = (target: { weight: number; reps: number }, from: { weight: number; reps: number }): SetEntry => {
        const fit = fitTarget({ exercise, target, from, inventory })
        return entryFor(fit.weight, fit.reps, targetRir)
      }
      if (workout.target.kind === 'deload') return fitted({ weight: deloadLoad(top, workout.target.loadMultiplier), reps: base.reps }, { weight: top, reps: base.reps })
      if (workout.progression === 'linear') {
        const next = linearNext(exercise, last)
        return fitted(next, { weight: top, reps: base.reps })
      }
      if (carry) return fitted(carry, { weight: carry.fromWeight, reps: carry.fromReps })
      const next = nextSetTarget({ exercise, last, previous, index, fb, all: tuning?.feedback ?? [] })
      return fitted(next, { weight: base.weight, reps: base.reps })
    })
    return [exercise.id, entries]
  }))
}

/** Last session's sets, flagging any that fell short of the rep target. */
export function describeLastSession(sets: CompletedSetRecord[]): string {
  return sets.map((set) => (missedReps(set) > 0 ? `${set.weight}×${set.reps} (target ${set.targetReps})` : `${set.weight}×${set.reps}`)).join(' · ')
}

/**
 * True when this exercise was scheduled in a workout the user finished, after the last session that logged it (so it was
 * skipped or left unlogged). Sessions from an earlier block do not count.
 */
export function skippedSinceLast(block: Block, exerciseId: string, last: CompletedSetRecord[], currentWorkoutId: string): boolean {
  if (!last.length || (block.startedAt && last[0].completedAt < block.startedAt)) return false
  const order = listWorkouts(block)
  const from = order.findIndex((workout) => workout.id === last[0].workoutId)
  const to = order.findIndex((workout) => workout.id === currentWorkoutId)
  if (from < 0 || to <= from) return false
  return order.slice(from + 1, to).some((workout) => block.completedIds.includes(workout.id) && block.templates[workout.templateIndex].exercises.some((entry) => entry.exerciseId === exerciseId))
}

export function suggestionText(exercise: ExercisePrescription, workout: ScheduledWorkout, last: CompletedSetRecord[], tune?: TuneContext, previous: CompletedSetRecord[] = [], skippedLast = false, inventory: EquipmentInventory = fullInventory): string {
  const text = baseSuggestion(exercise, workout, last, tune, previous, inventory)
  return skippedLast && last.length ? `${text} You skipped this last time, so the target repeats.` : text
}

function baseSuggestion(exercise: ExercisePrescription, workout: ScheduledWorkout, last: CompletedSetRecord[], tune: TuneContext | undefined, previous: CompletedSetRecord[], inventory: EquipmentInventory): string {
  const base = last[last.length - 1]
  if (!base) return workout.progression === 'linear' ? 'First time: start light and add weight each session.' : `First time: pick a weight and reps that leave about ${workout.target.targetRir} in reserve.`
  const fitted = (target: { weight: number; reps: number }, from: { weight: number; reps: number }) => fitTarget({ exercise, target, from, inventory })
  const withNote = (text: string, note: string | null) => (note ? `${text} ${note}` : text)
  if (workout.target.kind === 'deload') {
    const top = Math.max(...last.map((set) => set.weight))
    const fit = fitted({ weight: deloadLoad(top, workout.target.loadMultiplier), reps: base.reps }, { weight: top, reps: base.reps })
    return withNote(`Deload: ${fit.weight} lb for ${fit.reps} reps (half your last load).`, fit.note)
  }
  if (workout.progression === 'linear') {
    const next = linearNext(exercise, last)
    const fit = fitted(next, { weight: Math.max(...last.map((set) => set.weight)), reps: base.reps })
    return withNote(next.added ? `Hit every rep last time. Add weight: ${fit.weight} lb × ${fit.reps}.` : `Missed reps last time. Repeat ${fit.weight} lb × ${fit.reps}.`, fit.note)
  }
  const carry = tune && usesFeedback(workout) ? carryOverFor({ exercise, last, blockId: tune.blockId, feedback: tune.feedback, comeback: tune.intent === 'comeback' }) : null
  if (carry) {
    const fit = fitted(carry, { weight: carry.fromWeight, reps: carry.fromReps })
    return withNote(`Aim for ${fit.weight} lb × ${fit.reps}. New block: based on ${carry.fromWeight} lb × ${carry.fromReps} at 0 RIR last block (estimated max ${Math.round(carry.oneRepMax)} lb)${carry.easy ? ', plus a step because it felt easy' : ''}${carry.easedIn ? ', eased in for your comeback' : ''}.`, fit.note)
  }
  const fb = tune && usesFeedback(workout) ? feedbackFor(tune.feedback, base.sessionId, exercise.category) : undefined
  const next = nextSetTarget({ exercise, last, previous, index: last.length - 1, fb, all: tune?.feedback ?? [] })
  const fit = fitted(next, { weight: base.weight, reps: base.reps })
  return withNote(`Aim for ${fit.weight} lb × ${fit.reps}. ${next.note}`, fit.note)
}

/**
 * Applies an edit to one set. Changing set 1's weight carries it down to the later sets that are
 * not yet complete and still had the same weight (blank on a first session), so a weight you set
 * on purpose for a later set is never overwritten.
 */
export function applyEntryPatch(entries: SetEntry[], index: number, patch: Partial<SetEntry>): SetEntry[] {
  const previousWeight = entries[index]?.weight
  return entries.map((entry, position) => {
    if (position === index) return { ...entry, ...patch }
    const follows = index === 0 && patch.weight !== undefined && position > 0 && !entry.complete && entry.weight === previousWeight
    return follows ? { ...entry, weight: patch.weight as string } : entry
  })
}

export const maxSetsPerExercise = 10

/** Adds one more set, starting from the previous set's weight, reps and RIR. */
export function addSetEntry(entries: SetEntry[]): SetEntry[] {
  if (entries.length >= maxSetsPerExercise) return entries
  const last = entries[entries.length - 1]
  return [...entries, { weight: last?.weight ?? '', reps: last?.reps ?? '8', rir: last?.rir ?? '2', complete: false, targetReps: last?.targetReps }]
}

/**
 * Removes the last set. Only the last set can go, and only before it is checked off: earlier set
 * numbers (and the sets already saved under them) never shift. Undo a finished set first to remove it.
 */
export function removeLastSetEntry(entries: SetEntry[]): SetEntry[] {
  if (entries.length <= 1 || entries[entries.length - 1].complete) return entries
  return entries.slice(0, -1)
}

export type ParsedEntry = { weight: number; reps: number; rir: number } | { error: string }

export function parseEntry(entry: SetEntry): ParsedEntry {
  if (entry.weight.trim() === '') return { error: 'Enter a weight first (0 for bodyweight).' }
  const weight = Number(entry.weight)
  const reps = Number(entry.reps)
  const rir = Number(entry.rir)
  if (!Number.isFinite(weight) || weight < 0) return { error: 'Weight must be 0 or more.' }
  if (!Number.isInteger(reps) || reps <= 0) return { error: 'Reps must be a whole number above 0.' }
  if (!Number.isFinite(rir) || rir < 0 || rir > 10) return { error: 'RIR must be between 0 and 10.' }
  return { weight, reps, rir }
}