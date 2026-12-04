import fc from 'fast-check'
import { getReplayPlan } from '../history'

const pointArb = fc.record({
  x: fc.double({ min: -1000, max: 1000, noNaN: true }),
  y: fc.double({ min: -1000, max: 1000, noNaN: true }),
})

const colorArb = fc.integer({ min: 0, max: 0xffffff }).map((n) => '#' + n.toString(16).padStart(6, '0'))

const strokeArb = fc.record({
  type: fc.constant('stroke'),
  points: fc.array(pointArb, { minLength: 1, maxLength: 30 }),
  brushSize: fc.integer({ min: 1, max: 100 }),
  brushColor: colorArb,
  tool: fc.constantFrom('brush', 'eraser'),
})

const entryArb = fc.oneof(strokeArb, fc.constant({ type: 'clear' }))

const undoStackArb = fc.array(entryArb, { maxLength: 50 })

// Reference model: strokes after the last clear marker, in order.
const expectedStrokes = (stack) => {
  const lastClear = stack.map((e) => e.type).lastIndexOf('clear')
  return stack.slice(lastClear + 1)
}

// Feature: undo-redo, Property 12: The displayed drawing is a function of the undo stack and base
// **Validates: Requirements 2.2, 3.2, 6.4, 8.2**
describe('getReplayPlan (Property 12)', () => {
  it('returns the strokes after the last clear marker, in order, with the right base flag', () => {
    fc.assert(
      fc.property(undoStackArb, fc.boolean(), (undoStack, baseHasContent) => {
        const plan = getReplayPlan({ undoStack, baseHasContent })
        const hasClear = undoStack.some((e) => e.type === 'clear')
        expect(plan.entries).toEqual(expectedStrokes(undoStack))
        expect(plan.entries.every((e) => e.type === 'stroke')).toBe(true)
        expect(plan.useBase).toBe(hasClear ? false : baseHasContent)
      }),
      { numRuns: 100 }
    )
  })

  it('returns equal plans for equal undo stack and base, regardless of the redo stack', () => {
    fc.assert(
      fc.property(
        undoStackArb,
        fc.boolean(),
        fc.array(entryArb, { maxLength: 50 }),
        fc.array(entryArb, { maxLength: 50 }),
        (undoStack, baseHasContent, redoA, redoB) => {
          const a = getReplayPlan({ undoStack, baseHasContent, redoStack: redoA })
          const b = getReplayPlan({ undoStack: undoStack.map((e) => (e.type === 'stroke' ? { ...e, points: e.points.map((p) => ({ ...p })) } : { ...e })), baseHasContent, redoStack: redoB })
          expect(a).toEqual(b)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('yields a blank plan when the stack ends in a clear marker', () => {
    fc.assert(
      fc.property(undoStackArb, fc.boolean(), (prefix, baseHasContent) => {
        const undoStack = [...prefix, { type: 'clear' }]
        const plan = getReplayPlan({ undoStack, baseHasContent })
        expect(plan).toEqual({ useBase: false, entries: [] })
      }),
      { numRuns: 100 }
    )
  })
})
