import fc from 'fast-check'
import { floodFill } from '../fill'

// Feature: fill-tool, Property 1: Flood fill matches the reference region
// **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 7.3**

const key = (p) => p.join(',')

// Reference oracle: BFS over 4-connected pixels with exactly the seed color.
function referenceRegion(grid, width, height, x, y) {
  const target = key(grid[y * width + x])
  const seen = new Set([y * width + x])
  const queue = [[x, y]]
  while (queue.length) {
    const [cx, cy] = queue.shift()
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx
      const ny = cy + dy
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
      const idx = ny * width + nx
      if (seen.has(idx) || key(grid[idx]) !== target) continue
      seen.add(idx)
      queue.push([nx, ny])
    }
  }
  return seen
}

// Few distinct colors so that regions are interesting.
const paletteArb = fc.constantFrom(
  [0, 0, 0, 0],
  [255, 255, 255, 255],
  [255, 0, 0, 255],
  [0, 0, 255, 128]
)

const caseArb = fc
  .record({ width: fc.integer({ min: 1, max: 8 }), height: fc.integer({ min: 1, max: 8 }) })
  .chain(({ width, height }) =>
    fc.record({
      width: fc.constant(width),
      height: fc.constant(height),
      grid: fc.array(paletteArb, { minLength: width * height, maxLength: width * height }),
      x: fc.integer({ min: 0, max: width - 1 }),
      y: fc.integer({ min: 0, max: height - 1 }),
      fillColor: fc.oneof(paletteArb, fc.constant([10, 200, 30, 255]))
    })
  )

describe('floodFill (Property 1)', () => {
  it('changes exactly the 4-connected region of the seed color', () => {
    fc.assert(
      fc.property(caseArb, ({ width, height, grid, x, y, fillColor }) => {
        const data = new Uint8ClampedArray(width * height * 4)
        grid.forEach((p, i) => data.set(p, i * 4))
        const original = Uint8ClampedArray.from(data)

        const region = referenceRegion(grid, width, height, x, y)
        const noOp = key(grid[y * width + x]) === key(fillColor)
        const expectedChanged = noOp ? 0 : region.size

        const changed = floodFill({ width, height, data }, x, y, fillColor)

        expect(changed).toBe(expectedChanged)
        for (let i = 0; i < width * height; i++) {
          const expected = !noOp && region.has(i) ? fillColor : grid[i]
          expect(Array.from(data.subarray(i * 4, i * 4 + 4))).toEqual(expected)
        }
        if (noOp) expect(Array.from(data)).toEqual(Array.from(original))
      }),
      { numRuns: 200 }
    )
  })
})
