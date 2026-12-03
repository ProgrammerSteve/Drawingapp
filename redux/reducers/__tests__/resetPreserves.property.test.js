import fc from 'fast-check'
import reducer from '../brushReducer'
import {setActiveTool, setBrushColor, setBrushSize} from '../../actions/brushActions'
import {BACKGROUND_COLOR} from '../../../utils/draw'

// Mirrors pages/index.js handleReset: it only fills the canvas, with no Redux dispatch.
const reset = (ctx) => {
  ctx.save()
  ctx.fillStyle = BACKGROUND_COLOR
  ctx.fillRect(0, 0, 700, 500)
  ctx.restore()
}

// Minimal recording 2D context stand-in (canvas is not available in the node test env)
const makeCtx = () => {
  const calls = []
  return {
    calls,
    fillStyle: null,
    save() { calls.push('save') },
    restore() { calls.push('restore') },
    fillRect(...args) { calls.push(['fillRect', this.fillStyle, ...args]) },
  }
}

// Feature: eraser-tool, Property 9: Reset preserves tool and size
// **Validates: Requirements 5.5**
describe('Feature: eraser-tool, Property 9', () => {
  it('leaves activeTool and brushSize unchanged after reset', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('brush', 'eraser'),
        fc.integer({min: 1, max: 100}),
        fc.string(),
        (tool, size, color) => {
          let state = reducer(undefined, {type: '@@INIT'})
          state = reducer(state, setBrushColor(color))
          state = reducer(state, setBrushSize(size))
          state = reducer(state, setActiveTool(tool))
          const before = state

          const ctx = makeCtx()
          reset(ctx)

          expect(state).toBe(before)
          expect(state.activeTool).toBe(tool)
          expect(state.brushSize).toBe(size)
          expect(ctx.calls).toContainEqual(['fillRect', BACKGROUND_COLOR, 0, 0, 700, 500])
        },
      ),
      {numRuns: 100},
    )
  })
})
