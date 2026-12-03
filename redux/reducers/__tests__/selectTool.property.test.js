import fc from 'fast-check'
import brushReducer from '../brushReducer'
import {setActiveTool} from '../../actions/brushActions'

// Feature: eraser-tool, Property 1: Selecting a tool sets it as active
// **Validates: Requirements 1.2, 1.3**
describe('Feature: eraser-tool, Property 1: Selecting a tool sets it as active', () => {
  const toolArb = fc.constantFrom('brush', 'eraser')
  const stateArb = fc.record({
    brushSize: fc.integer({min: 1, max: 100}),
    brushColor: fc.string({minLength: 1}),
    activeTool: toolArb,
    savedBrushColor: fc.option(fc.string({minLength: 1}), {nil: null}),
  })

  it('sets activeTool to the selected tool from any state', () => {
    fc.assert(
      fc.property(stateArb, toolArb, (state, tool) => {
        const next = brushReducer(state, setActiveTool(tool))
        expect(next.activeTool).toBe(tool)
      }),
      {numRuns: 100}
    )
  })
})
