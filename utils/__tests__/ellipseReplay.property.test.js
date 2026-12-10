/**
 * Feature: ellipse-tool
 * Property 11: Replay equals live drawing
 * Property 13: Replay skips invalid entries
 * **Validates: Requirements 8.9, 9.2, 10.5, 10.6, 10.7**
 */
import fc from 'fast-check'
import { renderEntry } from '../draw'
import { getReplayPlan } from '../history'

const BOUNDS = { width: 700, height: 500 }
const LIMIT = 50

// Recording context: logs every method call and property assignment.
// Any method name is accepted, so strokes, ellipses and clears can all be drawn.
function createRecordingContext() {
  const log = []
  const store = {}
  const fns = {}
  return {
    log,
    ctx: new Proxy(store, {
      get(t, prop) {
        if (prop in t) return t[prop]
        if (typeof prop !== 'string') return undefined
        if (!fns[prop]) {
          fns[prop] = (...args) => {
            log.push({ kind: 'call', name: prop, args })
          }
        }
        return fns[prop]
      },
      set(t, prop, value) {
        log.push({ kind: 'set', name: prop, value })
        t[prop] = value
        return true
      },
    }),
  }
}

// Calls produced by drawing one entry onto a fresh context.
function drawEntry(entry) {
  const { ctx, log } = createRecordingContext()
  renderEntry(ctx, BOUNDS, entry)
  return log
}

// Replays a plan onto a recording context. The base canvas is a second
// recording context whose log is copied in first when the plan uses it.
function replay(undoStack, baseHasContent, baseLog) {
  const plan = getReplayPlan({ undoStack, baseHasContent })
  const { ctx, log } = createRecordingContext()
  if (plan.useBase) log.push(...baseLog)
  plan.entries.forEach((entry) => renderEntry(ctx, BOUNDS, entry))
  return log
}

const colorArb = fc.constantFrom('#ff0000', 'rgb(1, 2, 3)', 'blue', '#00000080')

const ellipseArb = fc
  .record({
    x1: fc.integer({ min: 0, max: 699 }),
    y1: fc.integer({ min: 0, max: 499 }),
    x2: fc.integer({ min: -200, max: 900 }),
    y2: fc.integer({ min: -200, max: 900 }),
    color: colorArb,
    size: fc.integer({ min: 1, max: 100 }),
  })
  .filter((e) => e.x1 !== e.x2 && e.y1 !== e.y2)
  .map((e) => ({ type: 'ellipse', ...e }))

const strokeArb = fc.record({
  type: fc.constant('stroke'),
  points: fc.array(
    fc.record({ x: fc.integer({ min: -20, max: 720 }), y: fc.integer({ min: -20, max: 520 }) }),
    { minLength: 1, maxLength: 3 }
  ),
  brushSize: fc.integer({ min: 1, max: 100 }),
  brushColor: colorArb,
  tool: fc.constantFrom('brush', 'eraser'),
})

const clearArb = fc.constant({ type: 'clear' })

// Mostly ellipses, some strokes, few clears.
const validEntryArb = fc.oneof(
  { weight: 6, arbitrary: ellipseArb },
  { weight: 3, arbitrary: strokeArb },
  { weight: 1, arbitrary: clearArb }
)

// An entry that renderEntry must skip.
const invalidEntryArb = fc.oneof(
  ellipseArb.chain((e) =>
    fc.constantFrom(
      { ...e, x1: NaN },
      { ...e, y2: Infinity },
      { ...e, x2: '5' },
      { ...e, x1: -1 },
      { ...e, y1: 500 },
      { ...e, x2: e.x1 },
      { ...e, y2: e.y1 },
      { ...e, color: '' },
      { ...e, color: 'x'.repeat(65) },
      { ...e, color: 7 },
      { ...e, size: 0 },
      { ...e, size: 0.5 },
      { ...e, size: 101 },
      { type: 'ellipse', x1: e.x1, y1: e.y1 }
    )
  ),
  fc.constantFrom({ type: 'bogus' }, { type: 'triangle', x1: 1, y1: 2 }, {}, null)
)

describe('ellipse replay', () => {
  it('Property 11: replay equals live drawing, including past 50 entries', () => {
    fc.assert(
      fc.property(fc.array(validEntryArb, { minLength: 51, maxLength: 90 }), (entries) => {
        let undoStack = []
        let baseHasContent = false
        let baseLog = [] // the base canvas, a second recording context
        let liveSurface = [] // calls that make up what the live canvas shows

        entries.forEach((entry) => {
          const calls = drawEntry(entry)
          if (entry.type === 'clear') liveSurface = []
          else liveSurface = liveSurface.concat(calls)

          undoStack = [...undoStack, entry]
          if (undoStack.length > LIMIT) {
            const evicted = undoStack.shift()
            if (evicted.type === 'clear') {
              baseLog = []
              baseHasContent = false
            } else {
              baseLog = baseLog.concat(drawEntry(evicted))
              baseHasContent = true
            }
          }
        })

        expect(undoStack).toHaveLength(LIMIT)
        expect(replay(undoStack, baseHasContent, baseLog)).toEqual(liveSurface)
      }),
      { numRuns: 100 }
    )
  })

  it('Property 11: replay of a short sequence equals live drawing', () => {
    fc.assert(
      fc.property(fc.array(validEntryArb, { minLength: 1, maxLength: 20 }), (entries) => {
        let liveSurface = []
        entries.forEach((entry) => {
          liveSurface = entry.type === 'clear' ? [] : liveSurface.concat(drawEntry(entry))
        })
        expect(replay(entries, false, [])).toEqual(liveSurface)
      }),
      { numRuns: 100 }
    )
  })

  it('Property 13: replay skips invalid entries', () => {
    fc.assert(
      fc.property(
        fc.array(validEntryArb, { minLength: 0, maxLength: 20 }),
        fc.array(fc.tuple(fc.nat(100), invalidEntryArb), { minLength: 1, maxLength: 8 }),
        (valid, insertions) => {
          const mixed = valid.slice()
          insertions.forEach(([pos, bad]) => {
            mixed.splice(pos % (mixed.length + 1), 0, bad)
          })
          expect(replay(mixed, false, [])).toEqual(replay(valid, false, []))
        }
      ),
      { numRuns: 100 }
    )
  })

  it('Property 13: invalid ellipses draw nothing on their own', () => {
    fc.assert(
      fc.property(invalidEntryArb, (bad) => {
        expect(drawEntry(bad)).toEqual([])
      }),
      { numRuns: 100 }
    )
  })
})
