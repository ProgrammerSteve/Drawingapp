import fc from 'fast-check'
import reducer, { initialHistoryState } from '../historyReducer'
import { clearCanvas, undo } from '../../actions/historyActions'
import { getReplayPlan, isCanvasBlank } from '../../../utils/history'

const colorArb = fc.oneof(
  fc.tuple(fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }))
    .map(([r, g, b]) => `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`),
  fc.constantFrom('black', 'white', 'red', 'blue', 'green')
)

const pointArb = fc.record({
  x: fc.double({ min: 0, max: 1000, noNaN: true }),
  y: fc.double({ min: 0, max: 1000, noNaN: true }),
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
    undoStack: fc.array(entryArb, { maxLength: 50 }),
    redoStack: fc.array(entryArb, { maxLength: 50 }),
    baseHasContent: fc.boolean(),
  })
  .map((s) => ({ ...initialHistoryState, ...s, strokeActive: false }))

// Independent model of "the canvas has visible content": strokes after the last
// clear marker, or, when there is no marker, any stroke or a base image with content.
function hasContent({ undoStack, baseHasContent }) {
  let lastClear = -1
  undoStack.forEach((e, i) => {
    if (e.type === 'clear') lastClear = i
  })
  const strokesAfter = undoStack.slice(lastClear + 1).some((e) => e.type === 'stroke')
  return lastClear === -1 ? baseHasContent || strokesAfter : strokesAfter
}

// Feature: undo-redo, Property 10: Clear pushes one marker only when the canvas has content
// **Validates: Requirements 8.1, 8.4**
describe('Feature: undo-redo, Property 10', () => {
  it('pushes exactly one clear marker and empties redo when content exists; otherwise no change', () => {
    fc.assert(
      fc.property(historyStateArb, (state) => {
        const next = reducer(state, clearCanvas())
        if (hasContent(state)) {
          expect(next.undoStack.length).toBe(Math.min(state.undoStack.length + 1, 50))
          expect(next.undoStack[next.undoStack.length - 1]).toEqual({ type: 'clear' })
          if (state.undoStack.length < 50) {
            expect(next.undoStack.slice(0, -1)).toEqual(state.undoStack)
          }
          expect(next.undoStack.filter((e) => e.type === 'clear').length).toBeGreaterThanOrEqual(1)
          expect(next.redoStack).toEqual([])
        } else {
          expect(next).toBe(state)
          expect(next.undoStack).toEqual(state.undoStack)
          expect(next.redoStack).toEqual(state.redoStack)
        }
      }),
      { numRuns: 100 }
    )
  })
})

// Feature: undo-redo, Property 11: Undoing a clear restores the previous drawing
// **Validates: Requirements 8.3**
// Restricted to non-blank canvases with fewer than 50 undo entries: when the stack is
// full, a clear evicts the oldest entry into the base image, so stack equality does not apply.
describe('Feature: undo-redo, Property 11', () => {
  it('clear then undo restores the undo stack, puts the marker on the redo stack, and keeps the replay plan', () => {
    fc.assert(
      fc.property(
        historyStateArb.filter((s) => s.undoStack.length < 50 && !isCanvasBlank(s)),
        (state) => {
          const cleared = reducer(state, clearCanvas())
          const restored = reducer(cleared, undo())
          expect(restored.undoStack).toEqual(state.undoStack)
          expect(restored.redoStack[restored.redoStack.length - 1]).toEqual({ type: 'clear' })
          expect(getReplayPlan(restored)).toEqual(getReplayPlan(state))
        }
      ),
      { numRuns: 100 }
    )
  })
})
