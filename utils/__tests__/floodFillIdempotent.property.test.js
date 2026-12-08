import fc from 'fast-check'
import { floodFill } from '../fill'

// Feature: fill-tool, Property 3: Fill is idempotent
// **Validates: Requirements 2.1, 2.8, 5.2**
describe('floodFill idempotence (Property 3)', () => {
  // A small palette makes multi-pixel connected regions likely.
  const paletteArb = fc.constantFrom(
    [0, 0, 0, 0],
    [255, 255, 255, 255],
    [255, 0, 0, 255],
    [0, 0, 255, 128]
  )
  const rgbaArb = fc.oneof(
    paletteArb,
    fc.tuple(
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 }),
      fc.integer({ min: 0, max: 255 })
    )
  )

  const scenarioArb = fc
    .record({
      width: fc.integer({ min: 1, max: 12 }),
      height: fc.integer({ min: 1, max: 12 }),
    })
    .chain(({ width, height }) =>
      fc.record({
        width: fc.constant(width),
        height: fc.constant(height),
        cells: fc.array(paletteArb, { minLength: width * height, maxLength: width * height }),
        x: fc.integer({ min: 0, max: width - 1 }),
        y: fc.integer({ min: 0, max: height - 1 }),
        rgba: rgbaArb,
      })
    )

  it('a second fill with the same click and color changes nothing', () => {
    fc.assert(
      fc.property(scenarioArb, ({ width, height, cells, x, y, rgba }) => {
        const data = new Uint8ClampedArray(width * height * 4)
        cells.forEach((c, i) => data.set(c, i * 4))
        const imageData = { width, height, data }

        floodFill(imageData, x, y, rgba)
        const afterFirst = Array.from(data)

        const second = floodFill(imageData, x, y, rgba)
        expect(second).toBe(0)
        expect(Array.from(data)).toEqual(afterFirst)
      }),
      { numRuns: 100 }
    )
  })
})
