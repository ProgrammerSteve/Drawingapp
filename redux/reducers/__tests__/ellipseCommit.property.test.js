import fc from 'fast-check'
import reducer, { HISTORY_LIMIT, initialHistoryState } from '../historyReducer'
import { commitEllipse, undo, redo, clearCanvas } from '../../actions/historyActions'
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

const validEllipseArb = fc
  .record({
    type: fc.constant('ellipse'),
    x1: fc.integer({ min: 0, max: 699 }),
    y1: fc.integer({ min: 0, max: 499 }),
    x2: fc.integer({ min: -200, max: 900 }),
    y2: fc.integer({ min: -200, max: 700 }),
    color: fc.constantFrom('black', 'red', '#00ff00'),
    size: fc.integer({ min: 1, max: 100 }),
  })
  .filter((e) => e.x1 !== e.x2 && e.y1 !== e.y2)

const entryArb = fc.oneof(
  strokeArb,
  validEllipseArb,
  fc.constant({ type: 'fill', x: 1, y: 1, color: 'red' }),
  fc.constant({ type: 'clear' })
)

const historyStateArb = fc
  .record({
    undoStack: fc.array(entryArb, { maxLength: HISTORY_LIMIT }),
    redoStack: fc.array(entryArb, { maxLength: HISTORY_LIMIT }),
    baseHasContent: fc.boolean(),
    strokeActive: fc.boolean(),
  })
  .map((s) => ({ ...initialHistoryState, ...s }))

const fullHistoryArb = fc
  .record({
    undoStack: fc.array(entryArb, { minLength: HISTORY_LIMIT, maxLength: HISTORY_LIMIT }),
    redoStack: fc.array(entryArb, { maxLength: 5 }),
    baseHasContent: fc.boolean(),
    strokeActive: fc.boolean(),
  })
  .map((s) => ({ ...initialHistoryState, ...s }))

const badNumbers = [NaN, Infinity, -Infinity, '5', null, undefined]

const invalidEllipseArb = fc.oneof(
  fc.tuple(validEllipseArb, fc.constantFrom('x1', 'y1', 'x2', 'y2'), fc.constantFrom(...badNumbers)).map(
    ([e, key, v]) => ({ ...e, [key]: v })
  ),
  validEllipseArb.map((e) => ({ ...e, x1: -1 })),
  validEllipseArb.map((e) => ({ ...e, x1: 700 })),
  validEllipseArb.map((e) => ({ ...e, y1: 500 })),
  validEllipseArb.map((e) => ({ ...e, x2: e.x1 })),
  validEllipseArb.map((e) => ({ ...e, y2: e.y1 })),
  validEllipseArb.map((e) => ({ ...e, color: '' })),
  validEllipseArb.map((e) => ({ ...e, color: 'a'.repeat(65) })),
  validEllipseArb.map((e) => ({ ...e, size: 0 })),
  validEllipseArb.map((e) => ({ ...e, size: 101 })),
  validEllipseArb.map((e) => ({ ...e, type: 'stroke' })),
  fc.constantFrom(null, undefined, 5, 'ellipse', [])
)

// Feature: ellipse-tool, Property 7: Committing an ellipse pushes one entry and respects the limit
// **Validates: Requirements 8.1, 9.1, 9.2, 9.6**
describe('Feature: ellipse-tool, Property 7', () => {
  it('pushes one entry, empties redo, caps at 50 and clears strokeActive', () => {
    fc.assert(
      fc.property(historyStateArb, validEllipseArb, (state, ellipse) => {
        const next = reducer(state, commitEllipse(ellipse))
        expect(next.undoStack[next.undoStack.length - 1]).toEqual(ellipse)
        expect(next.redoStack).toEqual([])
        expect(next.strokeActive).toBe(false)
        expect(next.undoStack.length).toBe(Math.min(state.undoStack.length + 1, HISTORY_LIMIT))
      }),
      { numRuns: 100 }
    )
  })

  it('evicts the oldest entry when full and marks the base as having content', () => {
    fc.assert(
      fc.property(fullHistoryArb, validEllipseArb, (state, ellipse) => {
        const next = reducer(state, commitEllipse(ellipse))
        expect(next.evicted).toEqual(state.undoStack[0])
        expect(next.undoStack.length).toBe(HISTORY_LIMIT)
        expect(next.undoStack.slice(0, -1)).toEqual(state.undoStack.slice(1))
        if (state.undoStack[0].type === 'ellipse') expect(next.baseHasContent).toBe(true)
      }),
      { numRuns: 100 }
    )
  })
})

// Feature: ellipse-tool, Property 8: Invalid ellipse entries leave the stacks unchanged
// **Validates: Requirements 10.3**
describe('Feature: ellipse-tool, Property 8', () => {
  it('ignores invalid payloads and ends the drag', () => {
    fc.assert(
      fc.property(historyStateArb, invalidEllipseArb, (state, bad) => {
        const next = reducer(state, commitEllipse(bad))
        expect(next.undoStack).toEqual(state.undoStack)
        expect(next.redoStack).toEqual(state.redoStack)
        expect(next.strokeActive).toBe(false)
      }),
      { numRuns: 100 }
    )
  })
})

// Feature: ellipse-tool, Property 9: History requests are ignored during a drag
// **Validates: Requirements 8.7**
describe('Feature: ellipse-tool, Property 9', () => {
  it('ignores UNDO, REDO and CLEAR_CANVAS while strokeActive', () => {
    fc.assert(
      fc.property(historyStateArb, (base) => {
        const state = { ...base, strokeActive: true }
        for (const action of [undo(), redo(), clearCanvas()]) {
          const next = reducer(state, action)
          expect(next.undoStack).toEqual(state.undoStack)
          expect(next.redoStack).toEqual(state.redoStack)
          expect(next.baseHasContent).toBe(state.baseHasContent)
        }
      }),
      { numRuns: 100 }
    )
  })
})

// **Validates: Requirements 9.4, 9.5**
describe('ellipse after a Reset', () => {
  it('survives undo and redo in the replay plan', () => {
    const stroke = {
      type: 'stroke',
      points: [{ x: 1, y: 1 }],
      brushSize: 5,
      brushColor: 'black',
      tool: 'brush',
    }
    const ellipse = { type: 'ellipse', x1: 10, y1: 10, x2: 100, y2: 80, color: 'red', size: 4 }
    const extra = { type: 'ellipse', x1: 20, y1: 20, x2: 60, y2: 90, color: 'blue', size: 2 }

    let state = reducer(initialHistoryState, { type: 'COMMIT_STROKE', payload: stroke })
    state = reducer(state, clearCanvas())
    state = reducer(state, commitEllipse(ellipse))
    state = reducer(state, commitEllipse(extra))
    expect(getReplayPlan(state).entries).toEqual([ellipse, extra])

    state = reducer(state, undo())
    expect(getReplayPlan(state).entries).toEqual([ellipse])

    state = reducer(state, redo())
    expect(getReplayPlan(state).entries).toEqual([ellipse, extra])
    expect(getReplayPlan(state).useBase).toBe(false)
  })
})
