import { describe, expect, it, vi } from 'vitest'
import { guideFor } from './exerciseGuide'
import { addExerciseToDay, baseExercises, createBlock } from './program'
import { applyProgramSnapshot, decideSync, hasProgramContent, parseProgramSnapshot, runProgramSync, type ProgramSnapshot } from './programSync'
import { emptyState, type SavedWorkoutState } from './storage'

const T1 = '2026-10-05T10:00:00.000Z'
const T2 = '2026-10-05T11:00:00.000Z'

const block = { ...addExerciseToDay(createBlock(2, 4), 0, 'barbell-bench-press'), completedIds: ['w1-d1'] }
const snapshot = (updatedAt: string, overrides: Partial<ProgramSnapshot> = {}): ProgramSnapshot => ({ block, customExercises: [{ id: 'custom-dips', name: 'Dips', category: 'Chest' }], hiddenExerciseIds: ['pull-ups'], feedback: [], updatedAt, blockClearedAt: null, ...overrides })
const local = (overrides: Partial<SavedWorkoutState> = {}): SavedWorkoutState => ({ ...emptyState(), block, programUpdatedAt: T1, ...overrides })

/** A tiny stand-in for the Supabase client: one stored row, plus spies for what was written. */
function fakeClient(row: unknown | null, options: { pullError?: string; pushError?: string } = {}) {
  const upsert = vi.fn().mockResolvedValue({ error: options.pushError ? { message: options.pushError } : null })
  const maybeSingle = vi.fn().mockResolvedValue(options.pullError ? { data: null, error: { message: options.pullError } } : { data: row === null ? null : { payload: row }, error: null })
  const client = { from: vi.fn(() => ({ select: vi.fn(() => ({ eq: vi.fn(() => ({ maybeSingle })) })), upsert })) }
  return { client: client as never, upsert }
}
const stored = (s: ProgramSnapshot) => ({ version: 1, ...s })

describe('deciding which copy wins', () => {
  it('uploads when the cloud has nothing and this device has a program', () => {
    expect(decideSync(T1, true, null)).toBe('push')
    expect(decideSync(null, true, null)).toBe('push')
    expect(decideSync(null, false, null)).toBe('none')
  })
  it('a device that never synced defers to the cloud copy', () => expect(decideSync(null, true, snapshot(T1))).toBe('adopt'))
  it('an empty program never replaces a real one, however new it looks', () => {
    const empty = { block: null, customExercises: [], hiddenExerciseIds: [] }
    expect(decideSync(T2, false, snapshot(T1))).toBe('adopt')
    expect(decideSync(T1, true, snapshot(T2, empty))).toBe('push')
    expect(decideSync(T2, false, snapshot(T1, empty))).toBe('push')
  })
  it('a blank plan with no exercises chosen counts as empty', () => {
    const blank = createBlock(3, 4)
    expect(hasProgramContent({ block: blank, customExercises: [], hiddenExerciseIds: [] })).toBe(false)
    expect(hasProgramContent({ block: { ...blank, locked: true }, customExercises: [], hiddenExerciseIds: [] })).toBe(true)
    expect(hasProgramContent({ block, customExercises: [], hiddenExerciseIds: [] })).toBe(true)
    expect(hasProgramContent({ block: null, customExercises: [], hiddenExerciseIds: ['pull-ups'] })).toBe(true)
  })
  it('newest timestamp wins, equal means nothing to do', () => {
    expect(decideSync(T1, true, snapshot(T2))).toBe('adopt')
    expect(decideSync(T2, true, snapshot(T1))).toBe('push')
    expect(decideSync(T1, true, snapshot(T1))).toBe('none')
  })
})

describe('reading what the cloud sends back', () => {
  it('accepts a valid snapshot, including a null block', () => {
    expect(parseProgramSnapshot(stored(snapshot(T1)))).toEqual(snapshot(T1))
    expect(parseProgramSnapshot(stored(snapshot(T1, { block: null })))?.block).toBeNull()
  })
  it('keeps the workout and exercise a feedback entry came from', () => {
    const feedback = [{ sessionId: 's1', blockId: T1, group: 'Chest' as const, soreness: 'early' as const, workoutId: 'w1-d1', templateIndex: 1, exerciseId: 'barbell-bench-press', at: T2 }]
    expect(parseProgramSnapshot(stored(snapshot(T1, { feedback })))?.feedback).toEqual(feedback)
    const legacy = [{ sessionId: 's0', blockId: T1, group: 'Chest' as const, soreness: 'sore' as const, at: T1 }]
    expect(parseProgramSnapshot(stored(snapshot(T1, { feedback: legacy })))?.feedback).toEqual(legacy)
    expect(parseProgramSnapshot(stored(snapshot(T1, { feedback: [{ ...feedback[0], workoutId: '' }] })))).toBeNull()
    expect(parseProgramSnapshot(stored(snapshot(T1, { feedback: [{ ...feedback[0], exerciseId: 'x'.repeat(101) }] })))).toBeNull()
    for (const templateIndex of [-1, 1.5, 101, '1']) expect(parseProgramSnapshot(stored(snapshot(T1, { feedback: [{ ...feedback[0], templateIndex: templateIndex as number }] })))).toBeNull()
  })
  it('a synced program saved with the old Pulldown ids still resolves to the renamed Pushdowns, cues intact', () => {
    const old = ['cable-pulldown', 'cable-single-arm-pulldown'].reduce((b, id) => addExerciseToDay(b, 0, id), createBlock(2, 4))
    const loaded = parseProgramSnapshot(stored(snapshot(T1, { block: old })))
    const ids = loaded?.block?.templates[0].exercises.map((e) => e.exerciseId) ?? []
    expect(ids).toEqual(['cable-pulldown', 'cable-single-arm-pulldown'])
    expect(ids.map((id) => baseExercises.find((item) => item.id === id)?.name)).toEqual(['Cable Rope Pushdown', 'Cable Single Arm Pushdown'])
    expect(guideFor('cable-pulldown')?.cues).toEqual(guideFor('cable-pushdown')?.cues)
    expect(guideFor('cable-single-arm-pulldown')?.cues[0]).toMatch(/elbow/)
  })
  it('rejects malformed or tampered data instead of loading it', () => {
    expect(parseProgramSnapshot({ version: 1 })).toBeNull()
    expect(parseProgramSnapshot('nope')).toBeNull()
    expect(parseProgramSnapshot({ ...stored(snapshot(T1)), version: 2 })).toBeNull()
    expect(parseProgramSnapshot({ ...stored(snapshot(T1)), updatedAt: 'yesterday' })).toBeNull()
    expect(parseProgramSnapshot(stored(snapshot(T1, { customExercises: [{ id: 'x', name: 'X', category: 'Wings' as never }] })))).toBeNull()
    expect(parseProgramSnapshot(stored(snapshot(T1, { block: { ...block, trainingDays: 9 as never } })))).toBeNull()
    expect(parseProgramSnapshot(stored(snapshot(T1, { block: { ...block, templates: [] } })))).toBeNull()
  })
})

describe('running a sync', () => {
  it('uploads this device\'s program when it is newer', async () => {
    const { client, upsert } = fakeClient(stored(snapshot(T1)))
    const outcome = await runProgramSync(client, 'user-1', local({ programUpdatedAt: T2 }), T2)
    expect(outcome).toEqual({ kind: 'pushed', updatedAt: T2 })
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'user-1', updated_at: T2, schema_version: 1 }), { onConflict: 'user_id' })
  })

  it('stamps a never-synced device with the current time when it first uploads', async () => {
    const { client, upsert } = fakeClient(null)
    const outcome = await runProgramSync(client, 'user-1', local({ programUpdatedAt: null }), T2)
    expect(outcome).toEqual({ kind: 'pushed', updatedAt: T2 })
    expect(upsert.mock.calls[0][0].payload).toMatchObject({ version: 1, updatedAt: T2 })
  })

  it('does nothing for an empty device with an empty cloud', async () => {
    const { client, upsert } = fakeClient(null)
    expect(await runProgramSync(client, 'user-1', emptyState(), T2)).toEqual({ kind: 'none' })
    expect(upsert).not.toHaveBeenCalled()
  })

  it('downloads a newer cloud program onto a new device', async () => {
    const { client, upsert } = fakeClient(stored(snapshot(T2)))
    const outcome = await runProgramSync(client, 'user-1', emptyState(), T2)
    expect(outcome).toEqual({ kind: 'adopted', snapshot: snapshot(T2) })
    expect(upsert).not.toHaveBeenCalled()
    const applied = applyProgramSnapshot(emptyState(), snapshot(T2))
    expect(applied).toMatchObject({ block, hiddenExerciseIds: ['pull-ups'], programUpdatedAt: T2, customExercises: [{ id: 'custom-dips' }] })
    expect(applied.history).toEqual([])
  })

  it('a fresh device that stamped itself newer cannot wipe the cloud program', async () => {
    const { client, upsert } = fakeClient(stored(snapshot(T1)))
    const blankNewer = local({ block: createBlock(3, 4), programUpdatedAt: T2 })
    expect(await runProgramSync(client, 'user-1', blankNewer, T2)).toEqual({ kind: 'adopted', snapshot: snapshot(T1) })
    expect(upsert).not.toHaveBeenCalled()
  })

  it('restores a real program to an empty cloud copy that an old build overwrote', async () => {
    const { client, upsert } = fakeClient(stored(snapshot(T2, { block: null, customExercises: [], hiddenExerciseIds: [] })))
    const outcome = await runProgramSync(client, 'user-1', local({ programUpdatedAt: T1 }), T2)
    expect(outcome).toEqual({ kind: 'pushed', updatedAt: T1 })
    expect(upsert.mock.calls[0][0].payload).toMatchObject({ block })
  })

  it('waits to download while a workout is in progress', async () => {
    const { client } = fakeClient(stored(snapshot(T2)))
    const active = local({ programUpdatedAt: T1, activeSession: { workoutId: 'w1-d1', sessionId: 's', sets: {} } })
    expect(await runProgramSync(client, 'user-1', active, T2)).toEqual({ kind: 'deferred' })
  })

  it('treats an unreadable cloud row like an empty one rather than loading it', async () => {
    const { client, upsert } = fakeClient({ garbage: true })
    expect(await runProgramSync(client, 'user-1', local(), T2)).toEqual({ kind: 'pushed', updatedAt: T1 })
    expect(upsert).toHaveBeenCalled()
  })

  it('reports network or permission errors so the change stays queued', async () => {
    expect(await runProgramSync(fakeClient(null, { pullError: 'offline' }).client, 'user-1', local(), T2)).toEqual({ kind: 'error', message: 'offline' })
    expect(await runProgramSync(fakeClient(null, { pushError: 'denied' }).client, 'user-1', local(), T2)).toEqual({ kind: 'error', message: 'denied' })
  })
})

describe('a deliberate New block (tombstone)', () => {
  const T3 = '2026-10-05T12:00:00.000Z'
  const T4 = '2026-10-05T12:00:05.000Z'
  const cleared = (overrides: Partial<SavedWorkoutState> = {}) => local({ block: null, customExercises: [], hiddenExerciseIds: [], programUpdatedAt: T3, blockClearedAt: T3, ...overrides })
  const emptyCloud = { block: null, customExercises: [], hiddenExerciseIds: [] }

  it('a local clear newer than a real cloud program is pushed, not undone', async () => {
    expect(decideSync(T3, false, snapshot(T2), T3)).toBe('push')
    const { client, upsert } = fakeClient(stored(snapshot(T2)))
    expect(await runProgramSync(client, 'user-1', cleared(), T3)).toEqual({ kind: 'pushed', updatedAt: T3 })
    expect(upsert.mock.calls[0][0].payload).toMatchObject({ block: null, blockClearedAt: T3, updatedAt: T3 })
  })

  it('a clear is pushed when the cloud has no copy at all', () => expect(decideSync(T3, false, null, T3)).toBe('push'))

  it('a remote clear newer than a real local program clears this device too', async () => {
    const remote = snapshot(T3, { ...emptyCloud, blockClearedAt: T3 })
    expect(decideSync(T2, true, remote)).toBe('adopt')
    expect(decideSync(null, true, remote)).toBe('adopt')
    const { client, upsert } = fakeClient(stored(remote))
    const outcome = await runProgramSync(client, 'user-1', local({ programUpdatedAt: T2 }), T3)
    expect(outcome).toEqual({ kind: 'adopted', snapshot: remote })
    expect(upsert).not.toHaveBeenCalled()
    const applied = applyProgramSnapshot(local({ programUpdatedAt: T2 }), remote)
    expect(applied.block).toBeNull()
    expect(applied.blockClearedAt).toBe(T3)
  })

  it('a remote clear older than local edits does not wipe a newer local program', () => {
    expect(decideSync(T3, true, snapshot(T1, { ...emptyCloud, blockClearedAt: T1 }))).toBe('push')
  })

  it('a fresh empty device with no tombstone still adopts a real cloud program', async () => {
    expect(decideSync(T3, false, snapshot(T2))).toBe('adopt')
    const { client } = fakeClient(stored(snapshot(T2)))
    expect(await runProgramSync(client, 'user-1', emptyState(), T3)).toEqual({ kind: 'adopted', snapshot: snapshot(T2) })
  })

  it('the same tombstone on both sides falls through to the ordinary timestamp rules', async () => {
    const sameClear = (updatedAt: string, overrides: Partial<ProgramSnapshot> = {}) => snapshot(updatedAt, { ...emptyCloud, blockClearedAt: T3, ...overrides })
    // identical cleared snapshots: nothing to do
    expect(decideSync(T3, false, sameClear(T3), T3)).toBe('none')
    // local edit (hidden exercise) newer than the cloud -> push
    expect(decideSync(T4, true, sameClear(T3), T3)).toBe('push')
    const { client, upsert } = fakeClient(stored(sameClear(T3)))
    const edited = cleared({ hiddenExerciseIds: ['pull-ups'], programUpdatedAt: T4 })
    expect(await runProgramSync(client, 'user-1', edited, T4)).toEqual({ kind: 'pushed', updatedAt: T4 })
    expect(upsert.mock.calls[0][0].payload).toMatchObject({ hiddenExerciseIds: ['pull-ups'], blockClearedAt: T3, updatedAt: T4 })
    // remote edit newer than local -> adopt
    expect(decideSync(T3, false, sameClear(T4, { hiddenExerciseIds: ['pull-ups'] }), T3)).toBe('adopt')
    expect(await runProgramSync(fakeClient(stored(sameClear(T4, { hiddenExerciseIds: ['pull-ups'] }))).client, 'user-1', cleared(), T4)).toMatchObject({ kind: 'adopted' })
  })

  it('the bounce sequence: clear, then Continue straight away with the tombstone retained, still pushes the clear', async () => {
    const blank = createBlock(3, 4)
    expect(hasProgramContent({ block: blank, customExercises: [], hiddenExerciseIds: [] })).toBe(false)
    // post-Continue state: blank block, tombstone kept, cloud still holds the old real block
    const postContinue = local({ block: blank, customExercises: [], hiddenExerciseIds: [], programUpdatedAt: T4, blockClearedAt: T3 })
    expect(decideSync(T4, false, snapshot(T2), T3)).toBe('push')
    const { client, upsert } = fakeClient(stored(snapshot(T2)))
    expect(await runProgramSync(client, 'user-1', postContinue, T4)).toEqual({ kind: 'pushed', updatedAt: T4 })
    expect(upsert.mock.calls[0][0].payload).toMatchObject({ blockClearedAt: T3 })
    // the old (buggy) post-Continue state, tombstone dropped, is what adopted the old block
    expect(decideSync(T4, false, snapshot(T2), null)).toBe('adopt')
  })

  it('a remote clear newer than the local edits is adopted over the old block', () => {
    // another device still holds the old real block, older than the clear
    expect(decideSync(T1, true, snapshot(T3, { ...emptyCloud, blockClearedAt: T3 }), null)).toBe('adopt')
  })

  it('a cloud snapshot saved before tombstones parses with a null tombstone, and a tombstone must be a datetime', () => {
    const { blockClearedAt: _omit, ...legacy } = stored(snapshot(T1))
    expect(parseProgramSnapshot(legacy)?.blockClearedAt).toBeNull()
    expect(parseProgramSnapshot(stored(snapshot(T1, { blockClearedAt: 'yesterday' })))).toBeNull()
    expect(parseProgramSnapshot(stored(snapshot(T3, { ...emptyCloud, blockClearedAt: T3 })))?.blockClearedAt).toBe(T3)
  })

  it('a tombstone is not program content', () => expect(hasProgramContent(cleared())).toBe(false))
})
