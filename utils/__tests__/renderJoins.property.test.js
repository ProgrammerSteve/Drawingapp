import fc from 'fast-check'
import { getStrokeColor, renderDot, renderSegment, renderStroke } from '../draw'

// Feature: stroke-turn-gaps-fix, Property 1: Bug Condition - Join Points Have No Filling Disc
// **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 2.3, 2.4**

// Recording mock 2D context. Each `fill` records the disc from the preceding `arc`
// together with the fillStyle in effect.
function createRecordingContext() {
  const state = { fillStyle: undefined, strokeStyle: undefined, lineWidth: undefined }
  const calls = { arc: [], fill: [], moveTo: [], lineTo: [], stroke: [] }
  const discs = []
  let lastArc = null
  const ctx = {}
  for (const prop of Object.keys(state)) {
    Object.defineProperty(ctx, prop, {
      get: () => state[prop],
      set: (v) => {
        state[prop] = v
      },
    })
  }
  ctx.beginPath = () => {}
  ctx.moveTo = (x, y) => calls.moveTo.push({ x, y })
  ctx.lineTo = (x, y) => calls.lineTo.push({ x, y })
  ctx.stroke = () => calls.stroke.push({ color: state.strokeStyle, width: state.lineWidth })
  ctx.arc = (x, y, r) => {
    lastArc = { x, y, r }
    calls.arc.push(lastArc)
  }
  ctx.fill = () => {
    calls.fill.push(state.fillStyle)
    if (lastArc) discs.push({ ...lastArc, color: state.fillStyle })
  }
  return { ctx, calls, discs }
}

const BOUNDS = { width: 1000, height: 1000 }

const hasDisc = (discs, point, brushSize, color) =>
  discs.some(
    (d) =>
      Math.abs(d.x - point.x) < 1e-9 &&
      Math.abs(d.y - point.y) < 1e-9 &&
      d.r === brushSize / 2 &&
      d.color === color
  )

const missingJoins = (discs, stroke) => {
  const color = getStrokeColor(stroke.tool, stroke.brushColor)
  const missing = []
  for (let i = 1; i < stroke.points.length - 1; i++) {
    if (!hasDisc(discs, stroke.points[i], stroke.brushSize, color)) missing.push(i)
  }
  return missing
}

// Live drawing as done in pages/index.js: dot on press, segment per move, dot on release.
function renderLive(ctx, bounds, stroke) {
  const { points, brushSize, brushColor, tool } = stroke
  const color = getStrokeColor(tool, brushColor)
  renderDot(ctx, points[0], brushSize, color)
  for (let i = 1; i < points.length; i++) {
    renderSegment(ctx, bounds, points[i - 1], points[i], brushSize, color)
  }
  renderDot(ctx, points[points.length - 1], brushSize, color)
}

const cross = (a, b, c) => (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
const hasTurn = (points) => {
  for (let i = 1; i < points.length - 1; i++) {
    if (cross(points[i - 1], points[i], points[i + 1]) !== 0) return true
  }
  return false
}

const coord = fc.integer({ min: 0, max: 1000 })
const strokeArb = fc
  .record({
    points: fc.array(fc.record({ x: coord, y: coord }), { minLength: 3, maxLength: 25 }),
    brushSize: fc.integer({ min: 1, max: 54 }),
    brushColor: fc.constantFrom('#ff0000', '#00ff00', '#123456', 'black'),
    tool: fc.constantFrom('brush', 'eraser'),
  })
  .filter((s) => hasTurn(s.points))

const makeStroke = (points, brushSize = 54) => ({ points, brushSize, brushColor: '#ff0000', tool: 'brush' })

describe('renderStroke join discs (bug condition)', () => {
  it('right angle: disc at the corner', () => {
    const stroke = makeStroke([{ x: 100, y: 100 }, { x: 200, y: 100 }, { x: 200, y: 200 }])
    const { ctx, discs } = createRecordingContext()
    renderStroke(ctx, BOUNDS, stroke)
    expect(missingJoins(discs, stroke)).toEqual([])
  })

  it('circle sampled at ~20 points: disc at every interior point', () => {
    const points = Array.from({ length: 20 }, (_, i) => ({
      x: 500 + 200 * Math.cos((2 * Math.PI * i) / 20),
      y: 500 + 200 * Math.sin((2 * Math.PI * i) / 20),
    }))
    const stroke = makeStroke(points)
    const { ctx, discs } = createRecordingContext()
    renderStroke(ctx, BOUNDS, stroke)
    expect(missingJoins(discs, stroke)).toEqual([])
  })

  it('near-straight stroke: disc at the slight bend', () => {
    const stroke = makeStroke([{ x: 100, y: 100 }, { x: 200, y: 101 }, { x: 300, y: 100 }])
    const { ctx, discs } = createRecordingContext()
    renderStroke(ctx, BOUNDS, stroke)
    expect(missingJoins(discs, stroke)).toEqual([])
  })

  it('live path draws the same join discs as the replay', () => {
    const stroke = makeStroke([{ x: 100, y: 100 }, { x: 200, y: 100 }, { x: 200, y: 200 }])
    const live = createRecordingContext()
    renderLive(live.ctx, BOUNDS, stroke)
    expect(missingJoins(live.discs, stroke)).toEqual([])
    const replay = createRecordingContext()
    renderStroke(replay.ctx, BOUNDS, stroke)
    expect(missingJoins(replay.discs, stroke)).toEqual([])
  })

  it('property: every interior point gets a disc (replay and live)', () => {
    fc.assert(
      fc.property(strokeArb, (stroke) => {
        const replay = createRecordingContext()
        renderStroke(replay.ctx, BOUNDS, stroke)
        expect(missingJoins(replay.discs, stroke)).toEqual([])

        const live = createRecordingContext()
        renderLive(live.ctx, BOUNDS, stroke)
        expect(missingJoins(live.discs, stroke)).toEqual([])
      }),
      { numRuns: 100 }
    )
  })
})
