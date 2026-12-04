import fc from 'fast-check'
import reducer, { HISTORY_LIMIT, initialHistoryState } from '../historyReducer'
import { commitStroke } from '../../actions/historyActions'

const colorArb = fc.oneof(
  fc.tuple(fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }))
    .map(([r, g, b]) => `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`),
  fc.constantFrom('black', 'white', 'red', 'blue', 'green'),
  fc.string({ minLength: 1 })
)

const pointArb = fc.record({
  x: fc.double({ min: -5000, max: 5000, noNaN: true }),
  y: fc.double({ min: -5000, max: 5000, noNaN: true }),
})

const strokeArb = fc.record({
  type: fc.constant('stroke'),
  points: fc.array(pointArb, { minLength: 1, maxLength: 30 }),
  brushSize: fc.integer({ min: 1, max: 100 }),
  brushColor: colorArb,
  tool: fc.constantFrom('brush', 'eraser'),
})

const entryArb = fc.oneof(strokeArb, fc.constant({ type: 'clear' }))

const historyStateArb = fc
  .record({
    undoStack: fc.array(entryArb, { maxLength: HISTORY_LIMIT }),
    redoStack: fc.array(entryArb, { maxLength: HISTORY_LIMIT }),
    baseHasContent: fc.boolean(),
  })
  .map((s) => ({ ...initialHistoryState, ...s, strokeActive: false }))

// Feature: undo-redo, Property 1: Committing a valid stroke records it and resets redo
// **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 3.4**
describe('Feature: undo-redo, Property 1', () => {
  it('records the committed stroke as newest entry and empties the redo stack', () => {
    fc.assert(
      fc.property(historyStateArb, strokeArb, (state, stroke) => {
        const next = reducer(state, commitStroke(stroke))
        const newest = next.undoStack[next.undoStack.length - 1]

        expect(newest).toEqual(stroke)
        expect(next.redoStack).toEqual([])
        if (state.undoStack.length < HISTORY_LIMIT) {
          expect(next.undoStack.length).toBe(state.undoStack.length + 1)
        }
      }),
      { numRuns: 100 }
    )
  })
})

const invalidSizeArb = fc.oneof(
  fc.constantFrom(0, 101),
  fc.double({ min: 0.01, max: 100.99, noNaN: true }).filter((n) => !Number.isInteger(n))
)
const badToolArb = fc.string().filter((t) => t !== 'brush' && t !== 'eraser')

// Each variant is a stroke that has no drawn point or is otherwise invalid
const invalidStrokeArb = fc.oneof(
  strokeArb.map((s) => ({ ...s, points: [] })),
  fc.tuple(strokeArb, invalidSizeArb).map(([s, brushSize]) => ({ ...s, brushSize })),
  fc.tuple(strokeArb, badToolArb).map(([s, tool]) => ({ ...s, tool }))
)

// Feature: undo-redo, Property 2: Strokes without a drawn point are not recorded
// **Validates: Requirements 1.5**
describe('Feature: undo-redo, Property 2', () => {
  it('leaves the undo and redo stacks unchanged for invalid strokes', () => {
    fc.assert(
      fc.property(historyStateArb, invalidStrokeArb, (state, stroke) => {
        const next = reducer(state, commitStroke(stroke))

        expect(next.undoStack).toEqual(state.undoStack)
        expect(next.undoStack.length).toBe(state.undoStack.length)
        expect(next.redoStack).toEqual(state.redoStack)
        expect(next.redoStack.length).toBe(state.redoStack.length)
      }),
      { numRuns: 100 }
    )
  })
})
