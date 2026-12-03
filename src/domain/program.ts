import { getWeekTarget, lengthOf, totalWeeks, type Progression, type ProgramDurationWeeks, type ProgramParts, type RepRange, type WeekTarget } from './progression'

export type { Progression, ProgramDurationWeeks }
export type TrainingDaysPerWeek = 2 | 3 | 4
export type MuscleGroup = 'Chest' | 'Back' | 'Shoulders' | 'Triceps' | 'Biceps' | 'Forearms' | 'Quads' | 'Hamstrings' | 'Glutes' | 'Calves' | 'Core'
/** `compound` marks a large compound lift (rep max 12); everything else has a rep max of 15. */
/** `barbell` marks a lift loaded with plates on a barbell (the session view shows a plate guide for it). */
export interface ExerciseCatalogItem { id: string; name: string; category: MuscleGroup; compound?: boolean; barbell?: boolean }
export interface ExercisePrescription { id: string; name: string; category: MuscleGroup; sets: number; repRange: RepRange; barbell?: boolean; compound?: boolean }

/**
 * One exercise on a training day. `exerciseId` is null for a slot that came from a Workout Set and
 * still needs an exercise for its muscle group (`category`). `reps` fixes the rep target (e.g. 5x5).
 */
export interface PlanExercise { exerciseId: string | null; category?: MuscleGroup; sets: number; reps?: number }
/** A training day. The user names it and picks its exercises. */
export interface DayTemplate { title: string; exercises: PlanExercise[] }
/** What the user wants out of a block. Optional: it names the block and changes nothing about the plan. */
export type BlockIntent = 'consistent' | 'push' | 'comeback'
export const blockIntents: BlockIntent[] = ['consistent', 'push', 'comeback']
export const intentLabels: Record<BlockIntent, string> = { consistent: 'Stay Consistent', push: 'Push Further', comeback: 'Comeback' }
export const isBlockIntent = (value: unknown): value is BlockIntent => blockIntents.includes(value as BlockIntent)

export interface Block {
  /** The goal chosen in setup, if any. Blocks saved before goals existed have none. */
  intent?: BlockIntent | null
  trainingDays: TrainingDaysPerWeek
  /** Training weeks; a deload week is added after them. */
  durationWeeks: ProgramDurationWeeks
  /** 2 chains two blocks of `durationWeeks` back to back (12 weeks = 2 × 6); each part ends with its own deload. Missing means 1. */
  parts?: ProgramParts
  /** Which part is under way. Missing means 1. */
  part?: ProgramParts
  templates: DayTemplate[]
  progression: Progression
  /** When true the templates (e.g. workouts A and B) alternate across the week's training days and carry over between weeks. */
  rotation: boolean
  /** Sets carried over from the previous block, keyed "templateIndex|group" (see offsetKey): last block's lever for the same first exercise minus one. */
  startOffsets?: Record<string, number>
  /** The Workout Set this plan started from, if any. */
  workoutSetId: string | null
  /** Once locked, exercises cannot change until the block is complete. */
  locked: boolean
  startedAt: string | null
  completedIds: string[]
  skippedIds: string[]
}
export interface WorkoutRef { id: string; weekNumber: number; dayIndex: number; templateIndex: number; title: string; target: WeekTarget; progression: Progression }
export interface ScheduledWorkout extends WorkoutRef { exercises: ExercisePrescription[] }

export const dayOptions: TrainingDaysPerWeek[] = [2, 3, 4]
export const muscleGroups: MuscleGroup[] = ['Chest', 'Back', 'Shoulders', 'Triceps', 'Biceps', 'Forearms', 'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Core']
export const defaultSetCount = 3
export const setCountOptions = [1, 2, 3, 4, 5]
export const maxExercisesPerDay = 12

const names: Record<MuscleGroup, string[]> = {
  Chest: ['Barbell Bench Press', 'Barbell Incline Bench Press', 'Dumbbell Incline Bench Press', 'Machine Incline Press', 'Machine Chest Press', 'Machine Fly', 'Dumbbell Fly'],
  Back: ['Pull-ups', 'Assisted Pull-ups', 'Pull-down', 'Row Machine', 'TBar Row', 'Barbell Row', 'Barbell Deadlift'],
  Shoulders: ['Barbell Overhead Press', 'Dumbbell Shoulder Press', 'Lateral Raise', 'Rear Delt Fly', 'Face Pull'],
  Triceps: ['Dumbbell Tricep Extension', 'Cable Pushdown', 'Cable Single Arm Pushdown', 'Cable Rope Pushdown', 'Cable Overhead Extension'],
  Biceps: ['Incline Dumbbell Curls', 'Cable Curls', 'Barbell Curls'],
  Forearms: ['Barbell Wrist Curl', 'Reverse Wrist Curl', 'Reverse Barbell Curl', 'Cable Wrist Curl', 'Farmers Carry'],
  Quads: ['Leg Extension', 'Barbell Squat', 'Leg Press Machine', 'Hack Squat'],
  Hamstrings: ['Good Mornings', 'Dumbbell RDL', 'Seated Leg Curl', 'Lying Leg Curl'],
  Glutes: ['Barbell Hip Thrust', 'Machine Hip Thrust', 'Machine Glute Kickback', 'Cable Pull-Through', 'Dumbbell Walking Lunge'],
  Calves: ['Standing Calf Raise', 'Seated Calf Raise', 'Leg Press Calf Raise', 'Smith Machine Calf Raise', 'Donkey Calf Raise'],
  Core: ['Cable Crunch', 'Hanging Leg Raise', 'Ab Wheel Rollout', 'Decline Sit-up', 'Machine Crunch'],
}
/** The bottom of the rep range for each muscle group. The top depends on the exercise (see repMaxFor). */
const repFloors: Record<MuscleGroup, number> = {
  Chest: 6, Back: 6, Shoulders: 6, Triceps: 10, Biceps: 10, Forearms: 10, Quads: 6, Hamstrings: 8, Glutes: 8, Calves: 10, Core: 10,
}

/** Rep max: large compound lifts stop at 12 reps, everything else (isolation, machines, cables) at 15. */
export const compoundRepMax = 12
export const standardRepMax = 15
export const repMaxFor = (item: Pick<ExerciseCatalogItem, 'compound'>): number => (item.compound ? compoundRepMax : standardRepMax)
/** Exercises with a rep max of 15 never start below 8 reps; a muscle group whose floor is already higher keeps it. */
export const standardRepMin = 8
export const repRangeFor = (item: Pick<ExerciseCatalogItem, 'category' | 'compound'>): RepRange => ({ min: item.compound ? repFloors[item.category] : Math.max(repFloors[item.category], standardRepMin), max: repMaxFor(item) })

/** Large compound lifts (rep max 12): free-weight and bodyweight lifts, plus the big machine versions. Isolation work, cables and other machines are not on this list. */
const compoundNames = new Set([
  'Barbell Bench Press', 'Barbell Incline Bench Press', 'Dumbbell Incline Bench Press',
  'Pull-ups', 'Assisted Pull-ups', 'TBar Row', 'Barbell Row',
  'Barbell Overhead Press', 'Dumbbell Shoulder Press',
  'Barbell Squat', 'Hack Squat', 'Leg Press Machine', 'Barbell Deadlift', 'Good Mornings', 'Dumbbell RDL',
  'Barbell Hip Thrust', 'Machine Hip Thrust', 'Dumbbell Walking Lunge',
])

export const slugify = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
/** Ids of exercises that were renamed, so saved plans and history keep matching (Quad Extension is now Leg Extension; the two triceps "Pulldown" typos are now Pushdowns). */
const legacyIds: Record<string, string> = { 'Leg Extension': 'quad-extension', 'Cable Rope Pushdown': 'cable-pulldown', 'Cable Single Arm Pushdown': 'cable-single-arm-pulldown' }
export const baseExercises: ExerciseCatalogItem[] = muscleGroups.flatMap((category) => names[category].map((name): ExerciseCatalogItem => ({ id: legacyIds[name] ?? slugify(name), name, category, ...(compoundNames.has(name) ? { compound: true } : {}), ...(name.startsWith('Barbell ') ? { barbell: true } : {}) })))

export function mergeCatalog(custom: ExerciseCatalogItem[]): ExerciseCatalogItem[] {
  const seen = new Set(baseExercises.map((item) => item.id))
  return [...baseExercises, ...custom.filter((item) => !seen.has(item.id))]
}

/** The name to show for a logged set: the catalog's current name for its id, or the name stored with the set when the id is gone (a deleted custom exercise). Never matches by name. */
export const displayName = (catalog: ExerciseCatalogItem[], exerciseId: string, storedName: string): string => catalog.find((item) => item.id === exerciseId)?.name ?? storedName

/** An empty block: the user decides what to train on each day (or applies a Workout Set). */
export function createBlock(trainingDays: TrainingDaysPerWeek, durationWeeks: ProgramDurationWeeks, parts: ProgramParts = 1, intent: BlockIntent | null = null): Block {
  return {
    trainingDays, durationWeeks, intent, ...(parts === 2 ? { parts, part: 1 as ProgramParts } : {}), progression: 'rir', rotation: false, workoutSetId: null, locked: false, startedAt: null, completedIds: [], skippedIds: [],
    templates: Array.from({ length: trainingDays }, (_, index) => ({ title: `Day ${index + 1}`, exercises: [] })),
  }
}

/**
 * A block's name in two parts: the outcome the user chose ("Push Further", or null) and the shape of the plan
 * ("3-day · 6-week block"; a 12-week chain reads as a program).
 */
export function blockName(block: Pick<Block, 'trainingDays' | 'durationWeeks' | 'parts' | 'intent'>): { outcome: string | null; spec: string } {
  const weeks = lengthOf(block)
  return { outcome: block.intent ? intentLabels[block.intent] : null, spec: `${block.trainingDays}-day · ${weeks}-week ${weeks === 12 ? 'program' : 'block'}` }
}

/** "Push Further — 3-day · 6-week block", or just the spec when no goal was chosen. */
export function blockTitle(block: Parameters<typeof blockName>[0]): string {
  const { outcome, spec } = blockName(block)
  return outcome ? `${outcome} — ${spec}` : spec
}

function editDay(block: Block, dayIndex: number, edit: (day: DayTemplate) => DayTemplate): Block {
  return { ...block, templates: block.templates.map((day, index) => (index === dayIndex ? edit(day) : day)) }
}

export const renameDay = (block: Block, dayIndex: number, title: string): Block => editDay(block, dayIndex, (day) => ({ ...day, title }))

export function addExerciseToDay(block: Block, dayIndex: number, exerciseId: string): Block {
  return editDay(block, dayIndex, (day) => day.exercises.length >= maxExercisesPerDay || day.exercises.some((entry) => entry.exerciseId === exerciseId) ? day : { ...day, exercises: [...day.exercises, { exerciseId, sets: defaultSetCount }] })
}

/** Chooses (or changes) the exercise in a slot, unless the day already uses it. */
export function setSlotExercise(block: Block, dayIndex: number, position: number, exerciseId: string | null): Block {
  return editDay(block, dayIndex, (day) => exerciseId && day.exercises.some((entry, index) => index !== position && entry.exerciseId === exerciseId) ? day : { ...day, exercises: day.exercises.map((entry, index) => (index === position ? { ...entry, exerciseId } : entry)) })
}

export const removeExerciseFromDay = (block: Block, dayIndex: number, position: number): Block =>
  editDay(block, dayIndex, (day) => ({ ...day, exercises: day.exercises.filter((_, index) => index !== position) }))

export function moveExercise(block: Block, dayIndex: number, position: number, delta: -1 | 1): Block {
  return editDay(block, dayIndex, (day) => {
    const target = position + delta
    if (target < 0 || target >= day.exercises.length) return day
    const exercises = [...day.exercises]
    ;[exercises[position], exercises[target]] = [exercises[target], exercises[position]]
    return { ...day, exercises }
  })
}

export const setExerciseSets = (block: Block, dayIndex: number, position: number, sets: number): Block =>
  editDay(block, dayIndex, (day) => ({ ...day, exercises: day.exercises.map((entry, index) => (index === position ? { ...entry, sets } : entry)) }))

export const workoutIdFor = (weekNumber: number, dayIndex: number) => `w${weekNumber}-d${dayIndex + 1}`

/**
 * The goal that shapes this block's training. Comeback only eases in the first part of a 12-week program: by part 2
 * the lifter has been back for a whole part. Push applies to every part.
 */
export const trainingIntent = (block: Pick<Block, 'intent' | 'part'>): BlockIntent | null => (block.intent === 'comeback' && (block.part ?? 1) === 2 ? null : block.intent ?? null)

export function listWorkouts(block: Block): WorkoutRef[] {
  const workouts: WorkoutRef[] = []
  const intent = trainingIntent(block)
  for (let week = 1; week <= totalWeeks(block.durationWeeks); week += 1) {
    const target = getWeekTarget(block.durationWeeks, week, intent)
    // Linear blocks have no RIR schedule; work weeks just carry a neutral logging default.
    const weekTarget: WeekTarget = block.progression === 'linear' && target.kind === 'work' ? { kind: 'work', targetRir: 2 } : target
    for (let dayIndex = 0; dayIndex < block.trainingDays; dayIndex += 1) {
      const templateIndex = (block.rotation ? (week - 1) * block.trainingDays + dayIndex : dayIndex) % block.templates.length
      workouts.push({ id: workoutIdFor(week, dayIndex), weekNumber: week, dayIndex, templateIndex, title: block.templates[templateIndex].title.trim() || `Day ${templateIndex + 1}`, target: weekTarget, progression: block.progression })
    }
  }
  return workouts
}

export function findWorkout(block: Block, id: string): WorkoutRef | undefined {
  return listWorkouts(block).find((workout) => workout.id === id)
}

/** The next workout in order that has been neither completed nor skipped. */
export function nextWorkout(block: Block): WorkoutRef | null {
  return listWorkouts(block).find((workout) => !block.completedIds.includes(workout.id) && !block.skippedIds.includes(workout.id)) ?? null
}

/** Returns a human-readable problem with the plan, or null when every day has valid, distinct exercises. */
export function planProblem(block: Block, catalog: ExerciseCatalogItem[]): string | null {
  for (const [index, day] of block.templates.entries()) {
    const name = day.title.trim() || `Day ${index + 1}`
    if (!day.exercises.length) return `Add at least one exercise to ${name}.`
    if (day.exercises.some((entry) => !entry.exerciseId)) return `Choose an exercise for every slot on ${name}.`
    if (day.exercises.some((entry) => !catalog.some((item) => item.id === entry.exerciseId))) return `${name} has an exercise that no longer exists.`
    if (new Set(day.exercises.map((entry) => entry.exerciseId)).size !== day.exercises.length) return `${name} uses the same exercise twice.`
  }
  return null
}

export function resolveWorkout(block: Block, ref: WorkoutRef, catalog: ExerciseCatalogItem[]): ScheduledWorkout {
  const exercises = block.templates[ref.templateIndex].exercises.flatMap((entry) => {
    const item = catalog.find((candidate) => candidate.id === entry.exerciseId)
    if (!item) return []
    return [{ ...item, sets: entry.sets, repRange: entry.reps ? { min: entry.reps, max: entry.reps } : repRangeFor(item) }]
  })
  return { ...ref, exercises }
}

/** Key of one workout template's set lever for a muscle group, as used in Block.startOffsets ("0|Chest"). */
export const offsetKey = (templateIndex: number, group: MuscleGroup): string => `${templateIndex}|${group}`

/** The first planned exercise of a muscle group in a workout: the only one its soreness lever moves. */
export const firstExerciseOf = (workout: Pick<ScheduledWorkout, 'exercises'>, group: MuscleGroup): ExercisePrescription | undefined => workout.exercises.find((exercise) => exercise.category === group)

/** The workout that checks a muscle group in a week: the first one in schedule order that trains it. Skipping it does not move the check. */
export function anchorWorkout(block: Block, catalog: ExerciseCatalogItem[], weekNumber: number, group: MuscleGroup): ScheduledWorkout | undefined {
  for (const ref of listWorkouts(block)) {
    if (ref.weekNumber !== weekNumber) continue
    const workout = resolveWorkout(block, ref, catalog)
    if (firstExerciseOf(workout, group)) return workout
  }
  return undefined
}

/** Every (template, group, first exercise) that is the weekly check in at least one week of the block. */
export function anchorSlots(block: Block, catalog: ExerciseCatalogItem[]): { templateIndex: number; group: MuscleGroup; exerciseId: string }[] {
  const slots = new Map<string, { templateIndex: number; group: MuscleGroup; exerciseId: string }>()
  for (let week = 1; week <= totalWeeks(block.durationWeeks); week += 1) {
    for (const group of muscleGroups) {
      const workout = anchorWorkout(block, catalog, week, group)
      const first = workout && firstExerciseOf(workout, group)
      if (workout && first) slots.set(offsetKey(workout.templateIndex, group), { templateIndex: workout.templateIndex, group, exerciseId: first.id })
    }
  }
  return [...slots.values()]
}
