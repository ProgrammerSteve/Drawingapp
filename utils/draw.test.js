import fc from 'fast-check'
import {
  BACKGROUND_COLOR,
  validateBrushSize,
  getStrokeColor,
  clipStrokeSegment,
} from './draw'

describe('validateBrushSize', () => {
  it('accepts integers in [1,100] and rejects others', () => {
    expect(validateBrushSize(1)).toBe(1)
    expect(validateBrushSize('100')).toBe(100)
    expect(validateBrushSize(0)).toBeNull()
    expect(validateBrushSize(101)).toBeNull()
    expect(validateBrushSize(2.5)).toBeNull()
    expect(validateBrushSize('')).toBeNull()
    expect(validateBrushSize('abc')).toBeNull()
    expect(validateBrushSize(null)).toBeNull()
  })

  it('property: valid iff integer in range', () => {
    fc.assert(
      fc.property(fc.integer({ min: -500, max: 500 }), (n) => {
        const expected = n >= 1 && n <= 100 ? n : null
        expect(validateBrushSize(n)).toBe(expected)
        expect(validateBrushSize(String(n))).toBe(expected)
      }),
      { numRuns: 100 }
    )
  })
})

describe('getStrokeColor', () => {
  // Feature: eraser-tool, Property 5
  // **Validates: Requirements 2.1, 2.2, 2.3, 5.2**
  it('eraser yields background, brush yields brush color', () => {
    fc.assert(
      fc.property(fc.string(), (color) => {
        expect(getStrokeColor('eraser', color)).toBe(BACKGROUND_COLOR)
        expect(getStrokeColor('brush', color)).toBe(color)
      }),
      { numRuns: 100 }
    )
  })
})

describe('clipStrokeSegment', () => {
  const inside = (p, b) =>
    p.x >= 0 && p.x <= b.width && p.y >= 0 && p.y <= b.height
  const eps = 1e-6

  it('returns null for a segment fully outside', () => {
    expect(
      clipStrokeSegment({ width: 10, height: 10 }, { x: -5, y: -5 }, { x: -1, y: 20 })
    ).toBeNull()
  })

  // Feature: eraser-tool, Property 6
  // **Validates: Requirements 2.5**
  it('clipped segments lie within bounds and on the original line', () => {
    const pt = fc.record({
      x: fc.integer({ min: -200, max: 400 }),
      y: fc.integer({ min: -200, max: 400 }),
    })
    fc.assert(
      fc.property(
        fc.record({
          width: fc.integer({ min: 1, max: 300 }),
          height: fc.integer({ min: 1, max: 300 }),
        }),
        pt,
        pt,
        (bounds, from, to) => {
          const r = clipStrokeSegment(bounds, from, to)
          if (r === null) return
          expect(inside(r.from, bounds)).toBe(true)
          expect(inside(r.to, bounds)).toBe(true)
          // collinear with the original segment
          const cross = (a, b) => a.x * b.y - a.y * b.x
          const d = { x: to.x - from.x, y: to.y - from.y }
          for (const p of [r.from, r.to]) {
            const v = { x: p.x - from.x, y: p.y - from.y }
            expect(Math.abs(cross(d, v))).toBeLessThan(eps * 1000 + 1e-3)
          }
        }
      ),
      { numRuns: 100 }
    )
  })

  it('leaves fully-inside segments unchanged', () => {
    const r = clipStrokeSegment({ width: 10, height: 10 }, { x: 1, y: 2 }, { x: 8, y: 9 })
    expect(r).toEqual({ from: { x: 1, y: 2 }, to: { x: 8, y: 9 } })
  })
})
