import fc from 'fast-check'
import brushReducer from '../brushReducer'
import {setActiveTool, setBrushColor, setBrushSize} from '../../actions/brushActions'

const colorArb = fc.oneof(
  fc.constantFrom('black', 'white', 'red', '#ffffff', '#123456'),
  fc.string({minLength: 1, maxLength: 12}),
)

const toolArb = fc.constantFrom('brush', 'eraser', 'fill', 'ellipse')

const stateArb = fc.record({
  brushSize: fc.integer({min: 1, max: 100}),
  brushColor: colorArb,
  activeTool: toolArb,
  savedBrushColor: fc.option(colorArb, {nil: null}),
})

describe('brushReducer ellipse tool', () => {
  // Feature: ellipse-tool, Property 6: Tool switching preserves size and follows the color rules
  // **Validates: Requirements 1.5, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8**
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

  it('applies color and size changes while ellipse is active', () => {
    fc.assert(
      fc.property(stateArb, colorArb, fc.integer({min: 1, max: 100}), (state, color, size) => {
        const base = {...state, activeTool: 'ellipse'}
        const colored = brushReducer(base, setBrushColor(color))
        expect(colored.brushColor).toBe(color)
        expect(colored.activeTool).toBe('ellipse')
        const sized = brushReducer(base, setBrushSize(size))
        expect(sized.brushSize).toBe(size)
        expect(sized.activeTool).toBe('ellipse')
      }),
      {numRuns: 100},
    )
  })
})
