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

const clearArb = fc.constant({ type: 'clear' })

const entryArb = fc.oneof(strokeArb, fillArb, clearArb)

// Feature: fill-tool, Property 12: A clear isolates earlier entries
// **Validates: Requirements 6.4**
describe('getReplayPlan with fills (Property 12)', () => {
  it('contains only stroke and fill entries after the last clear, and none before it', () => {
    fc.assert(
      fc.property(
        fc.array(entryArb, { maxLength: 50 }),
        clearArb,
        fc.array(fc.oneof(strokeArb, fillArb), { maxLength: 20 }),
        fc.boolean(),
        (prefix, clear, suffix, baseHasContent) => {
          const undoStack = [...prefix, clear, ...suffix]
          const plan = getReplayPlan({ undoStack, baseHasContent })
          expect(plan.useBase).toBe(false)
          expect(plan.entries).toHaveLength(suffix.length)
          plan.entries.forEach((e, i) => expect(e).toBe(suffix[i]))
          expect(plan.entries.every((e) => e.type === 'stroke' || e.type === 'fill')).toBe(true)
          const before = new Set(prefix)
          expect(plan.entries.some((e) => before.has(e))).toBe(false)
        }
      ),
      { numRuns: 100 }
    )
  })
})
