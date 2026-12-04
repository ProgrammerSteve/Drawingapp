import { renderEntry } from '../draw'
import { getReplayPlan } from '../history'

// Smoke test for Requirements 2.4, 6.5, 8.2, 8.3: replay logic stays fast.
// Uses a no-op mock 2D context, so this measures replay logic only, not real canvas speed.

const bounds = { width: 800, height: 600 }

function makeCtx() {
  const noop = () => {}
  return {
    canvas: bounds,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    beginPath: noop,
    arc: noop,
    fill: noop,
    moveTo: noop,
    lineTo: noop,
    stroke: noop,
    fillRect: noop,
    clearRect: noop,
  }
}

function makeStroke(seed) {
  const points = []
  for (let i = 0; i < 200; i++) {
    points.push({ x: (seed * 13 + i * 4) % 900 - 50, y: (seed * 7 + i * 3) % 700 - 50 })
  }
  return {
    type: 'stroke',
    points,
    brushSize: 1 + (seed % 100),
    brushColor: '#336699',
    tool: seed % 5 === 0 ? 'eraser' : 'brush',
  }
}

function replay(ctx, state) {
  const plan = getReplayPlan(state)
  for (const entry of plan.entries) renderEntry(ctx, bounds, entry)
  return plan
}

describe('replay timing', () => {
  const undoStack = Array.from({ length: 50 }, (_, i) => makeStroke(i))

  test('replaying 50 strokes of ~200 points completes well under 100 ms', () => {
    const ctx = makeCtx()
    const start = performance.now()
    const plan = replay(ctx, { undoStack, baseHasContent: false })
    const elapsed = performance.now() - start
    expect(plan.entries).toHaveLength(50)
    expect(elapsed).toBeLessThan(100)
  })

  test('undoing a clear (replaying the earlier strokes) completes well under 100 ms', () => {
    const ctx = makeCtx()
    const withClear = [...undoStack.slice(1), { type: 'clear' }]
    const blank = getReplayPlan({ undoStack: withClear, baseHasContent: false })
    expect(blank.entries).toHaveLength(0)

    const start = performance.now()
    const plan = replay(ctx, { undoStack: withClear.slice(0, -1), baseHasContent: false })
    const elapsed = performance.now() - start
    expect(plan.entries).toHaveLength(49)
    expect(elapsed).toBeLessThan(100)
  })
})
