import fc from 'fast-check'
import brushReducer from '../brushReducer'
import {setActiveTool} from '../../actions/brushActions'

const colorArb = fc.oneof(
  fc.constantFrom('black', 'white', 'red', '#ffffff', '#123456'),
  fc.string({minLength: 1, maxLength: 12}),
)

const stateArb = fc.record({
  brushSize: fc.integer({min: 1, max: 100}),
  brushColor: colorArb,
  activeTool: fc.constantFrom('brush', 'eraser'),
  savedBrushColor: fc.option(colorArb, {nil: null}),
})

describe('brushReducer tool switch', () => {
  // Feature: eraser-tool, Property 3: Tool switches preserve unrelated state
  // **Validates: Requirements 1.7**
  it('keeps brushSize and only changes activeTool, brushColor, savedBrushColor on a tool switch', () => {
    fc.assert(
      fc.property(stateArb, (state) => {
        const target = state.activeTool === 'brush' ? 'eraser' : 'brush'
        const next = brushReducer(state, setActiveTool(target))

        expect(next.brushSize).toBe(state.brushSize)
        expect(next.activeTool).toBe(target)

        const allowed = ['activeTool', 'brushColor', 'savedBrushColor']
        const keys = new Set([...Object.keys(state), ...Object.keys(next)])
        for (const key of keys) {
          if (!allowed.includes(key)) {
            expect(next[key]).toEqual(state[key])
          }
        }
      }),
      {numRuns: 100},
    )
  })
})
