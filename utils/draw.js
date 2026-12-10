import { applyFill, isValidFillEntry } from './fill'
import { renderEllipse, isValidEllipseEntry } from './ellipse'

export const draw = (ctx, frameCount) => {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.fillStyle = '#000000'
  ctx.beginPath()
  ctx.arc(50, 100, 20*Math.sin(frameCount*0.05)**2, 0, 2*Math.PI)
  ctx.fill()
}

export const BACKGROUND_COLOR = '#ffffff'

export const CANVAS_WIDTH = 700
export const CANVAS_HEIGHT = 500
export const CANVAS_BOUNDS = { width: CANVAS_WIDTH, height: CANVAS_HEIGHT }

const MIN_BRUSH_SIZE = 1
export const MAX_BRUSH_SIZE = 100

// Returns the parsed integer if rawValue is an integer in [1, 100], else null.
export function validateBrushSize(rawValue) {
  let n
  if (typeof rawValue === 'number') {
    n = rawValue
  } else if (typeof rawValue === 'string' && /^\s*\d+\s*$/.test(rawValue)) {
    n = parseInt(rawValue, 10)
  } else {
    return null
  }
  if (!Number.isInteger(n) || n < MIN_BRUSH_SIZE || n > MAX_BRUSH_SIZE) {
    return null
  }
  return n
}

// The eraser paints with the background color; the brush uses its own color.
export function getStrokeColor(activeTool, brushColor) {
  return activeTool === 'eraser' ? BACKGROUND_COLOR : brushColor
}

// Clips segment [fromPoint, toPoint] to [0,width] x [0,height] (Liang-Barsky).
// Returns { from, to } or null if the segment lies entirely outside.
export function clipStrokeSegment(bounds, fromPoint, toPoint) {
  const { width, height } = bounds
  const dx = toPoint.x - fromPoint.x
  const dy = toPoint.y - fromPoint.y
  let t0 = 0
  let t1 = 1

  const p = [-dx, dx, -dy, dy]
  const q = [fromPoint.x, width - fromPoint.x, fromPoint.y, height - fromPoint.y]

  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return null
    } else {
      const t = q[i] / p[i]
      if (p[i] < 0) {
        if (t > t1) return null
        if (t > t0) t0 = t
      } else {
        if (t < t0) return null
        if (t < t1) t1 = t
      }
    }
  }

  const clampX = (x) => Math.min(Math.max(x, 0), width)
  const clampY = (y) => Math.min(Math.max(y, 0), height)
  return {
    from: {
      x: clampX(fromPoint.x + t0 * dx),
      y: clampY(fromPoint.y + t0 * dy),
    },
    to: {
      x: clampX(fromPoint.x + t1 * dx),
      y: clampY(fromPoint.y + t1 * dy),
    },
  }
}

// --- Stroke rendering helpers (shared by live drawing and history replay) ---

// Fills a circle of diameter `size` at `point`.
export function renderDot(ctx, point, size, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(point.x, point.y, size * 0.5, 0, 2 * Math.PI)
  ctx.fill()
}

// Draws the segment from `from` to `to`, clipped to the canvas bounds.
export function renderSegment(ctx, bounds, from, to, size, color) {
  const clipped = clipStrokeSegment(bounds, from, to)
  if (clipped !== null) {
    ctx.lineWidth = size
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.moveTo(clipped.from.x, clipped.from.y)
    ctx.lineTo(clipped.to.x, clipped.to.y)
    ctx.stroke()
  }
  // Join disc at the true (unclipped) end point fills the wedge between segments.
  renderDot(ctx, to, size, color)
}

// Draws a recorded stroke. Size, color and tool come only from the record.
export function renderStroke(ctx, bounds, stroke) {
  const { points, brushSize, brushColor, tool } = stroke
  if (!points || points.length === 0) return
  const color = getStrokeColor(tool, brushColor)
  renderDot(ctx, points[0], brushSize, color)
  for (let i = 1; i < points.length; i++) {
    renderSegment(ctx, bounds, points[i - 1], points[i], brushSize, color)
  }
  if (points.length > 1) {
    renderDot(ctx, points[points.length - 1], brushSize, color)
  }
}

// Draws a history entry: a stroke, a fill, an ellipse, or a clear marker (fills the background).
// Unknown entry types are ignored.
export function renderEntry(ctx, bounds, entry) {
  if (!entry) return
  if (entry.type === 'clear') {
    ctx.fillStyle = BACKGROUND_COLOR
    ctx.fillRect(0, 0, bounds.width, bounds.height)
    return
  }
  if (entry.type === 'fill') {
    if (!isValidFillEntry(entry, bounds)) return
    try {
      applyFill(ctx, bounds, entry)
    } catch (e) {
      // A failing fill must not break replay.
    }
    return
  }
  if (entry.type === 'ellipse') {
    if (!isValidEllipseEntry(entry, bounds, MAX_BRUSH_SIZE)) return
    try {
      renderEllipse(ctx, bounds, entry)
    } catch (e) {
      // A failing ellipse must not break replay.
    }
    return
  }
  if (entry.type === 'stroke') {
    renderStroke(ctx, bounds, entry)
  }
}