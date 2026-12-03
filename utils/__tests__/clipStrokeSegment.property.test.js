import fc from 'fast-check'
import { clipStrokeSegment } from '../draw'

// Feature: eraser-tool, Property 6: Stroke segments are clipped to canvas bounds
// **Validates: Requirements 2.5**
describe('Property 6: Stroke segments are clipped to canvas bounds', () => {
  const bounds = fc.record({
    width: fc.integer({ min: 1, max: 2000 }),
    height: fc.integer({ min: 1, max: 2000 }),
  })
  const point = fc.record({
    x: fc.integer({ min: -3000, max: 3000 }),
    y: fc.integer({ min: -3000, max: 3000 }),
  })
  const inside = (p, b) => p.x >= 0 && p.x <= b.width && p.y >= 0 && p.y <= b.height

  it('returns null or a segment whose endpoints lie within the canvas', () => {
    fc.assert(
      fc.property(bounds, point, point, (b, from, to) => {
        const r = clipStrokeSegment(b, from, to)
        if (r === null) return true
        return inside(r.from, b) && inside(r.to, b)
      }),
      { numRuns: 200 }
    )
  })

  it('returns the segment unchanged when both endpoints are inside', () => {
    fc.assert(
      fc.property(
        bounds.chain((b) =>
          fc.tuple(
            fc.constant(b),
            fc.record({ x: fc.integer({ min: 0, max: b.width }), y: fc.integer({ min: 0, max: b.height }) }),
            fc.record({ x: fc.integer({ min: 0, max: b.width }), y: fc.integer({ min: 0, max: b.height }) })
          )
        ),
        ([b, from, to]) => {
          const r = clipStrokeSegment(b, from, to)
          expect(r).toEqual({ from, to })
        }
      ),
      { numRuns: 200 }
    )
  })

  it('returns null when the whole segment lies on one outside side of the canvas', () => {
    fc.assert(
      fc.property(bounds, fc.integer({ min: 1, max: 500 }), point, point, (b, off, p1, p2) => {
        const from = { x: -off - Math.abs(p1.x) % 500, y: p1.y }
        const to = { x: -off - Math.abs(p2.x) % 500, y: p2.y }
        return clipStrokeSegment(b, from, to) === null
      }),
      { numRuns: 200 }
    )
  })
})
