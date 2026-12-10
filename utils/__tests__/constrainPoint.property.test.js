import fc from 'fast-check'
import { constrainPoint } from '../ellipse'

// Feature: ellipse-tool, Property 1: Circle rule
// **Validates: Requirements 4.1, 4.2, 4.3, 4.7**
describe('constrainPoint (Property 1)', () => {
  // Integer coordinates keep the arithmetic exact, so offsets can be compared with toBe.
  const coord = fc.integer({ min: -2000, max: 2000 })
  const pointArb = fc.record({ x: coord, y: coord })
  const sign = (n) => (n < 0 ? -1 : 1)

  it('with shift, both offsets have size max(|dx|, |dy|) and the drag direction (0 counts as +1)', () => {
    fc.assert(
      fc.property(pointArb, pointArb, (anchor, drag) => {
        const dx = drag.x - anchor.x
        const dy = drag.y - anchor.y
        const side = Math.max(Math.abs(dx), Math.abs(dy))
        const result = constrainPoint(anchor, drag, true)
        expect(Math.abs(result.x - anchor.x)).toBe(side)
        expect(Math.abs(result.y - anchor.y)).toBe(side)
        expect(result.x - anchor.x).toBe(sign(dx) * side)
        expect(result.y - anchor.y).toBe(sign(dy) * side)
      }),
      { numRuns: 100 }
    )
  })

  it('without shift, returns the drag point unchanged', () => {
    fc.assert(
      fc.property(pointArb, pointArb, (anchor, drag) => {
        expect(constrainPoint(anchor, drag, false)).toEqual({ x: drag.x, y: drag.y })
      }),
      { numRuns: 100 }
    )
  })

  it('with shift and a drag point equal to the anchor, moves toward positive x and y by 0', () => {
    fc.assert(
      fc.property(pointArb, (anchor) => {
        expect(constrainPoint(anchor, anchor, true)).toEqual({ x: anchor.x, y: anchor.y })
      }),
      { numRuns: 100 }
    )
  })
})
