import fc from 'fast-check'
import { getReplayPlan } from '../history'

const pointArb = fc.record({
  x: fc.double({ min: 0, max: 699, noNaN: true }),
  y: fc.double({ min: 0, max: 499, noNaN: true }),
})

const colorArb = fc.integer({ min: 0, max: 0xffffff }).map((n) => '#' + n.toString(16).padStart(6, '0'))

const strokeArb = fc.record({
  type: fc.constant('stroke'),
  points: fc.array(pointArb, { minLength: 1, maxLength: 10 }),
  brushSize: fc.integer({ min: 1, max: 100 }),
  brushColor: colorArb,
  tool: fc.constantFrom('brush', 'eraser'),
})

const fillArb = fc.record({
  type: fc.constant('fill'),
  x: fc.integer({ min: 0, max: 699 }),
  y: fc.integer({ min: 0, max: 499 }),
  color: colorArb,
})

const ellipseArb = fc.record({
  type: fc.constant('ellipse'),
  x1: fc.integer({ min: 0, max: 699 }),
  y1: fc.integer({ min: 0, max: 499 }),
  x2: fc.integer({ min: -100, max: 800 }),
  y2: fc.integer({ min: -100, max: 600 }),
  color: colorArb,
  size: fc.integer({ min: 1, max: 100 }),
})

const clearArb = fc.constant({ type: 'clear' })

const entryArb = fc.oneof(strokeArb, fillArb, ellipseArb, clearArb)

// Feature: ellipse-tool, Property 12: A clear isolates earlier entries
// **Validates: Requirements 9.3**
describe('getReplayPlan with ellipses (Property 12)', () => {
  it('contains only entries after the last clear, keeps ellipses in order, and none from before', () => {
    fc.assert(
      fc.property(
        fc.array(entryArb, { maxLength: 50 }),
        clearArb,
        fc.array(fc.oneof(strokeArb, fillArb, ellipseArb), { maxLength: 20 }),
        fc.boolean(),
        (prefix, clear, suffix, baseHasContent) => {
          const undoStack = [...prefix, clear, ...suffix]
          const plan = getReplayPlan({ undoStack, baseHasContent })
          expect(plan.useBase).toBe(false)
          expect(plan.entries).toHaveLength(suffix.length)
          plan.entries.forEach((e, i) => expect(e).toBe(suffix[i]))
          const before = new Set(prefix)
          expect(plan.entries.some((e) => before.has(e))).toBe(false)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('returns an empty plan when an ellipse is followed by a clear', () => {
    fc.assert(
      fc.property(fc.array(fc.oneof(strokeArb, fillArb, ellipseArb), { minLength: 1, maxLength: 20 }), fc.boolean(), (prefix, baseHasContent) => {
        const plan = getReplayPlan({ undoStack: [...prefix, { type: 'clear' }], baseHasContent })
        expect(plan).toEqual({ useBase: false, entries: [] })
      }),
      { numRuns: 100 }
    )
  })
})
