/**
 * Feature: ellipse-tool, Property 2: Ellipse geometry and corner symmetry
 * **Validates: Requirements 3.2, 3.3, 3.4, 3.6**
 */
import fc from 'fast-check'
import { getEllipseGeometry } from '../ellipse'

// Quarter-pixel coordinates are exact in binary floating point.
const coord = fc.integer({ min: -8000, max: 8000 }).map((n) => n / 4)

// Two corners with different x and different y values.
const cornersArb = fc
  .tuple(coord, coord, coord, coord)
  .filter(([x1, y1, x2, y2]) => x1 !== x2 && y1 !== y2)

describe('Property 2: Ellipse geometry and corner symmetry', () => {
  it('centers at the midpoint with semi-axes of half the absolute differences', () => {
    fc.assert(
      fc.property(cornersArb, ([x1, y1, x2, y2]) => {
        const g = getEllipseGeometry(x1, y1, x2, y2)
        expect(g.cx).toBeCloseTo((x1 + x2) / 2, 9)
        expect(g.cy).toBeCloseTo((y1 + y2) / 2, 9)
        expect(g.rx).toBeCloseTo(Math.abs(x2 - x1) / 2, 9)
        expect(g.ry).toBeCloseTo(Math.abs(y2 - y1) / 2, 9)
        expect(g.rx).toBeGreaterThan(0)
        expect(g.ry).toBeGreaterThan(0)
      }),
      { numRuns: 200 }
    )
  })

  it('returns an equal geometry for either corner order and all four corner pairings', () => {
    fc.assert(
      fc.property(cornersArb, ([x1, y1, x2, y2]) => {
        const base = getEllipseGeometry(x1, y1, x2, y2)
        // Opposite corner order
        expect(getEllipseGeometry(x2, y2, x1, y1)).toEqual(base)
        // The other diagonal of the same box
        expect(getEllipseGeometry(x1, y2, x2, y1)).toEqual(base)
        expect(getEllipseGeometry(x2, y1, x1, y2)).toEqual(base)
      }),
      { numRuns: 200 }
    )
  })
})
