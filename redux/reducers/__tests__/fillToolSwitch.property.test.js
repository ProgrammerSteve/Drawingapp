import fc from 'fast-check'
import brushReducer from '../brushReducer'
import {setActiveTool, setBrushColor} from '../../actions/brushActions'

const colorArb = fc.oneof(
  fc.constantFrom('black', 'white', 'red', '#ffffff', '#123456'),
  fc.string({minLength: 1, maxLength: 12}),
)

const toolArb = fc.constantFrom('brush', 'eraser', 'fill')

const stateArb = fc.record({
  brushSize: fc.integer({min: 1, max: 100}),
  brushColor: colorArb,
  activeTool: toolArb,
  savedBrushColor: fc.option(colorArb, {nil: null}),
})

describe('brushReducer fill tool', () => {
  // Feature: fill-tool, Property 6: Tool switching preserves size and follows the color rules
  // **Validates: Requirements 1.5, 1.6, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7**
  it('preserves brushSize and follows color rules over any tool sequence', () => {
    fc.assert(
      fc.property(stateArb, fc.array(toolArb, {maxLength: 20}), (initial, tools) => {
        let state = initial
        for (const tool of tools) {
          const next = brushReducer(state, setActiveTool(tool))
          expect(next.brushSize).toBe(initial.brushSize)

          if (tool === state.activeTool) {
            expect(next).toBe(state)
          } else if (tool === 'eraser') {
            expect(next.activeTool).toBe('eraser')
            expect(next.savedBrushColor).toBe(state.brushColor)
            expect(next.brushColor).toBe(state.brushColor)
          } else if (state.activeTool === 'eraser') {
            expect(next.activeTool).toBe(tool)
            expect(next.brushColor).toBe(state.savedBrushColor ?? state.brushColor)
            expect(next.savedBrushColor).toBeNull()
          } else {
            expect(next).toEqual({...state, activeTool: tool})
          }
          state = next
        }
      }),
      {numRuns: 100},
    )
  })

  // Feature: fill-tool, Property 7: Color changes apply while fill is active
  // **Validates: Requirements 4.1**
  it('applies SET_BRUSH_COLOR while fill is active', () => {
    fc.assert(
      fc.property(stateArb, colorArb, (state, color) => {
        const next = brushReducer({...state, activeTool: 'fill'}, setBrushColor(color))
        expect(next.brushColor).toBe(color)
        expect(next.activeTool).toBe('fill')
      }),
      {numRuns: 100},
    )
  })
})
