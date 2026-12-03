import fc from 'fast-check'
import { BACKGROUND_COLOR, getStrokeColor } from '../draw'

// Feature: eraser-tool, Property 5: Draw color is determined solely by the active tool
// **Validates: Requirements 2.1, 2.2, 2.3, 5.2**
describe('getStrokeColor (Property 5)', () => {
  const colorArb = fc.oneof(
    fc.string(),
    fc.integer({ min: 0, max: 0xffffff }).map((n) => '#' + n.toString(16).padStart(6, '0')),
    fc.constantFrom('black', 'white', 'red', BACKGROUND_COLOR)
  )

  it('returns BACKGROUND_COLOR for the eraser regardless of brush color', () => {
    fc.assert(
      fc.property(colorArb, (brushColor) => {
        expect(getStrokeColor('eraser', brushColor)).toBe(BACKGROUND_COLOR)
      }),
      { numRuns: 100 }
    )
  })

  it('returns the brush color for the brush tool', () => {
    fc.assert(
      fc.property(colorArb, (brushColor) => {
        expect(getStrokeColor('brush', brushColor)).toBe(brushColor)
      }),
      { numRuns: 100 }
    )
  })

  it('depends only on tool and brush color across both tools', () => {
    fc.assert(
      fc.property(fc.constantFrom('brush', 'eraser'), colorArb, (tool, brushColor) => {
        const expected = tool === 'eraser' ? BACKGROUND_COLOR : brushColor
        expect(getStrokeColor(tool, brushColor)).toBe(expected)
      }),
      { numRuns: 100 }
    )
  })
})
