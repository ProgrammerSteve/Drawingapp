import fc from 'fast-check'
import reducer, { initialHistoryState } from '../historyReducer'
import { commitStroke, commitFill, commitEllipse, clearCanvas, undo, redo } from '../../actions/historyActions'
import { getReplayPlan } from '../../../utils/history'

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

const fillArb = fc.record({
  type: fc.constant('fill'),
  x: fc.integer({ min: 0, max: 699 }),
  y: fc.integer({ min: 0, max: 499 }),
  color: fc.constantFrom('red', '#fff', '#00ff00'),
})

// Anchor inside the canvas and a distinct second corner on both axes.
const ellipseArb = fc
  .record({
    x1: fc.integer({ min: 0, max: 699 }),
    y1: fc.integer({ min: 0, max: 499 }),
    x2: fc.integer({ min: -100, max: 800 }),
    y2: fc.integer({ min: -100, max: 600 }),
    color: fc.constantFrom('red', '#fff', '#00ff00', 'black'),
    size: fc.integer({ min: 1, max: 100 }),
  })
  .filter((e) => e.x1 !== e.x2 && e.y1 !== e.y2)
  .map((e) => ({ type: 'ellipse', ...e }))

const commitActionArb = fc.oneof(
  strokeArb.map(commitStroke),
  fillArb.map(commitFill),
  ellipseArb.map(commitEllipse),
  fc.constant(clearCanvas())
)

const run = (actions, start = initialHistoryState) => actions.reduce(reducer, start)
const times = (n, action) => Array.from({ length: n }, () => action)

// Feature: ellipse-tool, Property 10: Undo then redo restores the history
// **Validates: Requirements 8.2, 8.3, 8.8, 9.3, 9.4, 9.5**
describe('Feature: ellipse-tool, Property 10', () => {
  it('restores stacks and replay plan after undoing n entries and redoing n entries', () => {
    fc.assert(
      fc.property(
        fc.array(commitActionArb, { minLength: 1, maxLength: 30 }),
        fc.nat({ max: 60 }),
        (actions, k) => {
          const state = run(actions)
          const n = Math.min(k, state.undoStack.length)
          const restored = run([...times(n, undo()), ...times(n, redo())], state)

          expect(restored.undoStack).toEqual(state.undoStack)
          expect(restored.redoStack).toEqual(state.redoStack)
          expect(getReplayPlan(restored)).toEqual(getReplayPlan(state))
        }
      ),
      { numRuns: 100 }
    )
  })

  it('brings ellipses back when a clear is undone and empties the plan when it is redone', () => {
    fc.assert(
      fc.property(
        fc.array(fc.oneof(strokeArb.map(commitStroke), fillArb.map(commitFill), ellipseArb.map(commitEllipse)), {
          minLength: 1,
          maxLength: 20,
        }),
        ellipseArb,
        (actions, ellipse) => {
          const before = run([...actions, commitEllipse(ellipse)])
          const planBefore = getReplayPlan(before)
          expect(planBefore.entries).toContainEqual(ellipse)

          const cleared = reducer(before, clearCanvas())
          expect(getReplayPlan(cleared).entries).toEqual([])

          const undone = reducer(cleared, undo())
          expect(getReplayPlan(undone)).toEqual(planBefore)
          expect(undone.undoStack).toEqual(before.undoStack)

          const redone = reducer(undone, redo())
          expect(getReplayPlan(redone).entries).toEqual([])
          expect(redone.undoStack).toEqual(cleared.undoStack)
          expect(redone.redoStack).toEqual([])
        }
      ),
      { numRuns: 100 }
    )
  })
})
