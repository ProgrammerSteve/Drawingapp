import {
  INITIAL_POINTER_STATE,
  getOutlineShape,
  drawOutline,
} from '../outline'

function makeCtx() {
  const calls = []
  const ctx = {}
  ;['clearRect', 'beginPath', 'arc', 'stroke', 'fill'].forEach((name) => {
    ctx[name] = (...args) => calls.push(name)
  })
  return { ctx, calls }
}

describe('outline module', () => {
  const bounds = { width: 100, height: 100 }

  test('initial pointer state yields no shape (Req 1.8)', () => {
    const shape = getOutlineShape({
      activeTool: 'eraser',
      brushSize: 10,
      pointer: INITIAL_POINTER_STATE,
    })
    expect(shape).toBeNull()
  })

  test('drawOutline strokes an arc and never fills (Req 2.3)', () => {
    const { ctx, calls } = makeCtx()
    const shape = getOutlineShape({
      activeTool: 'eraser',
      brushSize: 10,
      pointer: { x: 20, y: 30, inside: true },
    })
    drawOutline(ctx, bounds, shape)
    expect(calls).toContain('arc')
    expect(calls).toContain('stroke')
    expect(calls).not.toContain('fill')
  })

  test('drawOutline with null shape only clears', () => {
    const { ctx, calls } = makeCtx()
    drawOutline(ctx, bounds, null)
    expect(calls).toEqual(['clearRect'])
  })
})
