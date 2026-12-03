import fc from 'fast-check'
import brushReducer from '../brushReducer'
import { setActiveTool } from '../../actions/brushActions'

// Feature: eraser-tool, Property 2: Reselecting the active tool is a no-op
// **Validates: Requirements 1.6, 4.3, 4.4**
describe('Feature: eraser-tool, Property 2', () => {
  const colorArb = fc.oneof(
    fc.constantFrom('black', 'white', 'red', '#ff00aa'),
    fc.string({ minLength: 1 })
  )
  const stateArb = fc.record({
    brushSize: fc.integer({ min: 1, max: 100 }),
    brushColor: colorArb,
    activeTool: fc.constantFrom('brush', 'eraser'),
    savedBrushColor: fc.oneof(fc.constant(null), colorArb),
  })

  it('dispatching setActiveTool(activeTool) returns a deep-equal state', () => {
    fc.assert(
      fc.property(stateArb, (state) => {
        const next = brushReducer(state, setActiveTool(state.activeTool))
        expect(next).toEqual(state)
      }),
      { numRuns: 100 }
    )
  })
})
