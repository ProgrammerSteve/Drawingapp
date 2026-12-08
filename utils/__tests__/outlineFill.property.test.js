import fc from 'fast-check'
import { getOutlineShape } from '../outline'

const pointerArb = fc.record({
  x: fc.oneof(fc.integer({ min: -500, max: 1500 }), fc.constant(null)),
  y: fc.oneof(fc.integer({ min: -500, max: 1500 }), fc.constant(null)),
  inside: fc.boolean(),
})

// Feature: fill-tool, Property 14: No outline unless the eraser is active
describe('Property 14: No outline unless the eraser is active', () => {
  it('returns null for any non-eraser tool, size and pointer state', () => {
    // **Validates: Requirements 7.4**
    fc.assert(
      fc.property(
        fc.oneof(
          fc.constantFrom('fill', 'brush'),
          fc.string().filter((s) => s !== 'eraser')
        ),
        fc.integer({ min: 1, max: 100 }),
        pointerArb,
        fc.double({ min: 0.1, max: 10, noNaN: true }),
        (activeTool, brushSize, pointer, scale) => {
          expect(getOutlineShape({ activeTool, brushSize, pointer, scale })).toBeNull()
        }
      ),
      { numRuns: 100 }
    )
  })
})

describe('getOutlineShape with the fill tool', () => {
  it('returns null for fill even with the pointer inside the canvas', () => {
    // **Validates: Requirements 7.4**
    const pointer = { x: 10, y: 20, inside: true }
    expect(getOutlineShape({ activeTool: 'fill', brushSize: 10, pointer, scale: 1 })).toBeNull()
  })
})
