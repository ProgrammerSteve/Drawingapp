import fc from 'fast-check'
import reducer, { HISTORY_LIMIT } from '../historyReducer'
import rootReducer from '../index'
import { undo, redo, clearCanvas, commitStroke } from '../../actions/historyActions'

const pointArb = fc.record({
  x: fc.double({ min: 0, max: 2000, noNaN: true }),
  y: fc.double({ min: 0, max: 2000, noNaN: true }),
})

const strokeArb = fc.record({
  type: fc.constant('stroke'),
  points: fc.array(pointArb, { minLength: 1, maxLength: 30 }),
  brushSize: fc.integer({ min: 1, max: 100 }),
  brushColor: fc.oneof(
    fc.constantFrom('black', 'white', 'red', '#00ff00'),
    fc.string({ minLength: 1 })
  ),
  tool: fc.constantFrom('brush', 'eraser'),
})

const entryArb = fc.oneof(strokeArb, fc.constant({ type: 'clear' }))

// History states with strokeActive false; stacks may be empty.
const historyStateArb = fc.record({
  undoStack: fc.array(entryArb, { maxLength: HISTORY_LIMIT }),
  redoStack: fc.array(entryArb, { maxLength: HISTORY_LIMIT }),
  baseHasContent: fc.boolean(),
  strokeActive: fc.constant(false),
  evicted: fc.constant(null),
  lastChange: fc.constantFrom('none', 'commit', 'undo', 'redo', 'clear', 'restore'),
  version: fc.nat({ max: 1000 }),
})

// Feature: undo-redo, Property 3: Undo moves the newest entry to the redo stack
// **Validates: Requirements 2.1, 2.3, 5.4**
describe('Feature: undo-redo, Property 3', () => {
  it('moves the newest undo entry to the redo stack, and is a no-op on an empty undo stack', () => {
    fc.assert(
      fc.property(historyStateArb, (state) => {
        const next = reducer(state, undo())

        if (state.undoStack.length === 0) {
          expect(next).toBe(state)
          return
        }

        const newest = state.undoStack[state.undoStack.length - 1]
        expect(next.undoStack).toEqual(state.undoStack.slice(0, -1))
        expect(next.redoStack).toEqual([...state.redoStack, newest])
        expect(next.redoStack[next.redoStack.length - 1]).toEqual(newest)
      }),
      { numRuns: 100 }
    )
  })
})

// Feature: undo-redo, Property 4: Redo moves the newest redo entry to the undo stack
// **Validates: Requirements 3.1, 3.3, 5.5**
describe('Feature: undo-redo, Property 4', () => {
  it('moves the newest redo entry to the undo stack, and is a no-op on an empty redo stack', () => {
    fc.assert(
      fc.property(historyStateArb, (state) => {
        const next = reducer(state, redo())

        if (state.redoStack.length === 0) {
          expect(next).toBe(state)
          return
        }

        const newest = state.redoStack[state.redoStack.length - 1]
        expect(next.redoStack).toEqual(state.redoStack.slice(0, -1))
        expect(next.undoStack).toEqual([...state.undoStack, newest])
        expect(next.undoStack[next.undoStack.length - 1]).toEqual(newest)
      }),
      { numRuns: 100 }
    )
  })
})

// Feature: undo-redo, Property 5: Undo then redo is the identity
// **Validates: Requirements 3.5**
describe('Feature: undo-redo, Property 5', () => {
  it('restores undoStack and redoStack after undo followed by redo', () => {
    fc.assert(
      fc.property(
        historyStateArb.filter((s) => s.undoStack.length > 0),
        (state) => {
          const next = reducer(reducer(state, undo()), redo())
          expect(next.undoStack).toEqual(state.undoStack)
          expect(next.redoStack).toEqual(state.redoStack)
        }
      ),
      { numRuns: 100 }
    )
  })
})

// Feature: undo-redo, Property 8: Undo and redo do not touch brush state
// **Validates: Requirements 7.1**
describe('Feature: undo-redo, Property 8', () => {
  const brushStateArb = fc.record({
    brushSize: fc.integer({ min: 1, max: 100 }),
    brushColor: fc.oneof(fc.constantFrom('black', 'white', 'red'), fc.string({ minLength: 1 })),
    activeTool: fc.constantFrom('brush', 'eraser'),
    savedBrushColor: fc.option(fc.constantFrom('black', 'blue', '#123456'), { nil: null }),
  })

  it('leaves brush state deep-equal after undo and after redo', () => {
    fc.assert(
      fc.property(brushStateArb, historyStateArb, (brush, history) => {
        const state = { brush, history }
        const afterUndo = rootReducer(state, undo())
        const afterRedo = rootReducer(state, redo())
        expect(afterUndo.brush).toEqual(brush)
        expect(afterRedo.brush).toEqual(brush)
        expect(rootReducer(afterUndo, redo()).brush).toEqual(brush)
      }),
      { numRuns: 100 }
    )
  })
})

// Feature: undo-redo, Property 9: Actions are ignored while a stroke is in progress
// **Validates: Requirements 7.3, 7.4**
describe('Feature: undo-redo, Property 9', () => {
  it('ignores undo, redo and clear while strokeActive, and the next commit stores the given stroke', () => {
    fc.assert(
      fc.property(
        historyStateArb.map((s) => ({ ...s, strokeActive: true })),
        strokeArb,
        (state, stroke) => {
          const snapshot = JSON.parse(JSON.stringify(state))
          for (const action of [undo(), redo(), clearCanvas()]) {
            expect(reducer(state, action)).toEqual(snapshot)
          }

          const next = reducer(state, commitStroke(stroke))
          expect(next.strokeActive).toBe(false)
          expect(next.undoStack[next.undoStack.length - 1]).toEqual(stroke)
          expect(next.redoStack).toEqual([])
        }
      ),
      { numRuns: 100 }
    )
  })
})
