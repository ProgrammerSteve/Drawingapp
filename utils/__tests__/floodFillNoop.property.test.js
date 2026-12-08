/**
 * Feature: fill-tool, Property 2: Ineffective fills change nothing
 * **Validates: Requirements 2.8, 2.9, 3.1, 3.2**
 */
import fc from 'fast-check'
import { floodFill } from '../fill'

const palette = [
  [0, 0, 0, 0],
  [255, 255, 255, 255],
  [255, 0, 0, 255],
  [0, 0, 255, 255],
]

const gridArb = fc
  .record({ width: fc.integer({ min: 1, max: 12 }), height: fc.integer({ min: 1, max: 12 }) })
  .chain(({ width, height }) =>
    fc
      .array(fc.integer({ min: 0, max: palette.length - 1 }), {
        minLength: width * height,
        maxLength: width * height,
      })
      .map((idx) => {
        const data = new Uint8ClampedArray(width * height * 4)
        idx.forEach((p, i) => data.set(palette[p], i * 4))
        return { width, height, data }
      })
  )

const colorArb = fc.constantFrom(...palette)

const snapshot = (img) => Array.from(img.data)

describe('Property 2: ineffective fills change nothing', () => {
  it('out-of-bounds clicks return 0 and leave the grid unchanged', () => {
    fc.assert(
      fc.property(
        gridArb,
        colorArb,
        fc.integer({ min: 1, max: 50 }),
        fc.integer({ min: 0, max: 3 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (img, color, offset, mode, frac) => {
          const before = snapshot(img)
          const x = [-offset - frac, img.width + offset, 0, 0][mode]
          const y = [0, 0, -offset - frac, img.height + offset][mode]
          expect(floodFill(img, x, y, color)).toBe(0)
          expect(snapshot(img)).toEqual(before)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('non-finite coordinates return 0 and leave the grid unchanged', () => {
    fc.assert(
      fc.property(
        gridArb,
        colorArb,
        fc.constantFrom(NaN, Infinity, -Infinity),
        fc.integer({ min: 0, max: 2 }),
        (img, color, bad, mode) => {
          const before = snapshot(img)
          const x = mode === 1 ? 0 : bad
          const y = mode === 0 ? 0 : bad
          expect(floodFill(img, x, y, color)).toBe(0)
          expect(snapshot(img)).toEqual(before)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('clicking a pixel already of the fill color returns 0 and changes nothing', () => {
    fc.assert(
      fc.property(
        gridArb,
        fc.nat(),
        fc.nat(),
        fc.double({ min: 0, max: 0.99, noNaN: true }),
        (img, a, b, frac) => {
          const px = a % img.width
          const py = b % img.height
          const o = (py * img.width + px) * 4
          const color = Array.from(img.data.slice(o, o + 4))
          const before = snapshot(img)
          expect(floodFill(img, px + frac, py + frac, color)).toBe(0)
          expect(snapshot(img)).toEqual(before)
        }
      ),
      { numRuns: 100 }
    )
  })
})
