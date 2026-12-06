import fc from 'fast-check'
import { BACKGROUND_COLOR, clipStrokeSegment, getStrokeColor, renderEntry, renderStroke } from '../draw'

// Feature: stroke-turn-gaps-fix, Property 2: Preservation - Non-join rendering unchanged
// **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6**

// Recording 2D context. Style is captured at the time of each fill/stroke.
function createRecordingContext() {
  const log = []
  const state = {}
  const ctx = {}
  for (const prop of ['fillStyle', 'strokeStyle', 'lineWidth']) {
    Object.defineProperty(ctx, prop, { get: () => state[prop], set: (v) => (state[prop] = v) })
  }
  for (const method of ['beginPath', 'moveTo', 'lineTo', 'stroke', 'arc', 'fill', 'fillRect']) {
    ctx[method] = (...args) => {
      const style =
        method === 'fill' ? [state.fillStyle] : method === 'stroke' ? [state.strokeStyle, state.lineWidth] : []
      log.push({ method, args, style })
    }
  }
  return { ctx, log }
}

const colorArb = fc.oneof(
  fc.integer({ min: 0, max: 0xffffff }).map((n) => '#' + n.toString(16).padStart(6, '0')),
  fc.constantFrom('black', 'white', 'red', '#ffffff')
)
const coord = fc.integer({ min: -300, max: 1300 })
const pointArb = fc.record({ x: coord, y: coord })
const boundsArb = fc.record({ width: fc.integer({ min: 1, max: 1000 }), height: fc.integer({ min: 1, max: 1000 }) })
const baseArb = fc.record({
  brushSize: fc.integer({ min: 1, max: 100 }),
  brushColor: colorArb,
  tool: fc.constantFrom('brush', 'eraser'),
})

// Strokes where isBugCondition is false: 1-2 points, or 3+ points with no direction change.
const shortStrokeArb = fc
  .tuple(baseArb, fc.array(pointArb, { minLength: 1, maxLength: 2 }))
  .map(([b, points]) => ({ ...b, points }))
const collinearStrokeArb = fc
  .tuple(
    baseArb,
    pointArb,
    fc.record({ x: fc.integer({ min: -50, max: 50 }), y: fc.integer({ min: -50, max: 50 }) }),
    fc.array(fc.integer({ min: 1, max: 5 }), { minLength: 2, maxLength: 12 })
  )
  .map(([b, start, step, mults]) => {
    const points = [start]
    let k = 0
    for (const m of mults) {
      k += m
      points.push({ x: start.x + step.x * k, y: start.y + step.y * k })
    }
    return { ...b, points }
  })
const nonJoinStrokeArb = fc.oneof(shortStrokeArb, collinearStrokeArb)

// Baseline line calls computed from the original (clip-then-stroke) behavior.
function expectedLines(bounds, points) {
  const out = []
  for (let i = 1; i < points.length; i++) {
    const c = clipStrokeSegment(bounds, points[i - 1], points[i])
    if (c) out.push([c.from.x, c.from.y, c.to.x, c.to.y])
  }
  return out
}

function recordedLines(log) {
  const out = []
  for (let i = 0; i < log.length; i++) {
    if (log[i].method === 'moveTo') {
      const lt = log[i + 1]
      out.push([...log[i].args, ...lt.args])
    }
  }
  return out
}

describe('renderStroke preservation (Property 2)', () => {
  it('single press renders one disc of diameter brushSize at the point', () => {
    fc.assert(
      fc.property(baseArb, pointArb, boundsArb, (b, p, bounds) => {
        const { ctx, log } = createRecordingContext()
        renderStroke(ctx, bounds, { ...b, points: [p] })
        const arcs = log.filter((e) => e.method === 'arc')
        expect(arcs).toHaveLength(1)
        expect(arcs[0].args[0]).toBe(p.x)
        expect(arcs[0].args[1]).toBe(p.y)
        expect(arcs[0].args[2] * 2).toBe(b.brushSize)
        expect(log.filter((e) => e.method === 'stroke' || e.method === 'moveTo')).toHaveLength(0)
        const fills = log.filter((e) => e.method === 'fill')
        expect(fills).toHaveLength(1)
        expect(fills[0].style[0]).toBe(getStrokeColor(b.tool, b.brushColor))
      })
    )
  })

  it('line coordinates, stroke colors and widths match the baseline; first dot is at points[0]', () => {
    fc.assert(
      fc.property(nonJoinStrokeArb, boundsArb, (stroke, bounds) => {
        const { ctx, log } = createRecordingContext()
        renderStroke(ctx, bounds, stroke)
        const color = getStrokeColor(stroke.tool, stroke.brushColor)

        expect(recordedLines(log)).toEqual(expectedLines(bounds, stroke.points))

        const strokes = log.filter((e) => e.method === 'stroke')
        expect(strokes).toHaveLength(expectedLines(bounds, stroke.points).length)
        for (const s of strokes) expect(s.style).toEqual([color, stroke.brushSize])

        const firstArc = log.find((e) => e.method === 'arc')
        expect(firstArc.args[0]).toBe(stroke.points[0].x)
        expect(firstArc.args[1]).toBe(stroke.points[0].y)
        expect(firstArc.args[2] * 2).toBe(stroke.brushSize)
        // Extra discs are allowed, but every disc has the stroke diameter and color.
        for (const a of log.filter((e) => e.method === 'arc')) expect(a.args[2] * 2).toBe(stroke.brushSize)
        for (const f of log.filter((e) => e.method === 'fill')) expect(f.style[0]).toBe(color)
      })
    )
  })

  it('eraser paints with the background color and does not modify the record', () => {
    fc.assert(
      fc.property(nonJoinStrokeArb, boundsArb, (base, bounds) => {
        const stroke = { ...base, tool: 'eraser' }
        const snapshot = JSON.parse(JSON.stringify(stroke))
        const { ctx, log } = createRecordingContext()
        renderStroke(ctx, bounds, stroke)
        expect(stroke).toEqual(snapshot)
        expect(stroke.brushColor).toBe(base.brushColor)
        for (const s of log.filter((e) => e.method === 'stroke')) expect(s.style[0]).toBe(BACKGROUND_COLOR)
        for (const f of log.filter((e) => e.method === 'fill')) expect(f.style[0]).toBe(BACKGROUND_COLOR)
      })
    )
  })

  it('clips: line coordinates stay within bounds and fully-outside segments draw no line', () => {
    fc.assert(
      fc.property(nonJoinStrokeArb, boundsArb, (stroke, bounds) => {
        const { ctx, log } = createRecordingContext()
        renderStroke(ctx, bounds, stroke)
        for (const e of log.filter((e) => e.method === 'moveTo' || e.method === 'lineTo')) {
          expect(e.args[0]).toBeGreaterThanOrEqual(0)
          expect(e.args[0]).toBeLessThanOrEqual(bounds.width)
          expect(e.args[1]).toBeGreaterThanOrEqual(0)
          expect(e.args[1]).toBeLessThanOrEqual(bounds.height)
        }
        const outside = stroke.points.slice(1).filter((p, i) => clipStrokeSegment(bounds, stroke.points[i], p) === null)
        const drawn = log.filter((e) => e.method === 'stroke').length
        expect(drawn).toBe(stroke.points.length - 1 - outside.length)
      })
    )
  })

  it('size, color and tool come only from the stroke record', () => {
    fc.assert(
      fc.property(nonJoinStrokeArb, boundsArb, colorArb, colorArb, (stroke, bounds, c1, c2) => {
        const a = createRecordingContext()
        const b = createRecordingContext()
        a.ctx.fillStyle = c1
        a.ctx.strokeStyle = c1
        a.ctx.lineWidth = 77
        b.ctx.fillStyle = c2
        b.ctx.strokeStyle = c2
        b.ctx.lineWidth = 3
        renderStroke(a.ctx, bounds, stroke)
        renderStroke(b.ctx, bounds, stroke)
        expect(a.log).toEqual(b.log)
      })
    )
  })

  it('clear entry fills the whole canvas with the background color', () => {
    fc.assert(
      fc.property(boundsArb, (bounds) => {
        const { ctx, log } = createRecordingContext()
        let fillStyleAtFill
        const orig = ctx.fillRect
        ctx.fillRect = (...args) => {
          fillStyleAtFill = ctx.fillStyle
          orig(...args)
        }
        renderEntry(ctx, bounds, { type: 'clear' })
        expect(log).toHaveLength(1)
        expect(log[0].args).toEqual([0, 0, bounds.width, bounds.height])
        expect(fillStyleAtFill).toBe(BACKGROUND_COLOR)
      })
    )
  })
})
