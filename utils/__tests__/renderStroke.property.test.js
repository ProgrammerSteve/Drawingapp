import fc from 'fast-check'
import { getStrokeColor, renderStroke } from '../draw'

// Feature: undo-redo, Property 13: Replay uses the recorded stroke attributes
// **Validates: Requirements 7.2**

// Mock 2D context that records every method call and property assignment.
function createRecordingContext(initial) {
  const log = []
  const state = { ...initial }
  const ctx = {}
  for (const prop of ['fillStyle', 'strokeStyle', 'lineWidth']) {
    Object.defineProperty(ctx, prop, {
      get: () => state[prop],
      set: (v) => {
        state[prop] = v
        log.push(['set', prop, v])
      },
    })
  }
  for (const method of ['beginPath', 'moveTo', 'lineTo', 'stroke', 'arc', 'fill', 'fillRect']) {
    ctx[method] = (...args) => {
      // Only the style the operation actually uses is recorded.
      const used =
        method === 'fill' ? [state.fillStyle] : method === 'stroke' ? [state.strokeStyle, state.lineWidth] : []
      log.push(['call', method, ...args, ...used])
    }
  }
  return { ctx, log }
}

const colorArb = fc.oneof(
  fc.string(),
  fc.integer({ min: 0, max: 0xffffff }).map((n) => '#' + n.toString(16).padStart(6, '0')),
  fc.constantFrom('black', 'white', 'red', '#ffffff')
)
const coord = fc.double({ min: -500, max: 1500, noNaN: true, noDefaultInfinity: true })
const strokeArb = fc.record({
  points: fc.array(fc.record({ x: coord, y: coord }), { minLength: 1, maxLength: 30 }),
  brushSize: fc.integer({ min: 1, max: 100 }),
  brushColor: colorArb,
  tool: fc.constantFrom('brush', 'eraser'),
})
const initialArb = fc.record({
  fillStyle: colorArb,
  strokeStyle: colorArb,
  lineWidth: fc.integer({ min: 0, max: 200 }),
})
const boundsArb = fc.record({
  width: fc.integer({ min: 1, max: 2000 }),
  height: fc.integer({ min: 1, max: 2000 }),
})

describe('renderStroke (Property 13)', () => {
  it('uses only the recorded size and color, independent of initial context state', () => {
    fc.assert(
      fc.property(strokeArb, boundsArb, initialArb, initialArb, (stroke, bounds, init1, init2) => {
        const a = createRecordingContext(init1)
        const b = createRecordingContext(init2)
        renderStroke(a.ctx, bounds, stroke)
        renderStroke(b.ctx, bounds, stroke)

        // Identical call sequence regardless of initial state.
        expect(a.log).toEqual(b.log)

        const color = getStrokeColor(stroke.tool, stroke.brushColor)
        for (const entry of a.log) {
          if (entry[0] === 'set') {
            const [, prop, value] = entry
            if (prop === 'lineWidth') expect(value).toBe(stroke.brushSize)
            else expect(value).toBe(color)
          } else if (entry[1] === 'arc') {
            expect(entry[4]).toBe(stroke.brushSize * 0.5)
          }
        }
      }),
      { numRuns: 100 }
    )
  })
})
