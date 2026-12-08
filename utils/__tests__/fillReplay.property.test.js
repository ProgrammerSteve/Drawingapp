import fc from 'fast-check'
import { floodFill, isValidFillEntry } from '../fill'
import { getReplayPlan } from '../history'
import historyReducer, { initialHistoryState, HISTORY_LIMIT } from '../../redux/reducers/historyReducer'
import { COMMIT_STROKE, COMMIT_FILL, CLEAR_CANVAS, UNDO, REDO } from '../../redux/types'

// ---------- Test model: ImageData-shaped grids ----------

const createImage = (width, height) => ({
  width,
  height,
  data: new Uint8ClampedArray(width * height * 4),
})

const cloneImage = (img) => ({ width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) })

// Only 6-digit hex colors resolve in this model; anything else is skipped.
const parseColor = (color) => {
  if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) return null
  return [
    parseInt(color.slice(1, 3), 16),
    parseInt(color.slice(3, 5), 16),
    parseInt(color.slice(5, 7), 16),
    255,
  ]
}

// Strokes paint size x size rectangles at each point (eraser paints transparent),
// fills use floodFill, clear blanks the image. Anything else is ignored.
function applyEntries(imageData, entries) {
  const { width, height, data } = imageData
  const bounds = { width, height }
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue
    if (entry.type === 'clear') {
      data.fill(0)
    } else if (entry.type === 'stroke') {
      const rgba = entry.tool === 'eraser' ? [0, 0, 0, 0] : parseColor(entry.brushColor)
      if (!rgba || !Array.isArray(entry.points)) continue
      for (const p of entry.points) {
        for (let dy = 0; dy < entry.brushSize; dy++) {
          for (let dx = 0; dx < entry.brushSize; dx++) {
            const x = Math.floor(p.x) + dx
            const y = Math.floor(p.y) + dy
            if (x < 0 || y < 0 || x >= width || y >= height) continue
            data.set(rgba, (y * width + x) * 4)
          }
        }
      }
    } else if (entry.type === 'fill') {
      if (!isValidFillEntry(entry, bounds)) continue
      const rgba = parseColor(entry.color)
      if (!rgba) continue
      floodFill(imageData, entry.x, entry.y, rgba)
    }
  }
  return imageData
}

// Image shown for a history state: base (or blank) plus the replay plan.
function replayState(state, base, width, height) {
  const plan = getReplayPlan(state)
  const start = plan.useBase ? cloneImage(base) : createImage(width, height)
  return applyEntries(start, plan.entries)
}

const imagesEqual = (a, b) => Array.from(a.data).join(',') === Array.from(b.data).join(',')

// Commits an op, tracking the live image and the base image (evicted entries merged in).
function runOps(ops, width, height) {
  let state = initialHistoryState
  const live = createImage(width, height)
  const base = createImage(width, height)
  const liveSteps = [cloneImage(live)]
  for (const op of ops) {
    const action =
      op.type === 'clear'
        ? { type: CLEAR_CANVAS }
        : op.type === 'fill'
          ? { type: COMMIT_FILL, payload: op }
          : { type: COMMIT_STROKE, payload: op }
    const next = historyReducer(state, action)
    if (next === state) continue
    state = next
    applyEntries(live, [op])
    liveSteps.push(cloneImage(live))
    if (state.evicted) applyEntries(base, [state.evicted])
  }
  return { state, live, base, liveSteps }
}

// ---------- Generators ----------

const PALETTE = ['#ff0000', '#00ff00', '#0000ff', '#ffffff', '#000000']
const colorArb = fc.constantFrom(...PALETTE)

const sceneArb = fc.record({
  width: fc.integer({ min: 1, max: 8 }),
  height: fc.integer({ min: 1, max: 8 }),
})

const opsArb = (width, height, constraints = {}) => {
  const point = fc.record({ x: fc.integer({ min: 0, max: width - 1 }), y: fc.integer({ min: 0, max: height - 1 }) })
  const stroke = fc.record({
    type: fc.constant('stroke'),
    points: fc.array(point, { minLength: 1, maxLength: 4 }),
    brushSize: fc.integer({ min: 1, max: 3 }),
    brushColor: colorArb,
    tool: fc.constantFrom('brush', 'eraser'),
  })
  const fill = fc.record({
    type: fc.constant('fill'),
    x: fc.integer({ min: 0, max: width - 1 }),
    y: fc.integer({ min: 0, max: height - 1 }),
    color: colorArb,
  })
  const op = fc.oneof(
    { weight: 3, arbitrary: stroke },
    { weight: 4, arbitrary: fill },
    { weight: 1, arbitrary: fc.constant({ type: 'clear' }) }
  )
  return fc.array(op, constraints)
}

const sceneWithOps = (constraints) =>
  sceneArb.chain(({ width, height }) =>
    opsArb(width, height, constraints).map((ops) => ({ width, height, ops }))
  )

// Feature: fill-tool, Property 10: Undo then redo restores the history and the canvas
// **Validates: Requirements 5.4, 5.5, 5.10, 6.5, 6.6**
describe('undo then redo (Property 10)', () => {
  it('restores both stacks and the image, and undo shows the previous live image', () => {
    fc.assert(
      fc.property(sceneWithOps({ maxLength: 40 }), ({ width, height, ops }) => {
        const { state, base, liveSteps } = runOps(ops, width, height)
        if (state.undoStack.length === 0) return
        const before = replayState(state, base, width, height)
        expect(imagesEqual(before, liveSteps[liveSteps.length - 1])).toBe(true)

        const undone = historyReducer(state, { type: UNDO })
        const afterUndo = replayState(undone, base, width, height)
        // No eviction happened (<= 40 entries), so undo shows the previous live image.
        expect(imagesEqual(afterUndo, liveSteps[liveSteps.length - 2])).toBe(true)

        const redone = historyReducer(undone, { type: REDO })
        expect(redone.undoStack).toEqual(state.undoStack)
        expect(redone.redoStack).toEqual(state.redoStack)
        expect(imagesEqual(replayState(redone, base, width, height), before)).toBe(true)
      }),
      { numRuns: 100 }
    )
  })

  it('undoing a clear restores the image before it, and redoing blanks it again', () => {
    fc.assert(
      fc.property(sceneWithOps({ maxLength: 20 }), ({ width, height, ops }) => {
        const withClear = [...ops, { type: 'clear' }]
        const { state, base, liveSteps } = runOps(withClear, width, height)
        if (state.undoStack.length === 0 || state.undoStack[state.undoStack.length - 1].type !== 'clear') return
        const undone = historyReducer(state, { type: UNDO })
        expect(imagesEqual(replayState(undone, base, width, height), liveSteps[liveSteps.length - 2])).toBe(true)
        const redone = historyReducer(undone, { type: REDO })
        expect(imagesEqual(replayState(redone, base, width, height), createImage(width, height))).toBe(true)
      }),
      { numRuns: 100 }
    )
  })
})

// Feature: fill-tool, Property 11: Replay equals live drawing
// **Validates: Requirements 5.11, 6.2**
describe('replay equals live drawing (Property 11)', () => {
  it('replaying the undo stack reproduces the live image', () => {
    fc.assert(
      fc.property(sceneWithOps({ maxLength: 40 }), ({ width, height, ops }) => {
        const { state, live, base } = runOps(ops, width, height)
        expect(imagesEqual(replayState(state, base, width, height), live)).toBe(true)
      }),
      { numRuns: 100 }
    )
  })

  it('holds with more than 50 entries when evicted entries are merged into the base', () => {
    fc.assert(
      fc.property(sceneWithOps({ minLength: HISTORY_LIMIT + 1, maxLength: 120 }), ({ width, height, ops }) => {
        const { state, live, base } = runOps(ops, width, height)
        expect(state.undoStack.length).toBeLessThanOrEqual(HISTORY_LIMIT)
        expect(imagesEqual(replayState(state, base, width, height), live)).toBe(true)
      }),
      { numRuns: 100 }
    )
  })
})

// Feature: fill-tool, Property 13: Replay skips invalid entries
// **Validates: Requirements 8.4, 8.5**
describe('replay skips invalid entries (Property 13)', () => {
  const invalidEntryArb = (width, height) =>
    fc.oneof(
      fc.record({ type: fc.constant('fill'), x: fc.constantFrom(NaN, Infinity, -Infinity, -1, width, width + 5), y: fc.integer({ min: 0, max: height - 1 }), color: colorArb }),
      fc.record({ type: fc.constant('fill'), x: fc.integer({ min: 0, max: width - 1 }), y: fc.constantFrom(NaN, -1, height, height + 5), color: colorArb }),
      fc.record({ type: fc.constant('fill'), x: fc.constant(0), y: fc.constant(0) }),
      fc.record({ type: fc.constant('fill'), x: fc.constant('1'), y: fc.constant(0), color: colorArb }),
      fc.record({ type: fc.constant('fill'), x: fc.constant(0), y: fc.constant(0), color: fc.constant('#'.repeat(65)) }),
      fc.record({ type: fc.constant('fill'), x: fc.constant(0), y: fc.constant(0), color: fc.constant('') }),
      // Passes entry validation but is not a color: skipped when replayed.
      fc.record({ type: fc.constant('fill'), x: fc.constant(0), y: fc.constant(0), color: fc.constant('not a color!') }),
      fc.record({ type: fc.constantFrom('circle', 'FILL', 'undo', ''), x: fc.constant(0), y: fc.constant(0), color: colorArb }),
      fc.constantFrom(null, undefined, 42, 'fill', {})
    )

  it('gives the same image as the valid entries alone', () => {
    fc.assert(
      fc.property(
        sceneArb.chain(({ width, height }) =>
          fc.tuple(
            fc.constant({ width, height }),
            opsArb(width, height, { maxLength: 25 }),
            fc.array(fc.tuple(invalidEntryArb(width, height), fc.nat(1000)), { maxLength: 15 })
          )
        ),
        ([{ width, height }, valid, injections]) => {
          const mixed = valid.slice()
          for (const [entry, pos] of injections) {
            mixed.splice(pos % (mixed.length + 1), 0, entry)
          }
          const expected = applyEntries(createImage(width, height), valid)

          // Direct replay of the mixed entries.
          const direct = applyEntries(createImage(width, height), mixed)
          expect(imagesEqual(direct, expected)).toBe(true)

          // Replay through the plan, as the history effect does.
          const plan = getReplayPlan({ undoStack: mixed, baseHasContent: false })
          const viaPlan = applyEntries(createImage(width, height), plan.entries)
          expect(imagesEqual(viaPlan, expected)).toBe(true)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('rejects the generated invalid fill entries in isValidFillEntry unless only the color is unresolvable', () => {
    expect(isValidFillEntry({ type: 'fill', x: NaN, y: 0, color: '#ff0000' }, { width: 5, height: 5 })).toBe(false)
    expect(isValidFillEntry({ type: 'fill', x: 0, y: 0 }, { width: 5, height: 5 })).toBe(false)
    expect(isValidFillEntry({ type: 'fill', x: 5, y: 0, color: '#ff0000' }, { width: 5, height: 5 })).toBe(false)
    expect(isValidFillEntry({ type: 'fill', x: 0, y: 0, color: 'x'.repeat(65) }, { width: 5, height: 5 })).toBe(false)
  })
})
