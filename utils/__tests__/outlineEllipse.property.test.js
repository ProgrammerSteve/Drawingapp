import fc from 'fast-check'
import { getOutlineShape } from '../outline'

const pointerArb = fc.record({
  x: fc.oneof(fc.integer({ min: -500, max: 1500 }), fc.constant(null)),
  y: fc.oneof(fc.integer({ min: -500, max: 1500 }), fc.constant(null)),
  inside: fc.boolean(),
})

// Feature: ellipse-tool, Property 14: No outline unless the eraser is active
describe('Property 14: No outline unless the eraser is active', () => {
  it('returns null for the ellipse tool with any size and pointer state', () => {
    // **Validates: Requirements 7.6, 11.4**
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100 }),
        pointerArb,
        fc.double({ min: 0.1, max: 10, noNaN: true }),
        (brushSize, pointer, scale) => {
          expect(
            getOutlineShape({ activeTool: 'ellipse', brushSize, pointer, scale })
          ).toBeNull()
        }
      ),
      { numRuns: 100 }
    )
  })

  it('returns null for any non-eraser tool, including ellipse', () => {
    // **Validates: Requirements 7.6, 11.4**
    fc.assert(
      fc.property(
        fc.oneof(
          fc.constantFrom('ellipse', 'fill', 'brush'),
          fc.string().filter((s) => s !== 'eraser')
        ),
        fc.integer({ min: 1, max: 100 }),
        pointerArb,
        (activeTool, brushSize, pointer) => {
          expect(getOutlineShape({ activeTool, brushSize, pointer, scale: 1 })).toBeNull()
        }
      ),
      { numRuns: 100 }
    )
  })
})
