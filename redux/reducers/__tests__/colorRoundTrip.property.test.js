import fc from 'fast-check'
import reducer from '../brushReducer'
import { setActiveTool } from '../../actions/brushActions'

// Feature: eraser-tool, Property 8: Brush color round-trips through the eraser
// **Validates: Requirements 4.1, 4.2, 4.5, 4.6**
describe('Feature: eraser-tool, Property 8', () => {
  const colorArb = fc.oneof(
    fc.tuple(fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }))
      .map(([r, g, b]) => `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`),
    fc.constantFrom('black', 'white', 'red', 'blue', 'green'),
    fc.string({ minLength: 1 })
  )

  it('restores brushColor after brush -> eraser -> brush', () => {
    fc.assert(
      fc.property(colorArb, fc.integer({ min: 1, max: 100 }), (color, size) => {
        const start = { brushSize: size, brushColor: color, activeTool: 'brush', savedBrushColor: null }
        const erasing = reducer(start, setActiveTool('eraser'))
        expect(erasing.activeTool).toBe('eraser')
        expect(erasing.savedBrushColor).toBe(color)
        const back = reducer(erasing, setActiveTool('brush'))
        expect(back.activeTool).toBe('brush')
        expect(back.brushColor).toBe(color)
        expect(back.savedBrushColor).toBeNull()
      }),
      { numRuns: 100 }
    )
  })
})
