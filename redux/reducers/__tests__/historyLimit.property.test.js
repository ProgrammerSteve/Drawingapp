import fc from 'fast-check'
import reducer, { HISTORY_LIMIT, initialHistoryState } from '../historyReducer'
import { commitStroke, clearCanvas, undo, redo } from '../../actions/historyActions'

const pointArb = fc.record({
  x: fc.double({ min: 0, max: 1000, noNaN: true }),
  y: fc.double({ min: 0, max: 1000, noNaN: true }),
})

const strokeArb = fc.record({
  type: fc.constant('stroke'),
  points: fc.array(pointArb, { minLength: 1, maxLength: 30 }),
  brushSize: fc.integer({ min: 1, max: 100 }),
  brushColor: fc.oneof(
    fc.constantFrom('black', 'white', 'red', 'blue', 'green'),
    fc
      .tuple(fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }))
      .map(([r, g, b]) => `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`)
  ),
  tool: fc.constantFrom('brush', 'eraser'),
})

const actionArb = fc.oneof(
  { weight: 6, arbitrary: strokeArb.map(commitStroke) },
  { weight: 1, arbitrary: fc.constant(clearCanvas()) },
  { weight: 1, arbitrary: fc.constant(undo()) },
  { weight: 1, arbitrary: fc.constant(redo()) }
)

// Feature: undo-redo, Property 6: The undo stack never exceeds the history limit
// **Validates: Requirements 6.1, 6.2**
describe('Feature: undo-redo, Property 6', () => {
  it('keeps undoStack.length <= 50 after every action in any sequence', () => {
    fc.assert(
      fc.property(fc.array(actionArb, { minLength: 0, maxLength: 200 }), (actions) => {
        let state = initialHistoryState
        for (const action of actions) {
          state = reducer(state, action)
          expect(state.undoStack.length).toBeLessThanOrEqual(HISTORY_LIMIT)
        }
      }),
      { numRuns: 100 }
    )
  })

  it('commit onto a full stack keeps 50 entries, newest last, oldest removed', () => {
    fc.assert(
      fc.property(
        fc.array(strokeArb, { minLength: HISTORY_LIMIT, maxLength: HISTORY_LIMIT }),
        strokeArb,
        (strokes, next) => {
          let state = initialHistoryState
          for (const s of strokes) state = reducer(state, commitStroke(s))
          expect(state.undoStack).toHaveLength(HISTORY_LIMIT)

          const before = state.undoStack
          state = reducer(state, commitStroke(next))
          expect(state.undoStack).toHaveLength(HISTORY_LIMIT)
          expect(state.undoStack[HISTORY_LIMIT - 1]).toEqual(next)
          expect(state.undoStack.slice(0, -1)).toEqual(before.slice(1))
        }
      ),
      { numRuns: 100 }
    )
  })
})

// Only commit and clear actions. A clear on a blank canvas is a no-op in the
// reducer (nothing appended), so appended entries are detected by version change.
const commitClearArb = fc.oneof(
  { weight: 6, arbitrary: strokeArb.map(commitStroke) },
  { weight: 1, arbitrary: fc.constant(clearCanvas()) }
)

// Feature: undo-redo, Property 7: Eviction preserves the full history
// **Validates: Requirements 6.3**
describe('Feature: undo-redo, Property 7', () => {
  it('evicted entries followed by the final undoStack equal all appended entries', () => {
    fc.assert(
      fc.property(fc.array(commitClearArb, { minLength: 0, maxLength: 200 }), (actions) => {
        let state = initialHistoryState
        const appended = []
        const evictedList = []
        for (const action of actions) {
          const next = reducer(state, action)
          if (next.version !== state.version) {
            appended.push(action.payload !== undefined ? action.payload : { type: 'clear' })
            if (next.evicted) evictedList.push(next.evicted)
          }
          state = next
        }

        expect([...evictedList, ...state.undoStack]).toEqual(appended)

        const lastClear = evictedList.map((e) => e.type).lastIndexOf('clear')
        const expectedBase = evictedList.slice(lastClear + 1).some((e) => e.type === 'stroke')
        expect(state.baseHasContent).toBe(expectedBase)
      }),
      { numRuns: 100 }
    )
  })
})
