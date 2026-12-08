import fc from 'fast-check'
import reducer, { HISTORY_LIMIT, initialHistoryState } from '../historyReducer'
import { commitFill, undo, redo, clearCanvas } from '../../actions/historyActions'

const strokeArb = fc.record({
  type: fc.constant('stroke'),
  points: fc.array(
    fc.record({
      x: fc.double({ min: 0, max: 699, noNaN: true }),
      y: fc.double({ min: 0, max: 499, noNaN: true }),
    }),
    { minLength: 1, maxLength: 10 }
  ),
  brushSize: fc.integer({ min: 1, max: 100 }),
  brushColor: fc.constantFrom('black', 'red', '#00ff00'),
  tool: fc.constantFrom('brush', 'eraser'),
})

const validFillArb = fc.record({
  type: fc.constant('fill'),
  x: fc.double({ min: 0, max: 699.99, noNaN: true }).filter((n) => n < 700),
  y: fc.double({ min: 0, max: 499.99, noNaN: true }).filter((n) => n < 500),
  color: fc.oneof(fc.constantFrom('red', '#fff', '#00ff00'), fc.string({ minLength: 1, maxLength: 64 })),
})

const entryArb = fc.oneof(strokeArb, validFillArb, fc.constant({ type: 'clear' }))

const historyStateArb = fc
  .record({
    undoStack: fc.array(entryArb, { maxLength: HISTORY_LIMIT }),
    redoStack: fc.array(entryArb, { maxLength: HISTORY_LIMIT }),
    baseHasContent: fc.boolean(),
  })
  .map((s) => ({ ...initialHistoryState, ...s, strokeActive: false }))

const fullHistoryArb = fc
  .record({
    undoStack: fc.array(entryArb, { minLength: HISTORY_LIMIT, maxLength: HISTORY_LIMIT }),
    redoStack: fc.array(entryArb, { maxLength: 5 }),
    baseHasContent: fc.boolean(),
  })
  .map((s) => ({ ...initialHistoryState, ...s, strokeActive: false }))

const common = [NaN, Infinity, -Infinity, -1, 1e9, '5', null, undefined]
const badXArb = fc.constantFrom(...common, 700)
const badYArb = fc.constantFrom(...common, 500)

const invalidFillArb = fc.oneof(
  fc.tuple(validFillArb, badXArb).map(([f, x]) => ({ ...f, x })),
  fc.tuple(validFillArb, badYArb).map(([f, y]) => ({ ...f, y })),
  validFillArb.map((f) => ({ ...f, color: '' })),
  validFillArb.map((f) => ({ ...f, color: 'a'.repeat(65) })),
  validFillArb.map((f) => ({ ...f, color: 42 })),
  validFillArb.map((f) => ({ ...f, type: 'stroke' })),
  validFillArb.map(({ color, ...rest }) => rest),
  fc.constantFrom(null, undefined, 5, 'fill', [])
)

// Feature: fill-tool, Property 8: Committing a fill pushes one entry and respects the limit
// **Validates: Requirements 5.1, 5.3, 6.1, 6.2, 6.3**
describe('Feature: fill-tool, Property 8', () => {
  it('pushes one entry, empties redo, caps at 50 and reports the evicted entry', () => {
    fc.assert(
      fc.property(historyStateArb, validFillArb, (state, fill) => {
        const next = reducer(state, commitFill(fill))
        expect(next.undoStack[next.undoStack.length - 1]).toEqual(fill)
        expect(next.redoStack).toEqual([])
        expect(next.undoStack.length).toBe(Math.min(state.undoStack.length + 1, HISTORY_LIMIT))
        if (state.undoStack.length < HISTORY_LIMIT) {
          expect(next.evicted).toBeNull()
          expect(next.undoStack.slice(0, -1)).toEqual(state.undoStack)
        }
      }),
      { numRuns: 100 }
    )
  })

  it('reports the oldest entry as evicted when the stack is full', () => {
    fc.assert(
      fc.property(fullHistoryArb, validFillArb, (state, fill) => {
        const next = reducer(state, commitFill(fill))
        expect(next.evicted).toEqual(state.undoStack[0])
        expect(next.undoStack.length).toBe(HISTORY_LIMIT)
        expect(next.undoStack.slice(0, -1)).toEqual(state.undoStack.slice(1))
      }),
      { numRuns: 100 }
    )
  })
})

// Feature: fill-tool, Property 9: Rejected fills leave history unchanged
// **Validates: Requirements 6.7, 8.2**
describe('Feature: fill-tool, Property 9', () => {
  it('ignores invalid fill payloads', () => {
    fc.assert(
      fc.property(historyStateArb, invalidFillArb, (state, bad) => {
        const next = reducer(state, commitFill(bad))
        expect(next.undoStack).toEqual(state.undoStack)
        expect(next.redoStack).toEqual(state.redoStack)
      }),
      { numRuns: 100 }
    )
  })

  it('ignores COMMIT_FILL, UNDO, REDO and CLEAR_CANVAS during an active stroke', () => {
    fc.assert(
      fc.property(historyStateArb, validFillArb, (base, fill) => {
        const state = { ...base, strokeActive: true }
        for (const action of [commitFill(fill), undo(), redo(), clearCanvas()]) {
          const next = reducer(state, action)
          expect(next.undoStack).toEqual(state.undoStack)
          expect(next.redoStack).toEqual(state.redoStack)
        }
      }),
      { numRuns: 100 }
    )
  })
})
