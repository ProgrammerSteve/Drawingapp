import fc from 'fast-check'
import reducer from '../brushReducer'
import {setActiveTool, setBrushColor, setBrushSize} from '../../actions/brushActions'

// Feature: eraser-tool, Property 7: Erasing never mutates the stored brush color
// **Validates: Requirements 2.4**
describe('Feature: eraser-tool, Property 7', () => {
  const nonSwitchingAction = fc.oneof(
    fc.string().map(setBrushColor),
    fc.anything().map(setBrushColor),
    fc.integer({min: -50, max: 500}).map(setBrushSize),
    fc.anything().map(setBrushSize),
    fc.constant({type: '@@UNKNOWN'}),
    // no-op tool switch to the already active tool
    fc.constant(setActiveTool('eraser')),
  )

  it('keeps brushColor and savedBrushColor unchanged while the eraser is active', () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.array(nonSwitchingAction, {maxLength: 30}),
        (color, actions) => {
          let state = reducer(undefined, {type: '@@INIT'})
          state = reducer(state, setBrushColor(color))
          state = reducer(state, setActiveTool('eraser'))
          const stored = state.brushColor
          const saved = state.savedBrushColor
          for (const a of actions) {
            state = reducer(state, a)
            expect(state.activeTool).toBe('eraser')
            expect(state.brushColor).toBe(stored)
            expect(state.savedBrushColor).toBe(saved)
          }
        },
      ),
      {numRuns: 100},
    )
  })
})
